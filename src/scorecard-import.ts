import {uid,type Match,type State,type RosterPlayer,type Player} from "./model.ts";
import {canPlan,type ClubRole} from "./invitations.ts";

// Never resolve, fetch, embed or follow a pasted URL in application code.
// Only links to known HTTPS scorecard paths may be saved or opened.
export function scorecardUrl(input:string):string {
  if(input.length>4096)return "";
  const links=new Set<string>();
  for(const raw of input.match(/https:\/\/[^\s<>"`]+/gi)||[]){
    const link=raw.replace(/[)\]}.,;!*]+$/g,"");
    try{
      const u=new URL(link);
      if(u.protocol!=="https:"||u.username||u.password||u.port)continue;
      const short=u.hostname==="chshare.link"&&/^\/scorecard\/[A-Za-z0-9_-]{1,128}\/?$/.test(u.pathname);
      const direct=["cricheroes.com","www.cricheroes.com"].includes(u.hostname)&&/^\/scorecard\/\d+(?:\/[A-Za-z0-9_%.-]+)*\/?$/.test(u.pathname)&&!/%(?:2f|5c|00)/i.test(u.pathname);
      if(short||direct){u.search="";u.hash="";links.add(u.href.replace(/\/$/,""))}
    }catch{}
  }
  return links.size===1?[...links][0]:"";
}

export const nameKey=(name:string)=>name.normalize("NFKC").trim().replace(/\s+/g," ").toLowerCase();
const clean=(s:string)=>s.trim().replace(/^\s*(?:\d{1,3}[.)]\s*|[-•●▪]\s*)/,"").replace(/^\*([^*]+)\*$/,"$1").trim().replace(/\s+/g," ");
export type ImportStatus="new"|"roster"|"fixture"|"duplicate"|"ambiguous"|"invalid";
export type ImportRow={name:string;status:ImportStatus;rosterPlayer?:RosterPlayer};
export const importable=(r:ImportRow)=>r.status==="new"||r.status==="roster";
export function previewSquad(input:string,match:Match,roster:RosterPlayer[]):ImportRow[]{
  if(input.length>12000)throw Error("Paste at most 12,000 characters.");
  const names=input.split(/[\n,;\r]+/).map(clean).filter(Boolean);
  if(names.length>200)throw Error("Import at most 200 names at a time.");
  const seen=new Set<string>();
  return names.map(name=>{
    const key=nameKey(name);
    // Names only: reject URLs, emoji, score/stat rows and obvious headers.
    if(name.length>100||!/[\p{L}]/u.test(name)||!/^[-\p{L}\p{M}\p{N} .’'()]+$/u.test(name)||/^(?:squad|playing xi|players|team|yet to bat|batters|bowlers|scorecard)$/i.test(name)||/\s\d+(?:\s+\d+)+$/.test(name))return {name,status:"invalid"};
    if(seen.has(key))return {name,status:"duplicate"};
    seen.add(key);
    if(match.players.some(p=>nameKey(p.name)===key))return {name,status:"fixture"};
    const saved=roster.filter(p=>nameKey(p.name)===key);
    if(saved.length>1||saved.some(p=>match.players.some(x=>x.id===p.id)))return {name,status:"ambiguous"};
    return saved.length?{name,status:"roster",rosterPlayer:saved[0]}:{name,status:"new"};
  });
}
export function attachScorecard(state:State,matchId:string,input:string,role:ClubRole):State{
  if(!canPlan(role))throw Error("Only owners and managers can edit scorecards.");
  const url=input?scorecardUrl(input):"";
  if(input&&!url)throw Error("Paste one valid HTTPS CricHeroes scorecard link.");
  return {...state,matches:state.matches.map(m=>m.id===matchId?{...m,scorecardUrl:url||undefined}:m)};
}
export function importSquad(state:State,matchId:string,input:string,saveRoster:boolean,role:ClubRole):State{
  if(!canPlan(role))throw Error("Only owners and managers can import squads.");
  const match=state.matches.find(m=>m.id===matchId);
  if(!match)throw Error("Fixture no longer exists.");
  const rows=previewSquad(input,match,state.roster);
  const roster=[...state.roster],players:Player[]=[];
  for(const row of rows.filter(importable)){
    const p=row.rosterPlayer||{id:uid(),name:row.name};
    if(saveRoster&&!row.rosterPlayer)roster.push(p);
    players.push({...p,availability:"Awaiting",shareMatch:false,travel:"Undecided",paid:0,payoutPaid:false,note:""});
  }
  return {...state,roster,matches:state.matches.map(m=>m.id===matchId?{...m,players:[...m.players,...players]}:m)};
}
