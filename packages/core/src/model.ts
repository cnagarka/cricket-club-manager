export type Availability = "Awaiting" | "Available" | "Unavailable" | "Maybe";
export type Travel = "Undecided" | "Self" | string;
export type Player = { id:string; name:string; availability:Availability; shareMatch:boolean; travel:Travel; paid:number; payoutPaid:boolean; note:string };
export type Car = { id:string; ownerId:string; reimbursement:number; method:"offset"|"separate"; reimbursed:boolean; note:string };
export type Enrollment = RosterPlayer & {amount:number; method:"offset"|"separate"|"sponsored"; paid:number};
export type Tournament = {id:string; name:string; slot:number; count:number};
export type Match = {tournament?:Tournament; enrollment?:Enrollment[]; id:string; title:string; opponent:string; date:string; time:string; venue:string; meeting:string; dress:string; notes:string; status:"Draft"|"Confirmed"|"Completed"|"Cancelled"; fee:number; other:number; players:Player[]; cars:Car[] };
export type RosterPlayer = {id:string; name:string};
export type State = {clubName:string;defaultCarExpense?:number;matches:Match[]; roster:RosterPlayer[]; selected:string};
// Native clients configure their platform RNG before creating any records.
let idFactory: () => string = () => globalThis.crypto.randomUUID();
export function setIdFactory(factory: () => string) { idFactory = factory; }
export const uid = () => idFactory();
export const initialNames: string[] = [];
// Older saved workspaces omit this preference; retain the historical default.
export const DEFAULT_CAR_EXPENSE = 500;
export function defaultCarExpense(state: Pick<State, "defaultCarExpense">): number {
  const value = state.defaultCarExpense;
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? cents(value) / 100 : DEFAULT_CAR_EXPENSE;
}
export function createCar(ownerId: string, expense: number): Car {
  if (!Number.isFinite(expense) || expense < 0) throw new Error("Car expense must be a non-negative amount.");
  return {id:uid(),ownerId,reimbursement:cents(expense)/100,method:"offset",reimbursed:false,note:""};
}
// An owner must belong to this fixture and can have only one newly arranged car.
export function canAddCar(match: Match, ownerId: string): boolean {
  return ownerId !== "" && match.players.some(p => p.id === ownerId)
    && !match.cars.some(c => c.ownerId === ownerId);
}
export function addCarToMatch(match: Match, car: Car): Match {
  if (!canAddCar(match, car.ownerId) || match.cars.some(c => c.id === car.id)) return match;
  return {...match,cars:[...match.cars,car],players:match.players.map(p=>p.id===car.ownerId?{...p,travel:car.id}:p)};
}
// Existing staff planning action, not an advisory player self-service response.
// Keep payment, payout, notes and other fields outside this patch.
export function managerAvailabilityPatch(availability:Availability): Pick<Player,"availability"> & Partial<Pick<Player,"shareMatch"|"travel">> {
  if (availability==="Available") return {availability,shareMatch:true};
  if (availability==="Unavailable") return {availability,shareMatch:false,travel:"Undecided"};
  return {availability};
}
export function emptyMatch(roster:RosterPlayer[]):Match {
  return { id: uid(), title:"", opponent:"", date:"", time:"", venue:"", meeting:"",dress:"Colour", notes:"", status:"Draft", fee:0, other:0, cars:[], players: roster.map(p=>({ ...p,availability:"Awaiting",shareMatch:false,travel:"Undecided",paid:0,payoutPaid:false,note:"" })) };
}
// Start next week's fixture from an earlier one: same setup and squad, nothing that happened on the day.
// copyFees must be false for roles that cannot edit money, or the server rejects the save.
export function duplicateMatch(source:Match, copyFees:boolean):Match {
  const squad = source.players.map(p=>({id:p.id,name:p.name}));
  const {title,venue,time,meeting,dress} = source;
  return {...emptyMatch(squad),title,venue,time,meeting,dress,fee:copyFees?source.fee:0,other:copyFees?source.other:0};
}
// Add saved roster players to a fixture, skipping anyone already on it (by id or name).
export function addRosterPlayers(match:Match, players:RosterPlayer[]):Match {
  const ids = new Set(match.players.map(p=>p.id)), names = new Set(match.players.map(p=>p.name.toLowerCase()));
  const added:RosterPlayer[] = [];
  for (const p of players) {
    if (ids.has(p.id) || names.has(p.name.toLowerCase())) continue;
    ids.add(p.id); names.add(p.name.toLowerCase()); added.push(p);
  }
  return added.length ? {...match,players:[...match.players,...emptyMatch(added).players]} : match;
}
export function freshState():State {
  const roster=initialNames.map((name,i)=>({id:"p"+i,name})); const match=emptyMatch(roster); return {clubName:"Cricket Club",defaultCarExpense:DEFAULT_CAR_EXPENSE,roster,matches:[match],selected:match.id};
}
export const rupees=(amount:number)=>"₹"+amount.toLocaleString("en-IN",{minimumFractionDigits:0,maximumFractionDigits:2});
export const cents=(amount:number)=>Math.max(0,Math.round((Number(amount)||0)*100));
export const dateLabel=(date:string)=>{
  if (!date) return "Date not set";
  const value = new Date(date+"T12:00:00");
  return Number.isNaN(value.getTime()) ? date : value.toLocaleDateString("en-IN",{day:"numeric",month:"short",year:"numeric"});
};
export function installments(payers:Enrollment[],slot:number,count:number):Enrollment[]{
  // Rotate remainder paise so both payer totals and match totals stay balanced.
  let start=0;
  return payers.map(p=>{
    const total=cents(p.amount), remainder=total%count;
    const amount=Math.floor(total/count)+Number((slot-1-start+count)%count<remainder);
    start=(start+remainder)%count;
    return {...p,amount:amount/100,paid:0};
  });
}
export function tournamentMatches(name:string,count:number,roster:RosterPlayer[],payers:Enrollment[]){
  const id=uid();
  return Array.from({length:count},(_,i)=>({...emptyMatch(roster),
    tournament:{id,name,slot:i+1,count},enrollment:installments(payers,i+1,count)}));
}
export const matchLabel=(m:Match)=>m.tournament
  ? m.tournament.name+" · Match "+m.tournament.slot+" of "+m.tournament.count+
    (m.title.trim()?" · "+m.title:m.opponent.trim()?" vs "+m.opponent:"")
  : m.title.trim()|| (m.opponent.trim()?"vs "+m.opponent:"Untitled fixture");
