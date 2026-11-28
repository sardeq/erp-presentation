import { randomBytes } from 'node:crypto';
import { departments, shipment, classroom, rescues } from './scenario.mjs';

export const ids = Object.keys(departments);
export const token = () => randomBytes(24).toString('base64url');
export const stepsFor = (room, id) => room.load==='classroom' ? classroom[id] : departments[id].steps.filter(s => room.load !== 'compact' || !s.optional);
export const refuse = (message, status = 409) => { throw Object.assign(new Error(message), { status }); };

export function newRoom(seconds = 1200, load = 'classroom', url = '') {
  return {
    code: randomBytes(4).toString('hex').slice(0, 6).toUpperCase(), seconds, load, url,
    mode: 'lobby', end: null, left: seconds * 1000, result: null, lostMs:0, restoredMs:0, events:[],
    teams: Object.fromEntries(ids.map(id => [id, {
      controller: null, replacement: null, step: 0, rev: 0, mistakes: 0,
      clearedAt: null, journal: [], draft: {}, message: '', wrong: false, receipts: []
    }]))
  };
}

export const remaining = (r, now) => r.mode === 'running' ? Math.max(0, r.end - now) : r.left;
export const gate = (r, now) => r.mode !== 'lobby' && (remaining(r, now) <= r.seconds * 200 ||
  r.load==='classroom' && ids.some(id=>r.teams[id].step>=classroom[id].length-1));
export const cleared = team => team.clearedAt !== null;

function announce(r,now,text){
  r.events ??= [];
  r.events.push({id:r.events.length+1,at:now,text});
}
const clearText=(r,id)=>r.load==='classroom'?classroom[id].at(-1).success:departments[id].clear;
function optionalRescue(r,id){
  return r.load==='classroom' && cleared(r.teams[id]) && !r.teams[id].rescueDone ? rescues[id] : null;
}

function settle(r, now, won) {
  const left = remaining(r, now);
  const rows = ids.map(id => {
    const t = r.teams[id];
    const s = stepsFor(r, id)[t.step];
    let detail=cleared(t) ? clearText(r,id) : s.blocker;
    if(!cleared(t) && !t.controller && !t.replacement && !t.step) detail='No team phone joined.';
    else if(r.load!=='classroom' && id==='it' && !cleared(t) && !t.journal.some(j=>j.id==='access') && !/permission.*(missing|not been applied)/i.test(detail))
      detail+=' The approved dispatch print permission has not been applied.';
    return { id, name: departments[id].name, mistakes: t.mistakes,
      clear: cleared(t), elapsed: t.clearedAt, detail,
      debrief: departments[id].debrief };
  });
  r.result = { won, at: now, ranked: rows.filter(x => x.clear).sort((a,b) => a.mistakes - b.mistakes || a.elapsed - b.elapsed),
    blocked: rows.filter(x => !x.clear) };
  r.mode = 'ended';
  r.left = left;
  r.end = null;
}

export function expire(r, now) {
  if (r?.mode === 'running' && now >= r.end) { settle(r, r.end, false); return true; }
  return false;
}

export function clockAction(r, action, now) {
  if (action === 'start' && r.mode === 'lobby') {
    if (!ids.every(id => r.teams[id].controller)) refuse('All four tables need a phone before starting.');
    r.left = r.seconds * 1000;
  } else if (action === 'pause' && r.mode === 'running') {
    r.left = remaining(r, now); r.end = null; r.mode = 'paused'; return;
  } else if (!(action === 'resume' && r.mode === 'paused')) refuse('The clock has already changed. Check its current state.');
  r.mode = 'running'; r.end = now + r.left;
}

function matches(value, answer) {
  if (Array.isArray(answer)) return Array.isArray(value) && value.length === answer.length &&
    new Set(value).size === value.length && answer.every(x => value.includes(x));
  if (typeof answer === 'number') return (typeof value === 'number' || typeof value === 'string' && value.trim() !== '') && Number(value) === answer;
  return value === answer;
}

