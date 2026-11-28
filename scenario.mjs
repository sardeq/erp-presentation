// Private content. Only send public fields of the current decision to its controller.
export const shipment = { id: 'ST-2047', customer: 'Petra Learning Supply', quantity: 45, practiceId: 'PRA-118' };
const { id: live, customer, quantity, practiceId: practice } = shipment;
const record = (title, text) => ({ title, text });
const pick = (id, label, rows, answer, reasons, type = 'choice') => ({
  field: { id, label, type, options: rows.map(([id, label, note]) => ({ id, label, ...(note ? { note } : {}) })) },
  answer, reasons
});
const count = (id, label, max, answer, reasons) => ({
  field: { id, label, type: 'number', min: 0, max }, answer, reasons
});
function decision(id, title, situation, clue, submit, status, blocker, evidence, entries, success, optional = false) {
  return {
    id, title, situation, clue, submit, status, blocker, evidence,
    fields: entries.map(x => x.field),
    answers: Object.fromEntries(entries.map(x => [x.field.id, x.answer])),
    feedback: Object.fromEntries(entries.map(x => [x.field.id, x.reasons])),
    success, optional
  };
}

const orderSlip = record('07:42 · Customer purchase order P-661', `${customer} ordered 48 instrument kits on line 1 for ${live}. The signed order authorizes one delivery.`);
const orderTrail = record('08:02 · Import receipts', 'SO-310 came from import M-90, row 16, for P-661 line 1. SO-341 came from replaying M-90, row 16 after a receipt timeout. Both point to the same signed document.');
const amendment = record('08:07 · Customer amendment A-2', `The purchasing officer signed a change to P-661 line 1: reduce the order from 48 to ${quantity} kits. Sales verified it by calling the number on the customer account.`);
const dispatch = record('08:10 · Dispatch requirement', `${customer} confirmed one delivery of ${quantity} instrument kits on ${live}. Load only inspected, approved stock.`);
const receiving = record('08:05 · Replacement delivery R-19', 'Six individually tagged replacements arrived after the opening count. These six are separate from the original 50. Dock receipt alone does not clear a unit for use.');
const inspection = record('08:12 · Signed inspection Q-19', 'The inspector released R-02 and R-05 to shelf B. R-01, R-03, R-04 and R-06 are still in the inspection cage.');
const reserve = record('08:14 · Reserve release V-8', `Reserve rack C holds one inspected, approved kit outside the opening count and R-19. The stock lead authorized its use on ${live}. Rack D is committed to another order.`);
const opening = record('07:50 · Opening count A-4', 'Bay A held 50 kits before replacements arrived. A signed damage report moved eight of those 50 to the red cage. All the others passed inspection.');
const clerk = record('08:15 · Clerk report L-22', `Mira can sign in and open ${live}. When she selects Print dispatch label the ERP says “Dispatch print permission required.” No print job enters the printer queue.`);
const diagnostic = record('08:16 · Local printer test', 'Dock printer LP-2 printed a clear test page from its control panel. The test bypasses the ERP and does not use Mira’s role.');
const role = record('08:16 · Mira’s role card', 'Role = Shipping Clerk. Sign in: enabled. View shipment: enabled. Print dispatch label: missing. A role lists which actions an ERP user may perform.');
const access = record('08:18 · Signed access request AR-17', 'The access owner approved Print dispatch label for Mira’s Shipping Clerk assignment. Every other permission stays as recorded. Support may apply this specific change.');
const specialists = [
  record('Shift desk · Specialist’s check', 'Match the shipment ID and required quantity to the pick list. A kit counts only if its tag has a signed inspection release. An open inspection or an absent release means the kit is still on hold.'),
  record('Shift desk · Release rule', 'Each shipment must leave complete. If even one selected kit lacks approval, put the entire shipment on hold. Only the inspection lead can clear a kit.'),
  record('Shift desk · Exception directory', 'Quality Inspection owns missing or pending stock releases. Send the shipment ID, affected unit tag and its status to that queue. Sales owns customer changes. IT Support owns ERP access incidents.')
];

