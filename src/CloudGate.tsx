import {useEffect,useMemo,useState} from "react";
import type {Session} from "@supabase/supabase-js";
import {Cloud, LogIn, LogOut, Plus, Users, RefreshCw, Copy, ShieldCheck, BookOpen, CalendarDays, Wallet, CarFront, MessageCircle} from "lucide-react";
import Home from "./App";
import {cloudRequested,supabase,listWorkspaces,createWorkspace,joinWorkspace,inviteMember,inspectInvite,revokeInvite,listMembers,listInvites,removeMember,cloudStorage,initialInvite,demoMode,type Workspace} from "./cloud";
import {readRecords} from "./storage";
import {freshState} from "./model";
import {inviteCode,inviteLink,inviteMessage,whatsappLink,roleLabel,clearInvite,captureInvite,type Member,type Invite,type InviteRole,type InviteDetails} from "./invitations";
import {demoAccounts,demoSignIn} from "./preview-demo";

const message=(e:unknown)=>e instanceof Error?e.message:typeof e==="object"&&e&&"message" in e?String(e.message):"An unexpected error occurred.";
export default function CloudGate(){
  const [session,setSession]=useState<Session|null>(null);
  const [ready,setReady]=useState(false),[email,setEmail]=useState(""),[password,setPassword]=useState("");
  const [mode,setMode]=useState<"signin"|"signup"|"reset"|"recovery">("signin");
  const [busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
  const [clubs,setClubs]=useState<Workspace[]>([]),[selected,setSelected]=useState("");
  const [name,setName]=useState(""),[importLocal,setImportLocal]=useState(false),[joinCode,setJoinCode]=useState(initialInvite);
  const [members,setMembers]=useState<Member[]>([]),[managing,setManaging]=useState("");
  const [invites,setInvites]=useState<Invite[]>([]),[inviteRole,setInviteRole]=useState<InviteRole>("manager");
  const [details,setDetails]=useState<InviteDetails|null>(null);
  const [checkedCode,setCheckedCode]=useState("");
  const selectedRole=clubs.find(c=>c.id===selected)?.role;
  const managedClub=clubs.find(c=>c.id===managing);
  const loadAccess=async(club:string)=>{const [m,i]=await Promise.all([listMembers(club),listInvites(club)]);setMembers(m);setInvites(i);setManaging(club)};
  const dismissInvite=()=>{clearInvite();setJoinCode("");setDetails(null);setCheckedCode("")};
  useEffect(()=>{
    const onLink=()=>{if(new URLSearchParams(window.location.hash.slice(1)).has("invite")){setJoinCode(captureInvite());setDetails(null);setCheckedCode("");setSelected("");}};
    window.addEventListener("hashchange",onLink);return()=>window.removeEventListener("hashchange",onLink);
  },[]);
  const adapter=useMemo(()=>selected?cloudStorage(selected):undefined,[selected]);
  useEffect(()=>{
    if(!supabase)return;
    let live=true;
    supabase.auth.getSession().then(({data,error})=>{if(live){setSession(data.session);setReady(true);if(error)setError(error.message)}});
    const {data:{subscription}}=supabase.auth.onAuthStateChange((event,s)=>{
      setSession(s);setReady(true);
      if(event==="PASSWORD_RECOVERY")setMode("recovery");
      if(!s){setSelected("");setClubs([]);setInvites([]);setManaging("");setMembers([]);}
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
  const review=()=>run(async()=>{const code=inviteCode(joinCode);if(!code)throw Error("Enter a valid invitation link or code.");setDetails(null);setCheckedCode("");const info=await inspectInvite(code);if(!info)throw Error("Invitation expired, revoked, already used, or invalid.");setDetails(info);setCheckedCode(code)});
  const join=()=>run(async()=>{if(!details||!checkedCode||checkedCode!==inviteCode(joinCode))throw Error("Review the invitation first.");const id=await joinWorkspace(checkedCode);dismissInvite();await refresh();setSelected(id);setNotice("Joined club successfully.")});
  const signOut=()=>run(async()=>{const {error}=await supabase!.auth.signOut();if(error)throw error;setSelected("");setClubs([]);setInvites([]);setManaging("");setMembers([])});
  if(!cloudRequested)return <Home/>;
  if(!supabase)return <div className="loading"><h1>Cloud configuration required</h1><p>Set the Supabase URL and publishable key in the hosting environment. Do not use a secret key.</p><a className="outline help-entry" href="/how-to-use"><BookOpen size={18}/> How to Use</a></div>;
  if(!ready)return <div className="loading"><Cloud/><p>Checking secure session…</p><a className="outline help-entry" href="/how-to-use"><BookOpen size={18}/> How to Use</a></div>;
  if(session&&selected&&selectedRole&&adapter&&mode!=="recovery")return <Home key={session.user.id+":"+selected} adapter={adapter} role={selectedRole} onLeave={()=>{setSelected("");void refresh()}}/>;
  if(!session||mode==="recovery")return <div className="cloud-landing auth-landing"><div className="auth-layout">
    <aside className="auth-intro" aria-label="About Cricket Club Manager">
      <div className="auth-intro-brand"><img src="/brand-mark.png" alt="" width="48" height="48"/></div>
      <div className="auth-intro-copy"><h2>Make every match<br/>run smoothly.</h2><p>Plan fixtures, organise your squad and settle match-day expenses in one private club workspace.</p></div>
      <div className="auth-features">
        <div><CalendarDays size={22}/><span><b>Match planning</b><small>Fixtures and player availability</small></span></div>
        <div><CarFront size={22}/><span><b>Travel coordination</b><small>Car assignments and reimbursement</small></span></div>
        <div><Wallet size={22}/><span><b>Payment tracking</b><small>Fair contributions and pending dues</small></span></div>
      </div>
      <p className="auth-intro-private"><ShieldCheck size={17}/> Private workspaces for owners, managers and treasurers</p>
    </aside>
    <div className="cloud-card auth-card"><div className="cloud-brand"><img className="brand-mark" src="/brand-mark.png" alt="" width="45" height="45"/><div><h1>Cricket Club Manager</h1><p>Private club workspaces</p></div></div>
    <a className="outline block help-entry" href="/how-to-use"><BookOpen size={18}/> How to Use</a>
    <h2>{mode==="signup"?"Create your account":mode==="reset"?"Reset your password":mode==="recovery"?"Choose a new password":"Sign in"}</h2>
    {joinCode&&<p className="cloud-notice">You have a club invitation. Sign in or create an account to review and accept it.</p>}
    {demoMode?<div className="cloud-section"><b>Isolated preview — sample accounts only</b><p>Invites and records stay in this browser. Do not enter real credentials or send demo links to others.</p>{demoAccounts.map(a=><button key={a.id} className="outline block" onClick={()=>demoSignIn(a.id)}>{a.label}</button>)}</div>:<form onSubmit={e=>{e.preventDefault();void authenticate()}}>
      {mode!=="recovery"&&<label className="field"><span>Email</span><input type="email" autoComplete="email" required value={email} onChange={e=>setEmail(e.target.value)}/></label>}
      {mode!=="reset"&&<label className="field"><span>Password</span><input type="password" minLength={mode==="signup"||mode==="recovery"?8:undefined} autoComplete={mode==="signin"?"current-password":"new-password"} required value={password} onChange={e=>setPassword(e.target.value)}/></label>}
      <button type="submit" className="primary block" disabled={busy}><LogIn size={17}/>{busy?"Working…":mode==="signup"?"Create account":mode==="reset"?"Send recovery email":mode==="recovery"?"Update password":"Sign in"}</button>
    </form>}
    {notice&&<p role="status" className="cloud-notice">{notice}</p>}{error&&<p role="alert" className="cloud-error">{error}</p>}
    {!demoMode&&mode!=="recovery"&&<div className="cloud-actions"><button className="text-button" onClick={()=>{setMode(mode==="signin"?"signup":"signin");setError("");setNotice("")}}>{mode==="signin"?"Create account":"Back to sign in"}</button>{mode==="signin"&&<button className="text-button" onClick={()=>{setMode("reset");setError("");setNotice("")}}>Forgot password?</button>}</div>}
  </div></div></div>;
  return <div className="cloud-landing"><div className="cloud-card club-card">
    <div className="cloud-brand"><img className="brand-mark" src="/brand-mark.png" alt="" width="45" height="45"/><div><h1>Club workspaces</h1><p>{session.user.email}</p></div><button className="outline" disabled={busy} onClick={signOut}><LogOut size={16}/> Sign out</button></div>
    <a className="outline block help-entry" href="/how-to-use"><BookOpen size={18}/> How to Use</a>
    {demoMode&&<p className="cloud-notice">Isolated demo preview: synthetic records only. Sign out to switch demo accounts in this browser.</p>}
    {error&&<p role="alert" className="cloud-error">{error}</p>}{notice&&<p role="status" className="cloud-notice">{notice}</p>}
    <div className="cloud-section"><div className="cloud-title"><h2>Your clubs</h2><button className="outline" onClick={()=>void refresh()}><RefreshCw size={15}/> Refresh</button></div>
    {clubs.length===0&&<p className="muted">Create a club or join using an invitation from its owner.</p>}
    {clubs.map(c=><div className="cloud-club-row" key={c.id}><button className="cloud-club-open" onClick={()=>setSelected(c.id)}><b>{c.name}</b><small>{roleLabel(c.role)}</small></button>{c.role==="owner"&&<button className="outline" disabled={busy} onClick={()=>void run(async()=>{await loadAccess(c.id)})}><Users size={16}/> Manage</button>}</div>)}</div>
    {managing&&managedClub?.role==="owner"&&<div className="cloud-section">
    <div className="cloud-title"><h2>Members &amp; invitations · {managedClub.name}</h2><button className="outline" disabled={busy} onClick={()=>void run(()=>loadAccess(managing))}><RefreshCw size={15}/> Refresh</button></div>
    <p>Choose a role. Links are private, single-use, revocable and valid for 48 hours.</p>
    <label className="field"><span>Invitation role</span><select value={inviteRole} onChange={e=>setInviteRole(e.target.value as InviteRole)}><option value="manager">Manager — fixtures, players and travel</option><option value="treasurer">Treasurer — expenses and payments</option></select></label>
    <button className="primary block" disabled={busy} onClick={()=>void run(async()=>{await inviteMember(managing,inviteRole);await loadAccess(managing)})}>Create invitation</button>
    <h3>Pending invitations</h3>
    {!invites.length&&<p className="muted">No pending invitations.</p>}
    {invites.map(i=><div key={i.code} className="cloud-section"><b>{roleLabel(i.role)}</b><p className="muted">Expires {new Date(i.expires_at).toLocaleString()}</p><label className="field"><span>Private invitation link</span><input readOnly value={inviteLink(window.location.origin,i.code)}/></label><div className="cloud-actions"><a className="primary" href={whatsappLink(inviteMessage(window.location.origin,managedClub.name,i.role,i.code))} target="_blank" rel="noopener noreferrer"><MessageCircle size={16}/> Share via WhatsApp</a><button className="outline" onClick={()=>void run(async()=>{await navigator.clipboard.writeText(inviteLink(window.location.origin,i.code));setNotice("Copied private invitation link.")})}><Copy size={16}/> Copy link</button><button className="outline" disabled={busy} onClick={()=>void run(async()=>{await revokeInvite(managing,i.code);await loadAccess(managing)})}>Revoke</button></div></div>)}
    <h3>Active members</h3>
    {members.map(m=><div className="cloud-club-row" key={m.user_id}><span>{m.email}<small className="block-text muted">{roleLabel(m.role)}</small></span>{m.role!=="owner"&&<button className="outline" disabled={busy} onClick={()=>{if(window.confirm("Remove this member’s access? All pending invitations for this club will also be revoked."))void run(async()=>{await removeMember(managing,m.user_id);await loadAccess(managing)})}}>Remove access</button>}</div>)}
    <button className="text-button" onClick={()=>{setManaging("");setMembers([]);setInvites([])}}>Close access manager</button></div>}
    <div className="cloud-columns"><form className="cloud-section" onSubmit={e=>{e.preventDefault();void create()}}><h2><Plus size={18}/> Create a club</h2><label className="field"><span>Club name</span><input required maxLength={120} value={name} onChange={e=>setName(e.target.value)} placeholder="e.g. OneSide CC"/></label><label className="cloud-check"><input type="checkbox" checked={importLocal} onChange={e=>setImportLocal(e.target.checked)}/> Import records saved on this browser into the new club</label><button className="primary block" type="submit" disabled={demoMode||busy||!name.trim()}>Create club</button></form>
    <form className="cloud-section" onSubmit={e=>{e.preventDefault();void review()}}><h2><Users size={18}/> Join a club</h2><label className="field"><span>Invitation link or code</span><input required value={joinCode} onChange={e=>{setJoinCode(e.target.value);setDetails(null);setCheckedCode("")}} placeholder="Paste private invitation link or code"/></label><button className="outline block" type="submit" disabled={busy||!joinCode.trim()}>Review invitation</button>
    {details&&<div className="cloud-section"><h3>{details.club_name}</h3><p>Join as <b>{roleLabel(details.role)}</b> with {session.user.email}.</p><p className="muted">Expires {new Date(details.expires_at).toLocaleString()}</p><button className="primary block" type="button" disabled={busy} onClick={join}>Accept invitation</button></div>}
    {joinCode&&<button className="text-button" type="button" onClick={dismissInvite}>Dismiss invitation</button>}</form></div>
    <p className="cloud-footnote"><ShieldCheck size={16}/> Club records are private to signed-in club members.</p>
  </div></div>;
}