export function submit(r, id, request, now) {
  expire(r, now);
  const t = r.teams[id];
  if (t.receipts.includes(request.attempt)) return;
  if (r.mode !== 'running') refuse(r.mode === 'paused' ? 'The host paused the clock. Keep your draft.' : 'This round is closed.');
  const list = stepsFor(r, id), rescue=optionalRescue(r,id), s = rescue || list[t.step];
  if (!s || request.rev !== t.rev || request.step !== s.id) refuse('Your work has been updated. Review the latest decision.');
  if (t.step === list.length-1 && !gate(r, now)) refuse('The gate has not opened yet.');
  if (typeof request.attempt !== 'string' || !/^[a-zA-Z0-9-]{8,80}$/.test(request.attempt)) refuse('Invalid submission receipt.', 400);
  const draft = request.draft;
  if (!draft || typeof draft !== 'object' || Array.isArray(draft)) refuse('Choose an action first.', 400);
  for (const f of s.fields) {
    const v = draft[f.id];
    if (f.type === 'number') {
      if (!['number','string'].includes(typeof v) || String(v).trim() === '' || !Number.isInteger(Number(v)) || Number(v) < (f.min ?? 0) || Number(v) > (f.max ?? 999)) refuse('Enter a quantity within the displayed range.', 400);
    } else {
      const values = f.type === 'multi' ? v : [v];
      if (!Array.isArray(values) || !values.length || values.some(x => !f.options.some(o => o.id === x)) || new Set(values).size !== values.length) refuse('Make a selection for each decision.', 400);
    }
  }
  const clean = Object.fromEntries(s.fields.map(f => [f.id, f.type === 'number' ? Number(draft[f.id]) : draft[f.id]]));
  const bad = s.fields.find(f => !matches(clean[f.id], s.answers[f.id]));
  t.rev++; t.receipts.push(request.attempt);
  if (t.receipts.length > 32) t.receipts.shift();
  if(rescue){
    t.wrong=!!bad; t.draft=bad?clean:{};
    if(bad){t.message=s.feedback.action.default+' You can retry for free.';return;}
    const credit=Math.min(30000,(r.lostMs||0)-(r.restoredMs||0));
    r.restoredMs=(r.restoredMs||0)+credit; r.end+=credit;
    t.rescueDone=true;
    t.message=credit?'Rescue solved. The class got 30 seconds back.':'Rescue solved. No lost time to restore.';
    announce(r,now,departments[id].name+' · '+t.message);
    return;
  }
  if (bad) {
    const why = s.feedback[bad.id], value = clean[bad.id];
    const badChoice = Array.isArray(value) ? value.find(x => !s.answers[bad.id].includes(x)) : value;
    const retry=t.wrong;
    t.mistakes++; t.draft = clean; t.wrong = true; t.message = why[badChoice] || why.default;
    if(r.load==='classroom'){
      if(retry){
        const labels=bad.options.filter(o=>[s.answers[bad.id]].flat().includes(o.id)).map(o=>o.label);
        t.message+=' Look for: '+labels.join(' and ')+'. No extra time lost.';
      }else{
        r.lostMs=(r.lostMs||0)+30000;
        r.end=Math.max(now,r.end-30000);
        announce(r,now,departments[id].name+' needs another try on “'+s.title+'”. Company clock −0:30.');
        expire(r,now);
      }
    }
    return;
  }
  t.journal.push({ id: s.id, title: s.title, success: s.success,
    lines: s.fields.flatMap(f => [].concat(clean[f.id]).map(x => f.options?.find(o => o.id === x)?.label ?? String(x))) });
  t.draft = {}; t.wrong = false; t.message = s.success; t.step++;
  if (t.step === list.length) {
    t.clearedAt = r.seconds * 1000 - remaining(r, now) - (r.lostMs||0) + (r.restoredMs||0);
    if(r.load==='classroom'){
      const count=ids.filter(key=>cleared(r.teams[key])).length;
      announce(r,now,departments[id].name+' cleared! '+s.success+' '+count+' of 4 departments finished.');
    }
    if (ids.every(key => cleared(r.teams[key]))) settle(r, now, true);
  }
}

export function header(r, now) {
  return { code:r.code, seconds:r.seconds, remaining:remaining(r, now), mode:r.mode, gate:gate(r, now),
    url:r.url, result:r.result, load:r.load, events:(r.events||[]).slice(-40), lostMs:r.lostMs||0,restoredMs:r.restoredMs||0,shipment:shipment.id, customer:shipment.customer };
}

export function board(r, now) {
  return { ...header(r, now), teams: ids.map(id => {
    const d = departments[id], t = r.teams[id], list = stepsFor(r,id);
    const ready = t.step === list.length - 1;
    return { id, name:d.name, joined:!!t.controller, replacing:!!t.replacement,
      status: cleared(t) ? clearText(r,id) : r.mode === 'lobby' ? (t.controller ? 'Phone connected' : 'Waiting for phone') :
        r.load==='classroom' ? 'Still needed · '+list[t.step].title : ready ? d.ready : list[t.step].status, clear:cleared(t), ready, step:t.step, count:list.length };
  }) };
}

export function teamView(r, id, now) {
  const t=r.teams[id], d=departments[id], list=stepsFor(r,id), last=t.step === list.length-1;
  const available = r.mode !== 'lobby' && !r.result;
  const rescue=available && optionalRescue(r,id);
  const step = available && (!last || gate(r,now)) ? rescue || list[t.step] : null;
  const history = available ? list.slice(0, t.step+(step ? 1 : 0)).flatMap(s=>s.evidence) : [];
  const records = [...new Map(history.map(card=>[card.title+'|'+card.text,card])).values()];
  return { ...header(r,now), id, name:d.name, mission:d.mission, rev:t.rev, index:t.step, count:list.length,
    mistakes:t.mistakes, ready:last, clear:cleared(t),rescue:!!rescue,rescueDone:!!t.rescueDone, clearText:cleared(t) ? clearText(r,id) : '',
    step:step ? Object.fromEntries(['id','title','situation','clue','submit','status','evidence','fields','caseLabel'].map(k=>[k,step[k]])) : null,
    records, journal:t.journal, message:t.message, wrong:t.wrong, draft:t.draft };
}