const sales = {
  name: 'Sales', short: 'Sales', mission: 'Trace two ERP records back to the customer and release one order.',
  ready: 'Order prepared', clear: 'One valid order released for 45 units.',
  debrief: 'Which records would you compare tomorrow to catch another duplicate before it reaches the dock?',
  steps: [
    decision('trace', 'Find the original order', 'Two entries appeared when the old orders were copied into the new ERP.',
      'Read the two import receipts aloud. Which entry came from the original import?', 'Attach original order', 'Tracing order records',
      'The original customer order has not been identified.', [orderSlip, orderTrail], [
        pick('order', 'Attach one ERP entry to the shipment', [
          ['310', 'SO-310', 'Import M-90 · first receipt'], ['341', 'SO-341', 'Import M-90 · replay receipt']
        ], '310', {default: 'SO-341 was created on a replay of the same source row. Check the first receipt.'})
      ], 'SO-310 is now the working order for P-661 line 1.'),
    decision('link', 'Document the replay', 'The order supervisor needs evidence before accepting a replay flag.',
      'Which two facts establish that the second record has no separate customer instruction?', 'File duplicate evidence', 'Checking source records',
      'The evidence linking the duplicate to the original has not been filed.', [orderSlip, orderTrail,
        record('08:08 · Order desk callback', 'The purchasing officer confirms there is no second order or split delivery for P-661.')], [
        pick('proof', 'Mark both pieces of proof', [
          ['p1','Both records show 48 kits'], ['p2','Both receipts refer to the same signed source line'],
          ['p3','The buyer confirms one delivery only'], ['p4','The record numbers are close together']
        ], ['p2','p3'], {p1:'Different orders can have equal quantities. Trace the signed source and the customer instruction.',
          p4:'Nearby record numbers show entry order only. Compare the source line and buyer confirmation.',
          default:'Pair the shared source line with confirmation that the buyer requested only one delivery.'}, 'multi')
      ], 'The replay flag now has an audit trail.', true),
    decision('amend', 'Post the customer change', 'The quantity in the original import still reads 48. Two later messages mention changes.',
      'Who authorized a change, and what quantity should the ERP show?', 'Apply amendment', 'Reconciling the order quantity',
      'The verified customer amendment has not been applied.', [orderSlip, amendment,
        record('08:09 · Unsigned dock note', '“Maybe send 46 to fill a pallet?” No customer approval or revised order is attached.')], [
        pick('source','Use one source for the change', [['s1','Original P-661'],['s2','Amendment A-2'],['s3','Dock note']], 's2',
          {s1:'P-661 is the starting quantity. Check its signed amendment.',s3:'The dock suggestion has no customer approval.',default:'Select the verified change from the customer.'}),
        count('units','New quantity on SO-310', 99, quantity, {48:'48 is the quantity before the signed change.',46:'46 came from an unsigned suggestion.',default:'Match the quantity in the verified amendment.'})
      ], 'SO-310 now carries the customer’s amended quantity.'),
    decision('hold', 'Contain the extra record', 'SO-341 is still open. Left open, it can create a second load.',
      'Retain the replay evidence and prevent any extra dispatch. What should happen to SO-341?', 'Update replay record', 'Containing the duplicate',
      'The duplicate ERP order is still open.', [orderTrail,
        record('Sales desk · Duplicate policy', 'Place replay records on hold and link the original. The hold blocks shipping and preserves the record for review. Never erase the import trail.')], [
        pick('treatment','Set the status of SO-341', [['h1','Delete the record'],['h2','Release it as a second order'],['h3','Hold and link to SO-310']], 'h3',
          {h1:'Deletion removes the record needed to investigate the replay.',h2:'There is one signed source line. A second release would duplicate the order.',default:'Keep the record and block a second release.'})
      ], 'SO-341 is on hold and linked to SO-310.'),
    decision('release', 'Issue the release slip', 'The truck is at the gate. The dispatch desk needs one signed order line.',
      'Read the record number, quantity and hold status back to the table.', 'Release order', 'Awaiting order release',
      'The amended order is prepared but has not been released.', [amendment, orderTrail,
        record('Sales desk · Posted changes', 'SO-310 is the working order. SO-341 is held as its replay. The release slip must name one order and match the signed customer change.')], [
        pick('release','Choose the order to release', [['r1','SO-341'],['r2','SO-310'],['r3','Both entries']], 'r2',
          {r1:'SO-341 is the held replay. Recheck the original import receipt.',r3:'Releasing both entries creates an unauthorized second dispatch.',default:'Release the original order only.'}),
        count('units','Units authorized for dispatch',99,quantity,{default:'The release quantity must match the signed amendment A-2.'})
      ], 'One valid order released for 45 units.')
  ]
};

const warehouse = {
  name:'Warehouse',short:'Warehouse',mission:'Build one load from approved kits in the opening bay, receiving shelf and reserve.',
  ready:'Load prepared',clear:'45 approved units loaded.',
  debrief:'Which stock records did you reconcile before the ERP total became a load you could trust?',
  steps:[
    decision('opening','Count the usable opening stock','The opening ledger includes kits later found damaged.',
      'Read the count and damage report. How many of the original kits can go to the staging area?', 'Stage opening stock','Reconciling stock',
      'Usable opening stock has not been reconciled.', [dispatch,opening], [
        count('usable','Approved kits from bay A',50,42,{50:'Eight of the 50 are damaged. Leave the red cage out.',8:'Eight is the damaged count. The staging area needs the remaining approved kits.',default:'Start with the 50 original kits and take out the eight damaged ones.'})
      ], 'Bay A staged 42 approved kits. The damaged eight stay in the red cage.'),
    decision('inspect','Pick the released replacements','A separate delivery is on the receiving dock. Six tags are available.',
      'Read the inspector’s released tags. Tap just those boxes to move them onto shelf B.', 'Move selected boxes','Sorting incoming replacements',
      'The two inspected replacements have not been selected.', [receiving,inspection], [
        pick('tags','Replacement boxes on the dock',Array.from({length:6},(_,i)=>[`u${i+1}`,`R-0${i+1}`, '1 kit · receipt R-19']),['u2','u5'],
          {u1:'Inspection rejected this pick: R-01 is still on hold.',u3:'Inspection rejected this pick: R-03 is still on hold.',u4:'Inspection rejected this pick: R-04 is still on hold.',
           u6:'Inspection rejected this pick: R-06 is still on hold.',default:'Compare every selected tag with Q-19. Move both cleared tags and leave pending tags on the dock.'},'multi')
      ], 'Two newly cleared kits moved to shelf B. Approved stock staged so far: 44.'),
    decision('reserve','Find the final kit','Bay A and shelf B together hold 44 approved kits. A reserve card has arrived.',
      'Which one-kit location may be used for this shipment today?', 'Allocate reserve kit','Checking reserve stock',
      'The remaining approved reserve unit has not been allocated.', [dispatch,reserve,
        record('Rack labels · One kit each','Rack C: reserve V-8. Rack D: allocated to a different customer order. Bench E: returned kit awaiting inspection.')], [
        pick('rack','Tap the location to pick from', [['d','Rack D','1 kit · allocated'],['c','Rack C','1 kit · reserve V-8'],['e','Bench E','1 kit · returned']], 'c',
          {d:'Rack D is committed to a different order. Its allocation is still active.',e:'The returned kit has no signed inspection release.',default:'Use the reserve release assigned to this shipment.'})
      ], 'The reserved kit is assigned to ST-2047. Forty-five approved kits are staged.'),
    decision('balance','Post the cage balance','An inventory clerk asks why the local stock ledger contains more kits than can ship.',
      'How many damaged and pending kits stay behind in the two cages?', 'Post hold counts','Reconciling held stock',
      'The counts remaining in the damage and inspection cages have not been posted.', [opening,receiving,inspection],[
        count('damaged','Damaged kits in the red cage',50,8,{default:'Use the signed damage count from the opening bay.'}),
        count('pending','Replacement kits pending inspection',6,4,{default:'Six replacements arrived and exactly two passed inspection.'})
      ], 'The stock ledger accounts separately for eight damaged kits and four awaiting inspection.',true),
    decision('load','Load the truck','All staged lots are sealed. Tap a location to load its whole lot, then sign the quantity.',
      'Which complete lots add up to the signed dispatch requirement without touching either cage?', 'Confirm truck load','Awaiting load confirmation',
      'Approved stock is staged but the truck load has not been confirmed.', [dispatch,opening,inspection,reserve],[
        pick('lots','Tap each location to include its lot', [['a','Bay A','42 kits · staged opening stock'],['x','Red cage','8 kits · damage report'],
          ['b','Shelf B','2 kits · cleared replacements'],['y','Inspection cage','4 kits · pending'],['c','Rack C','1 kit · V-8']],
          ['a','b','c'],{x:'Inspection rejected this load: the red cage contains damaged stock.',y:'Inspection rejected this load: four selected boxes are still on hold.',
            default:'Match all three approved locations to the dispatch requirement. Leave both cages out.'},'multi'),
        count('total','Total approved kits on the load slip',99,quantity,{default:'Reconcile the slip against all selected approved lots and the confirmed dispatch quantity.'})
      ], '45 approved units loaded.')
  ]
};

