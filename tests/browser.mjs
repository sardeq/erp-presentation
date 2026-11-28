// Optional browser rehearsal. See PRESENTER.md for the Windows invocation.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {departments} from '../scenario.mjs';
const {chromium}=await import(process.env.PLAYWRIGHT_ENTRY ? pathToFileURL(process.env.PLAYWRIGHT_ENTRY) : 'playwright');
const root=fileURLToPath(new URL('../',import.meta.url));
const data=fs.mkdtempSync(path.join(process.env.QA_DIR || os.tmpdir(),'dispatch-qa-'));
const port=process.env.QA_PORT || 4184, base='http://127.0.0.1:'+port;
const pause=ms=>new Promise(r=>setTimeout(r,ms));
let server,browser,host,projector,code,pages={},contexts={},round=0;
const ids=Object.keys(departments), errors=[];
async function boot(){
 server=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:String(port),GAME_DATA:data},windowsHide:true,stdio:['ignore','pipe','inherit']});
 await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('Test server exited');})]);
}
async function stop(){if(server && server.exitCode===null){const done=once(server,'exit');server.kill();await done;}}
function observe(p){p.setDefaultTimeout(7000);p.on('pageerror',e=>errors.push(e.message));return p;}
async function fits(p){assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Horizontal overflow on '+p.url());}
async function click(p,action){await p.locator('[data-action="'+action+'"]').click();}
async function newDesk(id){
 const widths={sales:360,warehouse:390,it:375,training:320};
 const ctx=await browser.newContext({viewport:{width:widths[id],height:780},isMobile:true,hasTouch:true,deviceScaleFactor:1});
 contexts[id]=ctx;return pages[id]=observe(await ctx.newPage());
}
async function configure(minutes,load,create=false){
 if(!create)await click(host,'configure');
 const f=host.locator(create?'#create':'#settings');
 await f.locator('[name=mins]').fill(String(minutes));await f.locator('[name=load]').selectOption(load);
 if(process.env.QA_PUBLIC_ORIGIN)await f.locator('[name=url]').fill(process.env.QA_PUBLIC_ORIGIN);
 await f.locator('.primary').click();
 await host.locator('a[href^="/projector"]').waitFor();
 code=new URL(await host.locator('a[href^="/projector"]').getAttribute('href'),base).searchParams.get('room');
}
async function joinAll(interrupt=false){
 if(interrupt)await host.getByText('Presenter briefing & timing',{exact:true}).click();
 await Promise.all(ids.map(async id=>{
  const p=await newDesk(id);
  if(interrupt && id==='sales'){
   await p.goto(base);await p.locator('[name=room]').fill(code.toLowerCase());await p.locator('#lookup .primary').click();
  }else{
   const origin=interrupt && id==='training' && process.env.QA_PUBLIC_ORIGIN ? process.env.QA_PUBLIC_ORIGIN : base;
   await p.goto(origin+'/?room='+code);
  }
  const seat=p.locator('[data-action=join][data-id="'+id+'"]');await seat.waitFor();
  if(interrupt && id==='warehouse'){
   await p.context().setOffline(true);await p.locator('#connection').filter({hasText:'Connection interrupted'}).waitFor();
   await p.context().setOffline(false);await p.waitForFunction(()=>document.querySelector('#connection').textContent==='');
  }
  if(interrupt && id==='sales'){
   // Commit the normal join but discard its response on the way to this phone.
   await p.route('**/api/join',async r=>{assert((await r.fetch()).ok());await r.abort('connectionreset');},{times:1});
   await Promise.all([p.waitForEvent('requestfailed',{predicate:r=>r.url().endsWith('/api/join')}),seat.click()]);
   await p.reload();
  }else{
   if(interrupt && id==='it'){
    // A request lost before delivery must leave the seat available for retry.
    await p.route('**/api/join',r=>r.abort('internetdisconnected'),{times:1});
    await Promise.all([p.waitForResponse(r=>r.url().includes('/api/team?') && r.status()===403),seat.click()]);
   }
   await seat.click();
  }
  await p.getByText('30-second practice',{exact:true}).waitFor();await fits(p);
 }));
 await host.locator('[data-action=start]:enabled').waitFor();
 if(interrupt)assert(await host.locator('blockquote').isVisible(),'Joining phones collapsed the presenter briefing');
}
async function reset(minutes,load){
 const old=code;await click(host,'reset');
 await host.locator('#confirmreset [name=code]').fill('WRONG');
 await host.locator('#confirmreset .primary').click();await host.locator('#dialog-error').filter({hasText:'confirmation does not match'}).waitFor();
 assert((await host.locator('a[href^="/projector"]').getAttribute('href')).endsWith(old));
 await host.locator('#confirmreset [name=code]').fill(code);
 await host.locator('#confirmreset .primary').click();
 await host.waitForFunction(old=>!document.querySelector('a[href^="/projector"]')?.href.endsWith(old),old);
 await configure(minutes,load);assert.notEqual(code,old);
 await projector.goto(base+'/projector?room='+code);
 for(const c of Object.values(contexts))await c.close();contexts={};pages={};
}
async function setFields(p,s,values=s.answers){
 for(const f of s.fields){
  const input=p.locator('#decision input[data-field="'+f.id+'"]'), v=values[f.id];
  if(f.type==='number')await input.fill(String(v));
  else {
   for(const item of f.options){
    const opt=p.locator('#decision input[name="'+f.id+'"][value="'+item.id+'"]');
    if(f.type==='multi')await opt.setChecked(v.includes(item.id));
    else if(item.id===v)await opt.check();
   }
  }
 }
}
async function decide(id,s,values,hand=true){
 const p=pages[id];if(s.id==='demonstrate'){
  await click(p,'operator');assert((await p.locator('.guide li').count())===3);
  assert.equal(await p.locator('.task .badge').textContent(),'Practice · PRA-118');
 }
 await p.locator('.task h1').filter({hasText:s.title}).waitFor();
 await fits(p);await setFields(p,s,values);await p.locator('#decision .primary').click();
 if(hand){await p.locator('.handoff').waitFor();await click(p,'passed');}
}
async function practice(){
 const p=pages.training;await click(p,'practice');await p.locator('[name=sample][value=A]').check();await click(p,'trypractice');
 assert((await p.locator('#practice-msg').innerText()).includes('unscored'));
 await p.locator('[name=sample][value=B]').check();await click(p,'trypractice');await p.locator('form[method=dialog] button').click();
}
async function teamState(id){
 return pages[id].evaluate(async ({code,id})=>(await fetch('/api/team?code='+code+'&id='+id,{headers:{Authorization:'Bearer '+localStorage.getItem('controller:'+code)}})).json(),{code,id});
}
async function win(){
 await configure(1.5,'full',true);
 projector=observe(await (await browser.newContext({viewport:{width:1366,height:768}})).newPage());
 await projector.goto(base+'/projector?room='+code);await joinAll(true);await practice();
 await projector.screenshot({path:path.join(data,'projector-lobby.png')});
 if(process.env.QA_PUBLIC_ORIGIN){
  await click(projector,'join-details');await projector.locator('.large-qr').waitFor();await projector.locator('form[method=dialog] button').click();
  await projector.locator('.qr').screenshot({path:path.join(data,'join-qr.png')});
  console.log('Public route probe target '+process.env.QA_PUBLIC_ORIGIN+'/?room='+code);
 }
 await click(host,'start');await pages.sales.locator('#decision').waitFor();await click(host,'pause');
 await Promise.all([projector,...Object.values(pages)].map(p=>p.getByText('Clock paused',{exact:true}).waitFor()));
 const clocks=await Promise.all([host,projector,...Object.values(pages)].map(p=>p.locator('[data-clock]').innerText()));
 assert.equal(new Set(clocks).size,1);assert(await pages.sales.locator('#decision .primary').isDisabled());
 await stop();await boot();assert.equal((await teamState('sales')).mode,'paused');
 await click(host,'resume');await pages.sales.locator('#decision .primary:enabled').waitFor();
 console.log('Joined all four phones, completed practice, checked pause on six devices and resumed from server restart.');
 await Promise.all(ids.map(async id=>{
  const steps=departments[id].steps.slice(0,-1);
  for(const s of steps){
   if(id==='it' && s.id==='triage'){
    const p=pages[id];await setFields(p,s);
    await p.route('**/api/team',async r=>{assert((await r.fetch()).ok());await r.abort('connectionreset');},{times:1});
    await Promise.all([p.waitForEvent('requestfailed',{predicate:r=>r.url().endsWith('/api/team')}),p.locator('#decision .primary').click()]);
    await p.locator('.handoff').waitFor();assert.equal(await p.locator('#error').textContent(),'');
    await p.reload();await click(p,'passed');
    const recovered=await teamState(id);assert.equal(recovered.index,1);assert.equal(recovered.mistakes,0);
    continue;
   }
   if(id==='warehouse' && s.id==='inspect'){
    await setFields(pages[id],s,{tags:['u2','u5','u6']});
    await pages[id].locator('details.evidence summary').click();await pages[id].locator('details.evidence summary').click();
    assert.equal(await pages[id].locator('input[type=checkbox]:checked').count(),3);
    assert.equal((await teamState(id)).mistakes,0);
    await pages[id].locator('#decision .primary').dblclick({force:true});
    await pages[id].getByText(/R-06 is still on hold/).waitFor();assert.equal((await teamState(id)).mistakes,1);
    await pages[id].reload();await click(pages[id],'passed');
    assert.equal(await pages[id].locator('input[type=checkbox]:checked').count(),3);
    await pages[id].screenshot({path:path.join(data,'warehouse-phone.png'),fullPage:true});
   }
   if(id==='sales' && s.id==='amend'){
    const old=pages[id]; const oldState=await teamState(id);
    await host.locator('[data-action=replace][data-id=sales]').click();await click(host,'confirmreplace');
    const pin=(await host.locator('.host-row strong').innerText()).split(' ').pop();
    await newDesk('sales');await pages.sales.goto(base+'/?room='+code);
    await pages.sales.locator('[data-action=join][data-id=sales]').click();await pages.sales.locator('[name=pin]').fill(pin);
    await pages.sales.locator('#replacement .primary').click();
    await click(pages.sales,'passed');assert.equal((await teamState(id)).index,oldState.index);
    const revoked=await old.evaluate(async ({code,rev})=>(await fetch('/api/team',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+localStorage.getItem('controller:'+code)},body:JSON.stringify({id:'sales',code,rev})})).status,{code,rev:oldState.rev});
    assert.equal(revoked,403);await old.context().close();
   }
   await decide(id,s);
  }
  await pages[id].getByText('Ready for dispatch',{exact:true}).waitFor();
  await click(pages[id],'review');await pages[id].locator('form[method=dialog] button').click();
 }));
 console.log('Full preparation completed on four independent desks. Retry, restored selections, revoked phone and evidence review passed.');
 await projector.getByText('The truck is at the gate',{exact:true}).waitFor({timeout:95000});
 await Promise.all(ids.map(id=>pages[id].locator('.gate-note').waitFor()));
 await fits(projector);await projector.screenshot({path:path.join(data,'projector-gate.png')});
 await Promise.all(ids.map(id=>decide(id,departments[id].steps.at(-1),undefined,false)));
 await projector.getByText('Truck dispatched',{exact:true}).waitFor();await projector.screenshot({path:path.join(data,'outcome-win.png')});const result=(await teamState('sales')).result;
 assert(result.won);assert.equal(result.ranked.length,4);assert.equal(result.ranked.at(-1).id,'warehouse');
 assert.equal(result.ranked.at(-1).mistakes,1);assert((await teamState('sales')).remaining>0);
 console.log('All four final workflows passed. The last clearance stopped the clock with time remaining.');
}
async function loss(){
 await reset(1,'compact');await joinAll();await click(host,'start');
 await Promise.all(ids.map(async id=>{for(const s of departments[id].steps.filter(s=>!s.optional).slice(0,-1))await decide(id,s);}));
 await projector.getByText('The truck is at the gate',{exact:true}).waitFor({timeout:65000});
 await Promise.all(['sales','warehouse','training'].map(id=>decide(id,departments[id].steps.at(-1),undefined,false)));
 await projector.getByText('Departure missed',{exact:true}).waitFor({timeout:20000});
 const r=(await teamState('it')).result;assert.equal(r.ranked.length,3);assert.deepEqual(r.blocked.map(t=>t.id),['it']);assert.match(r.blocked[0].detail,/not been verified/);
 console.log('Three cleared and IT unfinished: timed loss names the missing clerk-workflow verification.');
}
async function multiple(){
 await reset(.5,'compact');await joinAll();await click(host,'start');
 // Two teams finish prep early. IT remains at the access request; Training
 // deliberately crosses the gate with its first decision still in progress.
 await Promise.all(['sales','warehouse','it'].map(async id=>{
  const steps=departments[id].steps.filter(s=>!s.optional);
  for(const s of steps.slice(0,id==='it'?-2:-1))await decide(id,s);
 }));
 await projector.getByText('The truck is at the gate',{exact:true}).waitFor({timeout:35000});
 await Promise.all(['sales','warehouse'].map(id=>decide(id,departments[id].steps.at(-1),undefined,false)).concat(decide('training',departments.training.steps[0])));
 await projector.getByText('Departure missed',{exact:true}).waitFor({timeout:15000});
 const r=(await teamState('it')).result;assert.deepEqual(r.blocked.map(t=>t.id),['it','training']);
 await projector.screenshot({path:path.join(data,'outcome-held.png')});
 assert.match(r.blocked[0].detail,/not been applied/);assert.match(r.blocked[1].detail,/when to hold/);
 assert.equal(r.ranked.length,2);
 console.log('Two unfinished teams correctly reported; preparation continued after the gate opened.');
}
try {
 await boot();
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN || 'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 host=observe(await (await browser.newContext({viewport:{width:1280,height:800}})).newPage());
 const secret=JSON.parse(fs.readFileSync(path.join(data,'state.json'))).host;
 await host.goto(base+'/host#'+secret);await win();round++;await loss();round++;await multiple();round++;
 for(const p of ['/scenario.mjs','/PRIVATE-ANSWER-KEY.md','/local-session/state.json'])assert.equal((await fetch(base+p)).status,404);
 assert.equal((await fetch(base+'/api/host')).status,403);
 assert.deepEqual(errors,[]);console.log('PASS: '+round+' browser rounds, private routes, no page errors. Screenshots: '+data);
}finally{
 if(browser)await browser.close();await stop();
}
