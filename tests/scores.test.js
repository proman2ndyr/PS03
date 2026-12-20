import {test} from 'node:test';
import assert from 'node:assert/strict';
import {setup} from './helper.js';

async function env(t){
  const a=await setup(t),admin=await a.login('admin'),judge=await a.login('ananya');
  const get=async (p,user=judge,status=200)=>(await a.call('scores/'+p,null,user,status)).data;
  const post=async (p,b,user=judge,status=200)=>(await a.call('scores/'+p,b,user,status)).data;
  const form=()=>get('form?round=Online&assignment=1');
  const f=await form();
  const b={round:'Online',assignment:1,rubric:f.rubric.id,revision:0,action:'submit',confirm:true,comments:'',
    marks:f.criteria.map((c,i)=>({id:c.id,value:[0,15,20,10.5,18][i]}))};
  return {...a,admin,judge,get,post,b,form};
}
test('Ownership, round, rubric and admin-only controls are enforced',async t=>{
  const {get,post,login,b,admin,judge}=await env(t),other=await login('vikram');
  await get('form?round=Online&assignment=1',other,404);
  await post('write',b,other,404);
  await post('write',b,admin,403);
  await get('export?round=Online&format=csv',judge,403);
  await get('rubrics?round=Online',judge,403);
  await get('list?round=Invalid',admin,400);
  await get('form?round=Finale&assignment=1',judge,409);
  await post('write',{...b,rubric:2},judge,409);
  assert.equal((await get('list?round=Online')).rows.length,3);
  assert.equal((await get('list?round=Online',admin)).rows.length,11);
});
test('Missing, repeated, foreign, negative, non-numeric and over-limit marks fail',async t=>{
  const {b,post,judge,form}=await env(t);
  for(const m of [null,{id:1,value:20.01},{id:1,value:-1},{id:1,value:'7'},{id:1,value:1.234},{id:99,value:1},{id:2,value:4},{id:1,value:null}])
    await post('write',{...b,marks:[m,...b.marks.slice(1)]},judge,400);
  await post('write',{...b,marks:b.marks.slice(2)},judge,400);
  await post('write',{...b,confirm:false},judge,400);
  await post('write',{...b,comments:'x'.repeat(3001)},judge,400);
  assert.equal((await form()).entry,null);
});
test('An incomplete draft persists after sign-out. Stale writes are rejected',async t=>{
  const {b,post,judge,call,login,get}=await env(t);
  await post('write',{...b,action:'draft',marks:b.marks.slice(1,2),comments:'Needs evidence'});
  await call('logout',{},judge);
  await get('list?round=Online',judge,401);
  const u=await login('ananya'),f=await get('form?round=Online&assignment=1',u);
  assert.equal(f.entry.comments,'Needs evidence');
  assert.equal(f.entry.total_score,15);
  await post('write',b,u,409);
  const e=await post('write',{...b,revision:1,total_score:9999},u);
  assert.equal(e.total_score,63.5);assert.equal(e.max_total,100);assert(e.submitted_at);
});
test('Two simultaneous submissions lock once. Reopen requires admin and a reason',async t=>{
  const {b,call,judge,admin,post,form,sql}=await env(t);
  const result=await Promise.all([1,2].map(()=>call('scores/write',b,judge,0)));
  assert.deepEqual(result.map(x=>x.status).sort(),[200,409]);
  assert.equal(sql('SELECT count(*) n FROM evaluation_marks').get().n,5);
  await post('write',{...b,revision:1,action:'draft'},judge,409);
  const reopen={...b,revision:1,reason:'Recheck live prototype'};
  await post('reopen',reopen,judge,403);await post('reopen',{...reopen,reason:' '},admin,400);
  await post('reopen',reopen,admin);
  assert.equal((await form()).entry.status,'Reopened');
  const e=await post('write',{...b,revision:2,marks:b.marks.map(x=>({...x,value:20}))});
  assert.equal(e.total_score,100);const f=await form();assert.equal(f.history.length,3);
  assert.equal(f.history[1].reason,reopen.reason);assert.equal(JSON.parse(f.history[1].old_values).total_score,63.5);
});
test('Independent finale configuration, order, inactive criteria, freeze and stale editing',async t=>{
  const {admin,get,post,judge,b}=await env(t);
  const [r]=await get('rubrics?round=Finale',admin);
  const save={...r,action:'save'};
  await post('rubric',{...save,criteria:[]},admin,400);
  await post('rubric',{...save,criteria:r.criteria.map(c=>({...c,active:0}))},admin,400);
  const rows=r.criteria.reverse();rows[0].active=0;rows[1].max_marks=35;
  rows.push({name:'Demo',description:'Live feature',max_marks:10,active:1});
  await post('rubric',save,admin);
  await post('rubric',save,admin,409);
  await post('rubric',{...save,action:'freeze',revision:2,confirm:true},admin);
  await post('rubric',{...save,revision:3},admin,409);
  const f=await get('form?round=Finale&assignment=1');
  assert.equal(f.criteria.length,3);assert.equal(f.criteria[0].name,rows[1].name);
  const e=await post('write',{...b,round:'Finale',rubric:r.id,marks:f.criteria.map(c=>({id:c.id,value:c.max_marks}))},judge);
  assert.equal(e.total_score,85);assert.equal((await get('form?round=Online&assignment=1')).entry,null);
});
test('Version changes preserve earlier submissions and drafts. New work uses new maxima',async t=>{
  const {admin,get,post,form,b}=await env(t);
  await post('write',b);await post('write',{...b,assignment:2,action:'draft'});
  await post('rubric',{action:'copy',round:'Online',id:1},admin);
  const [r]=await get('rubrics?round=Online',admin);
  r.criteria[0].max_marks=45;
  await post('rubric',{...r,action:'freeze',confirm:true},admin);
  assert.equal((await form()).entry.max_total,100);
  assert.equal((await get('form?round=Online&assignment=2')).rubric.version,1);
  assert.equal((await get('form?round=Online&assignment=3')).rubric.version,2);
});
test('PS 4 JSON and CSV export only submitted results and retain the expected judge list',async t=>{
  const {admin,get,post,b}=await env(t);
  await post('write',{...b,action:'draft',marks:[]});
  await post('write',{...b,assignment:2,comments:'Private review'});
  const report=await get('export?round=Online&format=json',admin);
  assert.equal(report.submitted.length,1);assert.equal(report.submitted[0].expected_judges.length,2);
  assert.equal(report.submitted[0].rubric_version,1);assert.equal(report.submitted[0].score,63.5);
  assert(!JSON.stringify(report).includes('Private review'));
  const csv=(await get('export?round=Online&format=csv',admin)).toString();
  assert(csv.includes('expected_judges')&&csv.includes('TF27-002')&&!csv.includes('TF27-001'));
});