const queue = record('08:15 · Support queue','L-20: weekly report heading is clipped, figures remain legible; due Friday. L-21: a buyer requests a new search filter for next month. L-22: the shipping clerk cannot print the required label for today’s truck; no approved workaround.');
const priority = record('Support desk · Stabilization priorities','Today’s blocked business transactions come first. Keep a record of lower-impact issues. Send requests for new features to the change backlog.');
const verification = record('Support desk · Closure rule','The affected clerk must sign in with her own assignment, open the live shipment, print the dispatch label and confirm its shipment ID on the physical output. A diagnostic page is a different test.');
const it = {
  name:'IT Support',short:'IT',mission:'Restore the clerk’s label workflow and collect proof it works.',
  ready:'Access restored · test pending',clear:'The clerk successfully printed the shipping label.',
  debrief:'Why did a successful printer self-test leave a production support incident open?',
  steps:[
    decision('triage','Take the blocking incident','Three requests landed on the support desk after go-live.',
      'Read each ticket’s business impact. Which one prevents today’s truck from leaving?', 'Assign incident','Triaging the support queue',
      'The dispatch incident has not been prioritized.',[queue,priority],[pick('ticket','Take ownership of one ticket',[
        ['20','L-20 · Weekly report layout'],['21','L-21 · New search filter'],['22','L-22 · Dispatch label unavailable']
      ],'22',{20:'The heading is clipped, but the report remains usable and is due Friday.',21:'The new filter is an enhancement for next month.',default:'Prioritize the blocked transaction with no approved workaround.'})],
      'L-22 is assigned to your desk. The clerk has a single contact for the dispatch incident.'),
    decision('scope','Trace the failure','The clerk has reported a print failure. Separate the working parts of the workflow from the failed action.',
      'Where does the workflow first stop, and which test rules out a failed print mechanism?', 'Record fault boundary','Tracing the failed action',
      'Support has not traced where the dispatch workflow stops.',[clerk,diagnostic],[pick('stage','First failed action',[
        ['a','Signing in'],['b','Opening the shipment'],['c','Requesting the label inside ERP']
      ],'c',{a:'Mira already signed in with her own account.',b:'Mira opened the correct shipment.',default:'Trace the last successful action in the clerk report.'}),
      pick('test','Working hardware evidence',[['p','LP-2 printed its local test page'],['q','ERP opened the shipment'],['r','A label job reached LP-2']],
      'p',{q:'Opening a shipment does not exercise the printer.',r:'The clerk report says no print job entered the queue.',default:'Use the diagnostic result.'})],
      'The interruption is inside ERP, before a print job reaches LP-2.',true),
    decision('diagnose','Diagnose the incident','The support desk has attached the clerk’s permissions and the printer test.',
      'Read the error and the role card aloud. What explains all the observations?', 'Record diagnosis','Diagnosing the label fault',
      'The cause of the label failure has not been identified.',[clerk,role,diagnostic],[pick('fault','Cause recorded on L-22',[
        ['f1','The label feed is broken'],['f2','The clerk lacks the dispatch print permission'],['f3','The clerk’s password has expired']
      ],'f2',{f1:'LP-2 printed locally and ERP never sent it a job.',f3:'Mira signed in and opened the shipment.',default:'Compare the ERP error with the clerk’s role.'})],
      'L-22 now records a missing dispatch print permission on the clerk assignment.'),
    decision('access','Apply the approved change','The access owner has signed a limited request. Select the assignment and the permitted change.',
      'Who is covered by AR-17, and exactly what may change?', 'Apply access request','Applying approved access',
      'The approved dispatch print permission has not been applied.',[role,access],[pick('who','Change this assignment',[
        ['w1','All warehouse users'],['w2','Mira · Shipping Clerk'],['w3','Support engineer · Administrator']
      ],'w2',{w1:'AR-17 covers one clerk assignment only.',w3:'The support engineer is not the affected clerk.',default:'Check the named assignment on AR-17.'}),
      pick('grant','Enable this permission',[['g1','Manage all printers'],['g2','Change shipment quantities'],['g3','Print dispatch label']],
      'g3',{g1:'The access owner did not approve printer administration.',g2:'Quantity changes are outside this request.',default:'Match the signed request exactly.'})],
      'AR-17 applied. Mira can now request dispatch labels. A clerk-workflow print is still required.'),
    decision('verify','Run the clerk’s print job','The permission is active. Complete the incident by actually running the print from the correct workflow.',
      'Choose the operator, document and output. Read the shipment ID before printing.', 'Run print & verify output','Verifying label printing',
      'The permission was applied, but printing from the clerk’s workflow has not been verified.',[verification,clerk,access],[pick('operator','Run as',[
        ['v1','Support administrator'],['v2','Mira · Shipping Clerk'],['v3','Printer control panel']
      ],'v2',{v1:'Administrator access cannot verify the affected clerk’s assignment.',v3:'A local test bypasses ERP permissions.',default:'Verify using the affected clerk’s workflow.'}),
      pick('document','Send this job to LP-2',[['d1','Diagnostic test page'],['d2','Practice shipment label'],['d3',live+' · Dispatch label']],
      'd3',{d1:'The diagnostic does not verify ERP dispatch printing.',d2:'Only the live shipment label can close this incident.',default:'Use the label for the live shipment.'})],
      'LP-2 returned the physical dispatch label for ST-2047 from Mira’s ERP print job. L-22 is verified and closed.')
  ]
};

