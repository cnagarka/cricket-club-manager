import test from "node:test";
import assert from "node:assert/strict";
import {calculate, cents, createCar, duplicateMatch, fixtureSummary, paymentSummary, tournamentMatches, type Enrollment} from "../packages/core/src/model.ts";

const roster=Array.from({length:12},(_,i)=>({id:String(i),name:i?"Player "+i:"Rahul"}));
const payer:Enrollment={...roster[0],amount:8000,method:"offset",paid:0};

test("enrollment offsets participation before returning the remainder",()=>{
  const [m]=tournamentMatches("Cup",4,roster,[payer]);
  m.fee=4000;
  m.players.forEach(p=>p.shareMatch=true);
  const a=calculate(m);
  assert.equal(a.total,6000);
  assert.equal(a.lines[0].due,0);
  assert.equal(a.lines[1].due,500);
  assert.equal(a.enrollmentPending,1500);
  assert.equal(a.enrollment[0].adjustment,500);
  assert.match(fixtureSummary(m),/Cup · Match 1 of 4/);
  assert.match(paymentSummary(m),/Rahul.*credited|Rahul.*credit/);
  m.enrollment[0].paid=1500;
  assert.equal(calculate(m).enrollmentPending,0);
  m.players.shift();
  assert.equal(calculate(m).enrollmentPending,500);
  assert.equal(calculate(duplicateMatch(m,true)).enrollmentTotal,0);
});

test("multiple payers, sponsored portions and separate refunds preserve exact paise",()=>{
  const payers:Enrollment[]=[{...payer,amount:100.01},{...payer,...roster[1],method:"separate",amount:200.02},
    {...payer,...roster[2],method:"sponsored",amount:300}];
  const matches=tournamentMatches("Cup",4,roster,payers);
  for(const [i,e] of payers.entries())
    assert.equal(matches.reduce((s,m)=>s+cents(m.enrollment[i].amount),0),cents(e.amount));
  assert.equal(matches.reduce((s,m)=>s+cents(calculate(m).enrollmentTotal),0),30003);
  const m=matches[0];
  m.players[1].shareMatch=true;
  const a=calculate(m);
  assert.equal(a.enrollmentPending,a.enrollmentTotal);
  assert.equal(a.lines[1].due,a.enrollmentTotal);
  assert.equal(a.enrollment[2].remaining,0);
  m.enrollment[1].paid=m.enrollment[1].amount;
  assert.equal(calculate(m).enrollmentPending,m.enrollment[0].amount);
});

test("car credit stays independent and cash already returned cannot be credited twice",()=>{
  const [m]=tournamentMatches("Cup",4,roster,[payer]);
  m.players[0].shareMatch=true;
  m.cars.push(createCar(payer.id,500));
  m.players[1].travel=m.cars[0].id;
  m.enrollment[0].paid=1800;
  const a=calculate(m);
  assert.equal(a.lines[0].credit,500);
  assert.equal(a.lines[0].adjustment,200);
  assert.equal(a.lines[0].due,1300);
  assert.equal(a.lines[1].travelShare,500);
  assert.equal(a.enrollmentPending,0);
});

test("tournament remainder paise stay balanced across fixtures without carrying payments forward",()=>{
  const payers:Enrollment[]=[
    {id:"synthetic-a",name:"Synthetic A",amount:100.03,method:"offset",paid:10},
    {id:"synthetic-b",name:"Synthetic B",amount:200.03,method:"separate",paid:20},
    {id:"synthetic-c",name:"Synthetic C",amount:0.01,method:"offset",paid:0},
    {id:"synthetic-d",name:"Synthetic D",amount:0,method:"sponsored",paid:0},
  ];
  const original=structuredClone(payers);
  const syntheticRoster=payers.map(({id,name})=>({id,name}));
  const matches=tournamentMatches("Synthetic Cup",4,syntheticRoster,payers);
  // Seven remainder paise must be spread across the four fixtures, not
  // front-loaded by each payer independently.
  const totals=matches.map(m=>cents(calculate(m).enrollmentTotal));
  assert.equal(totals.reduce((sum,total)=>sum+total,0),30007);
  assert.ok(Math.max(...totals)-Math.min(...totals)<=1);
  for(const [i,p] of payers.entries()){
    const portions=matches.map(m=>m.enrollment[i]);
    const amounts=portions.map(e=>cents(e.amount));
    assert.equal(amounts.reduce((sum,amount)=>sum+amount,0),cents(p.amount));
    assert.ok(Math.max(...amounts)-Math.min(...amounts)<=1);
    for(const e of portions){
      assert.equal(e.id,p.id);
      assert.equal(e.method,p.method);
      assert.equal(e.paid,0);
    }
  }
  assert.deepEqual(payers,original);
});
