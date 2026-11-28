import { writeFileSync } from 'node:fs';
import { departments, classroom, rescues, shipment } from '../scenario.mjs';
const out=[
  '# Save the Company | Private presenter answer key','',
  'For the presenter and Dr. Salem Alemaishat. Keep this file on the laptop. The server publishes only the public interface and each authenticated table’s current case material.','',
  '## Shipment record','',
  `The fictional live shipment is **${shipment.id}** for **${shipment.customer}**. One valid order authorizes **${shipment.quantity} instrument kits**. Training uses a separate simulation, **${shipment.practiceId}**. Its hold has no effect on the live load.`,'',
  'Full mode has six decisions per department. Core mode omits the two decisions marked *Full only* at each desk. The last decision opens during the final fifth of the gameplay clock. Multi-select answers may be chosen in any order.',''
];
out.push('## Classroom edition · quick checks','','Read left to right. Each entry is one mission. Mission eight opens immediately after mission seven.','');
for(const [id,steps] of Object.entries(classroom)){
  out.push('### '+departments[id].name,'');
  for(const [i,s] of [...steps,rescues[id]].entries()){
    const names=[s.answers.action].flat().map(x=>s.fields[0].options.find(o=>o.id===x).label);
    out.push((i===8?'Optional rescue':String(i+1))+'. '+s.title+' — **'+names.join(' + ')+'**. '+s.feedback.action.default);
  }
  out.push('');
}
out.push('## Original timed investigation modes','','The detailed records below apply to Full and Core.','');
for(const d of Object.values(departments)){
  out.push('## '+d.name,'',d.clear,'');
  for(const [index,s] of d.steps.entries()){
    out.push('### '+(index+1)+'. '+s.title+(s.optional?' · Full only':''),'');
    for(const f of s.fields){
      const v=s.answers[f.id], correct=[v].flat();
      const label=x=>f.options?.find(o=>o.id===x)?.label ?? x;
      out.push('- **'+f.label+'** — '+correct.map(label).join(' + '));
    }
    out.push('','**Evidence on this phone**','',...s.evidence.map(e=>'- '+e.title+' — '+e.text),'','**Why alternatives are returned**','');
    for(const f of s.fields){
      if(f.type==='number')out.push('- '+f.label+' — '+s.feedback[f.id].default);
      else for(const o of f.options.filter(o=>![s.answers[f.id]].flat().includes(o.id)))
        out.push('- '+o.label+' — '+(s.feedback[f.id][o.id] || s.feedback[f.id].default));
      if(f.type==='multi')out.push('- Incomplete selection — '+s.feedback[f.id].default);
    }
    out.push('','**Recorded consequence.** '+s.success,'');
  }
  out.push('**Ask the table.** '+d.debrief,'');
}
out.push('## Teaching notes','',
  'Chapter 7, “Operations and Postimplementation,” printed pp. 190–206. Use pp. 195–197 for realistic practice and validation, pp. 197–201 for stabilization and production support, and pp. 201–203 for specialist roll-off and retained operational knowledge. The shipment records, role approval, shelf labels and time windows are fictional classroom mechanics.','',
  'Sales traces and corrects a replayed import. Warehouse reconciles a physical count to approved usable stock. IT prioritizes a business blocker, changes only approved access and tests the clerk’s transaction. Training leaves retrievable instructions and checks independent performance on an exception.','',
  'Edit scenario.mjs to change cases. Regenerate this document with `node tools/answer-key.mjs` and run the tests after changes.');
writeFileSync(new URL('../PRIVATE-ANSWER-KEY.md',import.meta.url),out.join('\n')+'\n');