const training = {
  name:'Training',short:'Training',mission:'Write a shift guide that another teammate can use without the specialist.',
  ready:'Shift guide prepared',clear:'The next shift independently demonstrated the procedure.',
  debrief:'What did the incoming operator demonstrate that a signed attendance sheet could never show?',
  steps:[
    decision('check','Write the starting check','The implementation specialist leaves after this shift. Build a pocket guide one line at a time.',
      'What must the next operator match before deciding that a shipment is ready?', 'Add check to guide','Writing the handover check',
      'The handover does not yet contain the stock approval check.',[specialists[0]],[pick('line','Choose the first guide line',[
        ['a','Match the shipment and quantity. Check each unit for a signed inspection release.'],['b','Match the total quantity and assume picked stock is ready.'],
        ['c','Check the approval of one sample kit from the shipment.']
      ],'a',{b:'The count alone cannot show whether each kit has passed inspection.',c:'A sample can miss a unit that lacks release.',default:'Include both the shipment match and the unit-level release check.'})],
      'The starting check is in the shift guide.'),
    decision('stop','Write the stop rule','Your guide needs a decision an operator can use when most of a load looks ready.',
      'What happens to the shipment if just one selected kit lacks approval?', 'Add stop rule','Documenting the release rule',
      'The handover does not yet describe when to hold the shipment.',[specialists[0],specialists[1]],[pick('line','Choose the guide’s stop rule',[
        ['a','Send the approved part immediately.'],['b','Release the whole shipment and check exceptions later.'],
        ['c','Hold the whole shipment if any selected unit lacks a signed release.']
      ],'c',{a:'The shipment must leave complete. A partial shipment is outside the procedure.',b:'A pending unit cannot travel on a released shipment.',default:'Use the complete-shipment rule.'})],
      'The shift guide now gives an explicit stop decision.'),
    decision('route','Name the exception owner','A hold needs an owner who can resolve it when the specialist is gone.',
      'Read the exception directory. Who can act, and which details let them find the problem?', 'Add routing instruction','Assigning the exception owner',
      'The handover does not yet identify the inspection exception owner.',[specialists[1],specialists[2]],[pick('line','Choose the escalation line',[
        ['a','Tell Sales only the number of affected kits.'],['b','Send Quality Inspection the shipment ID, unit tag and inspection status.'],
        ['c','Ask IT Support to override the inspection record.']
      ],'b',{a:'Sales handles customer changes and cannot clear inspection holds.',c:'IT owns access faults. The inspection lead owns stock release.',default:'Name the owner and the identifiers in the directory.'})],
      'The guide now includes a named owner and the evidence to send.'),
    decision('file','Leave the guide for the shift','The specialist is signing out. Decide how the procedure will remain available and how to check the handover.',
      'Which record survives the departure and which check shows independent use?', 'Publish shift copy','Preparing the shared shift guide',
      'The handover has not been published to the next-shift desk.',[record('Shift desk · Roll-off agreement','The next shift can read the shared dispatch guide. Private consultant notes leave with the specialist. Require an independent demonstration on an unfamiliar practice case.')],[pick('actions','Select both handover actions',[
        ['f1','Save the guide at the shared dispatch desk'],['f2','Leave the guide in the consultant’s private notes'],['f3','Collect attendance as proof of competence'],['f4','Ask a new operator to demonstrate on a fresh practice case']
      ],['f1','f4'],{f2:'The incoming operator cannot retrieve private notes after the consultant leaves.',f3:'Attendance does not show that the operator can apply the guide.',default:'Cover both continued access and a demonstration.'},'multi')],
      'A shift copy is available and the incoming operator has a demonstration task.',true),
    {...decision('demonstrate','Handle the practice exception','Incoming operator: use your team’s guide independently. This practice shipment is isolated from the live truck.',
      'Read your guide and the practice pick list. Decide what to do and send the owner a usable exception ticket.', 'Submit practice decision','Testing the shift handover',
      'The shift guide is prepared, but the next operator has not demonstrated the procedure.',[
        record('Practice only · '+practice,'Required: 3 kits. K-71 and K-72 have signed releases. K-73 has arrived, but its inspection field reads PENDING. No release signature is attached. Use your shift guide to process this case.')],[
        pick('disposition','Set the status of '+practice,[['p1','Release all three'],['p2','Hold the whole practice shipment'],['p3','Send the two released kits']],
          'p2',{p1:'K-73 lacks a signed release. Reopen your shift guide.',p3:'The procedure requires a complete shipment.',default:'Apply the stop rule from your guide.'}),
        pick('owner','Route the exception to',[['e1','Quality Inspection'],['e2','Sales'],['e3','IT Support']],'e1',
          {e2:'Sales cannot inspect or release K-73.',e3:'No ERP access fault was reported.',default:'Use the owner named in your guide.'}),
        pick('tag','Attach the affected tag',[['71','K-71 · released'],['72','K-72 · released'],['73','K-73 · pending']],
          '73',{default:'Only one tag lacks a signed inspection release.'})
      ], 'PRA-118 held. Quality Inspection received the pending K-73 exception. The live truck is unaffected.'),caseLabel:'Practice · '+practice}
  ]
};
// Full-room investigations add a second business record to reconcile. Core mode
// skips these and the optional checkpoint in each desk's main sequence.
sales.steps.splice(-1,0,decision('exposure','Reconcile the outbound list',
  'Dispatch printed a stale list before the amendment and duplicate hold. Write the correction for the shift log.',
  'Count the stale lines, compare the authorized shipment and explain the excess.', 'Post reconciliation',
  'Checking the stale outbound list','The stale outbound list has not been reconciled.',
  [record('08:04 · Cached outbound list','P-661 line 1 appears twice: SO-310, 48 kits; SO-341, 48 kits. Neither line includes amendment A-2. A cached list is a copy saved at an earlier time.'),amendment,orderTrail],
  [count('excess','Excess kits on the stale list',99,51,{default:'Compare the total on both stale lines with the one amended order.'}),
   pick('fix','Which corrections explain the difference?',[
     ['e1','Remove the replayed 48-kit line'],['e2','Apply the three-kit reduction to the original'],['e3','Reduce both orders by three'],['e4','Treat the replay as a separate backorder']
   ],['e1','e2'],{e3:'Only the original is a valid order.',e4:'The replay has no separate customer instruction.',default:'Account for both the entire replay and the change to the original quantity.'},'multi')],
  'The shift log reconciles all 51 excess kits on the stale list.',true));
