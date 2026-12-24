import {useEffect,useMemo,useState} from "react";
import type {Session} from "@supabase/supabase-js";
import {Cloud, LogIn, LogOut, Plus, Users, RefreshCw, Copy, ShieldCheck, BookOpen, CalendarDays, Wallet, CarFront} from "lucide-react";
import Home from "./App";
import {cloudRequested,supabase,listWorkspaces,createWorkspace,joinWorkspace,inviteManager,revokeInvite,listManagers,removeManager,cloudStorage,type Workspace} from "./cloud";
import {readRecords} from "./storage";
import {freshState} from "./model";

const message=(e:unknown)=>e instanceof Error?e.message:typeof e==="object"&&e&&"message" in e?String(e.message):"An unexpected error occurred.";
export default function CloudGate(){
  const [session,setSession]=useState<Session|null>(null);
  const [ready,setReady]=useState(false),[email,setEmail]=useState(""),[password,setPassword]=useState("");
  const [mode,setMode]=useState<"signin"|"signup"|"reset"|"recovery">("signin");
  const [busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
  const [clubs,setClubs]=useState<Workspace[]>([]),[selected,setSelected]=useState("");
  const [name,setName]=useState(""),[importLocal,setImportLocal]=useState(false),[joinCode,setJoinCode]=useState("");
  const [members,setMembers]=useState<{user_id:string;email:string}[]>([]),[managing,setManaging]=useState("");
  const [invite,setInvite]=useState<{club:string;code:string}|null>(null);
  const adapter=useMemo(()=>selected?cloudStorage(selected):undefined,[selected]);
  useEffect(()=>{
    if(!supabase)return;
    let live=true;
    supabase.auth.getSession().then(({data,error})=>{if(live){setSession(data.session);setReady(true);if(error)setError(error.message)}});
    const {data:{subscription}}=supabase.auth.onAuthStateChange((event,s)=>{
      setSession(s);setReady(true);
      if(event==="PASSWORD_RECOVERY")setMode("recovery");
      if(!s){setSelected("");setClubs([]);setInvite(null);setManaging("");setMembers([]);}
    });
    return()=>{live=false;subscription.unsubscribe()};
  },[]);
  const refresh=async()=>{
    try{setClubs(await listWorkspaces());setError("")}catch(e){setError(message(e))}
  };
  useEffect(()=>{if(session?.user.id)void refresh()},[session?.user.id]);
  const run=async(fn:()=>Promise<void>)=>{setBusy(true);setError("");setNotice("");try{await fn()}catch(e){setError(message(e))}finally{setBusy(false)}};
  const authenticate=()=>run(async()=>{
    if(!supabase)return;
    if(mode==="reset"){
      const {error}=await supabase.auth.resetPasswordForEmail(email.trim(),{redirectTo:window.location.origin});
      if(error)throw error;
      setNotice("If this account exists, a recovery email will be sent.");
    }else if(mode==="recovery"){
      const {error}=await supabase.auth.updateUser({password});
      if(error)throw error;
      setPassword("");setMode("signin");setNotice("Password updated.");
    }else if(mode==="signup"){
      const {data,error}=await supabase.auth.signUp({email:email.trim(),password,options:{emailRedirectTo:window.location.origin}});
      if(error)throw error;
      setPassword("");if(!data.session)setNotice("Check your inbox to confirm your email, then sign in.");
    }else{
      const {error}=await supabase.auth.signInWithPassword({email:email.trim(),password});
      if(error)throw error;setPassword("");
    }
  });
  const create=()=>run(async()=>{
    const local=importLocal?readRecords().state:null;
    const workspace={...(local||freshState()),clubName:name.trim()};
    const id=await createWorkspace(workspace);
    await refresh();setSelected(id);setName("");setImportLocal(false);
  });
  const join=()=>run(async()=>{const id=await joinWorkspace(joinCode);await refresh();setJoinCode("");setSelected(id)});
  const signOut=()=>run(async()=>{const {error}=await supabase!.auth.signOut();if(error)throw error;setSelected("");setClubs([]);setInvite(null);setManaging("");setMembers([])});
  if(!cloudRequested)return <Home/>;
  if(!supabase)return <div className="loading"><h1>Cloud configuration required</h1><p>Set the Supabase URL and publishable key in the hosting environment. Do not use a secret key.</p><a className="outline help-entry" href="/how-to-use"><BookOpen size={18}/> How to Use</a></div>;
  if(!ready)return <div className="loading"><Cloud/><p>Checking secure session…</p><a className="outline help-entry" href="/how-to-use"><BookOpen size={18}/> How to Use</a></div>;
  if(session&&selected&&adapter&&mode!=="recovery")return <Home key={session.user.id+":"+selected} adapter={adapter} onLeave={()=>{setSelected("");void refresh()}}/>;
  if(!session||mode==="recovery")return <div className="cloud-landing auth-landing"><div className="auth-layout">
    <aside className="auth-intro" aria-label="About Cricket Club Manager">
      <div className="auth-intro-brand"><img src="/brand-mark.png" alt="" width="48" height="48"/></div>
      <div className="auth-intro-copy"><h2>Make every match<br/>run smoothly.</h2><p>Plan fixtures, organise your squad and settle match-day expenses in one private club workspace.</p></div>
      <div className="auth-features">
        <div><CalendarDays size={22}/><span><b>Match planning</b><small>Fixtures and player availability</small></span></div>
        <div><CarFront size={22}/><span><b>Travel coordination</b><small>Car assignments and reimbursement</small></span></div>
        <div><Wallet size={22}/><span><b>Payment tracking</b><small>Fair contributions and pending dues</small></span></div>
      </div>
      <p className="auth-intro-private"><ShieldCheck size={17}/> Private workspaces for club owners and managers</p>
    </aside>
    <div className="cloud-card auth-card"><div className="cloud-brand"><img className="brand-mark" src="/brand-mark.png" alt="" width="45" height="45"/><div><h1>Cricket Club Manager</h1><p>Private club workspaces</p></div></div>
    <a className="outline block help-entry" href="/how-to-use"><BookOpen size={18}/> How to Use</a>
    <h2>{mode==="signup"?"Create your account":mode==="reset"?"Reset your password":mode==="recovery"?"Choose a new password":"Sign in"}</h2>
    <form onSubmit={e=>{e.preventDefault();void authenticate()}}>
      {mode!=="recovery"&&<label className="field"><span>Email</span><input type="email" autoComplete="email" required value={email} onChange={e=>setEmail(e.target.value)}/></label>}
      {mode!=="reset"&&<label className="field"><span>Password</span><input type="password" minLength={mode==="signup"||mode==="recovery"?8:undefined} autoComplete={mode==="signin"?"current-password":"new-password"} required value={password} onChange={e=>setPassword(e.target.value)}/></label>}
      <button type="submit" className="primary block" disabled={busy}><LogIn size={17}/>{busy?"Working…":mode==="signup"?"Create account":mode==="reset"?"Send recovery email":mode==="recovery"?"Update password":"Sign in"}</button>
    </form>
    {notice&&<p role="status" className="cloud-notice">{notice}</p>}{error&&<p role="alert" className="cloud-error">{error}</p>}
    {mode!=="recovery"&&<div className="cloud-actions"><button className="text-button" onClick={()=>{setMode(mode==="signin"?"signup":"signin");setError("");setNotice("")}}>{mode==="signin"?"Create account":"Back to sign in"}</button>{mode==="signin"&&<button className="text-button" onClick={()=>{setMode("reset");setError("");setNotice("")}}>Forgot password?</button>}</div>}
  </div></div></div>;
  return <div className="cloud-landing"><div className="cloud-card club-card">
    <div className="cloud-brand"><img className="brand-mark" src="/brand-mark.png" alt="" width="45" height="45"/><div><h1>Club workspaces</h1><p>{session.user.email}</p></div><button className="outline" disabled={busy} onClick={signOut}><LogOut size={16}/> Sign out</button></div>
    <a className="outline block help-entry" href="/how-to-use"><BookOpen size={18}/> How to Use</a>
    {error&&<p role="alert" className="cloud-error">{error}</p>}{notice&&<p role="status" className="cloud-notice">{notice}</p>}
    <div className="cloud-section"><div className="cloud-title"><h2>Your clubs</h2><button className="outline" onClick={()=>void refresh()}><RefreshCw size={15}/> Refresh</button></div>
    {clubs.length===0&&<p className="muted">Create a club or join using an invitation from its owner.</p>}
    {clubs.map(c=><div className="cloud-club-row" key={c.id}><button className="cloud-club-open" onClick={()=>setSelected(c.id)}><b>{c.name}</b><small>{c.role==="owner"?"Owner":"Manager"}</small></button>{c.role==="owner"&&<button className="outline" disabled={busy} onClick={()=>void run(async()=>{setMembers(await listManagers(c.id));setManaging(c.id)})}><Users size={16}/> Manage</button>}</div>)}</div>
    {managing&&<div className="cloud-section"><h2>Manage club access</h2><p>Invites are single-use, valid for 24 hours and give full manager access to that club's fixtures and collections.</p><button className="outline" disabled={busy} onClick={()=>void run(async()=>setInvite({club:managing,code:await inviteManager(managing)}))}>Generate manager invitation</button>
    {invite?.club===managing&&<div className="cloud-invite"><input readOnly aria-label="Invitation code" value={invite.code} /><button className="outline" onClick={()=>void run(async()=>{await navigator.clipboard.writeText(invite.code);setNotice("Copied invitation code.")})}><Copy size={16}/> Copy</button><button className="outline" disabled={busy} onClick={()=>void run(async()=>{await revokeInvite(invite.club,invite.code);setInvite(null)})}>Revoke</button></div>}
    {members.map(m=><div className="cloud-club-row" key={m.user_id}><span>{m.email}</span><button className="outline" disabled={busy} onClick={()=>{if(window.confirm("Revoke this manager’s access?"))void run(async()=>{await removeManager(managing,m.user_id);setMembers(await listManagers(managing))})}}>Remove access</button></div>)}
    <button className="text-button" onClick={()=>{setManaging("");setMembers([]);setInvite(null)}}>Close access manager</button></div>}
    <div className="cloud-columns"><form className="cloud-section" onSubmit={e=>{e.preventDefault();void create()}}><h2><Plus size={18}/> Create a club</h2><label className="field"><span>Club name</span><input required maxLength={120} value={name} onChange={e=>setName(e.target.value)} placeholder="e.g. OneSide CC"/></label><label className="cloud-check"><input type="checkbox" checked={importLocal} onChange={e=>setImportLocal(e.target.checked)}/> Import records saved on this browser into the new club</label><button className="primary block" type="submit" disabled={busy||!name.trim()}>Create club</button></form>
    <form className="cloud-section" onSubmit={e=>{e.preventDefault();void join()}}><h2><Users size={18}/> Join a club</h2><label className="field"><span>Invitation code</span><input required value={joinCode} onChange={e=>setJoinCode(e.target.value)} placeholder="Paste invitation code"/></label><button className="outline block" type="submit" disabled={busy||!joinCode.trim()}>Join club</button></form></div>
    <p className="cloud-footnote"><ShieldCheck size={16}/> Club records are private to signed-in club members.</p>
  </div></div>;
}
