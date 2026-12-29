import {EnrollmentPanel,TournamentPanel} from "./Tournament";
import {useEffect,useMemo,useRef,useState} from "react";
import {CalendarDays, Users, CarFront, Wallet, LayoutDashboard, Plus, Check, Copy, MessageCircle, MapPin, Clock3, ChevronDown, Trash2, CircleCheck, AlertTriangle, Menu, X, Search, Save, ArrowUpRight, History, CheckCircle2, RefreshCw, Settings2, Shirt, Coins, UserRoundPlus, BookOpen} from "lucide-react";
import {type Availability, type Car, type Match, type Player, type State, emptyMatch, duplicateMatch, addRosterPlayers, freshState, uid, createCar, addCarToMatch, canAddCar, defaultCarExpense, calculate, rupees, dateLabel, matchLabel, paymentSummary, fixtureSummary} from "./model";
import {readRecords, writeRecords} from "./storage";
import type {StorageAdapter} from "./cloud";
import {canPlan,canFinance,roleLabel,type ClubRole} from "./invitations";
const localStorageAdapter:StorageAdapter={read:readRecords,write:writeRecords};

const tabs = [
  {name:"Overview",icon:LayoutDashboard},{name:"Players",icon:Users},{name:"Travel",icon:CarFront},{name:"Collections",icon:Wallet},{name:"WhatsApp",icon:MessageCircle}
] as const;
type Tab=typeof tabs[number]["name"];
const statuses:Availability[]=["Awaiting","Available","Maybe","Unavailable"];
const money=(v:string)=>Math.max(0,Math.round((Number(v)||0)*100)/100);
function ShieldRole({role}:{role:ClubRole}){return <p><b>{roleLabel(role)} access:</b> {role==="manager"?"Edit fixtures, squad and travel. Financial values are read-only; new cars start at ₹0 until a treasurer or owner sets the expense.":"Edit expenses, car settlement and collections. Fixture and player planning are read-only."}</p>}
function Field({label,children}:{label:string;children:React.ReactNode}) {return <label className="field"><span>{label}</span>{children}</label>}
function Stat({label,value,icon:Icon,detail,tone}:{label:string,value:string,icon:typeof Wallet,detail:string,tone?:string}){return <div className="stat"><div className="stat-top"><span>{label}</span><span className={"stat-icon "+(tone||"")}><Icon size={19}/></span></div><strong>{value}</strong><small>{detail}</small></div>}
function Avatar({name}:{name:string}) {return <span className={"avatar avatar-"+(name.charCodeAt(0)%5)}>{name.split(/\s+/).map(n=>n[0]).join("").slice(0,2).toUpperCase()}</span>}
function Pill({value}:{value:string}) {return <span className={"pill pill-"+value.toLowerCase()}>{value}</span>}
function Section({title,description,action,children}:{title:string;description?:string;action?:React.ReactNode;children:React.ReactNode}){return <section className="panel"><div className="panel-head"><div><h2>{title}</h2>{description&&<p>{description}</p>}</div>{action}</div>{children}</section>}

