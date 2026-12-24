import {createClient} from "@supabase/supabase-js";
import type { State } from "./model";
import {captureInvite,type ClubRole,type InviteRole,type Invite,type InviteDetails,type Member} from "./invitations";
import {demoMode,demoAuth,demoWorkspaces,demoRead,demoWrite,demoRpc} from "./preview-demo";
export const initialInvite=captureInvite();
export {demoMode};
const url = import.meta.env.VITE_SUPABASE_URL?.trim();
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();
export const cloudRequested = demoMode || !!(url || key);
export const supabase = demoMode ? ({auth:demoAuth} as unknown as ReturnType<typeof createClient>) : url && key && key.startsWith("sb_publishable_") && /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url)
  ? createClient(url,key,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}})
  : null;
export type Workspace = {id:string; name:string; role:ClubRole; revision:number};
export type Records = {state:State|null;revision:number};
export type StorageAdapter = {read:()=>Records|Promise<Records>;write:(state:State,revision:number)=>{revision:number}|Promise<{revision:number}>;cloud?:boolean};
const client = () => {if(!supabase)throw new Error("Cloud setup incomplete.");return supabase};
export async function listWorkspaces():Promise<Workspace[]> {
  if(demoMode)return demoWorkspaces();
  const {data,error}=await client().from("ccm_memberships").select("role,ccm_clubs(id,name,revision)");
  if(error)throw error;
  return (data||[]).flatMap(r=>{
    const club=Array.isArray(r.ccm_clubs)?r.ccm_clubs[0]:r.ccm_clubs;
    return club?[{...club,role:r.role} as Workspace]:[];
  });
}
async function rpc<T>(name:string,params:Record<string,unknown>):Promise<T>{
  if(demoMode)return demoRpc(name,params) as T;
  const {data,error}=await client().rpc(name,params);
  if(error)throw new Error(error.message);
  return data as T;
}
export const createWorkspace=(state:State)=>rpc<string>("ccm_create_club",{p_state:state});
export const joinWorkspace=(code:string)=>rpc<string>("ccm_join_club",{p_code:code.trim()});
export const inviteMember=(club:string,role:InviteRole)=>rpc<string>("ccm_invite_member",{p_club:club,p_role:role});
export const inspectInvite=async(code:string)=>(await rpc<InviteDetails[]>("ccm_inspect_invite",{p_code:code}))[0]||null;
export const revokeInvite=(club:string,code:string)=>rpc<void>("ccm_revoke_invite",{p_club:club,p_code:code});
export const listMembers=(club:string)=>rpc<Member[]>("ccm_list_members",{p_club:club});
export const listInvites=(club:string)=>rpc<Invite[]>("ccm_list_invites",{p_club:club});
export const removeMember=(club:string,id:string)=>rpc<void>("ccm_remove_member",{p_club:club,p_user:id});
export function cloudStorage(id:string):StorageAdapter{
  if(demoMode)return {cloud:true,read:()=>demoRead(id),write:(state,revision)=>demoWrite(id,state,revision)};
  return {cloud:true,read:async()=>{
    const {data,error}=await client().from("ccm_clubs").select("state,revision").eq("id",id).single();
    if(error)throw new Error(error.message);
    if(!data?.state||!Number.isSafeInteger(data.revision)||!Array.isArray(data.state.matches)||!Array.isArray(data.state.roster))throw new Error("Cloud records could not be read.");
    return {state:data.state as State,revision:data.revision};
  },write:async(state,revision)=>({revision:await rpc<number>("ccm_save_club",{p_club:id,p_revision:revision,p_state:state})})};
}

