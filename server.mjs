import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash, timingSafeEqual, randomBytes } from 'node:crypto';
import { ids, newRoom, token, refuse, expire, clockAction, board, teamView, submit } from './game.mjs';
import { joinQrSvg } from './vendor/join-qr.mjs';

const root = path.dirname(fileURLToPath(import.meta.url));
const dir = process.env.GAME_DATA || path.join(root, 'local-session');
const store = path.join(dir,'state.json');
fs.mkdirSync(dir,{recursive:true});
let db = fs.existsSync(store) ? JSON.parse(fs.readFileSync(store,'utf8')) : {host:token(),room:null};
// Hosting: HOST_KEY pins the presenter secret so the link survives restarts on hosts without a persistent disk.
if (process.env.HOST_KEY) {
  if (process.env.HOST_KEY.length < 16) { console.error('HOST_KEY must be at least 16 characters.'); process.exit(1); }
  db.host = process.env.HOST_KEY;
}
// Hosting: PUBLIC_URL (or Render's RENDER_EXTERNAL_URL) is the address phones scan. Blank means "derive from the presenter's browser".
const configuredOrigin = (() => {
  const raw = process.env.PUBLIC_URL || process.env.RENDER_EXTERNAL_URL || '';
  if (!raw) return '';
  try { return new URL(raw).origin; } catch { console.error('PUBLIC_URL is not a valid URL.'); process.exit(1); }
})();
function save() {
  fs.writeFileSync(store+'.next',JSON.stringify(db), {mode:0o600,flush:true});
  fs.renameSync(store+'.next',store);
}
save();
const digest = s => createHash('sha256').update(s).digest('hex');
const same = (a,b) => typeof a === 'string' && typeof b === 'string' && timingSafeEqual(Buffer.from(digest(a)),Buffer.from(digest(b)));
const fresh = now => { if (expire(db.room,now)) save(); };
const presence = new Map();
function hostView(now) {
  if (!db.room) return {mode:'empty'};
  const v = board(db.room,now);
  for (const t of v.teams) {
    t.pin = db.room.teams[t.id].replacement;
    t.online = t.joined && now-(presence.get(t.id) || 0) < 12000;
    t.mistakes = db.room.teams[t.id].mistakes;
  }
  return v;
}
function settings(r,b,seen) {
  const seconds = Number(b.seconds);
  if (!Number.isInteger(seconds) || seconds < 30 || seconds > 3600) refuse('Use a duration from 30 seconds to 60 minutes.',400);
  if (!['classroom','full','compact'].includes(b.load)) refuse('Choose a puzzle load.',400);
  const origin = publicOrigin(b.url) || seen;
  Object.assign(r,{seconds,load:b.load,url:origin,left:seconds*1000});
}
function publicOrigin(input) {
  if (!input) return '';
  try {
    const u = new URL(input.trim());
    if (['https:','http:'].includes(u.protocol) && !u.username && !u.password) return u.origin;
  } catch {}
  refuse('Enter the full public address, for example https://your-game.onrender.com',400);
}
const loopback = h => /^(localhost|127\.\d+\.\d+\.\d+|\[::1\])(:\d+)?$/i.test(h);
// The address the presenter is using, as seen through the host's proxy. Ignored on loopback (laptop rehearsal).
function requestOrigin(req) {
  if (configuredOrigin) return configuredOrigin;
  const h = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  if (!h || loopback(h) || !/^[a-z0-9.-]+(:\d+)?$/i.test(h)) return '';
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https' ? 'https' : 'http';
  return proto + '://' + h;
}
function room(code) {
  if (!db.room || db.room.code !== String(code || '').toUpperCase()) refuse('Room code not found. Check the projector for the current code.',404);
  return db.room;
}
function rollbackSafe(f) {
  const snapshot = JSON.stringify(db);
  try { const v=f(); save(); return v; } catch(e) { db=JSON.parse(snapshot); throw e; }
}
const types = {'.css':'text/css','.js':'text/javascript','.png':'image/png','.html':'text/html','.svg':'image/svg+xml'};
const files = new Set(['app.js','app.css','dock.png','departed.png','favicon.svg']);
const server = http.createServer(async (req,res) => {
  const send = (status,payload,type='application/json') => {
    res.writeHead(status,{'Content-Type':type+(type.startsWith('text') || type === 'application/json' ? '; charset=utf-8' : ''),
      'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
      'Content-Security-Policy':"default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"});
    res.end(type === 'application/json' ? JSON.stringify(payload) : payload);
  };
  try {
    const u=new URL(req.url,'http://room.local'), route=u.pathname, q=u.searchParams;
    let b={};
    if (req.method === 'POST') {
      if (req.headers['content-type']?.split(';')[0] !== 'application/json') refuse('Expected a JSON request.',415);
      let data=''; for await (const piece of req) { data+=piece; if(Buffer.byteLength(data)>16384) refuse('Request too large.',413); }
      try { b=JSON.parse(data); if (!b || typeof b!=='object') throw new Error(); } catch { refuse('Invalid request.',400); }
    } else if(req.method !== 'GET') refuse('Method unavailable.',405);
    // The complete request is now available. This timestamp decides deadline eligibility.
    const now=Date.now(); fresh(now);
    const auth=req.headers.authorization?.replace(/^Bearer /,'') || '';
    const get=req.method === 'GET';
    if (route==='/api/host') {
      if (!same(auth,db.host)) refuse('Open the private presenter link printed by the server.',403);
      if (!get) rollbackSafe(()=>{
        const r=db.room;
        const seen=requestOrigin(req);
        if(b.action==='create' && !r) { db.room=newRoom(); settings(db.room,b,seen); return; }
        if(!r || b.code!==r.code) refuse('Refresh the presenter view to use the current room.');
        if(b.action==='settings' && r.mode==='lobby') settings(r,b,seen);
        else if(b.action==='url') r.url=publicOrigin(b.url) || seen;
        else if(b.action==='reset') {
          if(b.confirm!==r.code)refuse('The confirmation does not match. Type the current room code to reset.',400);
          db.room=newRoom(r.seconds,r.load,r.url); presence.clear();
        }
        else if(b.action==='replace' && ids.includes(b.id) && !r.result) {
          const team=r.teams[b.id];
          if(!team.controller && !team.replacement) refuse('This department has no controller to replace.');
          team.controller=null; team.replacement=randomBytes(3).toString('hex').toUpperCase(); presence.delete(b.id);
        } else clockAction(r,b.action,now);
      });
      return send(200,hostView(now));
    }
    if(get && (route==='/api/board' || route==='/api/qr')) {
      const r=room(q.get('code'));
      if(route.endsWith('/qr')) {
        if(!r.url) refuse('Set the public address on the presenter laptop.',404);
        return send(200,joinQrSvg(r.url+'/?room='+r.code),'image/svg+xml');
      }
      return send(200,board(r,now));
    }
    if(route==='/api/team' || route==='/api/join' && !get) {
      const r=room(get?q.get('code'):b.code), id=get?q.get('id'):b.id;
      if(!ids.includes(id)) refuse('Select a department.',400);
      const t=r.teams[id];
      if(!/^[a-zA-Z0-9-]{24,100}$/.test(auth)) refuse('Join on the team phone.',403);
      const credential=digest(auth);
      if(route==='/api/join' && !same(t.controller,credential)) rollbackSafe(()=>{
        if(r.result) refuse('This round has ended.');
        if(ids.some(other=>other!==id && same(r.teams[other].controller,credential))) refuse('This phone already controls a different department.');
        if(t.controller) refuse('This table already has a phone. Ask the presenter for a replacement code.');
        if(t.replacement && !same(t.replacement,String(b.pin||'').toUpperCase())) refuse('Enter the replacement code from the presenter.',403);
        t.controller=credential; t.replacement=null;
      });
      if(!same(t.controller,credential)) refuse('This phone no longer controls the table. Ask the presenter to reconnect.',403);
      if(!get && route==='/api/team') rollbackSafe(()=>submit(r,id,b,now));
      presence.set(id,now);
      return send(200,teamView(r,id,now));
    }
    if(get && route==='/healthz') return send(200,{ok:true});
    const name=route.slice(1);
    if(get && (['/','/host','/projector'].includes(route) || files.has(name))) {
      const file=path.join(root,'public',files.has(name)?name:'index.html');
      if(fs.existsSync(file)) return send(200,fs.readFileSync(file),types[path.extname(file)]);
    }
    refuse('Page not found.',404);
  } catch(e) {
    if(!e.status) console.error(e.message);
    send(e.status || 500,{error:e.status?e.message:'The server could not save or read the room. Check the presenter laptop.'});
  }
});
const port=Number(process.env.PORT || 4173);
const bind=process.env.HOST || '127.0.0.1';
server.on('error',error=>{
  console.error(error.code==='EADDRINUSE' ? 'This port is in use. Stop the previous game or choose another PORT.' : error.message);
  process.exitCode=1;
});
server.listen(port,bind,()=>{
  const local='http://127.0.0.1:'+server.address().port;
  console.log('Save the Company is running. Keep this window open.');
  const key=process.env.HOST_KEY ? '<HOST_KEY>' : db.host;
  console.log('Private presenter link: '+local+'/host#'+key);
  console.log('Team entry: '+local+'/');
  if(configuredOrigin) console.log('Public presenter link: '+configuredOrigin+'/host#'+key);
});
setInterval(()=>{try { fresh(Date.now()); } catch(e) {console.error(e.message);} },250).unref();
