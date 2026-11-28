import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {mkdtempSync,writeFileSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {newRoom,ids,stepsFor,submit,clockAction} from '../game.mjs';
import {fileURLToPath} from 'node:url';

test('HTTP controllers, concurrent finals, replay and restart preserve one settled outcome',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'dispatch-http-')),file=join(dir,'state.json');
 const secret=randomUUID(), keys=Object.fromEntries(ids.map(id=>[id,randomUUID()]));
 const r=newRoom(1200);const now=Date.now(),start=now-1100000;
 for(const id of ids)r.teams[id].controller=createHash('sha256').update(keys[id]).digest('hex');
 clockAction(r,'start',start);
 const payload=id=>{const t=r.teams[id],s=stepsFor(r,id)[t.step];return {code:r.code,id,attempt:randomUUID(),rev:t.rev,step:s.id,draft:s.answers};};
 for(const id of ids){
   while(r.teams[id].step<stepsFor(r,id).length-1)submit(r,id,payload(id),start+1000);
 }
 writeFileSync(file,JSON.stringify({host:secret,room:r}));
 let child,url;
 async function launch(){
  child=spawn(process.execPath,[fileURLToPath(new URL('../server.mjs',import.meta.url))],{env:{...process.env,GAME_DATA:dir,PORT:'0'},windowsHide:true,stdio:['ignore','pipe','pipe']});
  let out='';
  for await(const chunk of child.stdout){out+=chunk;if(out.includes('/host#')){url=out.match(/http:\/\/127\.0\.0\.1:\d+/)[0];break;}}
 }
 async function stop(){if(child && child.exitCode===null){const end=once(child,'exit');child.kill();await end;}}
 const req=(route,key,body)=>fetch(url+route,{method:body?'POST':'GET',headers:{'Content-Type':'application/json','Authorization':'Bearer '+key},body:body?JSON.stringify(body):undefined});
 try{
  await launch();
  assert.equal((await req('/api/host',r.code)).status,403);
  assert.equal((await req('/api/team?code='+r.code+'&id=it',keys.sales)).status,403);
  assert.equal((await req('/api/join',randomUUID(),{code:r.code,id:'sales'})).status,409);
  for(const p of ['/scenario.mjs','/PRIVATE-ANSWER-KEY.md','/tests/game.test.mjs','/local-session/state.json'])
    assert.equal((await req(p,'')).status,404);
  const finals=ids.map(id=>payload(id));
  const requests=finals.flatMap(b=>[req('/api/team',keys[b.id],b),req('/api/team',keys[b.id],b)]);
  for(const res of await Promise.all(requests))assert.equal(res.status,200);
  const settled=JSON.parse(readFileSync(file)).room;
  assert.equal(settled.result.won,true);assert.equal(settled.result.ranked.length,4);
  for(const id of ids)assert.equal(settled.teams[id].mistakes,0);
  await stop();await launch();
  const replay=await req('/api/team',keys.training,finals.at(-1));assert.equal(replay.status,200);
  assert.deepEqual((await replay.json()).result,settled.result);
  assert.equal((await req('/api/team',keys.it,{...finals[2],attempt:randomUUID()})).status,409);
  assert.deepEqual(JSON.parse(readFileSync(file)).room,settled);
 }finally{await stop();}
});
