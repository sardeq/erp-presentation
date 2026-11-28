import {writeFileSync} from 'node:fs';
import {classroom,departments,shipment,rescues} from '../scenario.mjs';
const esc=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
function card(s,label){
  return `<article><h2>${label} · ${esc(s.title)}</h2><p class="clue">${esc(s.clue)}</p><b>${esc(s.fields[0].label)}</b>
<ul>${s.fields[0].options.map(o=>'<li>□ '+esc(o.label)+'</li>').join('')}</ul></article>`;
}
const pages=Object.entries(classroom).flatMap(([id,steps])=>[0,4].map(start=>`<section><header>Save the Company · ${esc(shipment.id)} · Sheet ${start?2:1} of 2</header>
<h1>${esc(departments[id].name)}</h1><p>Read each clue together. Circle one answer unless asked to select two. Check with your presenter.</p>
${steps.slice(start,start+4).map((s,i)=>card(s,'Mission '+(start+i+1))).join('')}
${start?card(rescues[id],'Optional rescue'):'<footer>Keep your answers and continue on sheet 2.</footer>'}</section>`)).join('');
writeFileSync(new URL('../CLASSROOM-CARDS.html',import.meta.url),`<!doctype html><html lang="en"><meta charset="utf-8"><title>Save the Company · department mission sheets</title>
<style>@page{size:A4;margin:12mm}*{box-sizing:border-box}body{font:10pt/1.18 Arial,sans-serif;color:#182735;background:#eee;margin:0}section{background:white;max-width:185mm;margin:8px auto;padding:8mm;break-after:page}section:last-of-type{break-after:auto}header,footer{font-size:9pt}h1{margin:.15em 0;font-size:24pt}h2{font-size:13pt;margin:.5em 0 .2em}p{margin:.3em 0}.clue{white-space:pre-line}article{border-top:1px solid #8193a0;break-inside:avoid}ul{list-style:none;margin:.2em 0 .6em;padding:0}li{margin:2px 0}footer{margin-top:9pt}@media print{body{background:white}section{max-width:none;margin:0;padding:0}}</style><body>${pages}</body></html>`);
