import test from 'node:test';
import assert from 'node:assert/strict';
import {ids,newRoom,token,stepsFor,board,teamView,submit,clockAction,expire,remaining,gate} from '../game.mjs';
import { departments } from '../scenario.mjs';

function playing(load='full'){
  const r=newRoom(100,load);
  for(const id of ids)r.teams[id].controller=token();
  clockAction(r,'start',0);return r;
}
function request(r,id,draft){
  const s=stepsFor(r,id)[r.teams[id].step];
  return {step:s.id,rev:r.teams[id].rev,draft:draft||s.answers,attempt:token().replaceAll('_','A')};
}
function prepare(r,id){
  while(r.teams[id].step < stepsFor(r,id).length-1)submit(r,id,request(r,id),12345);
}
test('classroom default is 20 minutes, with a four-minute dispatch window and a recoverable running deadline',()=>{
 const r=newRoom();assert.equal(r.seconds,1200);
 for(const id of ids)r.teams[id].controller=token();
 clockAction(r,'start',1000);assert(!gate(r,960999));assert(gate(r,961000));
 const restored=JSON.parse(JSON.stringify(r));
 assert.equal(remaining(restored,961000),240000);
 assert(expire(restored,1500000));assert.equal(restored.result.at,1201000);assert.equal(restored.left,0);
 assert.equal(restored.result.blocked.length,4);
});
test('full and core desks can clear independently with an exact deadline',()=>{
 for(const load of ['full','compact']){
  const r=playing(load);
  for(const id of ids){prepare(r,id);assert.equal(teamView(r,id,79000).step,null);}
  assert(!gate(r,79999));assert(gate(r,80000));
  const finals=ids.map(id=>request(r,id));
  for(const [i,id] of ids.entries())submit(r,id,finals[i],99999);
  assert.equal(r.result.won,true);assert.equal(r.left,1);assert.equal(r.result.ranked.length,4);
  const settled=JSON.stringify(r);
  for(const [i,id] of ids.entries())submit(r,id,finals[i],100000);
  assert.equal(JSON.stringify(r),settled);assert(!expire(r,200000));
 }
});
test('exactly at the deadline the state freezes with the actual missing work',()=>{
 const r=playing();
 for(const id of ids)prepare(r,id);
 for(const id of ['sales','warehouse','training'])submit(r,id,request(r,id),85000);
 const last=request(r,'it');
 assert.throws(()=>submit(r,'it',last,100000),/closed/);
 assert.equal(r.result.won,false);assert.equal(r.result.ranked.length,3);
 assert.match(r.result.blocked[0].detail,/was applied.*not been verified/);
 const frozen=JSON.stringify(r);assert.throws(()=>submit(r,'it',last,100001));assert.equal(frozen,JSON.stringify(r));
});
test('two blockers and pause carry-over retain their true stages',()=>{
 const r=playing();
 for(const id of ['sales','warehouse'])prepare(r,id);
 clockAction(r,'pause',60000);assert.equal(remaining(r,190000),40000);
 assert.throws(()=>submit(r,'training',request(r,'training'),180000),/paused/);
 clockAction(r,'resume',200000);assert.equal(r.end,240000);assert(!gate(r,219999));assert(gate(r,220000));
 for(const id of ['sales','warehouse'])submit(r,id,request(r,id),220001);
 while(stepsFor(r,'it')[r.teams.it.step].id!=='access')submit(r,'it',request(r,'it'),222000);
 expire(r,240000);assert.deepEqual(r.result.blocked.map(b=>b.id),['it','training']);
 assert.match(r.result.blocked[0].detail,/has not been applied/);assert.match(r.result.blocked[1].detail,/approval check/);
});
test('one mistake per deliberate submitted revision, keeps correct parts, ignores replays',()=>{
 const r=playing('compact');
 submit(r,'warehouse',request(r,'warehouse'),1000);
 const req=request(r,'warehouse',{tags:['u2','u5','u6']});
 submit(r,'warehouse',req,1200); submit(r,'warehouse',req,1250);
 assert.throws(()=>submit(r,'warehouse',{...req,attempt:'new-attempt'},1300),/updated/);
 assert.equal(r.teams.warehouse.mistakes,1);
 assert.match(r.teams.warehouse.message,/R-06/);assert.deepEqual(r.teams.warehouse.draft.tags,req.draft.tags);
 submit(r,'warehouse',request(r,'warehouse',{tags:['u5','u2']}),1500);
 assert.equal(r.teams.warehouse.step,2);assert.equal(r.teams.warehouse.mistakes,1);
});
test('score sorts only cleared teams by mistakes then exact gameplay elapsed',()=>{
 const r=playing('compact');
 submit(r,'sales',request(r,'sales',{order:'341'}),10000);
 for(const id of ['sales','it','warehouse'])prepare(r,id);
 for(const [i,id] of ['sales','warehouse','it'].entries())submit(r,id,request(r,id),81000+i);
 expire(r,100000);assert.deepEqual(r.result.ranked.map(t=>t.id),['warehouse','it','sales']);
 assert.equal(r.result.blocked[0].mistakes,0);
});
test('each desk rejects a plausible but wrong final clearance, then accepts its evidence-backed action',()=>{
 const r=playing('compact');
 const cases={
  sales:[{release:'r1',units:45},{release:'r2',units:45},/held replay/],
  warehouse:[{lots:['a','b','y','c'],total:45},{lots:['c','a','b'],total:45},/still on hold/],
  it:[{operator:'v2',document:'d1'},{operator:'v2',document:'d3'},/diagnostic/],
  training:[{disposition:'p2',owner:'e3',tag:'73'},{disposition:'p2',owner:'e1',tag:'73'},/access fault/]
 };
 for(const [id,[wrong,right,feedback]] of Object.entries(cases)){
  prepare(r,id);const desk=r.teams[id],stage=desk.step;
  submit(r,id,request(r,id,wrong),81000);
  assert.equal(desk.clearedAt,null);assert.equal(desk.step,stage);assert.equal(desk.mistakes,1);
  assert.match(desk.message,feedback);
  submit(r,id,request(r,id,right),82000);
  assert.equal(desk.clearedAt,82000);assert.equal(desk.mistakes,1);
 }
 assert(r.result.won);
});
test('team payloads contain current work only, public board omits controllers, solutions & evidence',()=>{
 const r=playing();
 for(const id of ids){
  const v=teamView(r,id,0);
  assert.equal(v.id,id);assert(!v.teams);assert(!v.step.answers);assert(!v.step.feedback);
  assert.deepEqual(v.records,v.step.evidence);
  assert(!JSON.stringify(v).includes(r.teams[id].controller));
 }
 const v=JSON.stringify(board(r,0));for(const x of ['answers','evidence','controller','mistakes','clue','AR-17','PRA-118'])assert(!v.includes(x));
});
test('every decision has local evidence, actionable feedback and a valid key',()=>{
 for(const d of Object.values(departments)) for(const s of d.steps){
  assert(s.evidence.length && s.clue && s.blocker && s.success);
  for(const f of s.fields){
   assert(s.feedback[f.id].default);assert(s.answers[f.id]!==undefined);
   if(f.type!=='number')assert([s.answers[f.id]].flat().every(x=>f.options.some(o=>o.id===x)));
  }
 }
});
