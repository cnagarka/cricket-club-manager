import test from "node:test";
import assert from "node:assert/strict";
import { seasonDues, duesSummary, addRosterPlayers, addCarToMatch, canAddCar, calculate, createCar, defaultCarExpense, duplicateMatch, emptyMatch, paymentSummary } from "../src/model.ts";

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

test("season dues add up unpaid shares and reimbursements across matches",()=>{
  const make=(title:string,paid:number,status:"Completed"|"Cancelled"="Completed")=>{
    const m={...emptyMatch([{id:"a",name:"A"},{id:"b",name:"B"}]),title,fee:200,status};
    m.players=m.players.map((p,i)=>({...p,shareMatch:true,paid:i===0?paid:100}));
    return m;
  };
  const car={id:"c",ownerId:"b",reimbursement:300,method:"separate" as const,reimbursed:false,note:""};
  const d=seasonDues([make("One",0),{...make("Two",40),cars:[car]},make("Off",0,"Cancelled")]);
  assert.deepEqual([d.totalOwes,d.totalClubOwes],[160,300]);
  assert.deepEqual(d.players.map(p=>[p.name,p.owes,p.clubOwes,p.unpaid.length]),[["A",160,0,2],["B",0,300,0]]);
  assert.match(duesSummary([make("One",0)],"Club"),/1\. A – ₹100 \(1 match\)/);
  assert.match(duesSummary([],"Club"),/No pending dues/);
});
