import test from "node:test";
import assert from "node:assert/strict";
import {emptyMatch,calculate,type State} from "../src/model.ts";
import {scorecardUrl,previewSquad,attachScorecard,importSquad} from "../src/scorecard-import.ts";
const url="https://chshare.link/scorecard/NEEqAV";
function fixture():State{
  const roster=[{id:"a",name:"Arjun Shah"},{id:"b",name:"Dev Rao"},{id:"c",name:"Nikhil Patil"}];
  const m=emptyMatch(roster.slice(0,2));
  m.fee=12500;m.other=200;
  m.players[0]={...m.players[0],availability:"Available",shareMatch:true,travel:"car",paid:250,payoutPaid:true};
  m.players[1]={...m.players[1],availability:"Available",shareMatch:true,travel:"car",paid:100};
  m.cars=[{id:"car",ownerId:"a",reimbursement:500,method:"separate",reimbursed:true,note:"Pickup"}];
  return {clubName:"Test Club",roster,matches:[m,emptyMatch([])],selected:m.id};
}
test("extract WhatsApp message, repeated same link and direct official scorecard without network",()=>{
  assert.equal(scorecardUrl("View Full Scorecard: View Full Scorecard: "+url),url);
  assert.equal(scorecardUrl("*"+url+"*\n"+url+"?source=wa#test"),url);
  assert.equal(scorecardUrl("https://cricheroes.com/scorecard/28743366/individual/team-a-vs-b/scorecard"),"https://cricheroes.com/scorecard/28743366/individual/team-a-vs-b/scorecard");
});
test("reject malicious or ambiguous destinations",()=>{
  for(const value of ["http://chshare.link/scorecard/NEEqAV","https://chshare.link.evil.com/scorecard/NEEqAV","https://chshare.link@evil.com/scorecard/NEEqAV","https://evil.com@chshare.link/scorecard/NEEqAV","https://chshare.link:444/scorecard/NEEqAV","javascript:alert(1)","https://chshare.link/profile/NEEqAV",url+" https://chshare.link/scorecard/other"])assert.equal(scorecardUrl(value),"",value);
});
test("preview identifies input duplicates, fixture duplicates, roster matches, bad rows and Unicode names",()=>{
  const s=fixture();const rows=previewSquad("1. Arjun  Shah\n• Nikhil Patil, nikhil patil; 3) सुमित पाटील\nhttps://evil.com\nPlayers\n4. Ｓｕｍｉｔ\nSumit",s.matches[0],s.roster);
  assert.deepEqual(rows.map(r=>r.status),["fixture","roster","duplicate","new","invalid","invalid","new","duplicate"]);
});
test("ambiguous roster names and identity collisions are skipped",()=>{
  const s=fixture();s.roster.push({id:"x",name:"NIKHIL PATIL"},{id:"a",name:"Other Name"});
  assert.deepEqual(previewSquad("Nikhil Patil,Other Name",s.matches[0],s.roster).map(r=>r.status),["ambiguous","ambiguous"]);
});
test("manager import reuses roster IDs, appends new players, preserves old records and calculated dues",()=>{
  const s=fixture();const before=structuredClone(s),m=s.matches[0],a=calculate(m);
  const next=importSquad(s,m.id,"arjun shah, Nikhil Patil, New Player, new player",false,"manager"),n=next.matches[0],b=calculate(n);
  assert.deepEqual(s,before);assert.deepEqual(n.players.slice(0,2),m.players);assert.deepEqual(n.cars,m.cars);assert.deepEqual(next.matches[1],s.matches[1]);assert.deepEqual(next.roster,s.roster);
  assert.equal(n.players[2].id,"c");assert.equal(n.players[3].name,"New Player");
  for(const p of n.players.slice(2))assert.deepEqual([p.availability,p.shareMatch,p.travel,p.paid,p.payoutPaid],["Awaiting",false,"Undecided",0,false]);
  assert.deepEqual(b.lines.slice(0,2),a.lines);for(const k of ["total","totalDue","collected","outstanding","separatePending","negative","unallocated"] as const)assert.equal(b[k],a[k]);
  assert.deepEqual(importSquad(next,m.id,"New Player, Nikhil Patil",true,"manager"),next);
});
test("opt-in roster only affects future fixtures; attachment round trips and can be replaced or removed",()=>{
  const s=fixture(),id=s.selected;
  const next=importSquad(s,id,"Nikhil Patil, New Player",true,"owner");
  assert.equal(next.roster.length,s.roster.length+1);assert.equal(emptyMatch(next.roster).players.length,4);
  const linked=attachScorecard(next,id,"View Full Scorecard: "+url,"manager");
  assert.equal(JSON.parse(JSON.stringify(linked)).matches[0].scorecardUrl,url);
  assert.deepEqual(linked.matches[0].players,next.matches[0].players);
  assert.equal(linked.matches[1].scorecardUrl,undefined);
  assert.equal(attachScorecard(linked,id,"","owner").matches[0].scorecardUrl,undefined);
  assert.throws(()=>attachScorecard(next,id,"https://evil.com/scorecard/abc","owner"));
});
test("treasurer cannot attach or import; limits prevent runaway input",()=>{
  const s=fixture();assert.throws(()=>attachScorecard(s,s.selected,url,"treasurer"));assert.throws(()=>importSquad(s,s.selected,"New",true,"treasurer"));
  assert.throws(()=>previewSquad("x".repeat(12001),s.matches[0],[]));
  assert.throws(()=>previewSquad(Array(201).fill("Name").join(","),s.matches[0],[]));
});
