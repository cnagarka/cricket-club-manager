import {Copy} from "lucide-react";
import {type Match, seasonDues, duesSummary, rupees, dateLabel} from "./model";

export function SeasonDues({matches,clubName,copied,onCopy}:{matches:Match[];clubName:string;copied:boolean;onCopy:(text:string)=>void}) {
  const d=seasonDues(matches);
  return <section className="panel">
    <div className="panel-head"><div><h2>Pending by player</h2><p>{rupees(d.totalOwes)} to collect · {rupees(d.totalClubOwes)} to reimburse. Cancelled matches are not counted.</p></div><button className="outline" disabled={!d.totalOwes} onClick={()=>onCopy(duesSummary(matches,clubName))}><Copy size={16}/> {copied?"Copied":"Copy for WhatsApp"}</button></div>
    {!d.players.length?<div className="empty">No pending dues or reimbursements.</div>:<div className="table-wrap"><table><thead><tr><th>Player</th><th>Owes the club</th><th>Club owes player</th><th>Unpaid matches</th></tr></thead><tbody>{d.players.map(p=><tr key={p.name}><td><b>{p.name}</b></td><td>{p.owes?rupees(p.owes):"—"}</td><td>{p.clubOwes?rupees(p.clubOwes):"—"}</td><td>{p.unpaid.map((u,i)=><span className="block-text" key={i}>{u.label} · {dateLabel(u.date)} · {rupees(u.amount)}</span>)}</td></tr>)}</tbody></table></div>}
  </section>;
}
