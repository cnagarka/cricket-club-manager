import {useState} from "react";
import {calculate,cents,installments,rupees,tournamentMatches,type Enrollment,type Match,type State} from "./model";

type Props={state:State; match:Match; finance:boolean; plan:boolean; save:(state:State)=>void};
const modes={offset:"Adjust against contribution",separate:"Separate reimbursement",sponsored:"Sponsored · no reimbursement"};

export function TournamentPanel({state,match,finance,plan,save}:Props){
  const t=match.tournament;
  const fixtures=state.matches.filter(m=>t&&m.tournament?.id===t.id);
  const [name,setName]=useState("");
  const [count,setCount]=useState("4");
  const [editing,setEditing]=useState(false);
  const [rows,setRows]=useState<Enrollment[]>([]);
  const accounts=fixtures.map(calculate);
  const totals=new Map<string,Enrollment & {remaining:number;adjustment:number}>();
  for(const a of accounts) for(const e of a.enrollment){
    const prev=totals.get(e.id);
    totals.set(e.id,{...e,amount:(cents(prev?.amount??0)+cents(e.amount))/100,
      remaining:(cents(prev?.remaining??0)+cents(e.remaining))/100,
      adjustment:(cents(prev?.adjustment??0)+cents(e.adjustment))/100,
      paid:(cents(prev?.paid??0)+cents(e.paid))/100});
  }
  const payers=[...totals.values()];
  const number=editing&&t?t.count:Number(count);
  const total=(list:Enrollment[])=>list.reduce((s,e)=>s+cents(e.amount),0)/100;
  const update=(i:number,changes:Partial<Enrollment>)=>setRows(rows.map((e,j)=>i===j?{...e,...changes}:e));
  const participants=state.roster.filter(p=>!rows.some(e=>e.id===p.id));
  const locked=fixtures.some(m=>m.status==="Completed"||m.players.some(p=>p.paid||p.payoutPaid)||m.enrollment?.some(e=>e.paid));
  return <>
    {t&&<section className="panel">
      <div className="panel-head"><div><h2>{t.name}</h2><p>{fixtures.filter(m=>m.status==="Completed").length} of {t.count} matches completed · {rupees(total(payers))} enrollment</p></div>
        {finance&&!locked&&<button className="outline" onClick={()=>{
          setRows(payers.map(({id,name,method,amount})=>({id,name,method,amount,paid:0})));
          setEditing(true);
        }}>Edit enrollment</button>}</div>
      {payers.map(e=><div className="expense-total" key={e.id}><span>{e.name} · {rupees(e.amount)}<br/>{modes[e.method]}</span>
        {e.method!=="sponsored"&&<div>{rupees(e.adjustment)} credited · {rupees(e.paid)} returned<br/><b>{rupees(e.remaining)} outstanding</b></div>}</div>)}
      <div className="expense-total"><span>Outstanding enrollment</span><b>{rupees(payers.reduce((s,e)=>s+e.remaining,0))}</b></div>
      <small>Enrollment is split across all slots. Reschedule cancelled slots to recover their share. Fee setup locks after payment or match completion.</small>
    </section>}
    {(plan||editing)&&<details className="panel" key={String(editing)} open={editing||undefined}>
      <summary>{editing?"Edit tournament enrollment":"New tournament"}</summary>
      <form onSubmit={event=>{
        event.preventDefault();
        if(editing&&t){
          if(locked||!finance)return;
          save({...state,matches:state.matches.map(m=>m.tournament?.id===t.id?
            {...m,enrollment:installments(rows,m.tournament.slot,t.count)}:m)});
          setEditing(false);setRows([]);
        }else if(plan&&name.trim()){
          const matches=tournamentMatches(name.trim(),number,state.roster,rows);
          save({...state,matches:[...matches,...state.matches],selected:matches[0].id});
        }
      }}>
        {!editing&&<div className="form-grid">
          <label className="field"><span>Tournament name</span><input required pattern=".*[^ ].*" maxLength={100} value={name} onChange={e=>setName(e.target.value)}/></label>
          <label className="field"><span>Matches</span><input required type="number" min="1" max="100" value={count} onChange={e=>setCount(e.target.value)}/></label>
        </div>}
        {finance?<><div className="expense-total"><b>Enrollment fee · {rupees(total(rows))}</b><button type="button" className="outline" disabled={!participants.length} onClick={()=>setRows([...rows,{...participants[0],amount:0,method:"offset",paid:0}])}>Add payer</button></div>
        {!state.roster.length&&<p>Add payers to the club roster in Players first. They can be reimbursed even if they don’t play.</p>}
        {rows.map((row,i)=><div className="toolbar" key={i}>
          <select aria-label="Payer" value={row.id} onChange={e=>{const p=state.roster.find(p=>p.id===e.target.value);if(p)update(i,{id:p.id,name:p.name})}}>
            {[row,...participants].map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select>
          <label className="field"><span>Paid upfront (₹)</span><input type="number" required step=".01" min=".01" value={row.amount||""} onChange={e=>update(i,{amount:Number(e.target.value)})}/></label>
          <label className="field"><span>Per match</span><select value={row.method} onChange={e=>update(i,{method:e.target.value as Enrollment["method"]})}>
            {Object.entries(modes).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
          <button type="button" className="outline" onClick={()=>setRows(rows.filter((_,j)=>j!==i))}>Remove</button>
        </div>)}</>:<p>An owner or treasurer can enter enrollment after creation.</p>}
        <button className="primary" type="submit">{editing?"Save enrollment":"Create tournament"}</button>
        {editing&&<button className="outline" type="button" onClick={()=>{setEditing(false);setRows([])}}>Cancel</button>}
      </form>
    </details>}
  </>;
}

export function EnrollmentPanel({match,finance,patch}:{match:Match;finance:boolean;patch:(changes:Partial<Match>)=>void}){
  const {enrollment,enrollmentTotal,enrollmentPending}=calculate(match);
  if(!enrollment.length)return null;
  return <section className="panel"><h2>Enrollment · {rupees(enrollmentTotal)} shared</h2>
    {enrollment.map(e=><div className="expense-total" key={e.id}>
      <div><b>{e.name} · {rupees(e.amount)}</b><br/><small>{modes[e.method]}</small>
        {e.method!=="sponsored"&&<p>{rupees(e.adjustment)} credited · {rupees(e.paid)} returned · {rupees(e.remaining)} pending</p>}</div>
      {finance&&(e.remaining>0||e.paid>0)&&<button className="outline" onClick={()=>patch({enrollment:match.enrollment?.map(p=>p.id===e.id?
        {...p,paid:e.remaining?(cents(e.paid)+cents(e.remaining))/100:0}:p)})}>
        {e.remaining?"Mark "+rupees(e.remaining)+" returned":"Undo return"}</button>}
    </div>)}
    <div className="expense-total grand"><span>Pending returns</span><b>{rupees(enrollmentPending)}</b></div>
  </section>;
}
