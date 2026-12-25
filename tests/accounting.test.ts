import test from "node:test";
import assert from "node:assert/strict";
import { addRosterPlayers, addCarToMatch, canAddCar, calculate, createCar, defaultCarExpense, duplicateMatch, emptyMatch, paymentSummary } from "../src/model.ts";

function scenario() {
  const match = emptyMatch(["Driver A","Driver B","Passenger","Self traveller","Non-traveller"].map((name,i)=>({ id: String(i), name })));
  match.fee = 12500;
  match.players.forEach(p=>p.shareMatch=true);
  match.cars = [
    {id:"a",ownerId:"0",reimbursement:500,method:"offset",reimbursed:false,note:""},
    {id:"b",ownerId:"1",reimbursement:500,method:"offset",reimbursed:false,note:""}
  ];
  match.players[0].travel="a";
  match.players[1].travel="b";
  match.players[2].travel="a";
  match.players[3].travel="Self";
  return match;
}
test("pooled travel costs only charge actual car travellers, exact paise reconciliation",()=>{
  const result=calculate(scenario());
  assert.equal(result.total,13500);
  assert.equal(result.travellers.length,3);
  assert.equal(result.lines[0].travelShare,333.34);
  assert.equal(result.lines[1].travelShare,333.33);
  assert.equal(result.lines[3].travelShare,0);
  assert.equal(result.lines[4].travelShare,0);
  assert.equal(result.totalDue,12500);
});
test("default credit offsets driver dues and preserves actual receipts",()=>{
  const match=scenario();
  const first=calculate(match);
  assert.equal(first.lines[0].due,2333.34);
  match.players[0].paid=2333.34;
  assert.equal(calculate(match).lines[0].balance,0);
  match.fee=15000;
  assert.equal(calculate(match).lines[0].paid,2333.34);
  assert.equal(calculate(match).lines[0].balance,500);
});
test("separate reimbursement is not deducted from net dues",()=>{
  const match=scenario();
  match.cars[0].method="separate";
  assert.equal(calculate(match).separatePending,500);
  assert.equal(calculate(match).totalDue,13000);
  match.cars[0].reimbursed=true;
  assert.equal(calculate(match).separatePending,0);
});
test("unallocated costs are surfaced instead of silently dropping them",()=>{
  const match=emptyMatch([]);
  match.fee=350;
  assert.equal(calculate(match).unallocated,350);
});
test("payment summary uses configurable club name and local currency",()=>{
  const message=paymentSummary(scenario(),"Example Club");
  assert(message.includes("Example Club – Match Contribution"));
  assert(message.includes("Travel – ₹1,000"));
});

test("residual owner credits become payouts instead of negative dues",()=>{
  const match=emptyMatch([{id:"driver",name:"Driver"},{id:"rider",name:"Rider"}]);
  match.cars=[{id:"one",ownerId:"driver",reimbursement:500,method:"offset",reimbursed:false,note:""}];
  match.players.forEach(p=>p.travel="one");
  const result=calculate(match);
  assert.equal(result.lines[0].due,0);
  assert.equal(result.lines[0].payout,250);
  assert.equal(result.lines[1].due,250);
  assert.equal(result.negative,250);
  match.players[0].payoutPaid=true;
  assert.equal(calculate(match).negative,0);
});

test("default car expense is editable, including zero, and does not change existing cars",()=>{
  assert.equal(defaultCarExpense({}),500);
  const original=createCar("a",defaultCarExpense({defaultCarExpense:500}));
  const revised=createCar("b",defaultCarExpense({defaultCarExpense:750.25}));
  const free=createCar("c",defaultCarExpense({defaultCarExpense:0}));
  assert.equal(original.reimbursement,500);
  assert.equal(revised.reimbursement,750.25);
  assert.equal(free.reimbursement,0);
  assert.throws(()=>createCar("d",-1));
});
test("different per-car expenses are pooled, split only among car travellers, with precise owner credits",()=>{
  const match=scenario();
  match.cars[0].reimbursement=650;
  match.cars[1].reimbursement=850;
  const result=calculate(match);
  assert.equal(result.travelTotal,1500);
  assert.equal(result.lines[0].travelShare,500);
  assert.equal(result.lines[1].travelShare,500);
  assert.equal(result.lines[3].travelShare,0);
  assert.equal(result.lines[0].credit,650);
  assert.equal(result.lines[1].credit,850);
  assert.equal(result.totalDue,12500);
  assert(paymentSummary(match).includes("Travel – ₹1,500"));
});