export default function Home({adapter=localStorageAdapter,onLeave,role="owner"}:{adapter?:StorageAdapter;onLeave?:()=>void;role?:ClubRole}={}){
  const plan=canPlan(role),finance=canFinance(role);
  const [state,setState]=useState<State|null>(null);
  const [tab,setTab]=useState<Tab>("Overview");
  const [revision,setRevision]=useState(0);
  const [saved,setSaved]=useState("");
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState("");
  const [loadError,setLoadError]=useState("");
  const [menu,setMenu]=useState(false);
  const [search,setSearch]=useState("");
  const [filter,setFilter]=useState("All");
  const [newName,setNewName]=useState("");
  const [carOwner,setCarOwner]=useState("");
  const [pendingOnly,setPendingOnly]=useState(false);
  const [summaryType,setSummaryType]=useState("payment");
  const [copied,setCopied]=useState(false);
  const [notice,setNotice]=useState("");
  const [showRoster,setShowRoster]=useState(false);
  const savingRef=useRef(false);
  const load=async()=>{
    setLoadError("");
    try{
      const data=await adapter.read();
      const current:State=data.state||freshState();
      setState(current);setRevision(data.revision);setSaved(data.state?JSON.stringify(current):"");
    }catch(e){const message=(e as Error).message;setLoadError(message);if(state)setError(message)}
  };
  useEffect(()=>{void load()},[]);
  const json=state?JSON.stringify(state):"";
  const dirty=!!state&&json!==saved;
  const currentRef=useRef({dirty,saving,revision});
  currentRef.current={dirty,saving,revision};
  useEffect(()=>{
    if(!adapter.cloud||!state||dirty||saving||error)return;
    let active=true;
    const sync=async()=>{
      try{
        const remote=await adapter.read();
        if(active&&remote.state&&remote.revision>currentRef.current.revision&&!currentRef.current.dirty&&!currentRef.current.saving){
          setState(remote.state);setRevision(remote.revision);setSaved(JSON.stringify(remote.state));
        }
      }catch(e){if(active)setError("Cloud sync: "+(e as Error).message)}
    };
    const timer=setInterval(()=>void sync(),15000);
    return()=>{active=false;clearInterval(timer)}
  },[adapter,!!state,dirty,saving,error]);
  const save=async()=>{
    if(!dirty||savingRef.current)return;
    savingRef.current=true;setSaving(true);setError("");
    const data=state;
    try{
      if (!data) return;
      const result=await adapter.write(data, revision);
      setRevision(result.revision);setSaved(JSON.stringify(data));
    }catch(e){setError((e as Error).message)}
    finally{savingRef.current=false;setSaving(false)}
  };
  useEffect(()=>{
    if(!dirty||saving||error)return;
    const timer=setTimeout(()=>{void save()},700);
    return()=>clearTimeout(timer)
  },[json,dirty,saving,error,revision]);
  useEffect(()=>{
    const listener=(e:BeforeUnloadEvent)=>{if(dirty){e.preventDefault();e.returnValue=""}};
    window.addEventListener("beforeunload",listener);
    return()=>window.removeEventListener("beforeunload",listener)
  },[dirty]);
  useEffect(()=>{if(!notice)return;const d=setTimeout(()=>setNotice(""),2600);return()=>clearTimeout(d)},[notice]);
  const m=state?.matches.find(x=>x.id===state.selected)||state?.matches[0];
  const a=useMemo(()=>m?calculate(m):null,[m]);
  const selectedCarOwner=m&&canAddCar(m,carOwner)?carOwner:"";
  const patch=(changes:Partial<Match>)=>{if(!m)return;setState(s=>s?{...s,matches:s.matches.map(x=>x.id===m.id?{...x,...changes}:x)}:s);setError("")};
  const patchPlayer=(id:string,changes:Partial<Player>)=>{if(!m)return;patch({players:m.players.map(p=>p.id===id?{...p,...changes}:p)})};
  const patchCar=(id:string,changes:Partial<Car>)=>{if(!m)return;patch({cars:m.cars.map(c=>c.id===id?{...c,...changes}:c)})};
  const select=(id:string)=>{setState(s=>s?{...s,selected:id}:s);setMenu(false);setTab("Overview");setError("");setFilter("All");setSearch("");setCarOwner("");};
  const addMatch=()=>{if(!plan||!state)return;const match=emptyMatch(state.roster);setState({...state,matches:[match,...state.matches],selected:match.id});setError("");setTab("Overview");setMenu(false);setCarOwner("")};
  const copyMatch=()=>{if(!plan||!state||!m)return;const match=duplicateMatch(m,finance);setState({...state,matches:[match,...state.matches],selected:match.id});setError("");setTab("Overview");setMenu(false);setFilter("All");setSearch("");setCarOwner("");setNotice("Match copied. Set the date and opponent.")};
  const deleteMatch=()=>{if(!plan||!state||!m||!window.confirm("Delete this fixture and all its records? This cannot be undone."))return;if(!finance&&(m.fee||m.other||m.cars.some(c=>c.reimbursement||c.reimbursed||c.method!=="offset")||m.players.some(p=>p.paid||p.payoutPaid))){setNotice("Ask the owner to delete a fixture containing financial records.");return}const matches=state.matches.filter(x=>x.id!==m.id);if(!matches.length)matches.push(emptyMatch(state.roster));setState({...state,matches,selected:matches[0].id});setTab("Overview");setError("");setCarOwner("")};
  const addPlayer=()=>{if(!plan||!state||!m)return;const name=newName.trim();if(!name)return;const existing=state.roster.find(p=>p.name.toLowerCase()===name.toLowerCase());if(m.players.some(p=>p.name.toLowerCase()===name.toLowerCase())){setNotice("This player is already on the fixture.");return}const p=existing||{id:uid(),name};setState({...state,roster:existing?state.roster:[...state.roster,p],matches:state.matches.map(x=>x.id===m.id?{...x,players:[...x.players,{...p,availability:"Awaiting",shareMatch:false,travel:"Undecided",paid:0,payoutPaid:false,note:""}]}:x)});setNewName("");setError("")};
  const addFromRoster=(people:{id:string;name:string}[])=>{if(!plan||!m)return;const next=addRosterPlayers(m,people);if(next===m)return;patch({players:next.players});setFilter("All");setSearch("")};
  const removePlayer=(p:Player)=>{if(!plan||!m||!window.confirm("Remove "+p.name+" from this fixture?"))return;if(!finance&&(p.paid||p.payoutPaid||m.cars.some(c=>c.ownerId===p.id&&(c.reimbursement||c.reimbursed||c.method!=="offset")))){setNotice("Ask the owner to remove a player with financial records.");return}const removedCars=m.cars.filter(c=>c.ownerId===p.id).map(c=>c.id);patch({players:m.players.filter(x=>x.id!==p.id).map(x=>removedCars.includes(x.travel)?{...x,travel:"Undecided"}:x),cars:m.cars.filter(c=>c.ownerId!==p.id)});if(carOwner===p.id)setCarOwner("")};
  const addCar=()=>{
    if(!plan||!m||!state||!selectedCarOwner)return;
    const car=createCar(selectedCarOwner,finance?defaultCarExpense(state):0);
    setState(prev=>prev?{...prev,matches:prev.matches.map(x=>x.id===m.id?addCarToMatch(x,car):x)}:prev);
    setCarOwner("");setError("");setNotice(finance?"Car added with "+rupees(car.reimbursement)+" expense.":"Car added. Treasurer can set the expense.");
  };
  const removeCar=(c:Car)=>{if(!plan||!m||!window.confirm("Remove this car? Its travellers will become undecided."))return;if(!finance&&(c.reimbursement||c.reimbursed||c.method!=="offset")){setNotice("Ask the owner to remove a car with financial records.");return}patch({cars:m.cars.filter(x=>x.id!==c.id),players:m.players.map(p=>p.travel===c.id?{...p,travel:"Undecided"}:p)})};
  const markAvailable=(p:Player,v:Availability)=>patchPlayer(p.id,{availability:v,...(v==="Available"?{shareMatch:true}:v==="Unavailable"?{shareMatch:false,travel:"Undecided"}:{})});
  const copy=async(text:string)=>{try{await navigator.clipboard.writeText(text);setCopied(true);setTimeout(()=>setCopied(false),2000)}catch{setNotice("Select the summary text and copy it manually.")}};
  if(!state||!m||!a)return <div className="loading"><div className="brand-mark">CC</div><h1>Cricket Club Manager</h1><p>{loadError||"Loading your club workspace…"}</p>{loadError&&<button className="primary" onClick={load}><RefreshCw size={16}/> Retry</button>}{onLeave&&<button className="outline" onClick={onLeave}>Return to clubs</button>}</div>;
  const available=m.players.filter(p=>p.availability==="Available");
  const awaiting=m.players.filter(p=>p.availability==="Awaiting"||p.availability==="Maybe");
  const unavailable=m.players.filter(p=>p.availability==="Unavailable");
  const progress=a.totalDue?Math.min(100,Math.round(a.collected/a.totalDue*100)):0;
  const summary=summaryType==="payment"?paymentSummary(m,state.clubName):fixtureSummary(m,state.clubName);
  const filtered=m.players.filter(p=>p.name.toLowerCase().includes(search.toLowerCase())&&(filter==="All"||p.availability===filter));
  const contributions=a.lines.filter(r=>r.active);
  const visibleContributions=pendingOnly?contributions.filter(r=>r.balance>0):contributions;
  const pendingReimburse=a.separatePending+a.negative+a.enrollmentPending;
  return <div className="app-shell">
    {menu&&<div className="mobile-overlay" onClick={()=>setMenu(false)}/>}
    <aside className={"sidebar "+(menu?"side-open":"")}>
      <div className="brand"><img className="brand-mark" src="/brand-mark.png" alt="" width="45" height="45"/><div><b>{state.clubName||"Cricket Club"}</b><small>Cricket Club Manager</small></div><button className="mobile-close icon-button" onClick={()=>setMenu(false)} aria-label="Close navigation"><X size={20}/></button></div>
      <button className="new-match" disabled={!plan} onClick={addMatch}><Plus size={19}/> New match</button>
      <button className="copy-match" disabled={!plan} onClick={copyMatch}><Copy size={16}/> Duplicate this match</button>
      <div className="side-label">WORKSPACE</div>
      <nav>{tabs.map(t=><button key={t.name} className={"nav-link "+(tab===t.name?"nav-active":"")} aria-current={tab===t.name?"page":undefined} onClick={()=>{setTab(t.name);setMenu(false)}}><t.icon size={19}/>{t.name}</button>)}<a className="nav-link guide-nav-link" href="/how-to-use" target="_blank" rel="noopener"><BookOpen size={19}/>How to Use<span className="visually-hidden"> (opens in a new tab)</span></a></nav>
      <div className="side-label match-label"><History size={15}/> MATCH FIXTURES</div>
      <div className="match-list">{state.matches.map(x=><button key={x.id} className={"match-item "+(x.id===m.id?"match-active":"")} onClick={()=>select(x.id)}><span className="match-icon"><CalendarDays size={17}/></span><span><b>{matchLabel(x)}</b><small>{dateLabel(x.date)} · {x.status}</small></span></button>)}</div>
      <div className="side-bottom"><div className="team-avatar">CC</div><div><b>{roleLabel(role)}</b><small>{adapter.cloud?"Cloud workspace":"Local workspace"}</small></div>{onLeave&&<button className="outline" disabled={saving} onClick={()=>{if(!dirty||window.confirm("Leave with unsaved changes? Export a backup first if needed."))onLeave()}}>Clubs</button>}</div>
    </aside>
    <main className="main">
      <header className="topbar"><div className="breadcrumbs"><button className="mobile-toggle icon-button" onClick={()=>setMenu(true)} aria-label="Open navigation"><Menu size={22}/></button><span>Matches</span><span className="slash">/</span><b>{matchLabel(m)}</b></div><div className="save-area"><span className={"save-status "+(error?"danger":"")}>{saving?"Saving…":error?"Not saved":dirty?"Unsaved changes":<><CheckCircle2 size={14}/> {adapter.cloud?"Saved to cloud":"Saved locally"}</>}</span><button className="outline save-button" disabled={!dirty||saving} onClick={save}><Save size={16}/> {error?"Retry save":"Save"}</button></div></header>
      <div className="content">
      {role!=="owner"&&<div className="tip"><ShieldRole role={role}/></div>}
      {error&&<div className="warning"><AlertTriangle size={18}/><span>{error}</span><button className="text-button" onClick={save}>Retry</button>{adapter.cloud&&<><button className="text-button" onClick={()=>{const blob=new Blob([JSON.stringify(state,null,2)],{type:"application/json"});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download="crickettclubmanager-unsaved.json";a.click();URL.revokeObjectURL(url)}}>Export backup</button><button className="text-button" onClick={()=>{if(!dirty||window.confirm("Discard unsaved edits and reload the latest cloud version?")){setError("");void load()}}}>Reload cloud records</button></>}</div>}
      <div className="page-head"><div><h1>{tab==="Overview"?"Match dashboard":tab==="Players"?"Player availability":tab==="Travel"?"Travel planner":tab==="Collections"?"Match collections":"WhatsApp summaries"}</h1><p>{tab==="Overview"?"Manage the fixture, team and match-day expenses in one place.":tab==="Players"?"Confirm availability and select who shares the match fee.":tab==="Travel"?"Assign actual travellers to cars and manage reimbursements.":tab==="Collections"?"Calculate contributions and record real payments.":"Copy the match plan or contribution tracker straight into your group."}</p></div><button className="primary" onClick={()=>{setTab("WhatsApp");setSummaryType(tab==="Overview"?"fixture":"payment")}}><MessageCircle size={17}/> Share summary</button></div>
      <div className="fixture-banner"><div className="fixture-info"><div className="fixture-tag"><CalendarDays size={16}/> {dateLabel(m.date)}<Pill value={m.status}/></div><h2>{matchLabel(m)}</h2>{m.opponent&&<p className="fixture-opponent">vs {m.opponent}</p>}<div className="fixture-meta"><span><MapPin size={17}/>{m.venue||"Venue not set"}</span><span><Clock3 size={17}/>{m.time||"Time not set"}</span><span><Shirt size={17}/>{m.dress||"Kit not set"}</span></div></div><div className="pitch-decoration"><span className="circle-field"/><span className="pitch-strip"/><span className="crease crease-one"/><span className="crease crease-two"/><span className="wicket wicket-one"/><span className="wicket wicket-two"/></div><div className="fixture-actions"><select disabled={!plan} aria-label="Fixture status" value={m.status} onChange={e=>patch({status:e.target.value as Match["status"]})}>{["Draft","Confirmed","Completed","Cancelled"].map(v=><option key={v}>{v}</option>)}</select></div></div>
      <div className="stats-grid"><Stat label="Available players" value={String(available.length)} icon={Users} detail={awaiting.length+" awaiting / maybe"} tone="green"/><Stat label="Total expenses" value={rupees(a.total)} icon={Wallet} detail={"Match "+rupees(a.feeTotal)+" · Travel "+rupees(a.travelTotal)} tone="amber"/><Stat label="Collected" value={rupees(a.collected)} icon={Coins} detail={a.lines.filter(l=>l.due>0&&l.balance===0).length+" players fully paid"} tone="green"/><Stat label="Pending collections" value={rupees(a.outstanding)} icon={Clock3} detail={a.lines.filter(l=>l.balance>0).length+" payments remaining"} tone="red"/></div>
      {a.unallocated>0&&<div className="warning"><AlertTriangle size={19}/><div><b>{rupees(a.unallocated)} needs allocation.</b> Add match-fee participants or assign actual travellers before collecting.</div></div>}
      {tab==="Overview"&&<>
        <TournamentPanel key={m.id} match={m} state={state} plan={plan} finance={finance} save={setState}/>
        <div className="overview-grid">
        <Section title="Fixture details" description="Set this week's confirmed match information." action={<button disabled={!plan||!!m.tournament} className="icon-button danger" aria-label="Delete fixture" title="Delete fixture" onClick={deleteMatch}><Trash2 size={18}/></button>}>
          <div className="form-grid">
            <label className="field full"><span>Club name</span><input disabled={role!=="owner"} value={state.clubName} onChange={e=>{setState(s=>s?{...s,clubName:e.target.value}:s);setError("")}} placeholder="Your cricket club"/></label>
            <Field label="Fixture / tournament"><input disabled={!plan} value={m.title} onChange={e=>patch({title:e.target.value})} placeholder="e.g. Sunday League"/></Field>
            <Field label="Opponent"><input disabled={!plan} value={m.opponent} onChange={e=>patch({opponent:e.target.value})} placeholder="Opponent name"/></Field>
            <Field label="Match date"><input disabled={!plan} type="date" value={m.date} onChange={e=>patch({date:e.target.value})}/></Field>
            <Field label="Start time"><input disabled={!plan} type="time" value={m.time} onChange={e=>patch({time:e.target.value})}/></Field>
            <Field label="Ground / venue"><input disabled={!plan} value={m.venue} onChange={e=>patch({venue:e.target.value})} placeholder="Ground name"/></Field>
            <Field label="Meeting point / time"><input disabled={!plan} value={m.meeting} onChange={e=>patch({meeting:e.target.value})} placeholder="e.g. Mhada bridge, 8 AM"/></Field>
            <Field label="Kit / dress code"><input disabled={!plan} value={m.dress} onChange={e=>patch({dress:e.target.value})}/></Field>
            <Field label="Fixture status"><select disabled={!plan} value={m.status} onChange={e=>patch({status:e.target.value as Match["status"]})}>{["Draft","Confirmed","Completed","Cancelled"].map(v=><option key={v}>{v}</option>)}</select></Field>
            <label className="field full"><span>Match notes</span><textarea disabled={!plan} rows={3} value={m.notes} onChange={e=>patch({notes:e.target.value})} placeholder="Tournament details, instructions or other updates"/></label>
          </div>
        </Section>
        <div className="right-stack">
        <Section title="Weekly checklist"><div className="checklist">
        {[{name:"Confirm fixture",detail:m.date?dateLabel(m.date):"Date, time and venue",ok:m.status!=="Draft"&&!!m.date&&!!m.venue,tab:"Overview"},{name:"Confirm availability",detail:available.length+" available",ok:available.length>=11,tab:"Players"},{name:"Arrange travel",detail:m.cars.length+" cars · "+a.travellers.length+" travellers",ok:available.length>0&&available.every(p=>p.travel!=="Undecided"),tab:"Travel"},{name:"Enter match expenses",detail:rupees(a.total),ok:a.feeTotal>0&&a.unallocated===0,tab:"Collections"},{name:"Collect and settle",detail:rupees(a.outstanding)+" pending",ok:a.total>0&&a.outstanding===0&&a.unallocated===0&&pendingReimburse===0,tab:"Collections"}].map(x=><button className="check-row" key={x.name} onClick={()=>setTab(x.tab as Tab)}><span className={"check-circle "+(x.ok?"done":"")}>{x.ok?<Check size={16}/>:<span/>}</span><span><b>{x.name}</b><small>{x.detail}</small></span><span className="check-link">Open <ChevronDown size={14}/></span></button>)}
        </div></Section>
        <Section title="Collection progress"><div className="progress-head"><strong>{progress}%</strong><span>{rupees(a.collected)} of {rupees(a.totalDue)}</span></div><div className="progress-track"><div style={{width:progress+"%"}}/></div><div className="progress-foot"><span>Pending <b>{rupees(a.outstanding)}</b></span><span>Reimbursements <b>{rupees(pendingReimburse)}</b></span></div><button className="outline block" onClick={()=>setTab("Collections")}>View collections</button></Section>
        </div></div>
        <Section title="Squad at a glance" description="Availability and confirmed participation for this fixture." action={<button className="outline" onClick={()=>setTab("Players")}><Users size={16}/> Manage players</button>}><div className="squad-grid"><div><b>{available.length}</b><span><i className="dot avail"/> Available</span></div><div><b>{awaiting.length}</b><span><i className="dot wait"/> Awaiting / maybe</span></div><div><b>{unavailable.length}</b><span><i className="dot no"/> Unavailable</span></div><div><b>{a.feeMembers.length}</b><span>Match fee participants</span></div></div></Section>
      </>}
      {tab==="Players"&&<Section title="Squad & availability" description="Available players are added to the fee split by default; change the Share fee checkbox for actual participants." action={<button className="outline" onClick={()=>setShowRoster(!showRoster)}><Settings2 size={16}/> Roster</button>}>
        {showRoster&&<div className="roster-box"><b>Saved club roster ({state.roster.length})</b><p>Tap a name to add the player to this match. × removes the name from future matches only.</p><button disabled={!plan||addRosterPlayers(m,state.roster)===m} className="primary small roster-add-all" onClick={()=>addFromRoster(state.roster)}><UserRoundPlus size={14}/> Add all to this match</button><div className="roster-pills">{state.roster.map(p=>{const added=addRosterPlayers(m,[p])===m;return <span className="roster-chip" key={p.id}><button disabled={!plan||added} className="outline small" aria-label={added?p.name+" is on this match":"Add "+p.name+" to this match"} onClick={()=>addFromRoster([p])}>{added?<Check size={14}/>:<Plus size={14}/>}{p.name}</button><button disabled={!plan} className="outline small" aria-label={"Remove "+p.name+" from the roster"} onClick={()=>{if(confirm("Remove "+p.name+" from the future roster?"))setState(s=>s?{...s,roster:s.roster.filter(x=>x.id!==p.id)}:s)}}><X size={14}/></button></span>})}</div></div>}
        <div className="toolbar"><div className="search"><Search size={18}/><input aria-label="Search players" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search players"/></div><select value={filter} onChange={e=>setFilter(e.target.value)} aria-label="Filter availability"><option>All</option>{statuses.map(s=><option key={s}>{s}</option>)}</select><div className="add-player"><input disabled={!plan} placeholder="Player name" aria-label="New player name" value={newName} onChange={e=>setNewName(e.target.value)} onKeyDown={e=>e.key==="Enter"&&addPlayer()}/><button disabled={!plan} className="primary" onClick={addPlayer}><UserRoundPlus size={16}/> Add player</button></div></div>
        <div className="table-wrap"><table><thead><tr><th>Player</th><th>Availability</th><th>Share match fee</th><th>Travel</th><th>Notes</th><th/></tr></thead><tbody>{filtered.map(p=><tr key={p.id}><td><div className="player-name"><Avatar name={p.name}/><b>{p.name}</b></div></td><td><select disabled={!plan} className={"availability "+p.availability.toLowerCase()} value={p.availability} aria-label={p.name+" availability"} onChange={e=>markAvailable(p,e.target.value as Availability)}>{statuses.map(v=><option key={v}>{v}</option>)}</select></td><td><label className="checkbox-cell"><input disabled={!plan} type="checkbox" checked={p.shareMatch} onChange={e=>patchPlayer(p.id,{shareMatch:e.target.checked})}/> {p.shareMatch?"Included":"Not included"}</label></td><td><select disabled={!plan} value={p.travel} onChange={e=>patchPlayer(p.id,{travel:e.target.value})} aria-label={p.name+" travel"}><option>Undecided</option><option value="Self">Self travel</option>{m.cars.map(c=><option key={c.id} value={c.id}>{m.players.find(x=>x.id===c.ownerId)?.name}'s car</option>)}</select></td><td><input disabled={!plan} className="note-input" placeholder="Optional note" value={p.note} onChange={e=>patchPlayer(p.id,{note:e.target.value})}/></td><td><button disabled={!plan} className="icon-button danger" onClick={()=>removePlayer(p)} aria-label={"Remove "+p.name}><Trash2 size={16}/></button></td></tr>)}</tbody></table>{!filtered.length&&<div className="empty">No players found. Add players above to build your squad.</div>}</div>
      </Section>}
      {tab==="Travel"&&<>
        <div className="travel-summary"><Stat label="Cars arranged" value={String(m.cars.length)} icon={CarFront} detail={rupees(defaultCarExpense(state))+" default per car"}/><Stat label="Actual travellers" value={String(a.travellers.length)} icon={Users} detail={m.players.filter(p=>p.travel==="Self").length+" self travel"}/><Stat label="Travel cost per traveller" value={a.travellers.length?rupees(a.travelTotal/a.travellers.length):"₹0"} icon={Coins} detail="Pooled car costs, exact paise split"/><Stat label="Pending reimbursements" value={rupees(pendingReimburse)} icon={Wallet} detail="Separate payments and residual credits"/></div>
        <Section title="Default car expense" description="Choose the amount for newly added cars. Existing cars and past matches keep their own editable amounts."><Field label="Default expense per new car (₹)"><input disabled={!finance} type="number" min="0" step=".01" value={defaultCarExpense(state)} onChange={e=>{setState(s=>s?{...s,defaultCarExpense:money(e.target.value)}:s);setError("")}}/></Field></Section>
        <Section title="Car assignments" description="Car costs are pooled across actual car travellers only. Edit the actual expense for each car." action={<div className="add-car"><select disabled={!plan} aria-label="Choose car owner" value={selectedCarOwner} onChange={e=>setCarOwner(e.target.value)}><option value="">Choose owner</option>{m.players.filter(p=>canAddCar(m,p.id)).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select><button className="primary" disabled={!plan||!selectedCarOwner} onClick={addCar}><Plus size={17}/> Add car</button></div>}>
        {m.cars.length===0?<div className="empty large"><CarFront size={32}/><h3>No cars arranged yet</h3><p>Choose the car owner to add a car. The current default is prefilled and can be edited independently.</p></div>:<div className="cars-grid">{m.cars.map(c=>{const owner=m.players.find(p=>p.id===c.ownerId);const riders=m.players.filter(p=>p.travel===c.id);return <div className="car-card" key={c.id}><div className="car-head"><span className="stat-icon green"><CarFront size={21}/></span><div><h3>{owner?.name||"Unknown"}'s car</h3><p>{riders.length} actual traveller{riders.length!==1?"s":""}</p></div><button disabled={!plan} className="icon-button danger" onClick={()=>removeCar(c)} aria-label="Remove car"><Trash2 size={17}/></button></div><div className="form-grid"><Field label="Car expense / reimbursement (₹)"><input disabled={!finance} type="number" min="0" step=".01" value={c.reimbursement} onChange={e=>patchCar(c.id,{reimbursement:money(e.target.value)})}/></Field><Field label="Settlement"><select disabled={!finance} value={c.method} onChange={e=>patchCar(c.id,{method:e.target.value as Car["method"],reimbursed:false})}><option value="offset">Deduct from dues</option><option value="separate">Pay separately</option></select></Field></div>{c.method==="separate"&&<label className="checkbox-cell"><input disabled={!finance} type="checkbox" checked={c.reimbursed} onChange={e=>patchCar(c.id,{reimbursed:e.target.checked})}/> Reimbursement paid</label>}<Field label="Pickup / car notes"><input disabled={!plan} value={c.note} placeholder="Optional pickup details" onChange={e=>patchCar(c.id,{note:e.target.value})}/></Field><div className="rider-list">{riders.map(p=><span className="rider" key={p.id}>{p.name}{p.id===c.ownerId?" (owner)":""}<button disabled={!plan} aria-label={"Unassign "+p.name} onClick={()=>patchPlayer(p.id,{travel:"Undecided"})}><X size={13}/></button></span>)}{!riders.length&&<small>No travellers assigned</small>}</div><select disabled={!plan} aria-label={"Add passenger to "+owner?.name+"'s car"} value="" onChange={e=>e.target.value&&patchPlayer(e.target.value,{travel:c.id})}><option value="">Assign traveller…</option>{m.players.filter(p=>p.travel!==c.id).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></div>})}</div>}
        </Section>
        <Section title="Travel list" description="Adjust any player’s actual travel mode. Self-travel and undecided players pay no car cost."><div className="table-wrap"><table><thead><tr><th>Player</th><th>Availability</th><th>Travel mode</th><th>Travel share</th></tr></thead><tbody>{m.players.filter(p=>p.availability==="Available"||p.shareMatch||p.travel!=="Undecided"||m.cars.some(c=>c.ownerId===p.id)).map(p=><tr key={p.id}><td><div className="player-name"><Avatar name={p.name}/><b>{p.name}</b></div></td><td><Pill value={p.availability}/></td><td><select disabled={!plan} value={p.travel} onChange={e=>patchPlayer(p.id,{travel:e.target.value})} aria-label={p.name+" travel"}><option>Undecided</option><option value="Self">Self travel</option>{m.cars.map(c=><option key={c.id} value={c.id}>{m.players.find(x=>x.id===c.ownerId)?.name}'s car</option>)}</select></td><td>{rupees(a.lines.find(r=>r.p.id===p.id)?.travelShare||0)}</td></tr>)}</tbody></table>{!m.players.some(p=>p.availability==="Available"||p.shareMatch||p.travel!=="Undecided")&&<div className="empty">Add and confirm available players in the Players tab to see their travel list.</div>}</div></Section>
      </>}
      {tab==="Collections"&&<>
        <EnrollmentPanel match={m} finance={finance} patch={patch}/>
        <div className="overview-grid">
        <Section title="Match expenses" description="Match fee and other shared expenses are split across included fee participants."><div className="form-grid"><Field label="Match fee (₹)"><input disabled={!finance} type="number" min="0" step=".01" value={m.fee} onChange={e=>patch({fee:money(e.target.value)})}/></Field><Field label="Other expenses (₹)"><input disabled={!finance} type="number" min="0" step=".01" value={m.other} onChange={e=>patch({other:money(e.target.value)})}/></Field><div className="mini-detail"><span>Match participants</span><strong>{a.feeMembers.length}</strong></div><div className="mini-detail"><span>Car travellers</span><strong>{a.travellers.length}</strong></div></div><div className="expense-total"><span>Travel expenses</span><b>{rupees(a.travelTotal)}</b></div><div className="expense-total grand"><span>Total expenses</span><b>{rupees(a.total)}</b></div></Section>
        <Section title="Settlement breakdown" description="Credits offset dues unless marked as separate payment."><div className="expense-total"><span>Gross expenses</span><b>{rupees(a.total)}</b></div><div className="expense-total"><span>Car and enrollment credits</span><b>{rupees(a.lines.reduce((s,l)=>s+l.credit+l.adjustment,0))}</b></div><div className="expense-total"><span>Total contribution dues</span><b>{rupees(a.totalDue)}</b></div><div className="expense-total"><span>Pending reimbursements</span><b>{rupees(pendingReimburse)}</b></div><div className="expense-total grand"><span>Pending collections</span><b>{rupees(a.outstanding)}</b></div></Section>
        </div>
        <Section title="Individual contributions" description="Mark a contribution paid or enter the actual amount received. Paid amounts remain unchanged if costs are edited." action={<button className="outline" onClick={()=>{setSummaryType("payment");setTab("WhatsApp")}}><MessageCircle size={16}/> Payment summary</button>}>
          <div className="toolbar">
            <label className="checkbox-cell">
              <input type="checkbox" checked={pendingOnly} onChange={e=>setPendingOnly(e.target.checked)}/>
              Pending payments only (including partial)
            </label>
          </div>
          <div className="table-wrap"><table><thead><tr><th>Player</th><th>Match share</th><th>Car share</th><th>Credits</th><th>Net due</th><th>Received</th><th>Status</th></tr></thead><tbody>{visibleContributions.map(r=><tr key={r.p.id}><td><div className="player-name"><Avatar name={r.p.name}/><b>{r.p.name}</b>{m.cars.some(c=>c.ownerId===r.p.id)&&<CarFront className="muted" size={16}/>}</div></td><td>{rupees(r.matchShare)}</td><td>{rupees(r.travelShare)}</td><td className="credit">{r.credit+r.adjustment?"−"+rupees(r.credit+r.adjustment):"—"}</td><td><b>{rupees(r.due)}</b>{r.payout>0&&<small className="muted block-text">Payout {rupees(r.payout)}</small>}</td><td><input disabled={!finance} className="payment-input" type="number" min="0" step=".01" aria-label={"Amount received from "+r.p.name} value={r.paid} onChange={e=>patchPlayer(r.p.id,{paid:money(e.target.value)})}/></td><td>{r.due>0?<button disabled={!finance} className={"payment-status "+(r.balance===0?"paid":r.paid>0?"partial":"pending")} onClick={()=>patchPlayer(r.p.id,{paid:r.balance===0?0:r.due})}>{r.balance===0?<CircleCheck size={17}/>:<span className="empty-check"/>}{r.balance===0?"Paid":r.paid>0?"Partial":"Pending"}</button>:<Pill value="No dues"/>}{r.overpaid>0&&<small className="block-text danger">Excess {rupees(r.overpaid)}</small>}{r.balance>0&&r.paid>0&&<small className="block-text muted">{rupees(r.balance)} due</small>}</td></tr>)}</tbody></table>
          {contributions.length>0&&!visibleContributions.length&&<div className="empty" role="status">No pending payments.</div>}
          {!contributions.length&&<div className="empty large"><Wallet size={30}/><h3>No contributions yet</h3><p>Include players and enter your match fee to calculate individual dues.</p><button className="outline" onClick={()=>setTab("Players")}>Manage players</button></div>}</div></Section>
        <Section title="Car-owner reimbursements" description="Default credit is deducted from the owner's dues; track separate reimbursements or any residual amount due.">{!m.cars.length?<div className="empty">No car reimbursements recorded.</div>:<div className="table-wrap"><table><thead><tr><th>Car owner</th><th>Reimbursement</th><th>Settlement</th><th>Status</th></tr></thead><tbody>{m.cars.map(c=><tr key={c.id}><td>{m.players.find(p=>p.id===c.ownerId)?.name}</td><td><b>{rupees(c.reimbursement)}</b></td><td>{c.method==="offset"?"Deducted from dues":"Separate payment"}</td><td>{c.method==="offset"?<Pill value="Credited"/>:<button disabled={!finance} className={"payment-status "+(c.reimbursed?"paid":"pending")} onClick={()=>patchCar(c.id,{reimbursed:!c.reimbursed})}>{c.reimbursed?"✅ Reimbursed":"⬜ Pending"}</button>}</td></tr>)}{a.lines.filter(r=>r.payout>0).map(r=><tr key={r.p.id}><td>{r.p.name}</td><td>{rupees(r.payout)}</td><td>Residual payout after credit</td><td><button disabled={!finance} className={"payment-status "+(r.p.payoutPaid?"paid":"pending")} onClick={()=>patchPlayer(r.p.id,{payoutPaid:!r.p.payoutPaid})}>{r.p.payoutPaid?"✅ Paid":"⬜ Pending"}</button></td></tr>)}</tbody></table></div>}</Section>
      </>}
      {tab==="WhatsApp"&&<div className="overview-grid whatsapp-layout"><Section title="Message preview" description="Automatically updated from this match's latest records." action={<div className="segment"><button className={summaryType==="payment"?"selected":""} onClick={()=>setSummaryType("payment")}>Payments</button><button className={summaryType==="fixture"?"selected":""} onClick={()=>setSummaryType("fixture")}>Match plan</button></div>}><div className="whatsapp-preview"><div className="whatsapp-top"><span className="wa-logo"><MessageCircle size={21}/></span><div><b>{state.clubName||"Cricket Club"}</b><small>Group message preview</small></div></div><pre className="message-bubble">{summary}</pre></div><button className="primary block" onClick={()=>copy(summary)}>{copied?<Check size={18}/>:<Copy size={18}/>} {copied?"Copied!":"Copy WhatsApp message"}</button></Section><div className="right-stack"><Section title="Summary details"><div className="expense-total"><span>Fixture</span><b>{matchLabel(m)}</b></div><div className="expense-total"><span>Included players</span><b>{a.feeMembers.length}</b></div><div className="expense-total"><span>Travel</span><b>{rupees(a.travelTotal)}</b></div><div className="expense-total"><span>Pending collections</span><b>{rupees(a.outstanding)}</b></div><div className="legend"><span>✅ Paid</span><span>⬜ Pending</span><span>🟡 Partial</span><span>🚗 Car owner</span></div><button className="outline block" onClick={()=>setTab("Collections")}>Update payments</button></Section><div className="tip"><MessageCircle size={22}/><div><b>Ready to share</b><p>Copy the message and paste it into your club WhatsApp group. Asterisks format headings in WhatsApp.</p></div></div></div></div>}
      <footer>{state.clubName||"Cricket Club"} · Match manager <span>Expenses in INR · Rounded to the nearest paise</span></footer>
      </div>
    </main>{notice&&<div className="toast" role="status"><CheckCircle2 size={18}/>{notice}</div>}
  </div>
}

