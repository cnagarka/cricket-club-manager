import { useEffect, useState, type ReactNode } from "react";
import {
  Modal, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View,
  type TextInputProps, type ViewStyle, type StyleProp
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export const colors = {
  bg:"#F1F5F0", ink:"#19332B", muted:"#64766A", white:"#FFFFFF", green:"#245D49",
  dark:"#163C34", lime:"#D9EDB2", border:"#DDE7DD", tint:"#E8F2E2",
  red:"#A34842", redBg:"#FBE9E5", amber:"#90672E", amberBg:"#FFF1D7"
};

export function Button({label,onPress,variant="primary",disabled=false,style}:{
  label:string;onPress:()=>void;variant?:"primary"|"outline"|"danger";disabled?:boolean;style?:StyleProp<ViewStyle>;
}) {
  return <Pressable accessibilityRole="button" accessibilityState={{disabled}} disabled={disabled} onPress={onPress}
    style={({pressed})=>[s.button,variant==="primary"?s.primary:variant==="danger"?s.danger:s.outline,disabled&&s.disabled,pressed&&s.pressed,style]}>
    <Text style={[s.buttonText,variant==="primary"?s.white:variant==="danger"?s.red:s.ink]}>{label}</Text>
  </Pressable>
}
export function Card({title,subtitle,children,style}:{title?:string;subtitle?:string;children?:ReactNode;style?:StyleProp<ViewStyle>}) {
  return <View style={[s.card,style]}>{title&&<Text style={s.cardTitle}>{title}</Text>}{subtitle&&<Text style={s.subtitle}>{subtitle}</Text>}{children}</View>;
}
export function Field({label,...props}: TextInputProps&{label:string}) {
  return <View style={s.field}><Text style={s.label}>{label}</Text>
    <TextInput accessibilityLabel={label} placeholderTextColor="#91A097" style={[s.input,props.multiline&&s.multiline]} {...props}/>
  </View>;
}
export function MoneyField({label,value,onChange}:{label:string;value:number;onChange:(v:number)=>void}) {
  const [raw,setRaw]=useState(String(value)); const [focused,setFocused]=useState(false);
  useEffect(()=>{if(!focused)setRaw(String(value))},[value,focused]);
  return <Field label={label} keyboardType="decimal-pad" value={raw} onFocus={()=>setFocused(true)} onBlur={()=>{setFocused(false);setRaw(String(value))}} onChangeText={text=>{
    const clean=text.replace(/,/g,"");
    if(!/^\d*(\.\d{0,2})?$/.test(clean))return;
    setRaw(clean);
    const parsed=Number(clean);
    if(Number.isFinite(parsed))onChange(Math.max(0,Math.round(parsed*100)/100));
  }}/>;
}
export function Chip<T extends string>({value,options,onSelect}:{value:T;options:readonly T[];onSelect:(v:T)=>void}) {
  return <View style={s.chips}>{options.map(v=><Pressable key={v} accessibilityRole="button" accessibilityState={{selected:value===v}} onPress={()=>onSelect(v)}
    style={[s.chip,value===v&&s.chipActive]}><Text style={[s.chipText,value===v&&s.chipTextActive]}>{v}</Text></Pressable>)}</View>;
}
export function Toggle({label,value,onChange}:{label:string;value:boolean;onChange:(v:boolean)=>void}) {
  return <View style={s.switchRow}><Text style={s.switchLabel}>{label}</Text><Switch accessibilityLabel={label} value={value} onValueChange={onChange}
    trackColor={{false:"#CED8CD",true:"#9DC7A0"}} thumbColor={value?colors.green:"#F8FBF7"}/></View>;
}
type Option={label:string;value:string;detail?:string};
export function Picker({label,value,options,onSelect,placeholder="Select…"}:{label:string;value:string;options:Option[];onSelect:(v:string)=>void;placeholder?:string}){
  const [open,setOpen]=useState(false); const insets=useSafeAreaInsets();
  return <View style={s.field}><Text style={s.label}>{label}</Text><Pressable accessibilityRole="button" accessibilityLabel={label} onPress={()=>setOpen(true)} style={s.picker}>
    <Text style={s.pickerText}>{options.find(o=>o.value===value)?.label||placeholder}</Text><Text style={s.muted}>⌄</Text></Pressable>
    <Modal transparent visible={open} animationType="slide" onRequestClose={()=>setOpen(false)}>
      <View style={s.modalWrap}><Pressable accessibilityLabel="Dismiss choices" style={s.backdrop} onPress={()=>setOpen(false)}/><View style={[s.sheet,{paddingBottom:Math.max(18,insets.bottom+10)}]}>
        <View style={s.sheetHead}><Text style={s.cardTitle}>{label}</Text><Button label="Done" variant="outline" onPress={()=>setOpen(false)}/></View>
        <ScrollView keyboardShouldPersistTaps="handled">{options.length===0?<Text style={s.subtitle}>No options available.</Text>:options.map(o=><Pressable key={o.value} style={[s.option,o.value===value&&s.selectedOption]} onPress={()=>{onSelect(o.value);setOpen(false)}} accessibilityRole="button" accessibilityState={{selected:o.value===value}}>
          <View style={{flex:1}}><Text style={s.label}>{o.label}</Text>{o.detail&&<Text style={s.subtitle}>{o.detail}</Text>}</View>{o.value===value&&<Text style={s.green}>✓</Text>}</Pressable>)}</ScrollView>
      </View></View>
    </Modal>
  </View>
}
export function Row({label,value,emphasis=false}:{label:string;value:string;emphasis?:boolean}) {
  return <View style={s.row}><Text style={s.muted}>{label}</Text><Text style={[s.rowValue,emphasis&&s.green]}>{value}</Text></View>;
}
export function Stat({label,value,detail}:{label:string;value:string;detail?:string}) {
  return <View style={s.stat}><Text style={s.statLabel}>{label}</Text><Text style={s.statNumber} adjustsFontSizeToFit numberOfLines={1}>{value}</Text>{detail&&<Text style={s.statDetail}>{detail}</Text>}</View>;
}
export const s=StyleSheet.create({
  button:{minHeight:46,paddingVertical:11,paddingHorizontal:16,borderRadius:11,alignItems:"center",justifyContent:"center"},
  primary:{backgroundColor:colors.green},outline:{backgroundColor:colors.white,borderWidth:1,borderColor:colors.border},
  danger:{backgroundColor:colors.redBg},disabled:{opacity:.45},pressed:{opacity:.78},
  buttonText:{fontSize:15,fontWeight:"700",textAlign:"center"},white:{color:colors.white},ink:{color:colors.ink},
  red:{color:colors.red},green:{color:colors.green,fontWeight:"700"},
  card:{backgroundColor:colors.white,borderWidth:1,borderColor:colors.border,borderRadius:16,padding:16,gap:13},
  cardTitle:{fontSize:18,fontWeight:"800",color:colors.ink,letterSpacing:-.5},
  subtitle:{fontSize:14,color:colors.muted,lineHeight:21},
  field:{gap:6},label:{fontSize:14,fontWeight:"700",color:colors.ink},
  input:{minHeight:46,borderWidth:1,borderColor:colors.border,borderRadius:10,padding:11,color:colors.ink,fontSize:16,backgroundColor:colors.white},
  multiline:{minHeight:85,textAlignVertical:"top"},
  chips:{flexDirection:"row",flexWrap:"wrap",gap:7},
  chip:{minHeight:40,borderRadius:8,paddingVertical:9,paddingHorizontal:10,borderWidth:1,borderColor:colors.border,justifyContent:"center"},
  chipActive:{backgroundColor:colors.tint,borderColor:"#A7C8AA"},
  chipText:{fontWeight:"600",fontSize:13,color:colors.muted},chipTextActive:{color:colors.green,fontWeight:"800"},
  switchRow:{flexDirection:"row",alignItems:"center",justifyContent:"space-between",gap:10},
  switchLabel:{fontSize:15,color:colors.ink,flex:1,fontWeight:"600"},
  picker:{minHeight:46,borderWidth:1,borderColor:colors.border,borderRadius:10,padding:11,flexDirection:"row",justifyContent:"space-between",alignItems:"center",gap:8},
  pickerText:{color:colors.ink,fontSize:15,flex:1},
  modalWrap:{flex:1,justifyContent:"flex-end"},backdrop:{...StyleSheet.absoluteFill,backgroundColor:"#132E247A"},
  sheet:{backgroundColor:colors.white,padding:18,borderTopLeftRadius:22,borderTopRightRadius:22,maxHeight:"78%",gap:12},
  sheetHead:{flexDirection:"row",justifyContent:"space-between",alignItems:"center",gap:8},
  option:{minHeight:54,padding:12,borderBottomWidth:1,borderColor:colors.border,flexDirection:"row",alignItems:"center",gap:12},
  selectedOption:{backgroundColor:colors.tint,borderRadius:8},
  row:{flexDirection:"row",alignItems:"center",justifyContent:"space-between",gap:10,paddingVertical:9,borderBottomWidth:1,borderColor:colors.border},
  muted:{fontSize:14,color:colors.muted,flexShrink:1,lineHeight:20},rowValue:{fontWeight:"700",fontSize:15,color:colors.ink,flexShrink:1,textAlign:"right"},
  stat:{flex:1,borderRadius:12,minWidth:0,padding:13,backgroundColor:colors.white,borderWidth:1,borderColor:colors.border,gap:5},
  statLabel:{fontSize:13,color:colors.muted,fontWeight:"600"},statNumber:{fontSize:25,color:colors.ink,fontWeight:"800",letterSpacing:-.8},statDetail:{fontSize:12,color:colors.muted},
});
