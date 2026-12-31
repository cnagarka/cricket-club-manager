import test from "node:test";
import assert from "node:assert/strict";
import { calculate, emptyMatch, managerAvailabilityPatch } from "../packages/core/src/model.ts";
import { managerAvailabilityPatch as webAvailabilityPatch } from "../src/model.ts";

test("web and native share the existing manager availability transitions",()=>{
  assert.equal(webAvailabilityPatch,managerAvailabilityPatch);
  assert.deepEqual(managerAvailabilityPatch("Available"),{availability:"Available",shareMatch:true});
  assert.deepEqual(managerAvailabilityPatch("Unavailable"),{availability:"Unavailable",shareMatch:false,travel:"Undecided"});
  assert.deepEqual(managerAvailabilityPatch("Maybe"),{availability:"Maybe"});
  assert.deepEqual(managerAvailabilityPatch("Awaiting"),{availability:"Awaiting"});
});

test("manager availability changes preserve recorded payments and only actual travellers share travel",()=>{
  const match=emptyMatch([{id:"driver",name:"Driver A"},{id:"rider",name:"Passenger B"},{id:"self",name:"Self traveller C"}]);
  match.fee=300;
  match.cars=[{id:"car",ownerId:"driver",reimbursement:500,method:"offset",reimbursed:false,note:""}];
  match.players=match.players.map(p=>({...p,availability:"Available",shareMatch:true,travel:p.id==="self"?"Self":"car"}));
  match.players[0].paid=120;
  match.players[1]={...match.players[1],paid:80,payoutPaid:true,note:"Recorded advance"};
  const rider=match.players[1];
  const before=calculate(match);
  assert.equal(before.collected,200);
  assert.equal(before.lines[1].travelShare,250);

  // Maybe/Awaiting preserve existing participation and travel choices.
  for (const availability of ["Maybe","Awaiting"] as const) {
    assert.deepEqual({...rider,...managerAvailabilityPatch(availability)},{...rider,availability});
  }
  // Staff explicitly changes availability; do not rewrite the recorded advance.
  const next={...match,players:match.players.map(p=>p.id==="rider"?{...p,...managerAvailabilityPatch("Unavailable")}:p)};
  const after=calculate(next);
  assert.equal(after.travellers.length,1);
  assert.equal(after.lines[0].travelShare,500);
  assert.equal(after.lines[0].credit,500);
  assert.equal(after.lines[1].travelShare,0);
  assert.equal(after.lines[1].matchShare,0);
  assert.equal(after.lines[1].overpaid,80);
  assert.equal(after.lines[2].travelShare,0);
  assert.equal(after.collected,before.collected);
  assert.deepEqual(next.cars,match.cars);
  assert.equal(next.players[1].payoutPaid,true);
  assert.equal(next.players[1].note,"Recorded advance");
  assert.equal(rider.travel,"car");

  const available={...next.players[1],...managerAvailabilityPatch("Available")};
  assert.equal(available.shareMatch,true);
  assert.equal(available.travel,"Undecided"); // Do not invent a travel assignment.
  assert.equal(available.paid,80);
});