warehouse.steps.splice(-1,0,decision('ledger','Reconcile the full stock account',
  'The stock lead found a report that lists every counted kit as available. Build the corrected stock account before signing the load.',
  'Count all physical kits in scope once. Then separate kits still held from kits approved for this truck.', 'Post stock account',
  'Balancing the physical inventory','The physical stock account has not been balanced.',
  [opening,receiving,inspection,reserve,record('Stock lead · Report scope','Include the original bay and its damage cage, all six R-19 replacements, and the single released reserve kit. Exclude other orders and returns. Each kit appears exactly once.')],
  [count('physical','All physical kits in the report scope',99,57,{default:'Start with the original count, add the separate incoming delivery and then the separate reserve.'}),
   count('held','Kits in scope still held',99,12,{default:'Combine the eight damaged originals and the replacements that Q-19 has not released.'}),
   count('usable','Approved balance for this truck',99,quantity,{default:'The approved balance equals all in-scope physical kits minus both hold categories.'})],
  'The ledger balances: 57 physical kits = 12 held + 45 approved.',true));
it.steps.splice(2,0,decision('queue','Route the remaining requests',
  'Dispatch is being investigated. The support lead needs the other two requests assigned so neither disappears.',
  'Read the request type and the desk directory. Where should each record go?', 'Route open tickets',
  'Routing lower-impact incidents','The lower-impact requests have not been routed and the dispatch print permission is still missing.',
  [queue,priority,record('Support desk · Directory','Production Reporting handles errors in existing reports. Change Review evaluates proposed features. Access Control handles approved user permissions.')],
  [pick('report','L-20 · Report heading',[['r','Production Reporting'],['c','Change Review'],['a','Access Control']],'r',{default:'L-20 describes an existing report that displays incorrectly. The user already has access.'}),
   pick('feature','L-21 · New filter',[['r','Production Reporting'],['c','Change Review'],['a','Access Control']],'c',{default:'L-21 requests new behavior. The current search still works.'})],
  'The reporting issue and the proposed enhancement each have a named owner.',true));
