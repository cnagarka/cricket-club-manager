import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type ElementRef } from "react";
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, Share, StyleSheet, Text, View } from "react-native";
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import * as Crypto from "expo-crypto";
import * as Clipboard from "expo-clipboard";
import {
  calculate, createCar, addCarToMatch, canAddCar, defaultCarExpense, dateLabel, emptyMatch, fixtureSummary, freshState, matchLabel, paymentSummary, rupees, setIdFactory, uid,
  type Availability, type Car, type Match, type Player, type State
} from "@cricket-club/core";
import { readClubState, writeClubState } from "./storage";
import { Button, Card, Chip, Field, MoneyField, Picker, Row, Stat, Toggle, colors, s } from "./components";

setIdFactory(Crypto.randomUUID);
const sections=["Overview","Players","Travel","Collections","Share"] as const;
type Section=typeof sections[number];
const statusOptions=["Draft","Confirmed","Completed","Cancelled"] as const;
const availabilityOptions=["Awaiting","Available","Maybe","Unavailable"] as const;
const icons:Record<Section,string>={Overview:"🏏",Players:"👥",Travel:"🚘",Collections:"₹",Share:"▤"};
const newPlayer=(p:{id:string;name:string}):Player=>({...p,availability:"Awaiting",shareMatch:false,travel:"Undecided",paid:0,payoutPaid:false,note:""});
const confirm=(title:string,message:string,action:()=>void)=>Alert.alert(title,message,[{text:"Cancel",style:"cancel"},{text:"Remove",style:"destructive",onPress:action}]);
function Empty({title,description,action}:{title:string;description:string;action?:ReactNode}) {
  return <View style={st.empty}><Text style={st.emptyTitle}>{title}</Text><Text style={st.centerText}>{description}</Text>{action}</View>;
}
function SectionHeader({title,description}:{title:string;description?:string}) {
  return <View style={{gap:5}}><Text style={st.screenTitle}>{title}</Text>{description&&<Text style={st.description}>{description}</Text>}</View>;
}
function Manager(){
  const [state,setState]=useState<State|null>(null);
  const [loadError,setLoadError]=useState("");
  const [saveStatus,setSaveStatus]=useState<"saved"|"saving"|"error">("saved");
  const [saveError,setSaveError]=useState("");
  const [section,setSection]=useState<Section>("Overview");
  const [name,setName]=useState("");
  const [filter,setFilter]=useState<"All"|Availability>("All");
  const [carOwner,setCarOwner]=useState("");
  const [summaryType,setSummaryType]=useState<"Payments"|"Fixture">("Payments");
  const insets=useSafeAreaInsets();
  const scroll=useRef<ElementRef<typeof ScrollView>>(null);
  const saves=useRef<Promise<void>>(Promise.resolve());
  const generation=useRef(0);
  const load=useCallback(async()=>{
    setLoadError("");
    try {
      const previous=await readClubState();
      setState(previous||freshState());
    } catch(e) {setLoadError(e instanceof Error?e.message:"Unable to load records.");}
  },[]);
  useEffect(()=>{void load()},[load]);
  const persist=useCallback((next:State)=>{
    const id=++generation.current;
    setSaveStatus("saving");setSaveError("");
    saves.current=saves.current.catch(()=>undefined).then(()=>writeClubState(next));
    saves.current.then(()=>{if(id===generation.current)setSaveStatus("saved")},e=>{
      if(id===generation.current){setSaveStatus("error");setSaveError(e instanceof Error?e.message:"Unable to save records.")}
    });
  },[]);
  useEffect(()=>{if(state)persist(state)},[state,persist]);
  const m=state?.matches.find(x=>x.id===state.selected)||state?.matches[0];
  const a=useMemo(()=>m?calculate(m):null,[m]);
  const selectedCarOwner=m&&canAddCar(m,carOwner)?carOwner:"";
  const go=(v:Section)=>{setSection(v);scroll.current?.scrollTo({y:0,animated:false})};
  const patch=useCallback((mutate:(match:Match)=>Match)=>{
    setState(prev=>prev&&m?{...prev,matches:prev.matches.map(x=>x.id===m.id?mutate(x):x)}:prev);
  },[m?.id]);
  const change=(fields:Partial<Match>)=>patch(x=>({...x,...fields}));
  const player=(id:string,fields:Partial<Player>)=>patch(x=>({...x,players:x.players.map(p=>p.id===id?{...p,...fields}:p)}));
  const car=(id:string,fields:Partial<Car>)=>patch(x=>({...x,cars:x.cars.map(c=>c.id===id?{...c,...fields}:c)}));
  const selectMatch=(id:string)=>{setState(prev=>prev?{...prev,selected:id}:prev);setCarOwner("");setFilter("All");go("Overview")};
  const addMatch=()=>{
    setState(prev=>{if(!prev)return prev;const x=emptyMatch(prev.roster);return {...prev,selected:x.id,matches:[x,...prev.matches]}});
    setCarOwner("");setFilter("All");go("Overview");
  };
  const deleteMatch=()=>{if(!m)return;confirm("Remove fixture?","This removes the fixture and its collections from this device.",()=>{
    setState(prev=>{
      if(!prev)return prev;const matches=prev.matches.filter(x=>x.id!==m.id);if(!matches.length)matches.push(emptyMatch(prev.roster));
      return {...prev,matches,selected:matches[0].id};
    });
    setCarOwner("");
  })};
  const addPlayer=()=>{
    if(!m||!state)return;
    const trimmed=name.trim();
    if(!trimmed)return;
    if(m.players.some(p=>p.name.toLowerCase()===trimmed.toLowerCase())){Alert.alert("Player already included","Choose another name.");return;}
    setState(prev=>{
      if(!prev)return prev;
      const found=prev.roster.find(p=>p.name.toLowerCase()===trimmed.toLowerCase());
      const p=found||{id:uid(),name:trimmed};
      return {...prev,roster:found?prev.roster:[...prev.roster,p],matches:prev.matches.map(x=>x.id===m.id?{...x,players:[...x.players,newPlayer(p)]}:x)};
    });
    setName("");
  };
  const removePlayer=(p:Player)=>confirm("Remove "+p.name+"?","Car assignments and this fixture's payment record for this player will also be removed. The saved roster is not changed.",()=>{
    patch(x=>{
      const ids=x.cars.filter(c=>c.ownerId===p.id).map(c=>c.id);
      return {...x,cars:x.cars.filter(c=>c.ownerId!==p.id),players:x.players.filter(y=>y.id!==p.id).map(y=>ids.includes(y.travel)?{...y,travel:"Undecided"}:y)};
    });
    if(carOwner===p.id)setCarOwner("");
  });
  const markAvailability=(p:Player,v:Availability)=>player(p.id,{availability:v,...(v==="Available"?{shareMatch:true}:v==="Unavailable"?{shareMatch:false,travel:"Undecided"}:{})});
  const addCar=()=>{
    if(!m||!state||!selectedCarOwner)return;
    const c=createCar(selectedCarOwner,defaultCarExpense(state));
    patch(x=>addCarToMatch(x,c));
    setCarOwner("");
  };
  const removeCar=(c:Car)=>confirm("Remove car?","Its travellers will become undecided and the collection calculation will be updated.",()=>patch(x=>({...x,cars:x.cars.filter(y=>y.id!==c.id),players:x.players.map(p=>p.travel===c.id?{...p,travel:"Undecided"}:p)})));
  if(!state||!m||!a)return <SafeAreaView style={st.loading}><StatusBar style="dark"/><Text style={st.logo}>🏏</Text><Text style={st.screenTitle}>Cricket Club Manager</Text>{loadError?<><Text style={st.centerText}>{loadError}</Text><Button label="Retry" onPress={load}/></>:<ActivityIndicator color={colors.green}/>}</SafeAreaView>;
  const available=m.players.filter(p=>p.availability==="Available").length;
  const travelOptions=[{label:"Undecided",value:"Undecided"},{label:"Self travel",value:"Self"},...m.cars.map(c=>({label:(m.players.find(p=>p.id===c.ownerId)?.name||"Owner")+"'s car",value:c.id}))];
  const pendingReimburse=a.separatePending+a.negative;
  const message=summaryType==="Payments"?paymentSummary(m,state.clubName):fixtureSummary(m,state.clubName);
  const shareMessage=async()=>{try{await Share.share({message})}catch{Alert.alert("Sharing failed","Try copying the message instead.")}};
  const copyMessage=async()=>{try{await Clipboard.setStringAsync(message);Alert.alert("Copied","Paste the message into your WhatsApp group.")}catch{Alert.alert("Unable to copy","Select and copy the message manually.")}};
  const activeLines=a.lines.filter(l=>l.active);
  return <SafeAreaView style={st.root} edges={["top","left","right"]}><StatusBar style="light"/>
    <View style={st.top}><View style={{flex:1}}><Text numberOfLines={1} style={st.brand}>{state.clubName.trim()||"Cricket Club"}</Text><Text style={st.brandSub}>MATCH MANAGER</Text></View><Text style={st.save} accessibilityLiveRegion="polite">{saveStatus==="saving"?"Saving…":saveStatus==="error"?"Not saved":"✓ On device"}</Text></View>
    <KeyboardAvoidingView behavior={Platform.OS==="ios"?"padding":undefined} style={{flex:1}}>
      <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={st.content}>
        {saveStatus==="error"&&<View style={st.warning}><Text style={st.warningText}>Not saved: {saveError}</Text><Button label="Retry save" onPress={()=>persist(state)} variant="outline"/></View>}
        <View style={st.matchHero}>
          <View style={st.heroRow}><Text style={st.heroDate}>{dateLabel(m.date)}</Text><Text style={st.status}>{m.status}</Text></View>
          <Text style={st.heroTitle}>{matchLabel(m)}</Text><Text style={st.heroDetail}>{m.venue||"Venue not set"} · {m.time||"Time not set"}</Text>
        </View>
        {section==="Overview"&&<>
          <View style={st.two}><Stat label="Available" value={String(available)} detail={m.players.length+" in squad"}/><Stat label="Expenses" value={rupees(a.total)} detail={m.cars.length+" cars"}/></View>
          <View style={st.two}><Stat label="Collected" value={rupees(a.collected)} detail={activeLines.filter(l=>l.due>0&&l.balance===0).length+" fully paid"}/><Stat label="Pending" value={rupees(a.outstanding)} detail={activeLines.filter(l=>l.balance>0).length+" payments"}/></View>
          <Card title="Fixtures" subtitle="Create a match or revisit a past fixture.">
            <Picker label="Current match" value={m.id} options={state.matches.map(x=>({label:matchLabel(x),value:x.id,detail:dateLabel(x.date)+" · "+x.status}))} onSelect={selectMatch}/>
            <Button label="+ New fixture" onPress={addMatch}/>
          </Card>
          <Card title="Fixture details">
            <Field label="Club name" value={state.clubName} placeholder="Your club" onChangeText={v=>setState(prev=>prev?{...prev,clubName:v}:prev)} maxLength={80}/>
            <Field label="Fixture / tournament" value={m.title} placeholder="e.g. Sunday League" onChangeText={title=>change({title})}/>
            <Field label="Opponent" value={m.opponent} placeholder="Opponent name" onChangeText={opponent=>change({opponent})}/>
            <Field label="Date (YYYY-MM-DD)" value={m.date} placeholder="2027-01-03" onChangeText={date=>change({date})}/>
            <Field label="Start time" value={m.time} placeholder="08:30 AM" onChangeText={time=>change({time})}/>
            <Field label="Venue" value={m.venue} placeholder="Cricket ground" onChangeText={venue=>change({venue})}/>
            <Field label="Meeting point / time" value={m.meeting} placeholder="Meeting point, departure time" onChangeText={meeting=>change({meeting})}/>
            <Field label="Kit" value={m.dress} onChangeText={dress=>change({dress})}/>
            <Text style={s.label}>Fixture status</Text><Chip value={m.status} options={statusOptions} onSelect={status=>change({status})}/>
            <Field label="Match notes" value={m.notes} placeholder="Other instructions" multiline onChangeText={notes=>change({notes})}/>
            <Button variant="danger" label="Remove fixture" onPress={deleteMatch}/>
          </Card>
          <Card title="Match checklist">{[
            ["Confirm squad",available+" available", "Players"],["Plan travel",a.travellers.length+" actual travellers", "Travel"],["Settle collections",rupees(a.outstanding)+" pending","Collections"],["Share with club","Match plan and payment tracker","Share"]
          ].map(([title,desc,target])=><Pressable accessibilityRole="button" key={target} style={st.linkRow} onPress={()=>go(target as Section)}><View style={{flex:1,gap:3}}><Text style={s.label}>{title}</Text><Text style={s.subtitle}>{desc}</Text></View><Text style={s.green}>Open</Text></Pressable>)}</Card>
        </>}
        {section==="Players"&&<>
          <SectionHeader title="Players" description="Choose availability and actual match-fee participants."/>
          <Card title="Add players" subtitle="Names are saved for future fixtures.">
            <Field label="Player name" value={name} onChangeText={setName} placeholder="Enter player name" returnKeyType="done" onSubmitEditing={addPlayer}/>
            <Button label="+ Add player" onPress={addPlayer} disabled={!name.trim()}/>
            <Text style={s.label}>Filter by availability</Text><Chip value={filter} options={["All",...availabilityOptions]} onSelect={setFilter}/>
          </Card>
          <View style={st.two}><Stat label="Available" value={String(available)}/><Stat label="Sharing fee" value={String(a.feeMembers.length)}/></View>
          {m.players.filter(p=>filter==="All"||p.availability===filter).map(p=><Card key={p.id}>
            <View style={st.person}><View style={st.avatar}><Text style={st.avatarText}>{p.name.slice(0,2).toUpperCase()}</Text></View><Text style={st.personName}>{p.name}</Text><Text style={st.tiny}>{p.availability}</Text></View>
            <Chip value={p.availability} options={availabilityOptions} onSelect={v=>markAvailability(p,v)}/>
            <Toggle label="Include in match-fee split" value={p.shareMatch} onChange={shareMatch=>player(p.id,{shareMatch})}/>
            <Picker label="Actual travel" value={p.travel} options={travelOptions} onSelect={travel=>player(p.id,{travel})}/>
            <Field label="Player notes" value={p.note} placeholder="Optional" onChangeText={note=>player(p.id,{note})}/>
            <Button label="Remove from fixture" variant="danger" onPress={()=>removePlayer(p)}/>
          </Card>)}
          {!m.players.some(p=>filter==="All"||p.availability===filter)&&<Empty title="No players yet" description="Add a player or select a different filter."/>}
          <Card title="Saved roster" subtitle="Removing a name here affects only newly created fixtures.">
            {state.roster.length===0?<Text style={s.subtitle}>The roster is empty.</Text>:state.roster.map(p=><View key={p.id} style={st.linkRow}><Text style={[s.label,{flex:1}]}>{p.name}</Text><Button variant="outline" label="Remove" onPress={()=>confirm("Remove from roster?","Existing match records will remain unchanged.",()=>setState(prev=>prev?{...prev,roster:prev.roster.filter(r=>r.id!==p.id)}:prev))}/></View>)}
          </Card>
        </>}
        {section==="Travel"&&<>
          <SectionHeader title="Travel planner" description="Pooled car expenses are shared only by actual car travellers, not self-travellers."/>
          <View style={st.two}><Stat label="Cars" value={String(m.cars.length)}/><Stat label="Travellers" value={String(a.travellers.length)}/></View>
          <View style={st.two}><Stat label="Travel total" value={rupees(a.travelTotal)}/><Stat label="Per traveller" value={rupees(a.travellers.length?a.travelTotal/a.travellers.length:0)}/></View>
          <Card title="Default car expense" subtitle="This preference applies only to newly added cars. Existing cars and previous matches keep their own editable amounts.">
            <MoneyField label="Default expense per new car (₹)" value={defaultCarExpense(state)} onChange={defaultCarExpense=>setState(prev=>prev?{...prev,defaultCarExpense}:prev)}/>
          </Card>
          <Card title="Add a car" subtitle={"New car expense is prefilled at "+rupees(defaultCarExpense(state))+". Change each car's actual cost independently. The owner is assigned automatically."}>
            <Picker label="Car owner" value={selectedCarOwner} options={m.players.filter(p=>canAddCar(m,p.id)).map(p=>({label:p.name,value:p.id}))} onSelect={setCarOwner} placeholder="Choose a player"/>
            <Button label="+ Add car" onPress={addCar} disabled={!selectedCarOwner}/>
          </Card>
          {m.cars.map(c=>{const owner=m.players.find(p=>p.id===c.ownerId);const riders=m.players.filter(p=>p.travel===c.id);return <Card key={c.id} title={(owner?.name||"Owner")+"'s car"} subtitle={riders.length+" actual traveller(s)"}>
            <MoneyField label="Car expense / reimbursement (₹)" value={c.reimbursement} onChange={reimbursement=>car(c.id,{reimbursement})}/>
            <Picker label="Settlement method" value={c.method} options={[{label:"Deduct from owner's dues",value:"offset"},{label:"Separate reimbursement",value:"separate"}]} onSelect={v=>car(c.id,{method:v as Car["method"],reimbursed:false})}/>
            {c.method==="separate"&&<Toggle label="Reimbursement paid" value={c.reimbursed} onChange={reimbursed=>car(c.id,{reimbursed})}/>}
            <Field label="Pickup / car notes" value={c.note} onChangeText={note=>car(c.id,{note})} placeholder="Optional"/>
            <Text style={s.label}>Assigned travellers</Text>
            {riders.length===0?<Text style={s.subtitle}>No travellers assigned.</Text>:riders.map(p=><View key={p.id} style={st.linkRow}><Text style={[s.label,{flex:1}]}>{p.name}{p.id===c.ownerId?" (owner)":""}</Text><Button label="Unassign" variant="outline" onPress={()=>player(p.id,{travel:"Undecided"})}/></View>)}
            <Picker label="Add traveller" value="" placeholder="Choose passenger" options={m.players.filter(p=>p.travel!==c.id).map(p=>({label:p.name,value:p.id,detail:p.travel==="Self"?"Self travel":p.availability}))} onSelect={id=>player(id,{travel:c.id})}/>
            <Button label="Remove car" variant="danger" onPress={()=>removeCar(c)}/>
          </Card>})}
          {!m.cars.length&&<Empty title="No cars arranged" description="Add drivers after the squad is created."/>}
          <Card title="Travel assignments" subtitle="Update exact travel mode for each participant.">
            {m.players.length===0?<Text style={s.subtitle}>Add squad members first.</Text>:m.players.map(p=><View key={p.id} style={st.assignment}><Picker label={p.name} value={p.travel} options={travelOptions} onSelect={travel=>player(p.id,{travel})}/><Row label="Car cost" value={rupees(a.lines.find(l=>l.p.id===p.id)?.travelShare||0)}/></View>)}
          </Card>
        </>}
        {section==="Collections"&&<>
          <SectionHeader title="Collections" description="Set expenses, review individual dues, and record payments received."/>
          {a.unallocated>0&&<View style={st.warning}><Text style={st.warningText}>{rupees(a.unallocated)} is not allocated. Include match-fee participants or assign actual travellers before collecting.</Text></View>}
          <Card title="Expenses" subtitle="The shared match fee and other expenses are split among included players.">
            <MoneyField label="Match fee (₹)" value={m.fee} onChange={fee=>change({fee})}/>
            <MoneyField label="Other expenses (₹)" value={m.other} onChange={other=>change({other})}/>
            <Row label="Fee participants" value={String(a.feeMembers.length)}/><Row label="Car travellers" value={String(a.travellers.length)}/><Row label="Travel expense" value={rupees(a.travelTotal)}/><Row label="Total expense" value={rupees(a.total)} emphasis/>
          </Card>
          <View style={st.two}><Stat label="Collected" value={rupees(a.collected)}/><Stat label="Pending" value={rupees(a.outstanding)}/></View>
          <Card title="Settlement">
            <Row label="Owner credits" value={rupees(a.lines.reduce((sum,l)=>sum+l.credit,0))}/><Row label="Total contribution dues" value={rupees(a.totalDue)}/><Row label="Pending reimbursements" value={rupees(pendingReimburse)}/><Row label="Pending collections" value={rupees(a.outstanding)} emphasis/>
          </Card>
          <Text style={st.groupTitle}>Individual contributions</Text>
          {activeLines.map(l=><Card key={l.p.id} title={l.p.name} subtitle={l.due===0?"No dues":l.balance===0?"✓ Fully paid":l.paid>0?"Partial payment":"Pending payment"}>
            <View style={st.two}><View style={st.metric}><Text style={s.subtitle}>Net contribution</Text><Text style={st.metricValue}>{rupees(l.due)}</Text></View><View style={st.metric}><Text style={s.subtitle}>Remaining</Text><Text style={st.metricValue}>{rupees(l.balance)}</Text></View></View>
            <Row label="Match share" value={rupees(l.matchShare)}/><Row label="Car share" value={rupees(l.travelShare)}/><Row label="Owner credit" value={l.credit?"−"+rupees(l.credit):"—"}/>
            <MoneyField label="Amount received (₹)" value={l.paid} onChange={paid=>player(l.p.id,{paid})}/>
            {l.due>0&&<Button label={l.balance===0?"Mark unpaid":"Mark fully paid"} variant={l.balance===0?"outline":"primary"} onPress={()=>player(l.p.id,{paid:l.balance===0?0:l.due})}/>}
            {l.overpaid>0&&<Text style={st.warningText}>Overpaid: {rupees(l.overpaid)}</Text>}
            {l.payout>0&&<Toggle label={"Residual payout "+rupees(l.payout)+" paid"} value={!!l.p.payoutPaid} onChange={payoutPaid=>player(l.p.id,{payoutPaid})}/>}
          </Card>)}
          {!activeLines.length&&<Empty title="No contributions yet" description="Include match participants and enter the fee." action={<Button label="Manage players" variant="outline" onPress={()=>go("Players")}/>}/>}
          <Card title="Car-owner reimbursements">
            {!m.cars.length?<Text style={s.subtitle}>No cars recorded.</Text>:m.cars.map(c=><View key={c.id} style={{gap:6}}><Row label={(m.players.find(p=>p.id===c.ownerId)?.name||"Owner")+" · "+(c.method==="offset"?"Credit":"Separate")} value={rupees(c.reimbursement)}/>{c.method==="separate"&&<Toggle label="Reimbursement paid" value={c.reimbursed} onChange={reimbursed=>car(c.id,{reimbursed})}/>}</View>)}
          </Card>
          <Button label="Generate payment summary" onPress={()=>{setSummaryType("Payments");go("Share")}}/>
        </>}
        {section==="Share"&&<>
          <SectionHeader title="Share match details" description="Copy or open the phone's share sheet. Choose WhatsApp and the club group yourself."/>
          <Chip value={summaryType} options={["Payments","Fixture"] as const} onSelect={setSummaryType}/>
          <Card title={summaryType==="Payments"?"Payment tracker":"Match plan"}><Text selectable style={st.message}>{message}</Text></Card>
          <Button label="Share message" onPress={shareMessage}/><Button label="Copy message" variant="outline" onPress={copyMessage}/>
          <Card title="Privacy" subtitle="Only the summary you choose to share leaves this device. Records are not synchronised or sent to a payment provider."/>
        </>}
        <Text style={st.footer}>Cricket Club Manager · Local device storage</Text>
      </ScrollView>
    </KeyboardAvoidingView>
    <View style={[st.nav,{paddingBottom:Math.max(insets.bottom,8)}]}>{sections.map(t=><Pressable accessibilityRole="tab" accessibilityState={{selected:section===t}} key={t} onPress={()=>go(t)} style={st.navItem}>
      <View style={[st.navIcon,section===t&&st.navIconActive]}><Text style={[st.navGlyph,section===t&&st.navGlyphActive]}>{icons[t]}</Text></View><Text style={[st.navLabel,section===t&&st.navLabelActive]}>{t}</Text></Pressable>)}</View>
  </SafeAreaView>
}
export default function App(){return <SafeAreaProvider><Manager/></SafeAreaProvider>}
const st=StyleSheet.create({
  root:{flex:1,backgroundColor:colors.dark},loading:{flex:1,backgroundColor:colors.bg,justifyContent:"center",alignItems:"center",gap:18,padding:24},
  logo:{fontSize:46},top:{paddingHorizontal:19,paddingVertical:14,backgroundColor:colors.dark,flexDirection:"row",alignItems:"center",gap:10},
  brand:{color:colors.white,fontSize:22,fontWeight:"800",letterSpacing:-.7},brandSub:{color:"#B8D2BD",fontWeight:"700",fontSize:11,letterSpacing:1.2},
  save:{color:colors.lime,fontSize:12,fontWeight:"600"},content:{padding:15,gap:14,backgroundColor:colors.bg,flexGrow:1,paddingBottom:25},
  matchHero:{backgroundColor:"#245642",padding:19,borderRadius:17,gap:8,minHeight:120},
  heroRow:{flexDirection:"row",alignItems:"center",justifyContent:"space-between",gap:6},heroDate:{color:"#C3DCC9",fontSize:14,fontWeight:"600"},
  status:{color:colors.dark,backgroundColor:colors.lime,paddingVertical:5,paddingHorizontal:9,borderRadius:9,fontSize:12,fontWeight:"800"},
  heroTitle:{color:colors.white,fontSize:25,fontWeight:"800",letterSpacing:-.8},heroDetail:{fontSize:14,color:"#D1E0D3",lineHeight:19},
  two:{flexDirection:"row",gap:10},screenTitle:{fontSize:26,fontWeight:"800",color:colors.ink,letterSpacing:-.6},description:{color:colors.muted,fontSize:15,lineHeight:22},
  groupTitle:{fontSize:19,fontWeight:"800",color:colors.ink},empty:{padding:22,alignItems:"center",gap:10,borderWidth:1,borderColor:colors.border,borderStyle:"dashed",borderRadius:13,backgroundColor:"#F8FBF7"},
  emptyTitle:{fontSize:17,fontWeight:"800",color:colors.ink},centerText:{textAlign:"center",fontSize:15,color:colors.muted,lineHeight:21},
  linkRow:{flexDirection:"row",gap:10,alignItems:"center",borderBottomWidth:1,borderColor:colors.border,paddingVertical:8},
  person:{flexDirection:"row",alignItems:"center",gap:10},avatar:{height:40,width:40,backgroundColor:colors.tint,borderRadius:20,justifyContent:"center",alignItems:"center"},
  avatarText:{color:colors.green,fontWeight:"800"},personName:{fontSize:17,fontWeight:"800",color:colors.ink,flex:1},tiny:{fontSize:12,color:colors.muted},
  assignment:{paddingTop:8,gap:4},metric:{flex:1,backgroundColor:colors.tint,padding:11,borderRadius:9,gap:4},metricValue:{fontSize:20,fontWeight:"800",color:colors.green},
  warning:{backgroundColor:colors.amberBg,borderRadius:11,padding:13,gap:9},warningText:{color:colors.amber,fontSize:14,lineHeight:20,fontWeight:"600"},
  message:{backgroundColor:"#F0F7EA",borderRadius:11,padding:13,color:colors.ink,fontSize:15,lineHeight:24},
  footer:{textAlign:"center",color:colors.muted,fontSize:12,marginTop:5},nav:{flexDirection:"row",backgroundColor:colors.white,borderTopWidth:1,borderColor:colors.border,paddingTop:7,paddingHorizontal:3},
  navItem:{flex:1,alignItems:"center",gap:4,paddingVertical:4,minHeight:53},navIcon:{width:38,height:30,borderRadius:10,alignItems:"center",justifyContent:"center"},
  navIconActive:{backgroundColor:colors.tint},navGlyph:{fontSize:19,color:colors.muted,fontWeight:"700"},navGlyphActive:{color:colors.green},
  navLabel:{color:colors.muted,fontSize:11,fontWeight:"600"},navLabelActive:{color:colors.green,fontWeight:"800"}
});
