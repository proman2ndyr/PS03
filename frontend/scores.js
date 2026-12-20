import {$,main,modal,api,icon,esc,dialog,toast,busy,blank,link,select,search} from './ui.js';
import {all,time,chip,stats,heading,table,field,confirmBox,action,bind,opt} from './shared.js';
import {preview} from './judge.js';
const get=path=>api('scores/'+path),post=(path,data)=>api('scores/'+path,data);
const rounds=['Online','Finale'];
const picker=r=>select('round','Round',opt(rounds),r);
const crumb=r=>`<a class="crumb" href="#scores/${r}">${icon('ChevronLeft')} All evaluations</a>`;
const sum=xs=>Math.round(100*xs.reduce((s,n)=>s+n,0))/100;
export async function scorePage(me,path,active,reload){
  const [screen,r,a]=path.split('/'),round=rounds.includes(r)?r:'Online',admin=me.user.role==='admin';
  if(screen==='rubrics'&&admin)return rubrics(round,active,reload);
  if(screen==='score')return form(round,+a,admin,active,reload);
  if(screen==='archive'&&admin)return archive(active);
  const {rows,version}=await get('list?round='+round);
  if(!active())return;
  const count=status=>rows.filter(x=>x.status===status).length,done=count('Submitted');
  const waiting=rows.filter(x=>x.status!=='Submitted'),teams=new Set(waiting.map(x=>x.team_id));
  const exportUrl='/api/scores/export?round='+round+'&format=';
  main.innerHTML=heading(admin?'Scoring progress':'My evaluations',admin?'Evaluation desk':'Judge portal',
    picker(round)+`<button class="outline" id="refresh">${icon('RefreshCw')}Refresh</button>`+
    (admin?`<a href="${exportUrl}json" class="outline" download>JSON</a><a class="gold" href="${exportUrl}csv" download>${icon('FileDown')}Export CSV</a>`:''))+
    stats([['Expected',rows.length,'ClipboardList'],['Pending',waiting.length,'Clock3'],['Drafts',count('Draft'),'FileText'],['Submitted',done,'CheckCheck']])+
    (version?`<section class="calendarHero"><div class="grow"><div class="flex between"><div><div class="eyebrow">${round} · Rubric v${version}</div>
    <strong>${done} of ${rows.length} evaluations submitted</strong>
    <small>${teams.size} incomplete teams · ${count('Not started')} not started · ${count('Reopened')} reopened</small></div>
    <div class="medal">${rows.length?Math.round(done/rows.length*100):0}%</div></div>
    <progress aria-label="Completion" value="${done}" max="${rows.length||1}"></progress></div></section>`:
    `<div class="callout">The ${round} rubric is still in draft. ${admin?`<a class="text" href="#rubrics/${round}">Configure criteria</a>`:'Judging opens when the admin freezes it.'}</div>`)+
    `<div class="flex gap"><div class="grow">${search('term',admin?'Find team or judge':'Find team or problem')}</div>
    ${admin?select('who','Judge',[['','All judges'],...opt([...new Set(rows.map(x=>x.judge))])]):''}
    ${select('domain','Domain',[['','All domains'],...opt([...new Set(rows.map(x=>x.domain))])])}
    ${select('status','Status',[['','All statuses'],...opt(['Not started','Draft','Submitted','Reopened','Pending','Incomplete teams'])])}</div>
    <div id="results"></div>${admin?'<a class="text air" href="#archive">Archived assignments</a>':''}`;
  $('#round').onchange=e=>location.hash='scores/'+e.target.value;
  action('#refresh',reload);
  const render=()=>{
    const q=$('#term').value.trim().toLowerCase(),who=$('#who')?.value,d=$('#domain').value,s=$('#status').value;
    const show=rows.filter(x=>(!d||x.domain===d)&&(!who||x.judge===who)&&(!s||s===x.status||
      (s==='Pending'&&x.status!=='Submitted')||(s==='Incomplete teams'&&teams.has(x.team_id)))&&
      [x.team,x.external_team_id,x.judge,x.problem_id,x.title,x.college].join(' ').toLowerCase().includes(q));
    const open=x=>x.rubric_id?`<a class="${admin?'text':'gold'}" href="#score/${round}/${x.assignment}">${admin?'View record':x.status==='Submitted'?'View score':x.status==='Not started'?'Start scoring':'Resume'} ${icon('ChevronRight',15)}</a>`:'Awaiting rubric';
    $('#results').innerHTML=admin?table(['Team & domain','Judge','Status','Score',''],show.map(x=>`<tr><td><b>${esc(x.team)}</b><small>${esc(x.domain)} · ${esc(x.external_team_id)}</small></td><td>${esc(x.judge)}</td><td>${chip(x.status)}</td><td>${x.total_score===null?'—':x.total_score+' / '+x.max_total}</td><td>${open(x)}</td></tr>`).join('')):
      show.length?`<div class="cards">${show.map(x=>`<article class="panel team"><div class="flex between">${chip(x.status)}<small>${round}</small></div><h2>${esc(x.team)}</h2>
      <small>${esc(x.domain)} · ${esc(x.college)}</small><div class="project"><small>${esc(x.problem_id)}</small><b>${esc(x.title)}</b></div><div class="flex between"><a class="text" href="#team/${x.team_id}">Team details</a>${open(x)}</div></article>`).join('')}</div>`:
      blank('No evaluations here',rows.length?'Change the filters.':'You have no assigned teams in this round.');
  };
  for(const el of all('#term,#who,#domain,#status'))el.oninput=render;
  render();
}
function trail(history,admin) {
  return history.map(h=>{
    const e=JSON.parse(h.new_values);
    return `<div class="lined"><b>${esc(h.action)}</b><small>${time(h.created_at)} IST · ${e.total_score} / ${e.max_total}</small>
    ${admin?`<small>${esc(h.actor_id)}</small>`:''}${h.reason?`<p>${esc(h.reason)}</p>`:''}
    <details><summary class="emph">Marks at this step</summary><small>${e.marks.map(m=>'#'+m.id+' · '+m.value).join(' &nbsp; ')||'None'}</small><p>${esc(e.comments)}</p></details></div>`;
  }).join('')||'<small>No changes yet.</small>';
}
async function form(r,id,admin,active,reload){
  const f=await get('form?round='+r+'&assignment='+id),{info:x,criteria,entry:e,rubric}=f;
  const t=admin?null:await api('judge/teams/'+x.team_id);
  if(!active())return;
  const slides=t?.files.filter(z=>z.kind==='preview'),ppt=t?.files.find(z=>z.kind==='ppt');
  const max=sum(criteria.map(c=>c.max_marks)),locked=admin||x.status==='Submitted';
  main.innerHTML=crumb(r)+heading(x.team,r+' · Rubric v'+rubric.version,chip(x.status))+
    `<div class="fill"><div class="stack"><section class="panel section"><div class="eyebrow">${esc(x.problem_id)} · ${esc(x.domain)}</div>
    <h2>${esc(x.title)}</h2><small>${esc(x.college)} · ${esc(x.judge)}</small>
    ${t?`<p>${esc(t.abstract)}</p><div class="flex"><a class="text" href="#team/${x.team_id}" target="_blank" rel="noopener">Team details ${icon('ExternalLink',15)}</a>
      ${slides.length&&ppt?'<button class="outline mini" id="preview">Preview slides</button>':''}
      ${ppt?`<a class="text" href="${link(ppt.id)}" download>Download PPT</a>`:'<small>Presentation unavailable</small>'}</div>`:''}</section>
    <section class="panel section"><h2>Criterion marks</h2>
    ${criteria.map(c=>`<label class="scoreline"><span><b>${esc(c.name)}</b><small>${esc(c.description)}</small></span>
    <span class="flex"><input aria-label="${esc(c.name)}" type="number" step="0.01" min="0" max="${c.max_marks}" data-mark="${c.id}" placeholder="—" ${locked?'disabled':''} value="${e?.marks.find(m=>m.id===c.id)?.value??''}"> / ${c.max_marks}</span></label>`).join('')}
    <label class="label">Private comments <textarea id="notes" maxlength="3000" rows="4" ${locked?'disabled':''} placeholder="Optional feedback for the evaluation team">${esc(e?.comments)}</textarea></label></section></div>
    <aside class="stack sticky"><section class="panel section"><div class="eyebrow">Score total</div><div class="total" id="total"></div>
    <progress aria-label="Score" max="${max}" value="0"></progress><p id="filled"></p>
    ${e?`<small>${e.submitted_at?'Submitted':'Last saved'} · ${time(e.submitted_at||e.updated_at)} IST</small>`:''}
    ${!locked?'<div class="flex air"><button class="outline" id="draft">Save draft</button><button class="primary" id="submit">Submit</button></div>':admin&&x.status==='Submitted'?'<button id="reopen" class="outline air">Reopen evaluation</button>':''}
    <div class="error" role="alert"></div></section>
    <section class="panel section"><h3>Evaluation history</h3>${trail(f.history,admin)}</section></aside></div>`;
  action('#preview',()=>preview(t,slides,0));
  const inputs=all('[data-mark]'),marks=()=>inputs.filter(el=>el.value!=='').map(el=>({id:+el.dataset.mark,value:el.valueAsNumber}));
  function update(){
    const ms=marks(),total=sum(ms.map(m=>m.value));
    $('#total').innerHTML=total+' <span>/ '+max+'</span>'; $('progress').value=total;
    $('#filled').textContent=ms.length+' of '+criteria.length+' criteria scored';
    $('.error').textContent=inputs.some(el=>!el.validity.valid)?'Check the range of each mark.':'';
  }
  inputs.forEach(el=>el.oninput=update);update();
  async function submit(final){
    await post('write',{assignment:id,round:r,rubric:rubric.id,revision:x.revision,comments:$('#notes').value,
      action:final?'submit':'draft',marks:marks(),confirm:final});
    toast(final?'Submitted and locked.':'Draft saved.');await reload();
  }
  action('#draft',()=>submit(false));
  action('#submit',()=>{
    if(inputs.some(el=>!el.validity.valid||el.value===''))return toast('Enter a valid mark for every criterion.');
    confirmBox('Submit and lock?',`<p>${esc(x.team)} · ${esc($('#total').textContent)} marks. Only an admin can reopen this evaluation.</p>`,'Submit and lock',()=>submit(true));
  });
  action('#reopen',()=>confirmBox('Reopen evaluation',`<p>The judge will be able to revise and resubmit these marks.</p><label class="label">Reason<textarea maxlength="600" id="reason" required></textarea></label>`,'Reopen',async()=>{
    await post('reopen',{assignment:id,round:r,revision:x.revision,reason:$('#reason').value});
    toast('Reopened for the judge.');await reload();
  }));
}
async function rubrics(r,active,reload){
  const versions=await get('rubrics?round='+r);
  if(!active())return;
  const draft=versions.find(v=>v.status==='Draft'),base=versions.find(v=>v.status==='Frozen');
  const rows=draft?.criteria||[];
  main.innerHTML=heading('Scoring rubrics','Evaluation settings',picker(r))+
    `<div class="fill"><section class="panel section"><div class="flex between"><h2>${r} · v${versions[0].version}</h2>${chip(versions[0].status)}</div>
    <div id="criteria"></div><div class="flex">${draft?'<button class="outline" id="add">+ Add criterion</button>':'<button class="primary" id="copy">Create next version</button>'}</div></section>
    <aside class="stack sticky"><section class="panel section"><div class="eyebrow">Maximum total</div><div class="total" id="maximum"></div>
    <p>${draft?'Order the criteria and freeze the rubric to start using it.':'This version is locked. Create a new version to make changes.'}</p><small>Existing evaluations keep their original criteria and marks.</small>
    ${draft?'<div class="flex air"><button class="outline" id="save">Save draft</button><button class="primary" id="freeze">Freeze rubric</button></div>':''}</section>
    <section class="panel section"><h2>Version history</h2>${versions.map(v=>`<details class="lined"><summary>v${v.version} · ${v.status} · ${sum(v.criteria.filter(c=>c.active).map(c=>c.max_marks))} marks</summary>
    ${v.criteria.map(c=>`<p>${esc(c.name)} · ${c.active?c.max_marks:'Inactive'}</p>`).join('')}</details>`).join('')}</section></aside></div>`;
  $('#round').onchange=e=>location.hash='rubrics/'+e.target.value;
  const total=()=>$('#maximum').textContent=sum((draft?rows:base.criteria).filter(c=>c.active).map(c=>c.max_marks||0));
  if(!draft){
    $('#criteria').innerHTML=base.criteria.map(c=>`<div class="lined"><div class="flex between"><b>${esc(c.name)}</b>${chip(c.active?c.max_marks+' marks':'Inactive')}</div><p>${esc(c.description)}</p></div>`).join('');
    total();action('#copy',async()=>{await post('rubric',{action:'copy',round:r,id:base.id});await reload()});return;
  }
  function render(){
    $('#criteria').innerHTML=rows.map((c,i)=>`<div class="rubricrow" data-i="${i}">
      ${field('name','Criterion '+(i+1),'text',c.name,'maxlength="100"')+field('max_marks','Maximum','number',c.max_marks,'min="0.01" step="0.01"')}
      <label class="label span2">Description<textarea name="description" maxlength="600">${esc(c.description)}</textarea></label>
      <div class="flex span2"><label class="flex grow"><input type="checkbox" name="active" ${c.active?'checked':''}> Active</label>
      <button class="outline mini" data-step="-1" ${!i?'disabled':''}>↑ Up</button>
      <button class="outline mini" data-step="1" ${i===rows.length-1?'disabled':''}>↓ Down</button>
      <button class="text" data-step="0">Remove</button></div></div>`).join('');
    all('[data-i]').forEach((el,i)=>{
      el.oninput=e=>{const x=e.target;rows[i][x.name]=x.type==='checkbox'?+x.checked:x.type==='number'?x.valueAsNumber:x.value;total()};
      for(const btn of all('button',el))btn.onclick=()=>{
        const step=+btn.dataset.step;const [item]=rows.splice(i,1);
        if(step)rows.splice(i+step,0,item);render();
      };
    });total();
  }
  render();action('#add',()=>{if(rows.length>=30)return toast('Use up to 30 criteria.');rows.push({name:'',description:'',max_marks:10,active:1});render();all('[name=name]').at(-1).focus()});
  const persist=async freeze=>{
    await post('rubric',{action:freeze?'freeze':'save',round:r,id:draft.id,revision:draft.revision,criteria:rows,confirm:freeze});
    toast(freeze?'Rubric frozen.':'Rubric draft saved.');await reload();
  };
  action('#save',()=>persist(false));action('#freeze',()=>confirmBox('Freeze this version?','<p>The selected criteria will apply to new evaluations in this round. This version will become read-only.</p>','Freeze rubric',()=>persist(true)));
}
async function archive(active){
  const rows=await get('archive');if(!active())return;
  main.innerHTML=crumb('Online')+heading('Archived assignments','Excluded from exports')+
    table(['Team','Judge','Round','Record'],rows.map(x=>`<tr><td>${esc(x.team)}</td><td>${esc(x.judge)}</td><td>${x.round} v${x.version}</td><td><button class="text" data-id="${x.id}">${x.total_score} / ${x.max_total} · ${x.status}</button></td></tr>`).join(''),'No archived evaluations','Scores from removed assignments will appear here.');
  bind('[data-id]',async el=>{
    const {entry,criteria,history}=await get('archived?id='+el.dataset.id);
    dialog('Archived score',criteria.filter(c=>c.active).map(c=>`<p>${esc(c.name)} · ${entry.marks.find(m=>m.id===c.id)?.value??'—'} / ${c.max_marks}</p>`).join('')+trail(history,true));
  });
}
