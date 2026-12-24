import {useState} from "react";
import {ArrowUpRight,Link2,Users} from "lucide-react";
import type {Match,RosterPlayer} from "./model";
import {scorecardUrl,previewSquad,importable,type ImportStatus} from "./scorecard-import";
const statusLabels:Record<ImportStatus,string>={new:"New player",roster:"Saved roster · reuse",fixture:"Already on fixture · skip",duplicate:"Duplicate paste · skip",ambiguous:"Conflicting roster · skip",invalid:"Not a name · skip"};

export function ScorecardLink({match,editable,onAttach}:{match:Match;editable:boolean;onAttach:(input:string)=>void}){
  const [input,setInput]=useState("");
  const [error,setError]=useState("");
  const saved=scorecardUrl(match.scorecardUrl||"");
  return <section className="panel scorecard-panel">
    <div className="panel-head"><div><h2><Link2 size={18}/> CricHeroes scorecard</h2><p>Attach a scorecard shared on WhatsApp to this fixture.</p></div></div>
    {saved?<div className="scorecard-saved"><a href={saved} target="_blank" rel="noopener noreferrer">View full scorecard <ArrowUpRight size={16}/></a>{editable&&<button className="outline small" onClick={()=>{onAttach("");setInput("");setError("")}}>Remove link</button>}</div>:<p className="scorecard-help">No scorecard attached.</p>}
    {editable&&<form onSubmit={e=>{e.preventDefault();if(!scorecardUrl(input)){setError("Paste exactly one valid HTTPS CricHeroes scorecard link.");return}onAttach(input);setInput("");setError("")}}>
      <label className="field"><span>WhatsApp scorecard link</span><textarea value={input} maxLength={4096} rows={2} placeholder="View Full Scorecard: https://chshare.link/scorecard/…" onChange={e=>{setInput(e.target.value);setError("")}}/></label>
      {error&&<p role="alert" className="scorecard-error">{error}</p>}
      <button type="submit" className="primary" disabled={!input.trim()}>{saved?"Replace scorecard":"Attach scorecard"}</button>
    </form>}
    <p className="scorecard-help">Opens on CricHeroes. No match or player data is fetched automatically.</p>
  </section>;
}
export function SquadImport({match,roster,onImport}:{match:Match;roster:RosterPlayer[];onImport:(input:string,save:boolean)=>void}){
  const [open,setOpen]=useState(false),[input,setInput]=useState(""),[reviewed,setReviewed]=useState(false),[save,setSave]=useState(false);
  let rows:ReturnType<typeof previewSquad>=[],error="";
  try{rows=previewSquad(input,match,roster)}catch(e){error=(e as Error).message}
  const count=rows.filter(importable).length;
  return <div className="squad-import">
    <button className="outline" aria-expanded={open} onClick={()=>setOpen(!open)}><Users size={16}/> Import squad</button>
    {open&&<div className="squad-import-body">
      <label className="field"><span>Paste your club's player names</span><textarea rows={5} maxLength={12000} placeholder={"1. Player One\n2. Player Two\n3. Player Three"} value={input} onChange={e=>{setInput(e.target.value);setReviewed(false)}}/></label>
      <p className="scorecard-help">Names only, one per line or separated by commas. Copy your own team's squad, not the full scorecard.</p>
      {error&&<p role="alert" className="scorecard-error">{error}</p>}
      <button className="outline" disabled={!rows.length||!!error} onClick={()=>setReviewed(true)}>Preview squad</button>
      {reviewed&&!error&&<div className="squad-review">
        <p role="status"><b>{count} to add</b> · {rows.length-count} skipped</p>
        <ul className="squad-preview-list">{rows.map((r,i)=><li key={i}><span>{r.name}</span><small className={importable(r)?"import-ok":"import-skip"}>{statusLabels[r.status]}</small></li>)}</ul>
        <label className="checkbox-cell"><input type="checkbox" checked={save} onChange={e=>setSave(e.target.checked)}/> Also add new names to saved club roster</label>
        <p className="scorecard-help">Added players start Awaiting, with no fee share or travel assignment. Existing players, payments and cars are unchanged. Names that collide are skipped; use distinct names for different people.</p>
        <button className="primary" disabled={!count} onClick={()=>{onImport(input,save);setInput("");setReviewed(false);setSave(false);setOpen(false)}}>Import {count} {count===1?"player":"players"}</button>
      </div>}
    </div>}
  </div>;
}