test("stale car owner from another fixture cannot create an orphan expense",()=>{
  const previous=emptyMatch([{id:"old-driver",name:"Previous driver"}]);
  assert.equal(canAddCar(previous,"old-driver"),true);
  const current=emptyMatch([{id:"rider",name:"Current rider"}]);
  current.players[0].paid=100;
  assert.equal(canAddCar(current,"old-driver"),false);
  assert.equal(canAddCar(current,""),false);
  const next=addCarToMatch(current,createCar("old-driver",500));
  assert.strictEqual(next,current);
  assert.deepEqual(next.cars,[]);
  assert.equal(calculate(next).travelTotal,0);
  assert.equal(calculate(next).collected,100);
});

test("adding a car assigns its eligible owner and preserves existing expenses and advances",()=>{
  const match=emptyMatch([{id:"a",name:"Driver A"},{id:"b",name:"Driver B"},{id:"c",name:"Passenger C"},{id:"d",name:"Self traveller D"}]);
  match.fee=1200;
  match.players.forEach(p=>p.shareMatch=true);
  match.players[0].paid=100;
  match.players[3].travel="Self";
  const first=addCarToMatch(match,createCar("a",450));
  assert.equal(first.cars[0].reimbursement,450);
  assert.equal(first.players[0].travel,first.cars[0].id);
  assert.equal(first.players[0].paid,100);
  assert.equal(match.cars.length,0);
  assert.equal(match.players[0].travel,"Undecided");
  assert.equal(canAddCar(first,"a"),false);
  assert.strictEqual(addCarToMatch(first,createCar("a",800)),first);
  assert.equal(canAddCar(first,"b"),true);
  const carB=createCar("b",750);
  assert.strictEqual(addCarToMatch(first,{...carB,id:first.cars[0].id}),first);
  const second=addCarToMatch(first,carB);
  assert.equal(second.cars.length,2);
  assert.equal(second.cars[0].reimbursement,450);
  assert.equal(second.cars[1].reimbursement,750);
  assert.equal(second.players[1].travel,second.cars[1].id);
  assert.equal(second.players[2].travel,"Undecided");
  assert.equal(second.players[3].travel,"Self");
  const result=calculate(second);
  assert.equal(result.travelTotal,1200);
  assert.equal(result.travellers.length,2);
  assert.equal(result.lines[0].travelShare,600);
  assert.equal(result.lines[1].travelShare,600);
  assert.equal(result.lines[2].travelShare,0);
  assert.equal(result.lines[3].travelShare,0);
  assert.equal(result.lines[0].credit,450);
  assert.equal(result.lines[1].credit,750);
  assert.equal(result.lines[0].paid,100);
  assert.equal(result.lines[0].balance,350);
  assert.equal(result.totalDue,1200);
});

test("duplicating a match keeps the setup and squad but not the day's records",()=>{
  const source={...emptyMatch([{id:"a",name:"A"}]),title:"Sunday League",opponent:"Rivals",date:"2026-12-20",venue:"Ground",time:"08:00",status:"Completed" as const,fee:3000,other:200};
  source.players=[{...source.players[0],availability:"Available",shareMatch:true,travel:"Self",paid:500,payoutPaid:true,note:"late"}];
  const copy=duplicateMatch(source,true);
  assert.notEqual(copy.id,source.id);
  assert.deepEqual([copy.title,copy.venue,copy.time,copy.fee,copy.other],["Sunday League","Ground","08:00",3000,200]);
  assert.deepEqual([copy.opponent,copy.date,copy.status,copy.cars.length],["","","Draft",0]);
  assert.deepEqual(copy.players,emptyMatch([{id:"a",name:"A"}]).players);
  const noFees=duplicateMatch(source,false);
  assert.deepEqual([noFees.fee,noFees.other],[0,0]);
  assert.equal(source.players[0].paid,500);
});

