export type ClubRole = "owner"|"manager"|"treasurer";
export type InviteRole = Exclude<ClubRole,"owner">;
export type Invite = {code:string;role:InviteRole;expires_at:string};
export type InviteDetails = {club_name:string;role:InviteRole;expires_at:string};
export type Member = {user_id:string;email:string;role:ClubRole};
export const roleLabel=(role:ClubRole)=>role[0].toUpperCase()+role.slice(1);
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function inviteCode(input:string):string {
  const value=input.trim();
  if(UUID.test(value))return value.toLowerCase();
  try {const parsed=new URL(value);const code=new URLSearchParams(parsed.hash.slice(1)).get("invite");if((parsed.protocol==="https:"||parsed.origin==="http://127.0.0.1:5188")&&code&&UUID.test(code))return code.toLowerCase()}catch{}
  return "";
}
export const inviteLink=(origin:string,code:string)=>origin+"/#invite="+encodeURIComponent(code);
export function inviteMessage(origin:string,club:string,role:InviteRole,code:string){
  return "🏏 You’re invited to join "+club+" as "+roleLabel(role)+" on Cricket Club Manager.\n\nOpen this private, single-use invitation and sign in or create an account to accept. Expires within 48 hours.\n"+inviteLink(origin,code)+"\nPlease do not forward this link.";
}
export const whatsappLink=(message:string)=>"https://wa.me/?text="+encodeURIComponent(message);
export const canPlan=(role:ClubRole)=>role!=="treasurer";
export const canFinance=(role:ClubRole)=>role!=="manager";
const KEY="ccm.pending-invite.v2";
export function captureInvite():string{
  // Strip bearer tokens before the auth SDK processes the URL. Keep for email confirmation in a new tab.
  const hash=new URLSearchParams(window.location.hash.slice(1));
  const incoming=hash.get("invite");
  if(incoming!==null){
    const code=inviteCode(incoming);
    history.replaceState(null,"",window.location.pathname+window.location.search);
    if(code)try{localStorage.setItem(KEY,JSON.stringify({code,until:Date.now()+48*3600000}))}catch{}
    return code;
  }
  try{const data=JSON.parse(localStorage.getItem(KEY)||"null");if(data&&data.until>Date.now())return inviteCode(data.code);localStorage.removeItem(KEY)}catch{}
  return "";
}
export function clearInvite(){try{localStorage.removeItem(KEY)}catch{}}
