import {ensure,send} from './common.js';
const roundOf=r=>{ensure(['Online','Finale'].includes(r),400,'Select Online or Finale.');return r};
const valid=n=>typeof n==='number'&&Number.isFinite(n)&&Math.abs(n*100-Math.round(n*100))<1e-7;
const sum=ns=>ns.reduce((s,n)=>s+Math.round(100*n),0)/100;
function field(x,limit,required=true){
  ensure(typeof x==='string' && (!required||x.trim()) && x.length<=limit,400,'Check the required text fields and their length.');
  return x.trim();
}
export function makeScores({sql,tx}) {
  const active=r=>sql("SELECT * FROM rubrics WHERE round=? AND status='Frozen'").get(r);
  const get=id=>sql('SELECT * FROM rubrics WHERE id=?').get(id);
  const items=id=>sql('SELECT * FROM criteria WHERE rubric_id=? ORDER BY order_index').all(id);
  const impact=id=>sql('SELECT id,revision FROM evaluations WHERE assignment_id=?').all(id);
  const log=(u,action,details)=>sql('INSERT INTO rubric_log(actor,action,details,at) VALUES(?,?,?,?)').run(u.email,action,JSON.stringify(details),Date.now());
  function rubric(u,b) {
    const round=roundOf(b.round);
    const draft=sql("SELECT * FROM rubrics WHERE round=? AND status='Draft'").get(round);
    if(b.action==='copy'){
      const old=active(round);
      ensure(!draft && old && b.id===old.id,409,'Refresh to see the current version.');
      const id=sql("INSERT INTO rubrics(round,version,status) VALUES(?,?,'Draft')").run(round,old.version+1).lastInsertRowid;
      sql('INSERT INTO criteria(rubric_id,name,description,max_marks,order_index,active) SELECT ?,name,description,max_marks,order_index,active FROM criteria WHERE rubric_id=?').run(id,old.id);
      log(u,'New version',{round,id});
      return {id};
    }
    ensure(draft && b.id===draft.id && b.revision===draft.revision,409,'This rubric is frozen or has changed. Refresh first.');
    ensure(['save','freeze'].includes(b.action) && Array.isArray(b.criteria)&&b.criteria.length>0&&b.criteria.length<=30,400,'Use 1–30 criteria.');
    const names=new Set();
    sql('DELETE FROM criteria WHERE rubric_id=?').run(draft.id);
    b.criteria.forEach((c,i)=>{
      ensure(c && valid(c.max_marks) && c.max_marks>0 && c.max_marks<=10000 && [0,1].includes(c.active),400,'Maximum marks must be positive, up to 10,000 with two decimals.');
      const name=field(c.name,100),description=field(c.description,600);
      ensure(!names.has(name.toLowerCase()),400,'Each criterion needs a distinct name.');
      names.add(name.toLowerCase());
      sql('INSERT INTO criteria(rubric_id,name,description,max_marks,order_index,active) VALUES(?,?,?,?,?,?)')
        .run(draft.id,name,description,c.max_marks,i+1,c.active);
    });
    ensure(b.criteria.some(c=>c.active),400,'Enable at least one criterion.');
    if(b.action==='freeze'){
      ensure(b.confirm===true,400,'Confirm freezing the rubric.');
      sql("UPDATE rubrics SET status='Retired' WHERE round=? AND status='Frozen'").run(round);
      sql("UPDATE rubrics SET status='Frozen',effective_at=? WHERE id=?").run(Date.now(),draft.id);
    }
    sql('UPDATE rubrics SET revision=revision+1 WHERE id=?').run(draft.id);
    log(u,b.action,b);return {id:draft.id};
  }
  function record(id){
    const e=sql('SELECT * FROM evaluations WHERE id=?').get(id);
    ensure(e,404,'Score record unavailable.');
    e.marks=sql('SELECT criterion_id AS id,marks AS value FROM evaluation_marks WHERE evaluation_id=? ORDER BY criterion_id').all(id);
    return e;
  }
  function audit(u,before,id,action,reason=''){
    sql('INSERT INTO evaluation_audit(evaluation_id,actor_id,action,reason,old_values,new_values,created_at) VALUES(?,?,?,?,?,?,?)')
      .run(id,u.email,action,reason,before?JSON.stringify(before):null,JSON.stringify(record(id)),Date.now());
  }
  const pair=`SELECT a.id AS assignment,a.team_id,a.judge_id,p.name AS team,p.domain,p.college,p.problem_id,p.title,
    p.external_team_id,j.name AS judge,j.external_judge_id,ra.round,e.id AS evaluation,
    coalesce(e.status,'Not started') AS status,e.total_score,e.max_total,e.submitted_at,
    coalesce(e.revision,0) AS revision,coalesce(e.rubric_id,r.id) AS rubric_id
    FROM assignments a JOIN round_assignments ra ON ra.assignment_id=a.id
    JOIN profiles p ON p.id=a.team_id JOIN judges j ON j.id=a.judge_id
    LEFT JOIN evaluations e ON e.assignment_id=a.id AND e.round=ra.round
    LEFT JOIN rubrics r ON r.round=ra.round AND r.status='Frozen'`;
  function list(u,round) {
    const rows=u.role==='admin'?sql(pair+' WHERE ra.round=? ORDER BY a.team_id,a.id').all(round):
      sql(pair+' WHERE ra.round=? AND a.judge_id=? ORDER BY a.team_id').all(round,u.judge_id);
    return {rows,version:active(round)?.version||null};
  }
  function form(u,id,round){
    ensure(Number.isSafeInteger(id),400,'Choose an assignment.');
    const info=sql(pair+' WHERE a.id=? AND ra.round=?').get(id,round);
    ensure(info && (u.role==='admin'||info.judge_id===u.judge_id),404,'This evaluation is unavailable.');
    const r=info.rubric_id?get(info.rubric_id):null;
    ensure(r,409,'The admin must freeze this round’s rubric first.');
    const e=info.evaluation?record(info.evaluation):null;
    const history=e?sql('SELECT actor_id,action,reason,created_at,old_values,new_values FROM evaluation_audit WHERE evaluation_id=? ORDER BY id DESC').all(e.id):[];
    return {info,rubric:r,criteria:items(r.id).filter(c=>c.active),entry:e,history};
  }
  function write(u,b) {
    const f=form(u,b.assignment,roundOf(b.round)),old=f.entry;
    ensure(f.rubric.id===b.rubric && b.revision===f.info.revision,409,'This record changed. Reopen the form before saving.');
    ensure(!old||old.status!=='Submitted',409,'Submitted marks are locked.');
    const final=b.action==='submit';
    ensure(final||b.action==='draft',400,'Unknown scoring action.');
    ensure(!final||b.confirm===true,400,'Confirm submission first.');
    const comments=field(b.comments??'',3000,false);
    ensure(Array.isArray(b.marks)&&b.marks.length<=f.criteria.length,400,'Invalid mark list.');
    const used=new Set();
    for(const m of b.marks){
      const c=f.criteria.find(x=>x.id===m?.id);
      ensure(c&&!used.has(m.id)&&valid(m.value)&&m.value>=0&&m.value<=c.max_marks,400,'Enter one valid mark per criterion within its maximum, using up to two decimals.');
      used.add(m.id);
    }
    ensure(!final||used.size===f.criteria.length,400,'Score every active criterion before submitting.');
    const total=sum(b.marks.map(m=>m.value)),max=sum(f.criteria.map(c=>c.max_marks)),now=Date.now();
    const values=[final?'Submitted':'Draft',total,max,comments,final?now:null,now];
    let id=old?.id;
    if(!old){
      id=sql(`INSERT INTO evaluations(assignment_id,judge_id,team_id,round,rubric_id,status,total_score,max_total,comments,submitted_at,updated_at,revision)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,1)`).run(b.assignment,u.judge_id,f.info.team_id,b.round,b.rubric,...values).lastInsertRowid;
    }else{
      sql('UPDATE evaluations SET status=?,total_score=?,max_total=?,comments=?,submitted_at=?,updated_at=?,revision=revision+1 WHERE id=?').run(...values,id);
      sql('DELETE FROM evaluation_marks WHERE evaluation_id=?').run(id);
    }
    for(const m of b.marks) sql('INSERT INTO evaluation_marks VALUES(?,?,?)').run(id,m.id,m.value);
    audit(u,old,id,final?'Submitted':'Draft saved');
    return record(id);
  }
  function reopen(u,b){
    const old=form(u,b.assignment,roundOf(b.round)).entry,reason=field(b.reason,600);
    ensure(old?.status==='Submitted'&&old.revision===b.revision,409,'This evaluation is no longer locked or was updated.');
    sql("UPDATE evaluations SET status='Reopened',submitted_at=NULL,updated_at=?,revision=revision+1 WHERE id=?").run(Date.now(),old.id);
    audit(u,old,old.id,'Reopened',reason);
    return {ok:true};
  }
  function report(u,r,format,res) {
    const all=list(u,r).rows,byTeam=new Map();
    for(const a of all) {
      if(!byTeam.has(a.team_id))byTeam.set(a.team_id,[]);
      byTeam.get(a.team_id).push(a.external_judge_id);
    }
    const expected=[...byTeam].map(([id,judges])=>({team:all.find(a=>a.team_id===id).external_team_id,judges}));
    const rows=all.filter(a=>a.status==='Submitted').map(a=>({
      team:a.external_team_id,team_name:a.team,judge:a.external_judge_id,round:r,rubric_version:get(a.rubric_id).version,
      score:a.total_score,max_score:a.max_total,submitted_at:new Date(a.submitted_at).toISOString(),expected_judges:byTeam.get(a.team_id),
      marks:sql('SELECT c.name,m.marks,c.max_marks FROM evaluation_marks m JOIN criteria c ON c.id=m.criterion_id WHERE m.evaluation_id=? ORDER BY c.order_index').all(a.evaluation)
    }));
    ensure(['csv','json'].includes(format),400,'Select CSV or JSON.');
    res.setHeader('Content-Disposition','attachment; filename="TechFiesta-'+r+'.'+format+'"');
    if(format==='json')return send(res,{schema:1,round:r,expected,submitted:rows});
    const keys=['team','team_name','judge','round','rubric_version','score','max_score','submitted_at','expected_judges','marks'];
    function cell(val) {
      let x=typeof val==='object'?JSON.stringify(val):String(val);
      if(/^\s*[=+\-@]/.test(x))x="'"+x;
      return '"'+x.replaceAll('"','""')+'"';
    }
    res.writeHead(200,{'Content-Type':'text/csv; charset=utf-8'});
    res.end('\uFEFF'+[keys.join(','),...rows.map(row=>keys.map(k=>cell(row[k])).join(','))].join('\r\n')+'\r\n');
  }
  function handle(u,method,path,q,b,res) {
    ensure(['judge','admin'].includes(u.role),403,'Private evaluations.');
    const op=method+' '+path;
    if(op==='GET list')return send(res,list(u,roundOf(q.get('round'))));
    if(op==='GET form')return send(res,form(u,Number(q.get('assignment')),roundOf(q.get('round'))));
    if(op==='POST write'){
      ensure(u.role==='judge',403,'Only the assigned judge can score.');
      return send(res,tx(()=>write(u,b)));
    }
    ensure(u.role==='admin',403,'Admin only.');
    if(op==='POST reopen')return send(res,tx(()=>reopen(u,b)));
    if(op==='POST rubric')return send(res,tx(()=>rubric(u,b)));
    if(op==='GET rubrics')return send(res,sql('SELECT * FROM rubrics WHERE round=? ORDER BY version DESC').all(roundOf(q.get('round'))).map(r=>({...r,criteria:items(r.id)})));
    if(op==='GET export')return report(u,roundOf(q.get('round')),q.get('format'),res);
    if(op==='GET archive')return send(res,sql(`SELECT e.id,e.round,e.status,e.total_score,e.max_total,p.name AS team,j.name AS judge,r.version
      FROM evaluations e JOIN judges j ON e.judge_id=j.id JOIN teams p ON e.team_id=p.id JOIN rubrics r ON r.id=e.rubric_id
      LEFT JOIN assignments a ON e.assignment_id=a.id WHERE a.id IS NULL`).all());
    if(op==='GET archived'){
      const e=record(Number(q.get('id')));
      ensure(!sql('SELECT 1 FROM assignments WHERE id=?').get(e.assignment_id),409,'Use the current record.');
      return send(res,{entry:e,criteria:items(e.rubric_id),history:sql('SELECT * FROM evaluation_audit WHERE evaluation_id=? ORDER BY id DESC').all(e.id)});
    }
    ensure(false,404,'Unknown evaluation action.');
  }
  return {handle,impact};
}