test("adding roster players skips those already on the match and keeps their records",()=>{
  const match=emptyMatch([{id:"a",name:"A"}]);
  match.players[0]={...match.players[0],paid:200,availability:"Available"};
  const next=addRosterPlayers(match,[{id:"a",name:"A"},{id:"x",name:"a"},{id:"b",name:"B"}]);
  assert.deepEqual(next.players.map(p=>p.id),["a","b"]);
  assert.equal(next.players[0].paid,200);
  assert.deepEqual(next.players[1],emptyMatch([{id:"b",name:"B"}]).players[0]);
  assert.equal(addRosterPlayers(next,[{id:"b",name:"B"}]),next);
});

test("mixed reimbursements and advances reconcile to the paise without charging self travellers",()=>{
  const match=scenario();
  match.fee=1000.01;
  match.other=22.37;
  match.players[4].shareMatch=false;
  match.cars[0].reimbursement=450.01;
  match.cars[1].reimbursement=750.03;
  match.cars[1].method="separate";
  match.players[0].paid=300;      // Advance exceeds net dues.
  match.players[1].paid=125.25;   // Part payment.
  match.players[2].paid=655.60;   // Fully paid after paise allocation.

  const before=calculate(match);
  assert.equal(before.feeTotal,1022.38);
  assert.equal(before.travelTotal,1200.04);
  assert.equal(before.total,2222.42);
  assert.equal(before.unallocated,0);
  assert.deepEqual(before.lines.map(r=>r.matchShare),[255.60,255.60,255.59,255.59,0]);
  assert.deepEqual(before.lines.map(r=>r.travelShare),[400.02,400.01,400.01,0,0]);
  assert.deepEqual(before.lines.map(r=>r.credit),[450.01,0,0,0,0]);
  assert.deepEqual(before.lines.map(r=>r.separate),[0,750.03,0,0,0]);
  assert.deepEqual(before.lines.map(r=>r.due),[205.61,655.61,655.60,255.59,0]);
  assert.deepEqual(before.lines.map(r=>r.balance),[0,530.36,0,255.59,0]);
  assert.deepEqual(before.lines.map(r=>r.overpaid),[94.39,0,0,0,0]);
  assert.equal(before.totalDue,1772.41);
  assert.equal(before.collected,1080.85);
  assert.equal(before.outstanding,785.95);
  assert.equal(before.separatePending,750.03);

  // Paying the separately reimbursed driver must not count as player collections.
  match.cars[1].reimbursed=true;
  const settled=calculate(match);
  assert.equal(settled.separatePending,0);
  assert.equal(settled.totalDue,before.totalDue);
  assert.equal(settled.collected,before.collected);
  assert.equal(settled.outstanding,before.outstanding);

  // Editing a car expense recalculates dues, never the advances already recorded.
  match.cars[0].reimbursement=600.01;
  const edited=calculate(match);
  assert.equal(edited.travelTotal,1350.04);
  assert.deepEqual(edited.lines.map(r=>r.travelShare),[450.02,450.01,450.01,0,0]);
  assert.equal(edited.lines[0].credit,600.01);
  assert.deepEqual(edited.lines.map(r=>r.paid),[300,125.25,655.60,0,0]);
  assert.equal(edited.lines[0].overpaid,194.39);
  assert.equal(edited.lines[2].balance,50);
  assert.equal(edited.collected,before.collected);
});

test("car expenses with no assigned travellers remain visibly unallocated",()=>{
  const match=emptyMatch([{id:"a",name:"Driver A"},{id:"b",name:"Player B"}]);
  match.players.forEach(p=>{p.shareMatch=true;p.travel="Self";});
  match.fee=300;
  match.cars=[{id:"car",ownerId:"a",reimbursement:500.01,method:"separate",reimbursed:false,note:""}];
  const result=calculate(match);
  assert.equal(result.travellers.length,0);
  assert.deepEqual(result.lines.map(r=>r.travelShare),[0,0]);
  assert.equal(result.total,800.01);
  assert.equal(result.totalDue,300);
  assert.equal(result.unallocated,500.01);
  assert.equal(result.separatePending,500.01);
  assert.match(paymentSummary(match),/Unallocated expenses – ₹500\.01/);
});
