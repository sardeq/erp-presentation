import test from 'node:test';
import assert from 'node:assert/strict';
import {newRoom,clockAction,submit,ids,teamView,expire} from '../game.mjs';
import {classroom,rescues} from '../scenario.mjs';
import {randomUUID} from 'node:crypto';
function room(seconds=1200){
  const r=newRoom(seconds);
  for(const id of ids)r.teams[id].controller=id;
  clockAction(r,'start',0);return r;
}
function answer(r,id,correct=true){
  const t=r.teams[id],s=classroom[id][t.step]||rescues[id];
  const correctValue=s.answers.action;
  const wrong=s.fields[0].options.find(o=>![correctValue].flat().includes(o.id)).id;
  return {rev:t.rev,step:s.id,attempt:randomUUID(),draft:{action:correct?correctValue:Array.isArray(correctValue)?[wrong]:wrong}};
}
function clear(r,id){while(r.teams[id].step<8)submit(r,id,answer(r,id),1000);}
test('each team gets eight evidence-based missions, plus one optional rescue',()=>{
  for(const id of ids){
    assert.equal(classroom[id].length,8);assert.equal(new Set(classroom[id].map(s=>s.id)).size,8);
    for(const s of [...classroom[id],rescues[id]]){
      assert(s.clue&&s.success&&s.feedback.action.default);assert.equal(s.fields.length,1);
      assert([s.answers.action].flat().every(k=>s.fields[0].options.some(o=>o.id===k)));
    }
  }
});
test('one penalty per team mission; replay, retry, and parallel teams share a single deadline',()=>{
  const r=room(), bad=answer(r,'sales',false);submit(r,'sales',bad,100);
  submit(r,'sales',bad,100);assert.equal(r.end,1170000);
  submit(r,'sales',answer(r,'sales',false),200);assert.equal(r.lostMs,30000);
  assert.match(r.teams.sales.message,/No extra time/);
  submit(r,'it',answer(r,'it',false),200);assert.equal(r.end,1140000);
  submit(r,'sales',answer(r,'sales'),300);submit(r,'sales',answer(r,'sales',false),350);
  assert.equal(r.end,1110000);assert.equal(r.events.length,3);
});
test('rescue credits only outstanding loss and each team solves once',()=>{
  const r=room();submit(r,'warehouse',answer(r,'warehouse',false),100);
  for(const id of ['sales','it'])clear(r,id);
  const before=r.end;submit(r,'sales',answer(r,'sales',false),1400);assert.equal(r.end,before);
  const rescue=answer(r,'sales');submit(r,'sales',rescue,1500);submit(r,'sales',rescue,1600);
  assert.equal(r.end,before+30000);submit(r,'it',answer(r,'it'),1600);
  assert.equal(r.restoredMs,30000);assert.equal(teamView(r,'it',2000).step,null);
  clear(r,'warehouse');clear(r,'training');assert.equal(r.mode,'ended');assert(r.result.won);
  assert.deepEqual(r.events.filter(e=>e.text.includes('cleared!')).map(e=>e.text.match(/(\d) of 4/)[1]),['1','2','3','4']);
});
test('penalty can end a round; rescue cannot bring it back and timeout reports current work',()=>{
  const r=room(30);clear(r,'sales');const rescue=answer(r,'sales');
  submit(r,'warehouse',answer(r,'warehouse',false),2000);
  assert.equal(r.left,0);assert.equal(r.result.won,false);assert.equal(r.result.at,2000);
  assert.deepEqual(r.result.blocked.map(t=>t.id),['warehouse','it','training']);
  assert.throws(()=>submit(r,'sales',rescue,2001),/closed/);assert.equal(r.restoredMs,0);
  const timed=room(30);clear(timed,'it');assert(expire(timed,30000));assert.equal(timed.result.blocked.length,3);
});