training.steps.splice(-1,0,decision('audit','Repair the outgoing shift example',
  'The specialist left a worked example with a vague exception note. Repair it so the next operator can actually find the held kit.',
  'Which handover note identifies both the work item and the evidence the owner still needs?', 'File worked example',
  'Checking handover evidence','The worked example in the shift guide still lacks a usable exception note.',
  [specialists[2],record('Archived drill · PRA-090','This completed teaching example concerned unit K-11 on PRA-090. The signature field was blank. The old note said only “someone should look at the stock.”')],
  [pick('note','Send the desk a usable replacement note',[
    ['n1','PRA-090 · K-11 has no signed release. Quality Inspection to check it before dispatch.'],
    ['n2','PRA-090 · K-11 is damaged. Scrap it.'],['n3','Next shift: check the items when time permits.']
  ],'n1',{n2:'A missing signature gives no evidence of physical damage.',n3:'The note omits the shipment, unit and owner.',default:'Use only the observed status and name the action owner.'})],
  'The guide now includes an example with a traceable unit, observed exception and owner.',true));
export const departments = {sales,warehouse,it,training};

// Short phone cards reuse the matching source records, blocker and audit result.

// Classroom missions use short records a table can read on one screen.
function mission(id,title,clue,question,choices,answer,hint,success){
  const entries=choices.map((label,i)=>[String(i+1),label]);
  const field=pick('action',question,entries,answer,{default:hint},Array.isArray(answer)?'multi':'choice');
  return {id,title,clue,success,blocker:title+' is unfinished.',evidence:[],
    fields:[field.field],answers:{action:answer},feedback:{action:field.reasons}};
}
export const classroom={
  sales:[
    mission("amend",
      "Read the buyer’s change",
      "08:00 · Petra ordered 48 kits on P-661.\n08:15 · Petra’s buyer confirmed 45 kits on that same order.",
      "How many kits should Warehouse send?",
      ["48 kits", "45 kits", "93 kits"],
      "2",
      "Both records refer to one order. Read the later confirmed quantity.",
      "The dock now expects 45 kits."),
    mission("customer",
      "Find the delivery address",
      "Petra’s order lists the campus lab as “deliver to” and the accounts office as “bill to.” Both addresses are current.",
      "Where should the truck go?",
      ["Accounts office", "Campus lab"],
      "2",
      "Delivery and billing serve different jobs. Look for the delivery field.",
      "The campus lab is on the delivery slip."),
    mission("trace",
      "Trace a repeated import",
      "Signed purchases: P-661, line 1, once.\n08:02 · SO-310 created from P-661 line 1.\n08:04 · SO-341 created when the same import ran again after a lost reply.",
      "Which record is the duplicate?",
      ["SO-310", "Both records", "SO-341"],
      "3",
      "Match the purchase and line first. Then compare the two creation times.",
      "SO-341 is marked as the repeated order."),
    mission("hold",
      "Protect the shipping queue",
      "SO-341 repeats SO-310. The dock ships every open order. Support needs both record numbers to investigate the retry.",
      "What should happen to SO-341?",
      ["Hold it: block shipping and keep its history", "Delete it from the order history", "Leave it open with a note"],
      "1",
      "A note alone leaves it in the queue. Deleting it would erase evidence.",
      "The duplicate stays on file and cannot ship."),
    mission("downstream",
      "Find both affected desks",
      "Picking list: one row per open order.\nBilling draft: one charge per open order.\nAddress book: one entry per customer. The duplicate reached all three reports before Sales blocked it.",
      "Which two lists need their quantities checked?",
      ["Picking list", "Billing draft", "Address book"],
      ["1", "2"],
      "Which reports turn each open order into a quantity or charge?",
      "Sales asked the dock and billing desk to check their totals."),
    mission("log",
      "Write a support note",
      "A support worker has to trace P-661 later. SO-310 is the valid order. SO-341 came from a retry. Only the duplicate is on hold.",
      "Which note lets the worker find and check the fix?",
      ["P-661: both orders cancelled after a retry", "P-661: SO-310 active; retry SO-341 held", "SO-341: customer cancelled their purchase"],
      "2",
      "A useful note links the source, both order numbers and what actually changed.",
      "Support can trace the incident from purchase to fix."),
    mission("refresh",
      "An old list reaches the dock",
      "08:13 printout: 2 open rows, 90 kits.\n08:18 live order list: SO-310 active, 45; SO-341 held. The dock is still using its 08:13 paper list.",
      "What should Sales send the dock?",
      ["A new order for 45", "The old list with both rows circled", "A fresh picking list from the live orders"],
      "3",
      "Compare the time of the dock copy with the time of the corrected records.",
      "The dock replaced its stale 90-kit list."),
    mission("release",
      "Sign the dispatch summary",
      "Buyer: one delivery of 45.\nActive: SO-310, 45. Held: SO-341, 45.\nDock list: one row, 45. Billing draft: one charge for 45.",
      "Is the order ready to send?",
      ["Yes: one active order matches both lists", "No: count the held order as a second delivery", "No: reduce both order records to zero"],
      "1",
      "Only active orders ship. Compare their total with both downstream lists.",
      "One order for 45 kits is ready.")
  ],
  warehouse:[
    mission("opening",
      "Count safe stock",
      "Bay A stock record: 50 kits total. Inspection: eight of those 50 have broken seals. Only intact kits can ship.",
      "How many can we safely load now?",
      ["50", "42", "8"],
      "2",
      "The eight damaged kits are already in the total of 50.",
      "42 kits are ready from Bay A."),
    mission("isolate",
      "Protect the eight damaged kits",
      "Both shelves have space. Green feeds the loading line. Red is the inspection cage and never feeds the line.",
      "Where should the eight damaged kits go?",
      ["Green shelf", "Red cage"],
      "2",
      "Find the location that keeps a damaged kit off the truck.",
      "The damaged stock is in the red cage."),
    mission("inspect",
      "Match receiving and inspection",
      "Receiving slip: R-01 through R-06 arrived after the Bay A count.\nInspector’s log: R-02 and R-05 approved; R-03 failed; all remaining results pending.",
      "Which boxes can join the 42? Select both.",
      ["R-01", "R-02", "R-03", "R-04", "R-05", "R-06"],
      ["2", "5"],
      "Arrival only proves a box is here. Match each tag to an approved result.",
      "Two newly inspected boxes joined the load."),
    mission("gap",
      "Is the order complete?",
      "Order: 45.\nStaging sheet: 42 from Bay A plus two approved arrivals. The six on the receiving slip include those same two.",
      "Do we have enough for the order?",
      ["Yes, 48 available", "No, three short", "No, one short"],
      "3",
      "Use the staging sheet. Count each approved arrival once.",
      "The team reported a shortage of one kit."),
    mission("reserve",
      "Read the shelf map",
      "All three racks hold one kit.\nC1: approved · ST-2048. C2: waiting for inspection · ST-2047.\nD1: approved · ST-2047. Your truck is ST-2047.",
      "Which rack can supply the last kit?",
      ["C1", "C2", "D1"],
      "3",
      "Check two fields on the same shelf label: approval and truck number.",
      "The approved D1 spare is assigned to this truck."),
    mission("ledger",
      "Reconcile the loading sheet",
      "Three slips show 42 from Bay A, two from the receiving shelf and one from D1. A line marked “subtotal 44” was printed before D1 was picked.",
      "Which total should go into ERP?",
      ["45: the three source slips", "89: the subtotal plus all three slips", "44: the printed subtotal"],
      "1",
      "A subtotal repeats earlier rows. Count the three physical sources once.",
      "ERP and the staging count agree on 45."),
    mission("scan",
      "A tag scans twice",
      "Loading scan: 46 entries. The same D1 tag appears twice, one second apart. The dock recount finds one D1 kit and 45 physical kits; every other tag appears once.",
      "What correction matches the evidence?",
      ["Remove one physical kit", "Cancel one repeated scan and keep the kit", "Enter a second spare on the shelf map"],
      "2",
      "Decide whether the extra item is on the truck or only in the scan record.",
      "The repeated scan is removed. The physical load stays at 45."),
    mission("load",
      "Clear the physical load",
      "ST-2047 needs 45. The corrected scan has 45 unique tags. Inspection covers 42 Bay A kits, R-02, R-05 and the D1 spare. Red-cage stock stayed behind.",
      "Can Warehouse sign for this load?",
      ["Wait for the other four arrivals to pass", "Sign for 46 scan entries", "Sign for 45 inspected kits on ST-2047"],
      "3",
      "Compare unique tags, approved sources and required quantity.",
      "45 inspected kits are on the truck.")
  ],
  it:[
    mission("triage",
      "Choose the urgent ticket",
      "The truck leaves in 20 minutes. Mira cannot print its required label. Omar needs a report heading by Friday. Lana needs a login for a shift starting tomorrow.",
      "Which problem should IT handle first?",
      ["Lana’s login", "Mira’s shipping label", "Omar’s report heading"],
      "2",
      "Compare the deadline and who is blocked right now.",
      "IT is working on the shipping label."),
    mission("ticket",
      "Record what failed",
      "Mira signed in, opened ST-2047, and tapped Print label. The normal ERP screen showed “You cannot print this label.” Nobody has diagnosed it yet.",
      "Which ticket describes what was observed?",
      ["Mira · ST-2047 · label refused at Print", "Printer broken · replace hardware", "Mira locked out · reset password"],
      "1",
      "Record the user, task and symptom before guessing a cause.",
      "The help desk can repeat the reported problem."),
    mission("diagnose",
      "Compare two print tests",
      "Printer test page: passed. Mira can open ST-2047 but ERP refuses the label. A supervisor prints its label from the same computer and printer.",
      "What should IT check next?",
      ["Mira’s password expiry", "The printer cable", "Mira’s ERP permission to print labels"],
      "3",
      "Only the signed-in person changes between the two label tests.",
      "The team narrowed the fault to Mira’s access."),
    mission("compare",
      "Compare the two roles",
      "Mira: view shipments, view stock.\nWorking shipping clerk: view shipments, view stock, print dispatch labels.\nNeither clerk can edit orders.",
      "Which missing permission explains the fault?",
      ["View stock", "Print dispatch labels", "Edit orders"],
      "2",
      "Look for a permission on the working clerk’s list that Mira lacks.",
      "The ticket now names the missing permission."),
    mission("access",
      "Match the signed approval",
      "Request A: Mira, dispatch-label printing, signed by the shipping supervisor. Request B: all clerks, edit shipment quantities, awaiting approval.",
      "Which change can IT make now?",
      ["Apply both requests", "Apply A only", "Apply B only"],
      "2",
      "Match the user and the requested permission to a signature.",
      "Mira now has the approved printing permission."),
    mission("orderfix",
      "Choose the safe test sequence",
      "Access is saved. Mira’s current session still shows the old role until she signs in again. Close the ticket only after the real label is checked.",
      "Which sequence tests the change?",
      ["Sign in again → print in ERP → check the label", "Print in the old session → close → sign in again", "Close → sign in again → print"],
      "1",
      "Start with the session rule. What evidence must exist before closure?",
      "Mira reopened ERP with her updated access."),
    mission("wronglabel",
      "A label appears, but for which truck?",
      "Mira’s queue contains ST-2046 and ST-2047. The printed label says ST-2046. The truck waiting at the gate is ST-2047.",
      "What should IT ask Mira to do?",
      ["Close the ticket because a label printed", "Change the truck record to ST-2046", "Select ST-2047, print again and match the label"],
      "3",
      "A working printer can still produce the wrong document. Compare the IDs.",
      "Mira selected the waiting truck and ran the label job again."),
    mission("verify",
      "Check proof before closing",
      "Printer test: passed. Supervisor’s job: ST-2047. Mira’s normal ERP screen: job 82, ST-2047. Physical label: job 82, ST-2047.",
      "Which evidence closes Mira’s ticket?",
      ["The test page", "Mira’s ERP job and its matching physical label", "The supervisor’s job alone"],
      "2",
      "Match both the user who was blocked and the physical output.",
      "Mira printed the correct shipment label.")
  ],
  training:[
    mission("daily",
      "Teach the first shift",
      "Today’s loading clerk matches box numbers, checks inspection slips and records loads. Finance runs the quarterly stock valuation next month.",
      "Which task should the new clerk practise first?",
      ["Value all stock for the quarter", "Match a box to its inspection slip", "Prepare the next payroll"],
      "2",
      "Choose a task the clerk must perform on today’s shift.",
      "The training plan starts with the daily loading task."),
    mission("practice",
      "Choose a safe place to practise",
      "LIVE changes the real loading queue. PRACTICE has a copy of the same screens, slips and user permissions. A slide deck shows pictures of those screens.",
      "Where can the table complete a realistic trial safely?",
      ["PRACTICE loading desk", "LIVE loading desk", "Slide deck only"],
      "1",
      "Look for a place that accepts a transaction without changing a real shipment.",
      "A practice load is open away from the real truck."),
    mission("check",
      "Write a usable check",
      "Box K-12 is on the desk. Its inspection slip carries a box number and a result. The next shift needs instructions it can follow on any box.",
      "Which line belongs in your guide?",
      ["Check the goods.", "Load boxes that have arrived.", "Match the box number to the slip. Load only if it says Approved."],
      "3",
      "A useful line says what to match and what result permits loading.",
      "Your guide now has the box check."),
    mission("stop",
      "Write the stop rule",
      "The customer accepts complete shipments only. A delivery receipt shows arrival. Only an inspection result can clear a box.",
      "Which guide line covers a missing result?",
      ["Hold the whole shipment here if a box has no approval.", "Send the signed boxes and keep the rest.", "Count a delivery receipt as approval."],
      "1",
      "Combine the complete-delivery rule with the approval rule.",
      "Your guide explains when to keep the shipment here."),
    mission("route",
      "Write a useful help request",
      "The inspection lead signs results and searches by shipment number and box tag. The help desk handles login issues. The next shift finds an unsigned box.",
      "Which instruction gets the problem to its owner?",
      ["Send the count to IT.", "Tell the inspection lead the shipment number and box tag.", "Send the shipment number alone to the dock."],
      "2",
      "Choose the person who can sign and include both search fields.",
      "Your guide now names the owner and the details to send."),
    mission("store",
      "Leave the guide where it will be used",
      "The specialist leaves tonight. Every loading clerk can open the shared loading desk. Personal notes disappear when their owner leaves. Two drafts have different stop rules.",
      "Which handover will tomorrow’s shift be able to trust?",
      ["Email both drafts without dates", "Keep the specialist’s personal copy", "Put one dated, approved guide on the shared desk"],
      "3",
      "The next shift needs access and a way to identify the current version.",
      "The approved guide is on the shared loading desk."),
    mission("trial",
      "Check a practice record",
      "PRA-117 only. Box K-23 has a slip marked Approved for K-32. The clerk has ticked “approved.” The first guide line says to match the box number.",
      "Which part of the practice attempt needs correcting?",
      ["The box-to-slip match", "The approval wording", "The shipment number on the desk"],
      "1",
      "Compare the digits on the box and the slip before using the result.",
      "The trial caught a swapped box tag before the real shift."),
    mission("demonstrate",
      "Use your guide on a fresh case",
      "PRACTICE ONLY · PRA-118 needs all three boxes together. K-71 and K-72 have matching approvals. K-73 has a delivery receipt and no inspection result.",
      "What should your table record for PRA-118?",
      ["Send K-71 and K-72 now", "Hold PRA-118 and tell the inspection lead about K-73", "Hold the real ST-2047 truck"],
      "2",
      "Use your three guide lines. Check which shipment you are practising on.",
      "The table held the practice load and reported K-73. The shift guide works.")
  ],
};
export const rescues={
  sales:mission('rescue','Rescue: check the invoice','Invoice draft: 90 kits. Buyer: one order for 45. The billing import counted the active order and its held copy.','Which billing rule prevents this charge?',['Bill every imported row','Bill active orders only','Bill half of every order'],'2','Which order can actually ship?','Billing excluded the held copy.'),
  warehouse:mission('rescue','Rescue: reconcile the return','Returns log: five kits. Three passed inspection. Two of those three are reserved for another truck.','How many can help a new order?',['One','Three','Two'],'1','Start with inspected stock and remove any reserved kits.','One spare is free for another order.'),
  it:mission('rescue','Rescue: link the calls','Mira called twice about ST-2047. Omar called about ST-2048. The log needs one incident per user and shipment.','How many incidents should remain?',['One','Three','Two'],'3','Compare both the caller and shipment on the three calls.','Support linked the repeat call.'),
  training:mission('rescue','Rescue: check the practice result','A learner loaded two signed boxes and held an unsigned third box. The customer accepts only complete loads.','Which part needs more practice?',['Reading signatures','Holding the whole load','Finding the box tags'],'2','The learner spotted the unsigned box. Check what happened to the other two.','The next practice covers complete loads.')
};
