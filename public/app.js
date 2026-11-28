'use strict';
const $ = q => document.querySelector(q);
const esc = x => String(x ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const path = location.pathname, host = path === '/host', screen = path === '/projector';
const query = new URLSearchParams(location.search);
function randomId(){
  return Array.from(crypto.getRandomValues(new Uint8Array(24)),byte=>byte.toString(16).padStart(2,'0')).join('');
}
// Some phone browsers can read saved data but reject new writes in private mode.
function deviceStore(name){
  const memory=new Map();
  return {
    getItem(key){if(memory.has(key))return memory.get(key);try{return window[name].getItem(key);}catch{return null;}},
    setItem(key,value){try{window[name].setItem(key,value);memory.delete(key);}catch{memory.set(key,String(value));}},
    removeItem(key){try{window[name].removeItem(key);memory.delete(key);}catch{memory.set(key,null);}}
  };
}
const phoneStore=deviceStore('localStorage'),tabStore=deviceStore('sessionStorage');
let code = (query.get('room') || '').toUpperCase();
function savedSeat(roomCode){
  return phoneStore.getItem('desk:'+roomCode) || phoneStore.getItem('joining:'+roomCode) || '';
}
let team = savedSeat(code), credential=phoneStore.getItem('controller:'+code) || '';
if (host && location.hash) { tabStore.setItem('presenter',location.hash.slice(1)); history.replaceState(null,'','/host'); }
const presenter=tabStore.getItem('presenter') || '';
let state=null, fingerprint='', syncAt=0, baseLeft=0, busy=false, epoch=0, pending=false, message='', draft={}, desk=null;
const iconPaths={
  sales:'<path d="M5 3h10l4 4v14H5zM14 3v5h5M8 12h8M8 16h6"/>',
  warehouse:'<path d="m3 8 9-5 9 5v9l-9 5-9-5zM3 8l9 5 9-5M12 13v9M7 6l9 5"/>',
  it:'<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8M12 17v4M7 9l3 2-3 2m5 0h4"/>',
  training:'<path d="M3 4c4-1 6 0 9 2 3-2 6-3 9-2v14c-4-1-7 0-9 2-2-2-5-3-9-2zM12 6v14"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  check:'<path d="m4 12 5 5L20 6"/>',box:'<path d="M3 8l9-5 9 5v10l-9 4-9-4zM3 8l9 5 9-5M12 13v9"/>',
  radio:'<path d="M5 19v-3m5 3v-7m5 7V8m5 11V4"/>',
  gate:'<path d="M3 21V5h18v16M6 9h12M6 13h12M6 17h12"/>'
};
const icon=(name,size=24)=>'<svg aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+(iconPaths[name]||iconPaths.box)+'</svg>';
const badge=(txt,cls='')=>'<span class="badge '+cls+'">'+esc(txt)+'</span>';
function mast() {
  const section=host?'Presenter console':screen?'Projector feed':team&&state?.id?state.name:'Team entry';
  $('#mast').innerHTML='<div class="mast-inner"><div class="brand"><img src="/favicon.svg" alt="">Save the Company</div><span class="mast-section">'+esc(section)+'</span><span class="university">Al-Hussein Technical University</span></div>';
}
function localKey(tag,rev=state?.rev) { return [tag,code,team,rev].join(':'); }
const btn=(key,label,cls='primary',attrs='')=>'<button type="button" class="'+cls+'" data-action="'+key+'" '+attrs+'>'+label+'</button>';
const err=e=>{message=e.message; let el=$('#error'); if(el){el.textContent=message;el.scrollIntoView({block:'nearest'});} else $('#connection').textContent=message;};
async function api(route,body,auth='') {
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),12000);
  try{
    const response=await fetch(route,{method:body?'POST':'GET',cache:'no-store',headers:{...(auth?{Authorization:'Bearer '+auth}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,signal:controller.signal});
    const v=await response.json();
    if(!response.ok) throw Object.assign(new Error(v.error || 'Request failed.'),{status:response.status});
    return v;
  }finally{clearTimeout(timeout);}
}
const briefing='A delivery truck leaves in 20 minutes. Each table is responsible for one part of the shipment. Read the clues together and agree on what to do. A wrong answer costs the whole class 30 seconds. Finish all four departments before time runs out and the company wins.';
let noticeRoom='',lastNotice=0;
function notices(v){
  const area=$('#news');
  if(noticeRoom!==v.code){area.replaceChildren();noticeRoom=v.code;lastNotice=0;}
  const events=v.events||[];
  for(const event of events){
    if(event.id<=lastNotice)continue;
    lastNotice=event.id;
    if(!state && Date.now()-event.at>8000)continue;
    const line=document.createElement('div');line.textContent=event.text;area.append(line);
    setTimeout(()=>line.remove(),7500);
  }
}
function accept(v,force=false) {
  notices(v);const old=state; state=v; syncAt=performance.now();baseLeft=v.remaining;
  if(v.id && old?.id===v.id && old.rev!==v.rev)message='';
  if(v.id && phoneStore.getItem('joining:'+v.code)===v.id){
    phoneStore.setItem('desk:'+v.code,v.id);
    phoneStore.removeItem('joining:'+v.code);
    $('#modal').close();
    message='';
  }
  if(old && old.mode!==v.mode && (v.mode==='ended' || old.mode==='lobby') && !(host && $('#confirmreset')))$('#modal').close();
  if(old && !old.gate && v.gate && $('#modal').open && !v.result)$('#modalbody').insertAdjacentHTML('afterbegin',gateNotice(v));
  const sig=JSON.stringify({...v,events:null,lostMs:null,restoredMs:null,remaining:null,teams:v.teams?.map(({online,...t})=>t)});
  if(force || sig!==fingerprint){
    if(v.id && (!old || old.rev!==v.rev || old.code!==v.code)){
      try{draft=JSON.parse(phoneStore.getItem(localKey('draft')) || 'null') ?? {...v.draft};}catch{draft={...v.draft};}
    }
    fingerprint=sig;render();
  }
  if(host) v.teams?.forEach(t=>{const node=$('[data-signal="'+t.id+'"]'); if(node)node.textContent=t.joined?(t.online?'Connected':'Last seen earlier'):(t.replacing?'Replacement pending':'Open seat');});
  $('#connection').textContent=''; updateClock();
}
async function poll() {
  if(busy || pending || (!host && !screen && !team && !desk)) return;
  pending=true; const seq=epoch;
  try{
    let v;
    if(host) v=await api('/api/host',null,presenter);
    else if(screen || !team) v=await api('/api/board?code='+encodeURIComponent(code));
    else v=await api('/api/team?code='+encodeURIComponent(code)+'&id='+encodeURIComponent(team),null,credential);
    if(seq!==epoch)return;
    if(!host&&!screen&&!team){
      $('#connection').textContent='';
      if(JSON.stringify(v.teams)!==JSON.stringify(desk?.teams)){desk=v;renderJoin();}
    } else accept(v);
  }catch(e){
    if(seq!==epoch)return;
    if(e.status===403 || e.status===404) {
      const uncertainClaim=!!team && phoneStore.getItem('joining:'+code)===team;
      if(!host&&!screen){
        if(phoneStore.getItem('desk:'+code)===team)phoneStore.removeItem('desk:'+code);
        if(uncertainClaim)phoneStore.removeItem('joining:'+code);
        team='';desk=null;
      }
      $('#modal').close();$('#connection').textContent='';
      state=null; fingerprint='';message=e.message;render();
      if(uncertainClaim && e.status===403)await lookup(code);
    }else $('#connection').textContent=state?.step?'Connection interrupted. Your draft is saved on this phone. Reconnecting…':'Connection interrupted. Reconnecting…';
  }finally{pending=false;}
}
function clockText(ms) { const sec=Math.ceil(Math.max(0,ms)/1000);return Math.floor(sec/60).toString().padStart(2,'0')+':'+String(sec%60).padStart(2,'0');}
function elapsedText(ms){return clockText(ms-ms%1000)+'.'+String(ms%1000).padStart(3,'0');}
function updateClock(){
  if(!state || !Number.isFinite(baseLeft))return;
  const left=state.mode==='running'?Math.max(0,baseLeft-(performance.now()-syncAt)):baseLeft;
  document.querySelectorAll('[data-clock]').forEach(el=>{el.textContent=clockText(left);});
  document.querySelectorAll('[data-gate-clock]').forEach(el=>{el.textContent=clockText(Math.max(0,left-state.seconds*200));});
  document.body.classList.toggle('lastminute',state.mode==='running' && left<=Math.min(60000,state.seconds*50));
}
const modeText=s=>s.mode==='ended'?'Round complete':s.mode==='paused'?'Clock paused':s.mode==='lobby'?'Joining & briefing':s.load==='classroom'?'Time left':s.gate?'Dispatch window':'Preparation window';
function timer(s){return '<div class="timer">'+icon('clock')+'<div><small>'+modeText(s)+'</small><strong data-clock>'+clockText(s.remaining)+'</strong></div></div>';}
const errorBox=()=>'<div id="error" role="alert">'+esc(message)+'</div>';
function art(departed=false){return '<img class="dock" src="/'+(departed?'departed':'dock')+'.png" alt="'+(departed?'The truck has left the loading bay.':'The delivery truck waits outside the warehouse.')+'">';}
function identity(s){return '<span class="kicker">Shipment '+esc(s.shipment)+'</span><h2>'+esc(s.customer)+'</h2>';}
function gateNotice(s){return s.load!=='classroom'&&s.gate&&s.mode!=='ended'?'<div class="gate-note" role="status">'+icon('gate')+'The truck is at the gate</div>':'';}
function render(){mast();document.body.className=screen?'projector':host?'host':'mobile';if(host)renderHost();else if(screen)renderBoard();else if(state?.id)renderTeam();else renderJoin(); updateClock();}
function config(s={}){
  return '<div class="pair"><label>Gameplay minutes<input name="mins" type="number" min="0.5" max="60" step="0.1" value="'+(s.seconds?s.seconds/60:20)+'" required></label><label>Game mode<select name="load"><option value="classroom">Classroom · 8 missions</option><option value="full" '+(s.load==='full'?'selected':'')+'>Full investigation · timed gate</option><option value="compact" '+(s.load==='compact'?'selected':'')+'>Core investigation · timed gate</option></select></label></div>'+
  '<label>Student address <small>Leave blank to use the hosting address</small><input name="url" type="url" placeholder="https://your-game.onrender.com" value="'+esc(s.url)+'"></label>';
}
function renderHost(){
  const s=state, a=$('#app');
  if(!s){a.innerHTML='<div class="panel narrow"><h1>Presenter access</h1><p>Open the private presenter link from the Node server window.</p>'+errorBox()+'</div>';return;}
  if(s.mode==='empty'){
    a.innerHTML='<div class="hero joinhero"><div class="scene">'+art()+'</div><div class="hero-copy"><div class="kicker">Classroom edition · ERP simulation</div><h1>Save the Company</h1><p>Four departments. One truck due to leave on the first day after go-live.</p></div></div><form id="create" class="panel narrow"><h2>Create a dispatch room</h2>'+config()+'<button class="primary">Create room</button>'+errorBox()+'</form>';return;
  }
  const briefingOpen=code===s.code && $('#briefing')?.open;
  code=s.code;
  const joined=s.teams.filter(t=>t.joined).length;
  a.innerHTML='<div class="section-head"><div><div class="kicker">Classroom edition · Private presenter console</div><h1>Dispatch control</h1></div><a class="secondary" target="_blank" rel="noopener" href="/projector?room='+s.code+'">Open projector</a></div>'+
  '<div class="hostgrid"><section class="panel"><div class="spread"><h2>Round control</h2>'+badge('Room '+s.code)+'</div>'+timer(s)+gateNotice(s)+
  (s.mode==='lobby'?'<p>'+joined+' of 4 team phones joined. Start after the briefing.</p>'+btn('start','Start gameplay','primary',joined===4?'':'disabled'):s.mode==='running'?btn('pause','Pause clock','secondary'):s.mode==='paused'?btn('resume','Resume clock'): '<p><b>'+(s.result.won?'Company saved!':'The truck missed departure.')+'</b></p>')+
  '</section><section class="panel"><div class="spread"><h2>Team phones</h2>'+badge(joined+' / 4')+'</div>'+s.teams.map(t=>'<div class="host-row">'+icon(t.id)+'<div><b>'+esc(t.name)+'</b><small data-signal="'+t.id+'">'+(t.joined?'Connected':'Open seat')+'</small>'+(s.mode!=='lobby'?'<small>'+esc(t.status)+' · '+t.step+'/'+t.count+' saved</small>':'')+(t.pin?'<strong>Replacement code '+esc(t.pin)+'</strong>':'')+'</div>'+
  ((t.joined||t.replacing)&&!s.result?btn('replace','Replace','small secondary','data-id="'+t.id+'"'):'')+'</div>').join('')+'</section></div>'+
  '<div class="panel"><div class="spread"><div><h2>Room setup</h2><p>'+s.seconds/60+' minutes · '+(s.load==='classroom'?'Classroom · 8 missions':s.load==='full'?'Full case files':'Core case files')+' · '+(s.url?'Public QR configured':'Laptop rehearsal')+'</p></div>'+btn('configure',s.mode==='lobby'?'Edit setup':'Edit public URL','secondary')+'</div></div>'+
  (s.result?results(s.result):'')+
  '<div class="panel"><details id="briefing"'+(briefingOpen?' open':'')+'><summary>Presenter briefing & timing</summary><p>3 minutes to join · 20 to play · 4 to discuss. The first wrong answer per mission costs 30 seconds. Later tries are free.</p><blockquote>' + briefing + '</blockquote></details></div>'+
  '<div class="foot-actions">'+btn('reset','Reset room…','text-button')+errorBox()+'</div>';
}
function results(r){
  const rows=r.ranked.map((t,i,arr)=>{
    let place=i;while(place && arr[place-1].elapsed===t.elapsed && arr[place-1].mistakes===t.mistakes)place--;
    return '<li><b>#'+(place+1)+' '+esc(t.name)+'</b><span>'+t.mistakes+' incorrect · '+elapsedText(t.elapsed)+' elapsed</span></li>';}).join('');
  return '<section class="panel result"><h2>Department results</h2><p>Classroom game score · fewest incorrect submissions, then earliest clearance.</p>'+
    (rows?'<h3>Cleared</h3><ol>'+rows+'</ol>':'<p>No department reached final clearance.</p>')+
    (r.blocked.length?'<h3>Remaining blockers</h3><ul>'+r.blocked.map(t=>'<li><b>'+esc(t.name)+'</b><span>'+esc(t.detail)+'</span></li>').join('')+'</ul>':'')+
    '<details><summary>Debrief questions</summary>'+(r.discussion || [...r.ranked,...r.blocked]).map(t=>'<p><b>'+esc(t.name)+'</b> · '+esc(t.debrief)+'</p>').join('')+'</details></section>';
}
function renderBoard(){
  const s=state,a=$('#app');
  if(!s){a.innerHTML='<div class="panel"><h1>Projector feed</h1><p>Open the projector from the presenter console.</p>'+errorBox()+'</div>';return;}
  const n=s.teams.filter(t=>t.clear).length;
  const headline=s.result?(s.result.won?(s.load==='classroom'?'Company saved!':'Truck dispatched'):'Departure missed'):s.mode==='paused'?'Operations paused':s.load==='classroom'&&s.mode==='running'?'Waiting for '+(4-n)+' clearance'+(4-n===1?'':'s'):s.gate?'The truck is at the gate':'Dispatch board';
  if(s.result){
    const r=s.result;
    a.innerHTML='<div class="section-head"><div><div class="kicker">Company outcome · '+esc(s.shipment)+'</div><h1>'+headline+'</h1></div>'+badge(n+' / 4 cleared')+'</div>'+
      '<div class="outcome-grid"><section class="bigscene">'+art(r.won)+'<div class="scene-foot"><div><small>'+esc(s.customer)+'</small><strong>'+(r.won?'Shipment released':'Shipment held')+'</strong></div><span>'+clockText(s.remaining)+' left</span></div></section>'+
      '<section class="panel"><h2>'+(r.won?'Dispatch confirmations':'What held the truck?')+'</h2>'+(r.won?r.ranked:r.blocked).map(t=>'<div class="outcome-line">'+icon(t.id)+'<div><b>'+esc(t.name)+'</b><p>'+esc(t.detail)+'</p></div></div>').join('')+'</section></div>'+
      results({...r,blocked:[],discussion:[...r.ranked,...r.blocked]});
    return;
  }
  a.innerHTML='<div class="section-head"><div><div class="kicker">Live operations · '+esc(s.shipment)+'</div><h1>'+headline+'</h1></div>'+badge('Room '+s.code)+'</div>'+
  '<div class="boardgrid"><section class="bigscene">'+art(s.result?.won)+'<div class="scene-foot"><div><small>Customer</small><strong>'+esc(s.customer)+'</strong></div><span>'+n+' / 4 cleared</span></div></section>'+
  '<section class="clockpanel">'+timer(s)+'<div class="project-join">'+(s.url?'<button class="qr-button" data-action="join-details" aria-label="Enlarge QR and joining details"><img class="qr" src="/api/qr?code='+s.code+'" alt="Scan to join room '+s.code+'"></button>':'')+'<div><small>'+(s.url?'Scan to join':'Laptop rehearsal')+'</small><b class="roomcode">'+s.code+'</b><span class="join-url">'+(s.url?esc(s.url):'Add the student address in Room setup to show the QR.')+'</span></div></div></section></div>'+
  '<div class="team-grid">'+s.teams.map(t=>'<section class="teamcard '+(t.clear?'cleared':t.ready?'ready':'')+'"><div class="spread">'+icon(t.id,33)+'<span class="status-glyph">'+(t.clear?'✓':t.ready?'◆':'○')+'</span></div><h2>'+esc(t.name)+'</h2><p>'+esc(t.clear?'Cleared · '+t.status:t.status)+'</p><div class="stepsbar" aria-hidden="true">'+Array.from({length:t.count},(_,i)=>'<i class="'+(i<t.step?'done':'')+'"></i>').join('')+'</div></section>').join('')+'</div>'+
  (s.result?results(s.result):'');
}
function renderJoin(){
  mast(); const a=$('#app');
  if(team && phoneStore.getItem('joining:'+code)===team){
    a.innerHTML='<section class="panel narrow"><h2>Reconnecting to your table</h2><p>Checking the room for this phone’s seat…</p></section>';
    return;
  }
  a.innerHTML='<div class="landing"><section class="landing-scene">'+art()+'<div class="hero-copy"><div class="kicker">ERP operations simulation</div><h1>Save the <br>Company<span>.</span></h1><p>One truck. Eight missions per table. Finish together before the company clock runs out.</p></div></section><section class="panel join-card"><div class="kicker">Team check-in</div><h2>'+(desk?'Choose your department':'Join the dispatch room')+'</h2>'+
    (desk?'<p>Any team size. One shared phone per table. Room <b>'+esc(code)+'</b>.</p><div class="seat-list">'+desk.teams.map(t=>btn('join',icon(t.id)+'<span><b>'+esc(t.name)+'</b><small>'+(t.replacing?'Replacement code needed':t.joined?'Phone already joined':'Join this table')+'</small></span>','seat','data-id="'+t.id+'" '+(t.joined?'disabled':''))).join('')+'</div>'+btn('otherroom','Change room','text-button'):
    '<form id="lookup"><label>Room code<input name="room" placeholder="6-character code" maxlength="6" value="'+esc(code)+'" autocomplete="off" autocapitalize="characters" required></label><button class="primary">Find room</button></form>')+errorBox()+'</section></div>';
}
function evidence(cards){return cards.map(c=>'<article class="record"><h4>'+esc(c.title)+'</h4><p>'+esc(c.text)+'</p></article>').join('');}
function openModal(content){$('#modalbody').innerHTML=content; if(!$('#modal').open)$('#modal').showModal();}
function guide(s){
 const lines=s.journal.filter(j=>['check','stop','route'].includes(j.id)).flatMap(j=>j.lines);
 return lines.length?'<section class="guide"><small>Shared dispatch desk</small><h3>Your shift handover</h3><ol>'+lines.map(l=>'<li>'+esc(l)+'</li>').join('')+'</ol></section>':'';
}
function fields(s) {
 return s.step.fields.map(f=>{
  const val=draft[f.id];
  if(f.type==='number')return '<label class="qty">'+esc(f.label)+'<span class="quantity"><button type="button" class="stepper" data-adjust="-1" data-field="'+f.id+'" aria-label="Decrease '+esc(f.label)+'">−</button><input data-field="'+f.id+'" type="number" inputmode="numeric" min="'+f.min+'" max="'+f.max+'" placeholder="0–'+f.max+'" value="'+esc(val??'')+'" required><button class="stepper" type="button" data-adjust="1" data-field="'+f.id+'" aria-label="Increase '+esc(f.label)+'">+</button></span></label>';
  return '<fieldset><legend>'+esc(f.label)+'</legend><div class="choices '+(s.id==='warehouse'?'stock':'')+'">'+f.options.map(o=>{
    const multi=f.type==='multi', selected=multi?(val||[]).includes(o.id):val===o.id;
    return '<label class="option"><input type="'+(multi?'checkbox':'radio')+'" name="'+f.id+'" data-field="'+f.id+'" value="'+esc(o.id)+'" '+(selected?'checked':'')+'><span class="opt-mark">'+(s.id==='warehouse'?icon('box',20):'')+'</span><span><b>'+esc(o.label)+'</b>'+(o.note?'<small>'+esc(o.note)+'</small>':'')+'</span></label>';}).join('')+'</div></fieldset>';}).join('');
}
function renderTeam(){
 const s=state,a=$('#app'), live=s.mode==='running', passed=!!phoneStore.getItem(localKey('passed'));
 const top='<div class="mobiletop"><span>'+icon(s.id,22)+' '+esc(s.name)+'</span>'+timer(s)+'</div>'+gateNotice(s);
 let html='';
 if(s.result)html='<section class="panel">'+art(s.result.won)+'<h1>'+(s.result.won?(s.load==='classroom'?'Company saved!':'Truck dispatched'):'Departure missed')+'</h1><p>'+s.result.ranked.length+' of 4 departments cleared.</p>'+(s.clear?'<p>'+esc(s.clearText)+'</p>':'')+'</section>'+results(s.result);
 else if(s.mode==='lobby')html='<section class="panel">'+identity(s)+'<p>'+esc(s.mission)+'</p>'+(s.load==='classroom'?'<p><b>How to play</b> · '+briefing+' Eight missions. Only the first wrong answer on each mission costs time. Later tries are free.</p>':'')+badge('Phone connected')+'<hr><h3>30-second practice</h3><p>Read the shelf tag, choose the location, then tap Confirm.</p>'+btn('practice','Try the controls','secondary')+'<p class="muted">The presenter starts the clock after all four tables join.</p></section>';
 else if(s.clear && !s.rescue)html='<section class="panel cleared"><div class="kicker">Department cleared</div><h1>'+esc(s.name)+' cleared</h1><p>'+esc(s.clearText)+'</p><p>'+(s.rescueDone?esc(s.message):'Watch the projector for the company outcome.')+'</p></section>';
 else if(s.load!=='classroom' && s.rev>0 && !passed)html='<section class="panel handoff"><div class="kicker">'+(s.wrong?'Decision returned':'Decision recorded')+'</div><h1>Decision recorded</h1><p class="feedback">'+esc(s.message)+'</p>'+btn('passed','Continue')+'</section>';
 else if(s.ready && !s.step)html='<section class="panel"><div class="kicker">Preparation complete</div><h1>Ready for dispatch</h1><p>Your work is saved. Your last decision opens in <strong data-gate-clock></strong>. You can review your records while you wait.</p>'+btn('review','Review case file','secondary')+(s.id==='training'?guide(s):'')+'</section>';
 else if(s.load!=='classroom' && s.step?.id==='demonstrate' && !phoneStore.getItem(localKey('operator','final')))html='<section class="panel"><div class="kicker">Incoming shift</div><h1>Try the shift guide</h1><p>Use your table’s guide on a practice shipment.</p>'+btn('operator','Open practice case')+'</section>';
 else if(s.load==='classroom' && s.step){
   html='<section class="panel task classroom"><div class="spread"><span class="kicker">'+(s.rescue?'Department cleared · Optional rescue':'Mission '+(s.index+1)+' of '+s.count)+'</span>'+badge(s.step.caseLabel || s.shipment)+'</div>'+
     (s.rescue?'<p class="pass-note">'+esc(s.clearText)+' Your table can try one rescue to recover up to 30 lost seconds. A wrong rescue answer is free.</p>':s.index && !s.wrong?'<p class="pass-note" role="status">✓ '+esc(s.message)+'</p>':'')+
     '<h1>'+esc(s.step.title)+'</h1><div class="clue"><b>Read aloud</b><span>'+esc(s.step.clue)+'</span></div>'+
     (s.id==='training'&&(s.ready || s.step.id==='trial')?guide(s):'')+
     (s.wrong?'<div class="feedback" role="status"><b>Try again</b><p>'+esc(s.message)+'</p></div>':'')+
     '<form id="decision">'+fields(s)+'<p id="pick-note" role="status"></p><button class="primary" '+(live?'':'disabled')+'>'+ (s.rescue?'Confirm rescue':s.ready?'Confirm final decision':'Confirm choice')+'</button></form>'+
     '<div class="taskfoot"><small>'+s.mistakes+' incorrect</small></div></section>';
 }
 else if(s.step)html='<section class="panel task"><div class="spread"><span class="kicker">'+(s.ready?'Final clearance':'Decision '+(s.index+1)+' of '+s.count)+'</span>'+badge(s.step.caseLabel || s.shipment)+'</div><h1>'+esc(s.step.title)+'</h1><p>'+esc(s.step.situation)+'</p><div class="clue"><b>Read aloud</b><span>'+esc(s.step.clue)+'</span></div>'+
   (s.id==='training'&&(s.ready || s.step.id==='trial')?guide(s):'')+'<details class="evidence" '+(phoneStore.getItem(localKey('evidence'))==='closed'?'':'open')+'><summary>Evidence for this decision <span>'+s.step.evidence.length+'</span></summary>'+evidence(s.step.evidence)+'</details>'+
   '<form id="decision">'+fields(s)+'<button class="primary" '+(live?'':'disabled')+'>'+esc(s.step.submit)+'</button></form>'+
   (s.wrong?'<p class="feedback">'+esc(s.message)+'</p>':'')+'<div class="taskfoot">'+btn('review','Case file','text-button')+'<small>'+s.mistakes+' incorrect</small></div></section>';
 a.innerHTML='<div class="phone">'+top+(s.mode==='paused'?'<div class="pause-note">Clock paused by presenter. Your work is saved.</div>':'')+html+errorBox()+'</div>';
}
function readDraft(){
  if(!state?.step || !$('#decision'))return;
  for(const f of state.step.fields){
    const nodes=Array.from(document.querySelectorAll('#decision input[data-field="'+f.id+'"]'));
    if(f.type==='number') draft[f.id]=nodes[0].value;
    else if(f.type==='multi')draft[f.id]=nodes.filter(n=>n.checked).map(n=>n.value);
    else draft[f.id]=nodes.find(n=>n.checked)?.value;
  }
  phoneStore.setItem(localKey('draft'),JSON.stringify(draft));
}
document.addEventListener('input',e=>{if(e.target.closest('#decision'))readDraft();});
document.addEventListener('toggle',e=>{if(e.target.matches('.evidence'))phoneStore.setItem(localKey('evidence'),e.target.open?'open':'closed');},true);
function begin(){if(busy)return false;busy=true;epoch++;message='';return true;}
function finish(){busy=false;}
async function hostAct(action,extra={}){
 if(!begin())return;
 try{const v=await api('/api/host',{action,code:state?.code,...extra},presenter);$('#modal').close();accept(v,true);}
 catch(e){if($('#modal').open)$('#dialog-error').textContent=e.message;else err(e);}finally{finish();}
}
async function join(id,pin=''){
 if(!begin())return;
 try{
  let key=phoneStore.getItem('controller:'+code);
   if(!key){key=randomId();phoneStore.setItem('controller:'+code,key);}
   // A join can commit just before the connection drops or the page reloads.
   // Keep its department alongside the existing controller key until verified.
   phoneStore.setItem('joining:'+code,id);
  const v=await api('/api/join',{code,id,pin},key);
   team=id;credential=key;accept(v,true);
 }catch(e){
   if(!e.status || e.status>=500){
     team=id;credential=phoneStore.getItem('controller:'+code);
     $('#modal').close();renderJoin();
     $('#connection').textContent='Checking whether your phone joined…';
   }else{
     phoneStore.removeItem('joining:'+code);
     if($('#modal').open)$('#dialog-error').textContent=e.message;else err(e);
   }
 }finally{finish();}
}
async function lookup(value){
 if(!begin())return;
 try{const v=await api('/api/board?code='+encodeURIComponent(value));code=v.code;history.replaceState(null,'','/?room='+code);desk=v;
  team=savedSeat(code);credential=phoneStore.getItem('controller:'+code)||'';renderJoin();
 }catch(e){err(e);}finally{finish();if(team)poll();}
}
document.addEventListener('submit',async e=>{
 const f=e.target;if(f.method==='dialog')return;e.preventDefault();const data=Object.fromEntries(new FormData(f));
 if(f.id==='lookup')return lookup(data.room.trim().toUpperCase());
 if(f.id==='replacement')return join(f.dataset.id,data.pin.trim());
 if(f.id==='create'||f.id==='settings')return hostAct(f.id==='create'?'create':state.mode==='lobby'?'settings':'url',{seconds:Math.round(Number(data.mins)*60),load:data.load,url:data.url.trim()});
 if(f.id==='confirmreset')return hostAct('reset',{confirm:data.code.trim().toUpperCase()});
 if(f.id==='decision'){
   if(!begin())return;
   const button=f.querySelector('button.primary'),label=button.textContent;
   try{
     readDraft();
     if(state.load==='classroom' && !draft.action?.length){
       $('#pick-note').textContent='Tap a choice above, then confirm it.';f.querySelector('input')?.focus();return;
     }
     button.disabled=true;button.textContent='Sending…';
     const v=await api('/api/team',{id:team,code,rev:state.rev,step:state.step.id,draft,attempt:randomId()},credential);
     accept(v,true);scrollTo(0,0);
   }
   catch(x){
     err(x.status ? x : new Error('Couldn’t confirm this turn. Reconnect, then tap Confirm again if this question is still open. Your choice is saved.'));
     button.disabled=false;button.textContent=x.status?label:'Retry Confirm';
   }finally{finish();}
 }
});
document.addEventListener('click',async e=>{
 const el=e.target.closest('button[data-action],button[data-adjust]');if(!el)return;
 if(el.dataset.adjust){const input=$('input[type="number"][data-field="'+el.dataset.field+'"]');input.value=Math.min(Number(input.max),Math.max(Number(input.min),(Number(input.value)||0)+Number(el.dataset.adjust)));readDraft();return;}
 const act=el.dataset.action;
 if(['pause','resume','start'].includes(act))return hostAct(act);
 if(act==='configure')openModal('<h2>Room setup</h2><form id="settings">'+(state.mode==='lobby'?config(state):'<label>Student address<input type="url" name="url" value="'+esc(state.url)+'"></label>')+'<button class="primary">Save setup</button></form><p id="dialog-error" role="alert"></p>');
 if(act==='reset')openModal('<h2>Reset this room?</h2><p>This ends the current round, clears scores and issues a new room code. All four phones will join again.</p><form id="confirmreset"><label>Type '+code+' to confirm<input name="code" required autocomplete="off"></label><button class="primary">Reset and create new room</button></form><p id="dialog-error" role="alert"></p>');
 if(act==='replace')openModal('<h2>Replace '+esc(state.teams.find(t=>t.id===el.dataset.id).name)+' phone?</h2><p>The previous phone will lose control. Give the new phone this room code and the replacement code that appears on your console. Progress and score carry over.</p>'+btn('confirmreplace','Issue replacement code','primary','data-id="'+el.dataset.id+'"')+'<p id="dialog-error" role="alert"></p>');
 if(act==='confirmreplace')return hostAct('replace',{id:el.dataset.id});
 if(act==='otherroom'){epoch++;desk=null;code='';message='';$('#connection').textContent='';history.replaceState(null,'','/');renderJoin();}
 if(act==='join'){
  if(desk.teams.find(t=>t.id===el.dataset.id).replacing)openModal('<h2>Replacement phone</h2><form id="replacement" data-id="'+el.dataset.id+'"><label>Presenter’s replacement code<input name="pin" autocomplete="off" required></label><button class="primary">Take control</button></form><p id="dialog-error" role="alert"></p>');
  else return join(el.dataset.id);
 }
 if(act==='join-details')openModal('<h2>Join the dispatch room</h2><img class="large-qr" src="/api/qr?code='+code+'" alt="Scan to join the room"><p class="roomcode">'+code+'</p><p class="join-url">'+esc(state.url)+'</p>');
 if(act==='practice')openModal('<div class="kicker">Unscored · 30-second practice</div><h2>Find the sample crate</h2><div class="record"><h4>Shelf tag P-01</h4><p>The sample crate is on shelf B.</p></div><fieldset><legend>Tap its location</legend><label class="option"><input type="radio" name="sample" value="A"><span>Shelf A</span></label><label class="option"><input type="radio" name="sample" value="B"><span>Shelf B</span></label></fieldset>'+btn('trypractice','Confirm practice choice')+'<p id="practice-msg" role="status"></p>');
 if(act==='trypractice')$('#practice-msg').textContent=$('input[name="sample"]:checked')?.value==='B'?'Sample crate located. Your team is ready.':'Look at shelf tag P-01 and try again. This practice is unscored.';
 if(act==='passed'||act==='operator'){phoneStore.setItem((act==='passed'?localKey('passed'):localKey('operator','final')),'1');renderTeam();scrollTo(0,0);}
 if(act==='review')openModal('<h2>Department case file</h2>'+((state.journal.length?'<h3>Decision log</h3>':'')+state.journal.map(j=>'<article class="record"><b>'+esc(j.title)+'</b><p>'+esc(j.success)+'</p></article>').join(''))+'<h3>Evidence archive</h3>'+evidence(state.records));
});
render();if(!team&&!host&&!screen&&code)lookup(code);else poll();setInterval(poll,950);setInterval(updateClock,200);document.addEventListener('visibilitychange',()=>{if(!document.hidden)poll();});
