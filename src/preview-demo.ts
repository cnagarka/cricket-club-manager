import type {Session} from "@supabase/supabase-js";
import {freshState,type State} from "./model";
import type {InviteRole,Invite,Member,InviteDetails} from "./invitations";
export const demoMode=import.meta.env.VITE_CCM_DEMO==="true";
const KEY="ccm-isolated-invite-demo-v1";
type DemoClub={id:string;name:string;state:State;revision:number;members:Member[];invites:Invite[]};
const owner="demo-owner", guest="demo-guest", third="demo-treasurer";
const email=(id:string)=>id+"@example.invalid";
const account=(id:string)=>({user:{id,email:email(id)}} as Session);
let actor=demoMode?(sessionStorage.getItem(KEY+".actor")||""):"";
let listeners:((event:string,s:Session|null)=>void)[]=[];
const initial=():DemoClub=>{const state=freshState();state.clubName="Demo Cricket Club";return {id:"demo-club",name:state.clubName,state,revision:1,members:[{user_id:owner,email:email(owner),role:"owner"}],invites:[]}};
const db=():DemoClub=>JSON.parse(localStorage.getItem(KEY)||"null")||initial();
const write=(club:DemoClub)=>localStorage.setItem(KEY,JSON.stringify(club));
export const demoAccounts=[{id:owner,label:"Demo owner"},{id:guest,label:"Demo manager"},{id:third,label:"Demo treasurer"}];
export function demoSignIn(id:string){actor=id;sessionStorage.setItem(KEY+".actor",id);listeners.forEach(f=>f("SIGNED_IN",account(id)))}
export const demoAuth={
  getSession:async()=>({data:{session:actor?account(actor):null},error:null}),
  onAuthStateChange:(fn:(event:string,s:Session|null)=>void)=>{listeners.push(fn);return {data:{subscription:{unsubscribe:()=>{listeners=listeners.filter(f=>f!==fn)}}}}},
  signOut:async()=>{actor="";sessionStorage.removeItem(KEY+".actor");listeners.forEach(f=>f("SIGNED_OUT",null));return {error:null}}
};
const member=(c:DemoClub)=>c.members.find(m=>m.user_id===actor);
function requireOwner(c:DemoClub){if(member(c)?.role!=="owner")throw Error("Only the owner can manage access")}
export function demoWorkspaces(){const c=db(),m=member(c);return m?[{id:c.id,name:c.name,role:m.role,revision:c.revision}]:[]}
export function demoRead(id:string){const c=db();if(id!==c.id||!member(c))throw Error("Club access denied");return {state:c.state,revision:c.revision}}
export function demoWrite(id:string,state:State,revision:number){const c=db();if(id!==c.id||!member(c))throw Error("Club access denied");if(c.revision!==revision)throw Error("Reload the workspace");c.state=state;c.name=state.clubName;c.revision++;write(c);return {revision:c.revision}}
export function demoRpc(name:string,p:Record<string,unknown>):unknown{
  const c=db();
  if(!actor)throw Error("Sign in first");
  const code=String(p.p_code||"");
  const live=c.invites.filter(i=>Date.parse(i.expires_at)>Date.now());
  switch(name){
    case "ccm_create_club": throw Error("Preview uses one synthetic club. Choose Demo owner to manage it.");
    case "ccm_invite_member": {requireOwner(c);const role=p.p_role as InviteRole;if(role!=="manager"&&role!=="treasurer")throw Error("Invalid role");const i={code:crypto.randomUUID(),role,expires_at:new Date(Date.now()+48*3600000).toISOString()};c.invites.push(i);write(c);return i.code}
    case "ccm_inspect_invite": {const i=live.find(x=>x.code===code);return i?[{club_name:c.name,role:i.role,expires_at:i.expires_at} satisfies InviteDetails]:[]}
    case "ccm_join_club": {const i=live.find(x=>x.code===code);if(!i||member(c))throw Error("Invitation invalid or already a member");c.members.push({user_id:actor,email:email(actor),role:i.role});c.invites=c.invites.filter(x=>x.code!==code);write(c);return c.id}
    case "ccm_list_members":requireOwner(c);return c.members;
    case "ccm_list_invites":requireOwner(c);return live;
    case "ccm_revoke_invite":requireOwner(c);c.invites=c.invites.filter(x=>x.code!==code);write(c);return null;
    case "ccm_remove_member":requireOwner(c);c.members=c.members.filter(m=>m.role==="owner"||m.user_id!==p.p_user);c.invites=[];write(c);return null;
    default:throw Error("Unavailable in preview");
  }
}