function split(total:number, people:Player[]):Map<string,number>{
  const n=people.length;
  return new Map(people.map((p,i)=>[p.id, n?Math.floor(total/n)+(i<total%n?1:0):0]));
}
export function calculate(m:Match) {
  const feeMembers=m.players.filter(p=>p.shareMatch);
  const travellers=m.players.filter(p=>m.cars.some(c=>c.id===p.travel));
  const entries=m.enrollment??[];
  const enrollmentTotal=entries.reduce((s,e)=>s+(e.method==="sponsored"?0:cents(e.amount)),0);
  const feeTotal=cents(m.fee)+cents(m.other)+enrollmentTotal;
  const travelTotal=m.cars.reduce((sum,c)=>sum+cents(c.reimbursement),0);
  const feeShares=split(feeTotal,feeMembers), travelShares=split(travelTotal,travellers);
  const lines=m.players.map(p=>{
    const matchShare=(feeShares.get(p.id)||0), travelShare=(travelShares.get(p.id)||0);
    const owned=m.cars.filter(c=>c.ownerId===p.id);
    const credit=owned.filter(c=>c.method==="offset").reduce((sum,c)=>sum+cents(c.reimbursement),0);
    const separate=owned.filter(c=>c.method==="separate").reduce((sum,c)=>sum+cents(c.reimbursement),0);
    // Apply car credits first. Enrollment never changes a car payout.
    const gross=matchShare+travelShare-credit;
    const payer=entries.find(e=>e.id===p.id&&e.method==="offset");
    const adjustment=payer?Math.min(Math.max(0,gross),Math.max(0,cents(payer.amount)-cents(payer.paid))):0;
    const net=gross-adjustment, due=Math.max(net,0), payout=Math.max(-net,0);
    const paid=cents(p.paid);
    return {p,adjustment:adjustment/100,matchShare:matchShare/100,travelShare:travelShare/100,credit:credit/100,separate:separate/100,due:due/100,payout:payout/100,paid:paid/100,balance:Math.max(0,due-paid)/100,overpaid:Math.max(0,paid-due)/100,active:p.shareMatch||travellers.some(t=>t.id===p.id)||owned.length>0||paid>0};
  });
  const enrollment=entries.map(e=>{
    const adjustment=lines.find(l=>l.p.id===e.id)?.adjustment??0;
    const remaining=e.method==="sponsored"?0:cents(e.amount)-cents(adjustment)-cents(e.paid);
    return {...e,adjustment,remaining:remaining/100};
  });
  const enrollmentPending=enrollment.reduce((s,e)=>s+cents(e.remaining),0)/100;
  const totalDue=lines.reduce((s,r)=>s+cents(r.due),0)/100;
  const collected=lines.reduce((s,r)=>s+cents(r.paid),0)/100;
  const outstanding=lines.reduce((s,r)=>s+cents(r.balance),0)/100;
  const separatePending=m.cars.filter(c=>c.method==="separate"&&!c.reimbursed).reduce((s,c)=>s+cents(c.reimbursement),0)/100;
  const negative=lines.reduce((s,r)=>s+(r.p.payoutPaid?0:cents(r.payout)),0)/100;
  const unallocated=(feeMembers.length?0:feeTotal)+(travellers.length?0:travelTotal);
  return {enrollment,enrollmentPending,enrollmentTotal:enrollmentTotal/100,feeMembers,travellers,feeTotal:feeTotal/100,travelTotal:travelTotal/100,total:(feeTotal+travelTotal)/100,lines,totalDue,collected,outstanding,separatePending,negative,unallocated:unallocated/100};
}
export function paymentSummary(m:Match, clubName = "Cricket Club") {
  const a=calculate(m);
  const lines=["🏏 *"+clubName+" – Match Contribution*",matchLabel(m)+" | "+dateLabel(m.date),m.venue?"Venue: "+m.venue:"","", "Match Fee – "+rupees(m.fee),...(m.other?["Other Expenses – "+rupees(m.other)]:[]),...(a.enrollmentTotal?["Enrollment – "+rupees(a.enrollmentTotal)]:[]),"Travel – "+rupees(a.travelTotal),"Total Expenses – "+rupees(a.total),"", "Individual Contribution:", ...a.lines.filter(r=>r.active).map((r,i)=>{
    const driver=m.cars.some(c=>c.ownerId===r.p.id);
    const status=r.balance===0&&r.due>0?"✅":r.paid>0?"🟡":r.due===0?"—":"⬜";
    return (i+1)+". "+r.p.name+" – "+rupees(r.due)+(driver?" 🚗":"")+" "+status+(r.paid>0&&r.balance>0?" ("+rupees(r.paid)+" paid; "+rupees(r.balance)+" pending)":"")+(r.payout?" | payout "+rupees(r.payout)+(r.p.payoutPaid?" ✅":" pending"):"")+(r.overpaid?" | excess "+rupees(r.overpaid):"");
  }),"", "Collected – "+rupees(a.collected),"Pending Collections – "+rupees(a.outstanding)];
  if(a.enrollment.length) lines.push("", "Enrollment:", ...a.enrollment.map(e=>
    e.name+" – "+rupees(e.amount)+(e.method==="sponsored"?" sponsored":
      " | credit "+rupees(e.adjustment)+" | returned "+rupees(e.paid)+" | pending "+rupees(e.remaining))));
  if(m.cars.length) lines.push("","Car reimbursements:",...m.cars.map(c=>{const p=m.players.find(p=>p.id===c.ownerId);return (p?.name||"Unknown owner")+" – "+rupees(c.reimbursement)+" "+(c.method==="offset"?"(adjusted in dues)":c.reimbursed?"✅ paid":"⬜ to reimburse")}));
  if(a.unallocated) lines.push("⚠ Unallocated expenses – "+rupees(a.unallocated));
  return lines.filter((s,i)=>s!==""||i>2).join("\n");
}
export function fixtureSummary(m:Match, clubName = "Cricket Club") {
  return ["🏏 *"+clubName+" – Match Plan*",matchLabel(m),dateLabel(m.date)+(m.time?" | "+m.time:""),m.venue?"Venue: "+m.venue:"",m.meeting?"Meet: "+m.meeting:"",m.dress?"Kit: "+m.dress:"","", "*Available Players*",...m.players.filter(p=>p.availability==="Available").map((p,i)=>(i+1)+". "+p.name+(p.note?" ("+p.note+")":"")),"","*Travel Plan*",...m.cars.map(c=>"🚗 "+(m.players.find(p=>p.id===c.ownerId)?.name||"Car")+": "+m.players.filter(p=>p.travel===c.id).map(p=>p.name).join(", ")), "Self travel: "+m.players.filter(p=>p.travel==="Self").map(p=>p.name).join(", "),m.notes||""].join("\n");
}
