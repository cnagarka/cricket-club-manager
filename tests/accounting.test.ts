import test from "node:test";
import assert from "node:assert/strict";
import { calculate, createCar, defaultCarExpense, emptyMatch, paymentSummary } from "../src/model.ts";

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
