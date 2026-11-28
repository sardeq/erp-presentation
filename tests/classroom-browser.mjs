// Run with PLAYWRIGHT_ENTRY and CHROME_BIN set when using a separate browser installation.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {randomUUID} from 'node:crypto';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {classroom,rescues} from '../scenario.mjs';
const {chromium}=await import(process.env.PLAYWRIGHT_ENTRY?pathToFileURL(process.env.PLAYWRIGHT_ENTRY):'playwright');
const root=fileURLToPath(new URL('../',import.meta.url)),data=fs.mkdtempSync(path.join(os.tmpdir(),'htu-eight-'));
const live=process.env.QA_STUDENT_LINK,ids=Object.keys(classroom);
let browser,server,host,board,base,origin,code,studentLink;
const pages={},errors=[];
async function page(width=1280,height=720,mobile=false){
  const p=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile});
  p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(live?20000:9000);return p;
}
const action=(p,name)=>p.locator('[data-action="'+name+'"]');
const button=p=>p.locator('#decision .primary');
const mission=(p,n)=>p.getByText('Mission '+n+' of 8',{exact:true});
const news=(p,match)=>p.locator('#news div').filter({hasText:match}).first();
async function choose(id,s,correct=true){
  const p=pages[id];await p.getByRole('heading',{name:s.title,exact:true}).waitFor();
  assert.equal(await p.locator('.clue span').innerText(),s.clue);
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  const f=s.fields[0],answers=[s.answers.action].flat();
  const selected=correct?answers:[f.options.find(o=>!answers.includes(o.id)).id];
  for(const o of f.options){
    const field=p.getByLabel(o.label,{exact:true});
    if(f.type==='multi')await field.setChecked(selected.includes(o.id));
    else if(selected.includes(o.id))await field.check();
  }
}
async function solve(id,index){
  const s=classroom[id][index],p=pages[id];await choose(id,s);await button(p).click();
  if(index<7){await mission(p,index+2).waitFor();assert((await p.locator('.pass-note').innerText()).includes(s.success));}
}
async function shared(){
  return board.evaluate(async()=>await (await fetch('/api/board?code='+new URL(location.href).searchParams.get('room'))).json());
}
async function join(){
  await Promise.all(ids.map(async(id,i)=>{
    const p=pages[id]=await page([360,390,375,320][i],740,true);await p.goto(studentLink);
    await p.locator('[data-action=join][data-id="'+id+'"]').click();await action(p,'practice').click();
    await p.getByText('Shelf B',{exact:true}).click();await action(p,'trypractice').click();
    assert.match(await p.locator('#practice-msg').innerText(),/ready/);await p.getByText('Close',{exact:true}).click();
  }));
}
async function scan(){
  await action(board,'join-details').click();
  const image=path.join(data,'projector.png');await board.locator('.large-qr').screenshot({path:image});
  if(process.env.QA_DECODE_QR){
    const {execFileSync}=await import('node:child_process');
    studentLink=execFileSync('python',['-c','import sys,zxingcpp;from PIL import Image;print(zxingcpp.read_barcode(Image.open(sys.argv[1])).text)',image],{encoding:'utf8'}).trim();
    assert.equal(studentLink,origin+'/?room='+code);
  }
  await board.getByText('Close',{exact:true}).click();
}
try{
 const key=randomUUID();
 if(!live){
   server=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:'0',HOST:'127.0.0.1',GAME_DATA:data,HOST_KEY:key},windowsHide:true,stdio:['ignore','pipe','inherit']});
   let log='';while(!log.includes('/host#'))log+=await once(server.stdout,'data');base=log.match(/http:\/\/127\.0\.0\.1:\d+/)[0];
   origin=base.replace('127.0.0.1','classroom.test');
 }else origin=new URL(live).origin;
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined,headless:true,args:live?[]:['--host-resolver-rules=MAP classroom.test 127.0.0.1','--no-proxy-server']});
 if(!live){
   host=await page();await host.goto(base+'/host#'+key);
   assert.equal(await host.locator('[name=mins]').inputValue(),'20');
   assert.equal(await host.locator('[name=load]').inputValue(),'classroom');
   await host.locator('[name=url]').fill(origin);await host.getByText('Create room',{exact:true}).click();
   code=new URL(await host.getByText('Open projector').getAttribute('href'),base).searchParams.get('room');
 }else code=new URL(live).searchParams.get('room');
 studentLink=origin+'/?room='+code;board=await page();await board.goto(origin+'/projector?room='+code);
 await scan();await join();if(host)await action(host,'start').click();else console.log('Four live team seats ready for presenter Start.');
 for(const p of Object.values(pages))await mission(p,1).waitFor({timeout:live?300000:9000});
 const sales=pages.sales,warehouse=pages.warehouse;
 await choose('warehouse',classroom.warehouse[0]);await choose('sales',classroom.sales[0],false);
 if(!live){
   // Deliver the real POST and discard its reply. No browser-side success reaches Sales.
   await sales.route('**/api/team',async route=>{assert((await route.fetch({url:base+'/api/team'})).ok());await route.abort('connectionreset');},{times:1});
 }
 await button(sales).dblclick({force:true});await sales.getByText('Try again',{exact:true}).waitFor();
 await Promise.all([board,...Object.values(pages)].map(p=>news(p,'Company clock −0:30').waitFor()));
 assert(await warehouse.getByLabel('42',{exact:true}).isChecked());const penalty=await shared();assert.equal(penalty.lostMs,30000);
 const clockMs=async p=>{const [m,s]=(await p.locator('[data-clock]').first().innerText()).split(':').map(Number);return (m*60+s)*1000;};
 const times=await Promise.all([board,...Object.values(pages),...(host?[host]:[])].map(clockMs));
 assert(Math.max(...times)-Math.min(...times)<=2000,'shared clock diverged');
 await sales.reload();await sales.getByText('Try again',{exact:true}).waitFor();await button(sales).click();
 await sales.getByText(/No extra time lost/).waitFor();assert.equal((await shared()).lostMs,30000);
 if(!live){
   await choose('it',classroom.it[0]);await pages.it.context().setOffline(true);await button(pages.it).click();
   await pages.it.getByRole('button',{name:'Retry Confirm'}).waitFor();await pages.it.context().setOffline(false);
 }
 await Promise.all(ids.map(id=>solve(id,0)));
 for(let i=1;i<7;i++)await Promise.all(ids.map(id=>solve(id,i)));
 await solve('sales',7);
 await Promise.all([board,...Object.values(pages)].map(p=>news(p,'1 of 4 departments finished').waitFor()));
 await choose('sales',rescues.sales,false);await button(sales).click();await sales.getByText(/retry for free/).waitFor();
 await choose('sales',rescues.sales);await button(sales).click();
 await sales.getByRole('heading',{name:'Sales cleared'}).waitFor();assert.equal((await shared()).restoredMs,30000);
 await Promise.all(['warehouse','it','training'].map(id=>solve(id,7)));
 await Promise.all([board,...Object.values(pages)].map(p=>p.getByRole('heading',{name:'Company saved!',exact:true}).waitFor()));
 const final=await shared();assert(final.result.won);assert.equal(final.result.ranked.length,4);
 assert.deepEqual(final.teams.map(t=>t.step),[8,8,8,8]);await board.reload();assert.equal((await shared()).result.at,final.result.at);
 console.log('PASS 32 visible missions; four isolated phones, six synchronized views, wrong/retry, two rapid taps, refresh, simultaneous decisions, one penalty, rescue, announcements and immediate win.');
 if(!live){
   await action(host,'reset').click();await host.locator('#confirmreset [name=code]').fill(code);await host.locator('#confirmreset .primary').click();
   await host.waitForFunction(old=>!document.querySelector('a[href^="/projector"]').href.endsWith(old),code);
   await action(host,'configure').click();await host.locator('#settings [name=mins]').fill('0.5');await host.locator('#settings .primary').click();
   code=new URL(await host.getByText('Open projector').getAttribute('href'),base).searchParams.get('room');
   for(const p of Object.values(pages))await p.context().close();studentLink=origin+'/?room='+code;
   await board.goto(origin+'/projector?room='+code);await join();await action(host,'start').click();
   await solve('it',0);await choose('sales',classroom.sales[0],false);await button(pages.sales).click();
   await Promise.all([board,...Object.values(pages)].map(p=>p.getByRole('heading',{name:'Departure missed',exact:true}).waitFor()));
   const loss=await shared();assert.equal(loss.remaining,0);assert.match(loss.result.blocked.find(t=>t.id==='it').detail,/Record what failed/);
   const cards=await page();await cards.goto(pathToFileURL(path.join(root,'CLASSROOM-CARDS.html')).href);await cards.pdf({path:path.join(root,'CLASSROOM-CARDS.pdf'),preferCSSPageSize:true});
   console.log('PASS penalty-ended loss, actual unfinished missions, room reset, rendered fallback.');
 }
 assert.deepEqual(errors,[]);
}finally{await browser?.close();server?.kill();}
