(function () {
  'use strict';

  const POS_NAMES = {GK:'GK',RB:'RB',CB:'CB',LB:'LB',CDM:'CDM',RM:'RM',CM:'CM',LM:'LM',LW:'LW',CAM:'CAM',RW:'RW',ST:'ST'};
  const POS_ZH = {GK:'门将',RB:'右后卫',CB:'中后卫',LB:'左后卫',CDM:'后腰',RM:'右前卫',CM:'中前卫',LM:'左前卫',LW:'左边锋',CAM:'前腰',RW:'右边锋',ST:'前锋'};
  const ATTR_KEYS = ['acceleration','aggression','ballcontrol','crossing','dribbling','finishing','freekicks','heading','longpassing','longshotaccuracy','marking','playercomposure','positioning','reactions','shortpassing','shotpower','sprintspeed','stamina','strength','tackling','tacticalawareness','gkdiving','gkpositioning','handling','reflexes'];
  const ATTR_ZH = {acceleration:'加速度',aggression:'侵略性',ballcontrol:'控球',crossing:'传中',dribbling:'盘带',finishing:'射门',freekicks:'任意球',heading:'头球',longpassing:'长传',longshotaccuracy:'远射',marking:'盯人',playercomposure:'沉着',positioning:'跑位',reactions:'反应',shortpassing:'短传',shotpower:'射门力量',sprintspeed:'冲刺速度',stamina:'体能',strength:'力量',tackling:'抢断',tacticalawareness:'战术意识',gkdiving:'扑救',gkpositioning:'门将站位',handling:'手型',reflexes:'门将反应'};
  const TRAINING_DRILLS = {
    balanced:{label:'均衡训练',desc:'按位置均衡发展；不额外加专项属性',attrs:[]},
    runs:{label:'跑位',desc:'无球前插与反应：跑位、加速、反应',attrs:['positioning','acceleration','reactions']},
    linkup:{label:'配合',desc:'短传串联与控球：短传、控球、沉着',attrs:['shortpassing','ballcontrol','playercomposure']},
    overlap:{label:'套边',desc:'边路套上：传中、冲刺、体能',attrs:['crossing','sprintspeed','stamina']},
    offball:{label:'无球跑位',desc:'无球扯动：跑位、战术意识、加速',attrs:['positioning','tacticalawareness','acceleration']},
    shape:{label:'阵型保持',desc:'站位纪律：战术意识、盯人、沉着',attrs:['tacticalawareness','marking','playercomposure']},
    press:{label:'主动逼抢',desc:'统一上抢：侵略性、体能、抢断',attrs:['aggression','stamina','tackling']},
    drop:{label:'主动收缩',desc:'回收保护：战术意识、盯人、跑位',attrs:['tacticalawareness','marking','positioning']}
  };
  function trainingQualityFactor(state){ const iq=[0.82,1,1.16][Number(state.trainingIntensity)||0]||1; const co=clamp(0.86+(Number(state.fitnessCoach)||10)*0.012,0.86,1.18); return Math.round(iq*co*100)/100; }
  function trainingAgeFactor(age){ return age<=20?1.3:age<=24?1.12:age<=28?0.92:age<=31?0.72:age<=33?0.58:0.42; }

  const WEIGHTS = {
    GK:{gkdiving:22,gkpositioning:18,handling:16,reflexes:22,reactions:10,positioning:4,playercomposure:4,strength:4},
    CB:{marking:18,tackling:18,heading:12,strength:15,tacticalawareness:10,reactions:8,playercomposure:6,stamina:6,acceleration:5,sprintspeed:2},
    RB:{sprintspeed:13,acceleration:13,crossing:12,tackling:16,marking:12,stamina:10,tacticalawareness:8,reactions:6,shortpassing:5,strength:3,playercomposure:2},
    LB:{sprintspeed:13,acceleration:13,crossing:12,tackling:16,marking:12,stamina:10,tacticalawareness:8,reactions:6,shortpassing:5,strength:3,playercomposure:2},
    CDM:{tackling:18,marking:14,stamina:14,tacticalawareness:12,shortpassing:12,strength:9,playercomposure:7,reactions:5,heading:4,longpassing:5},
    CM:{shortpassing:18,ballcontrol:12,stamina:13,tacticalawareness:12,longpassing:10,dribbling:8,tackling:8,reactions:7,playercomposure:7,positioning:5},
    RM:{crossing:16,sprintspeed:12,acceleration:12,dribbling:12,stamina:14,shortpassing:10,ballcontrol:8,tacticalawareness:6,tackling:6,finishing:4},
    LM:{crossing:16,sprintspeed:12,acceleration:12,dribbling:12,stamina:14,shortpassing:10,ballcontrol:8,tacticalawareness:6,tackling:6,finishing:4},
    CAM:{shortpassing:16,dribbling:12,ballcontrol:12,longshotaccuracy:9,positioning:9,finishing:10,playercomposure:10,reactions:7,crossing:8,tacticalawareness:7},
    LW:{acceleration:14,sprintspeed:14,dribbling:16,finishing:12,crossing:11,ballcontrol:12,shortpassing:8,positioning:7,playercomposure:6},
    RW:{acceleration:14,sprintspeed:14,dribbling:16,finishing:12,crossing:11,ballcontrol:12,shortpassing:8,positioning:7,playercomposure:6},
    ST:{finishing:22,positioning:14,shotpower:10,heading:8,strength:10,acceleration:9,sprintspeed:9,playercomposure:8,ballcontrol:6,dribbling:4}
  };

  // A player's natural role is a football position; nearby roles are usable but carry a penalty.
  const FIT = {
    GK:{GK:1},
    RB:{RB:1,CB:0.82,CDM:0.78,RM:0.78,LB:0.72},
    LB:{LB:1,CB:0.82,CDM:0.78,LM:0.78,RB:0.72},
    CB:{CB:1,CDM:0.84,RB:0.78,LB:0.78},
    CDM:{CDM:1,CM:0.92,CB:0.82},
    CM:{CM:1,CDM:0.86,CAM:0.87,RM:0.82,LM:0.82},
    CAM:{CAM:1,CM:0.84,ST:0.8,RW:0.8,LW:0.8},
    RM:{RM:1,RW:0.9,CM:0.82,RB:0.78},
    LM:{LM:1,LW:0.9,CM:0.82,LB:0.78},
    RW:{RW:1,RM:0.9,LW:0.87,ST:0.8,CAM:0.8},
    LW:{LW:1,LM:0.9,RW:0.87,ST:0.8,CAM:0.8},
    ST:{ST:1,CAM:0.82,RW:0.81,LW:0.81}
  };

  // x,y are percentages on the tactical board (own goal at bottom).
  const FORMATION_DEFS = [
    {id:'4-3-3',name:'4-3-3 边锋',tag:'现代标配',slots:[
      {role:'GK',x:50,y:90},{role:'LB',x:9,y:67},{role:'CB',x:35,y:70},{role:'CB',x:65,y:70},{role:'RB',x:91,y:67},
      {role:'CM',x:23,y:49},{role:'CM',x:50,y:55},{role:'CM',x:77,y:49},{role:'LW',x:12,y:24},{role:'ST',x:50,y:16},{role:'RW',x:88,y:24}]},
    {id:'4-2-3-1',name:'4-2-3-1',tag:'双后腰',slots:[
      {role:'GK',x:50,y:90},{role:'LB',x:9,y:67},{role:'CB',x:35,y:70},{role:'CB',x:65,y:70},{role:'RB',x:91,y:67},
      {role:'CDM',x:30,y:58},{role:'CDM',x:70,y:58},{role:'LW',x:12,y:34},{role:'CAM',x:50,y:35},{role:'RW',x:88,y:34},{role:'ST',x:50,y:16}]},
    {id:'4-3-3-dm',name:'4-3-3 单后腰',tag:'控球',slots:[
      {role:'GK',x:50,y:90},{role:'LB',x:9,y:67},{role:'CB',x:35,y:70},{role:'CB',x:65,y:70},{role:'RB',x:91,y:67},
      {role:'CDM',x:50,y:59},{role:'CM',x:22,y:45},{role:'CM',x:78,y:45},{role:'LW',x:12,y:24},{role:'ST',x:50,y:16},{role:'RW',x:88,y:24}]},
    {id:'3-4-3',name:'3-4-3',tag:'高位压迫',slots:[
      {role:'GK',x:50,y:90},{role:'CB',x:24,y:70},{role:'CB',x:50,y:70},{role:'CB',x:76,y:70},
      {role:'LM',x:10,y:50},{role:'CM',x:35,y:51},{role:'CM',x:65,y:51},{role:'RM',x:90,y:50},{role:'LW',x:16,y:24},{role:'ST',x:50,y:16},{role:'RW',x:84,y:24}]},
    {id:'3-4-2-1',name:'3-4-2-1',tag:'双前腰',slots:[
      {role:'GK',x:50,y:90},{role:'CB',x:24,y:70},{role:'CB',x:50,y:70},{role:'CB',x:76,y:70},
      {role:'LM',x:10,y:50},{role:'CM',x:35,y:54},{role:'CM',x:65,y:54},{role:'RM',x:90,y:50},{role:'CAM',x:35,y:31},{role:'CAM',x:65,y:31},{role:'ST',x:50,y:16}]},
    {id:'4-4-2',name:'4-4-2',tag:'经典双前锋',slots:[
      {role:'GK',x:50,y:90},{role:'LB',x:9,y:67},{role:'CB',x:35,y:70},{role:'CB',x:65,y:70},{role:'RB',x:91,y:67},
      {role:'LM',x:15,y:45},{role:'CM',x:36,y:50},{role:'CM',x:64,y:50},{role:'RM',x:85,y:45},{role:'ST',x:38,y:18},{role:'ST',x:62,y:18}]},
    {id:'3-5-2',name:'3-5-2',tag:'翼卫',slots:[
      {role:'GK',x:50,y:90},{role:'CB',x:24,y:70},{role:'CB',x:50,y:70},{role:'CB',x:76,y:70},
      {role:'CDM',x:50,y:58},{role:'CM',x:26,y:45},{role:'CM',x:62,y:45},{role:'LM',x:9,y:42},{role:'RM',x:91,y:42},{role:'ST',x:38,y:18},{role:'ST',x:62,y:18}]},
    {id:'5-3-2',name:'5-3-2',tag:'三中卫',slots:[
      {role:'GK',x:50,y:90},{role:'LB',x:6,y:63},{role:'CB',x:24,y:70},{role:'CB',x:50,y:70},{role:'CB',x:76,y:70},{role:'RB',x:94,y:63},
      {role:'CM',x:22,y:48},{role:'CM',x:50,y:51},{role:'CM',x:78,y:48},{role:'ST',x:38,y:18},{role:'ST',x:62,y:18}]}
  ];

  const RULEBOOK = [
    {from:2013,key:'ball-to-hand',title:'2013/14 · 球打手时代',note:'手臂张开/不自然扩大时，即使没有故意也常判手球；进攻手球相对宽松。',penaltyBias:0.55,var:false,maxSubs:3},
    {from:2017,key:'deliberate',title:'2017/18 · 故意 + 非自然扩大',note:'看是否有意触球，以及手臂是否使身体不自然地扩大；无意但张臂仍可判。',penaltyBias:0.46,var:false,maxSubs:3},
    {from:2018,key:'var-era',title:'2018/19 · VAR 时代',note:'VAR 可复核明显错判；手球仍以故意/非自然扩大为主，禁区内手臂高于肩部风险增加。',penaltyBias:0.44,var:true,maxSubs:3},
    {from:2020,key:'modern',title:'2020/21 · 现代手球',note:'手臂高于肩部、明显超出身体轮廓通常判；进球前队友手球也被严查。',penaltyBias:0.5,var:true,maxSubs:5},
    {from:2021,key:'strict-arm',title:'2021/22 · 严格手臂轮廓',note:'更强调手臂是否高于肩 / 主动扩大防守面积；进攻端手球判罚更严格。',penaltyBias:0.56,var:true,maxSubs:5}
  ];

  function clamp(x,a,b){ return Math.max(a,Math.min(b,x)); }
  function round1(x){ return Math.round(x*10)/10; }
  function clone(o){ return JSON.parse(JSON.stringify(o)); }
  function hash(str){ let h=2166136261; for(let i=0;i<str.length;i++){h^=str.charCodeAt(i);h=Math.imul(h,16777619);} return h>>>0; }
  function mulberry32(seed){ let a=seed>>>0; return function(){ a|=0; a=(a+0x6D2B79F5)|0; let t=Math.imul(a^(a>>>15),1|a); t=(t+Math.imul(t^(t>>>7),61|t))^t; return ((t^(t>>>14))>>>0)/4294967296; }; }
  function poisson(lambda,rng){ let L=Math.exp(-Math.max(0,lambda)), k=0, p=1; do{k++; p*=rng();} while(p>L); return Math.min(9,k-1); }
  function pickWeighted(items, weights, rng){ let total=weights.reduce((a,b)=>a+b,0), z=rng()*total; for(let i=0;i<items.length;i++){ z-=weights[i]; if(z<=0) return items[i]; } return items[items.length-1]; }

  function rating(attrs,pos){
    const w=WEIGHTS[pos]||WEIGHTS.CM; let s=0,t=0;
    for(const k in w){ s+=(attrs[k]||50)*w[k]; t+=w[k]; }
    return clamp(Math.round(s/t),1,99);
  }
  function roleFit(pos,role){ return (FIT[pos]&&FIT[pos][role])||0.55; }

  function buildWorld(data){
    const players={},teams={},leagues={},squads=new Map();
    for(const p of data.players) players[p.id]=p;
    data.players.forEach((p,i)=>{ try{Object.defineProperty(p,'_ai',{value:i,enumerable:false})}catch(e){p._ai=i} });
    for(const t of data.teams) teams[t.id]=t;
    for(const l of data.leagues) leagues[l.id]=l;
    for(const p of data.players) if(p.teamId){ if(!squads.has(p.teamId)) squads.set(p.teamId,[]); squads.get(p.teamId).push(p.id); }
    for(const [tid,ids] of squads) squads.set(tid,ids.slice().sort((a,b)=>{const x=players[a],y=players[b]; return (x.jersey||999)-(y.jersey||999)||x.id-y.id;}));
    return {data,players,teams,leagues,squads};
  }

  function effectiveAge(p,state){ return p.age + (state.seasonIndex||0); }
  function effectiveOvr(p,state){ return clamp(Math.round(p.ovr + ((state.ratingOffset&&state.ratingOffset[p.id])||0)),35,99); }
  // v0.2: each season changes the 25 individual attributes. Shifts are packed as Int16 (25 per player, in ATTR_KEYS order) and base64'd into state.attrShiftB64. The decoded array is a non-enumerable cache so JSON.stringify(state) never writes it twice.
  function attrShiftArray(state){
    if(state._attrShift) return state._attrShift;
    let arr=null;
    if(state.attrShiftB64){ try{ const bin=atob(state.attrShiftB64); const bytes=new Uint8Array(bin.length); for(let i=0;i<bin.length;i++) bytes[i]=bin.charCodeAt(i); arr=new Int16Array(bytes.buffer); }catch(e){ arr=null; } }
    if(!arr) arr=new Int16Array(32564*ATTR_KEYS.length);
    try{ Object.defineProperty(state,'_attrShift',{value:arr,writable:true,configurable:true,enumerable:false}); }catch(e){ state._attrShift=arr; }
    return arr;
  }
  function encodeAttrShift(state){
    const a=state._attrShift; if(!a) return '';
    const bytes=new Uint8Array(a.buffer,a.byteOffset,a.byteLength); let s='';
    for(let i=0;i<bytes.length;i+=0x8000) s+=String.fromCharCode.apply(null,bytes.subarray(i,i+0x8000));
    return btoa(s);
  }
  function effectiveAttrs(p,state){
    const a=state._attrShift; if(!a) return p.attrs;
    const base=(p._ai||0)*ATTR_KEYS.length, out={};
    for(let i=0;i<ATTR_KEYS.length;i++){ const k=ATTR_KEYS[i]; out[k]=clamp((p.attrs[k]||1)+a[base+i]/100,1,99); }
    return out;
  }
  function effectiveAttr(p,state,k){
    const a=state._attrShift; if(!a) return p.attrs[k]||1;
    return clamp((p.attrs[k]||1)+a[(p._ai||0)*ATTR_KEYS.length+ATTR_KEYS.indexOf(k)]/100,1,99);
  }
  const _attrFactorCache={};
  function attrGrowthFactors(pos){
    if(_attrFactorCache[pos]) return _attrFactorCache[pos];
    const w=WEIGHTS[pos]||WEIGHTS.CM; const ws=ATTR_KEYS.map(k=>w[k]||0); const sum=ws.reduce((a,b)=>a+b,0)||1; const mean=sum/ATTR_KEYS.length;
    const raw=ws.map(v=>0.70+0.60*(v/mean)); const weighted=raw.reduce((s,f,i)=>s+ws[i]*f,0)/sum; const f=raw.map(x=>x/weighted);
    _attrFactorCache[pos]=f; return f;
  }
  // Add a fractional per-attribute shift (hundredths) and return the new weighted OVR. All 25 values are touched, with position-relevant attributes moving more.
  function updateAttrsByDelta(state,p,d){
    const a=attrShiftArray(state), f=attrGrowthFactors(p.pos), base=(p._ai||0)*ATTR_KEYS.length;
    for(let i=0;i<ATTR_KEYS.length;i++) a[base+i]=Math.max(-5000,Math.min(5000,a[base+i]+Math.round(d*100*f[i])));
    return rating(effectiveAttrs(p,state),p.pos);
  }
  // v0.1 stored only an OVR offset. Fold it into all 25 attributes (uniform shift), then re-anchor ratingOffset to the recomputed weighted OVR.
  function migrateAttrDelta(world,state){
    if(state.attrShiftB64){ attrShiftArray(state); return true; }
    if(!state.ratingOffset||!Object.keys(state.ratingOffset).length){ return false; }
    const a=attrShiftArray(state); const ps=world.data.players;
    for(const p of ps){ const d=Math.round((state.ratingOffset[p.id]||0)*100); if(d) for(let i=0;i<ATTR_KEYS.length;i++) a[(p._ai||0)*ATTR_KEYS.length+i]=d; }
    state.attrShiftB64=encodeAttrShift(state); return true;
  }
  function getJersey(state,p){ const v=state.jerseys&&state.jerseys[p.id]; return v==null?(p.jersey||0):v; }
  // Club-retired shirt numbers. Each entry can be toggled off or deleted in the app settings.
  const RETIRED_NUMBER_DEFAULTS=[
    {teamId:47,number:3,who:'Paolo Maldini',note:'AC Milan 永久封存'},{teamId:47,number:6,who:'Franco Baresi',note:'AC Milan 永久封存'},
    {teamId:481,number:16,who:'Antonio Puerta',note:'Sevilla FC 永久封存'},{teamId:190,number:10,who:'Roberto Baggio',note:'Brescia 为巴乔封存'},
    {teamId:48,number:10,who:'Diego Maradona',note:'Napoli 永久封存'},{teamId:245,number:14,who:'Johan Cruyff',note:'Ajax 永久封存'}
  ];
  function defaultRetiredNumberRules(){ return RETIRED_NUMBER_DEFAULTS.map(function(r){return {teamId:r.teamId,number:r.number,who:r.who,note:r.note,active:true,builtin:true}}); }
  function retiredNumberRules(state){ return state.retiredNumberRules||[]; }
  function activeRetiredNumbers(state,teamId){ return retiredNumberRules(state).filter(function(r){return r.teamId===teamId&&r.active}).map(function(r){return Number(r.number)}).sort(function(a,b){return a-b}); }
  function isRetiredNumber(state,teamId,n){ return activeRetiredNumbers(state,teamId).indexOf(Number(n))>=0; }
  function jerseyOwner(state,world,teamId,n){ const ids=state.squads[teamId]||[]; for(const id of ids) if(getJersey(state,world.players[id])===Number(n)) return id; return 0; }
  function moveRetiredHolder(world,state,teamId,n){ const ids=state.squads[teamId]||[],moves=[]; let guard=0; while(guard++<8){ const pid=jerseyOwner(state,world,teamId,n); if(!pid) break; const to=freeNumber(world,state,teamId,[n]); if(!(to>=1)) break; state.jerseys[pid]=to; moves.push({pid:pid,from:Number(n),to:to}); } return moves; }
  function applyRetiredNumbers(world,state){ const moves=[]; for(const r of retiredNumberRules(state)) if(r.active) for(const m of moveRetiredHolder(world,state,r.teamId,r.number)){ m.rule=r; moves.push(m); } return moves; }
  function migrateRetiredNumberRules(world,state){
    if(Array.isArray(state.retiredNumberRules)) return [];
    state.retiredNumberRules=defaultRetiredNumberRules();
    for(const k of Object.keys(state.numberRules||{})){
      const rr=state.numberRules[k]; if(!rr) continue; for(const n of (rr.reserved||[])){ const t=Number(k),no=Number(n);
        if(!state.retiredNumberRules.some(function(x){return x.teamId===t&&x.number===no})) state.retiredNumberRules.push({teamId:t,number:no,who:'旧档保留空号',note:'从 v0.10 号码规则迁移',active:true,builtin:false});
      } rr.reserved=[];
    }
    return applyRetiredNumbers(world,state);
  }
  function setRetiredNumberRuleActive(world,state,index,active){
    const r=(state.retiredNumberRules||[])[Number(index)]; if(!r) return {ok:false,msg:'找不到这条永久空缺规则'};
    r.active=!!active; let moved=[]; if(r.active) moved=moveRetiredHolder(world,state,r.teamId,r.number);
    const mt=moved.length?'；'+world.players[moved[0].pid].name+' #'+r.number+'→#'+moved[0].to:'';
    return {ok:true,msg:'#'+r.number+' '+(r.active?'已生效，永久空缺':'已停用，可重新使用')+mt,moved:moved};
  }
  function addRetiredNumberRule(world,state,teamId,number,who){
    teamId=Number(teamId); number=Number(number); if(!world.teams[teamId]) return {ok:false,msg:'球队不存在'};
    if(!Number.isInteger(number)||number<1||number>99) return {ok:false,msg:'号码必须在 1–99'};
    if((state.retiredNumberRules||[]).some(function(r){return r.teamId===teamId&&r.number===number})) return {ok:false,msg:'这个俱乐部已有同一号码的规则，可直接勾选/取消'};
    const r={teamId:teamId,number:number,who:String(who||'').trim(),note:'手动添加',active:true,builtin:false};
    state.retiredNumberRules=state.retiredNumberRules||[]; state.retiredNumberRules.push(r); const moved=moveRetiredHolder(world,state,teamId,number);
    return {ok:true,msg:'已添加 '+world.teams[teamId].name+' #'+number+' 永久空缺'+(moved.length?'；原持有人已改号':''),moved:moved};
  }
  function removeRetiredNumberRule(state,index){ const rs=state.retiredNumberRules||[]; const i=Number(index); if(!(i>=0&&i<rs.length)) return {ok:false,msg:'找不到这条规则'}; const r=rs.splice(i,1)[0]; return {ok:true,msg:'已删除 #'+r.number+' 永久空缺，可重新使用'}; }
  function numberChoices(world,state,teamId,ignorePid){ const ids=state.squads[teamId]||[],ret=activeRetiredNumbers(state,teamId),out=[]; for(let n=1;n<=99;n++){ let owner=0; for(const id of ids) if(id!==ignorePid&&getJersey(state,world.players[id])===n){owner=id;break} out.push({number:n,retired:ret.includes(n),ownerPid:owner}); } return out; }
  function assignIncomingNumber(world,state,teamId,pid,newNo,ownerNewNo){
    const win=numberWindow(state); if(!win.open) return {ok:false,msg:win.label+'已关闭：只能在号码窗口内给新援选号'};
    const ids=state.squads[teamId]||[]; if(!ids.includes(pid)) return {ok:false,msg:'球员不在该队'}; newNo=Number(newNo);
    if(!Number.isInteger(newNo)||newNo<1||newNo>99) return {ok:false,msg:'号码必须在 1–99'};
    if(isRetiredNumber(state,teamId,newNo)) return {ok:false,msg:'#'+newNo+' 是这个俱乐部的永久空缺号码；请先在号码设置取消勾选'};
    const p=world.players[pid], old=getJersey(state,p); if(newNo===old) return {ok:true,msg:p.name+' 仍穿 #'+newNo};
    const owner=jerseyOwner(state,world,teamId,newNo); if(owner===pid) return {ok:true,msg:p.name+' 已穿 #'+newNo};
    if(owner&&(ownerNewNo==null||ownerNewNo==='')) return {ok:false,needOwner:true,ownerPid:owner,msg:'#'+newNo+' 目前属于 '+world.players[owner].name+'，请先为这位老球员选择新号码'};
    if(owner){ const nn=Number(ownerNewNo); if(!Number.isInteger(nn)||nn<1||nn>99) return {ok:false,msg:'老球员的新号码必须在 1–99'}; if(nn===newNo) return {ok:false,msg:'老球员必须换到另一个号码'}; if(isRetiredNumber(state,teamId,nn)) return {ok:false,msg:'#'+nn+' 是永久空缺号码，不可用'}; for(const id of ids) if(id!==owner&&id!==pid&&getJersey(state,world.players[id])===nn) return {ok:false,msg:'#'+nn+' 已被 '+world.players[id].name+' 使用'}; state.jerseys[owner]=nn; }
    state.jerseys[pid]=newNo;
    return {ok:true,msg:'已为 '+p.name+' 选 #'+newNo+(owner?'；'+world.players[owner].name+' 改穿 #'+ownerNewNo:''),ownerPid:owner};
  }
  function setSquadNumbers(world,state,teamId,numbers){ const win=numberWindow(state); if(!win.open) return {ok:false,msg:win.label+'已关闭：只能在号码窗口内设置全队号码'}; const ids=state.squads[teamId]||[]; const got={}; for(const id of ids){ if(!numbers||!Object.prototype.hasOwnProperty.call(numbers,id)) return {ok:false,msg:'还有球员没有填号码'}; const n=Number(numbers[id]); if(!Number.isInteger(n)||n<1||n>99) return {ok:false,msg:(world.players[id].name)+' 的号码必须在 1–99'}; if(isRetiredNumber(state,teamId,n)) return {ok:false,msg:'#'+n+' 是永久空缺号码；请先在号码设置取消勾选'}; if(got[n]) return {ok:false,msg:'#'+n+' 同时分给了 '+world.players[got[n]].name+' 和 '+world.players[id].name}; got[n]=id; } for(const id of ids) state.jerseys[id]=Number(numbers[id]); return {ok:true,msg:'已手动设置全队 '+ids.length+' 人的号码'}; }
  function statsFor(state,pid){ if(!state.stats[pid]) state.stats[pid]={apps:0,starts:0,minutes:0,goals:0,assists:0,yellow:0,red:0,subOn:0,subOff:0,subOffBefore60:0,ratingSum:0,ratingN:0,shots:0,injuryWeeks:0,injuryCount:0,runs:0,press:0}; return state.stats[pid]; }

  // Non-user leagues accumulate per-player stats in a compact Uint16 array (10 fields per player).
  // A rich 32k-entry object would push WebView localStorage past its quota after attrShiftB64 exists.
  const WORLD_STAT_KEYS=['apps','starts','minutes','goals','assists','subOffBefore60','ratingSum100','ratingN','injuryWeeks','injuryCount'];
  const WORLD_STAT_INDEX={}; WORLD_STAT_KEYS.forEach((k,i)=>{ WORLD_STAT_INDEX[k]=i; });
  function worldStatsArray(state){
    if(state._worldStats) return state._worldStats;
    let a=null;
    if(state.worldStatsB64){ try{ const bin=atob(state.worldStatsB64); const b=new Uint8Array(bin.length); for(let i=0;i<bin.length;i++) b[i]=bin.charCodeAt(i); a=new Uint16Array(b.buffer); }catch(e){ a=null; } }
    if(!a||a.length!==32564*WORLD_STAT_KEYS.length) a=new Uint16Array(32564*WORLD_STAT_KEYS.length);
    try{ Object.defineProperty(state,'_worldStats',{value:a,writable:true,configurable:true,enumerable:false}); }catch(e){ state._worldStats=a; }
    return a;
  }
  function encodeWorldStats(state){
    const a=state._worldStats; if(!a) return '';
    const bytes=new Uint8Array(a.buffer,a.byteOffset,a.byteLength); let s='';
    for(let i=0;i<bytes.length;i+=0x8000) s+=String.fromCharCode.apply(null,bytes.subarray(i,i+0x8000));
    return btoa(s);
  }
  function addWorldStat(p,state,key,value){
    const a=worldStatsArray(state), idx=(p._ai||0)*WORLD_STAT_KEYS.length+WORLD_STAT_INDEX[key];
    a[idx]=clamp(0,65535,(a[idx]||0)+(Number(value)||0));
  }
  function seasonStatsFor(state,p){
    const obj=(state.stats&&state.stats[p.id])||null; const a=worldStatsArray(state), base=(p._ai||0)*WORLD_STAT_KEYS.length;
    let hasWorld=false; for(let i=0;i<WORLD_STAT_KEYS.length;i++) if(a[base+i]){hasWorld=true;break;}
    if(!obj&&!hasWorld) return null;
    const out={apps:0,starts:0,minutes:0,goals:0,assists:0,yellow:0,red:0,subOn:0,subOff:0,subOffBefore60:0,ratingSum:0,ratingN:0,shots:0,injuryWeeks:0,injuryCount:0,runs:0,press:0};
    if(obj) for(const k in out) out[k]=obj[k]||0;
    if(hasWorld) for(const k of WORLD_STAT_KEYS){
      if(k==='ratingSum100') out.ratingSum=(out.ratingSum||0)+a[base+WORLD_STAT_INDEX[k]]/100;
      else out[k]=(out[k]||0)+a[base+WORLD_STAT_INDEX[k]];
    }
    return out;
  }
  function updateWorldQuickStats(world,state,tid,gf,ga,rng){
    const eleven=quickRating(world,state,tid); if(!eleven.length) return;
    const w=[]; for(const p of eleven) w.push(p.pos==='ST'?6:p.pos==='LW'||p.pos==='RW'?3.6:p.pos==='CAM'?2.4:p.pos==='CM'?1.2:p.pos==='LM'||p.pos==='RM'?1.8:p.pos==='GK'?0.02:0.4);
    for(const p of eleven){
      addWorldStat(p,state,'apps',1); addWorldStat(p,state,'starts',1); addWorldStat(p,state,'minutes',90);
      const rt=clamp(6.3+(gf>ga?0.35:gf<ga?-0.22:0)+(rng()-0.5)*0.9,4.5,9.7);
      addWorldStat(p,state,'ratingSum100',Math.round(rt*100)); addWorldStat(p,state,'ratingN',1);
    }
    for(let i=0;i<gf;i++){
      const sc=pickWeighted(eleven,w,rng); addWorldStat(sc,state,'goals',1);
      const ass=pickWeighted(eleven,eleven.map(p=>p.id===sc.id?0:1),rng); if(ass.id!==sc.id) addWorldStat(ass,state,'assists',1);
    }
    if(rng()<0.41&&eleven.length>4){ const out=eleven[4+Math.floor(rng()*Math.min(5,eleven.length-4))]; if(out) addWorldStat(out,state,'subOffBefore60',1); }
  }

  function makeFixtures(teamIds,seed){
    let ids=teamIds.slice(); if(ids.length%2) ids.push(0); const n=ids.length; let rounds=[];
    for(let r=0;r<n-1;r++){
      const round=[];
      for(let i=0;i<n/2;i++){ const a=ids[i],b=ids[n-1-i]; if(a&&b) round.push(((i+r)%2===0)?[a,b,-1,-1]:[b,a,-1,-1]); }
      rounds.push(round);
      ids.splice(1,0,ids.pop());
    }
    const second=rounds.map(rd=>rd.map(m=>[m[1],m[0],-1,-1]));
    const all=rounds.concat(second);
    // deterministic shuffle of the schedule order
    const r=mulberry32(seed); for(let i=all.length-1;i>0;i--){ const j=Math.floor(r()*(i+1)); const t=all[i]; all[i]=all[j]; all[j]=t; }
    return all;
  }

  function fixtureCount(state){ return state.fixtures?state.fixtures.length:0; }
  function playerValueBaseM(p,state){
    const age=effectiveAge(p,state), ovr=effectiveOvr(p,state);
    let v=Math.pow(Math.max(0,ovr-45),2.05)/55;
    let ageM = age<=20?1.18:age<=24?1.24:age<=28?1.1:age<=30?0.82:age<=32?0.58:age<=34?0.38:0.22;
    const gap=Math.max(0,p.potential-ovr);
    return Math.max(0.1,round1(v*ageM*(1+Math.min(0.35,gap*0.018))));
  }

  function teamStrength(world,state,teamId){
    const ids=(state.squads&&state.squads[teamId])||world.squads.get(teamId)||[];
    const arr=ids.map(id=>world.players[id]).filter(Boolean).map(p=>({p,o:effectiveOvr(p,state)})).sort((a,b)=>b.o-a.o).slice(0,11);
    return arr.length?Math.round(arr.reduce((s,x)=>s+x.o,0)/arr.length):0;
  }
  function teamPosition(state,teamId){
    const teams=Object.keys(state.table||{}).map(Number);
    teams.sort((a,b)=>cmpTable(state.table[a],state.table[b])||a-b);
    return teams.indexOf(teamId)+1;
  }
  function cmpTable(a,b){ return (b.pts-a.pts)||((b.gf-b.ga)-(a.gf-a.ga))||(b.gf-a.gf)||0; }
  function sortedTable(state){ return Object.keys(state.table).map(Number).sort((a,b)=>cmpTable(state.table[a],state.table[b])||a-b); }

  function numberWindow(state){
    const total=fixtureCount(state); const w=state.week; const mid=Math.floor(total/2);
    if(w<=2) return {open:true,label:'夏窗',weeks:3-w};
    if(w>=mid-1 && w<=mid+1) return {open:true,label:'冬窗',weeks:mid+2-w};
    return {open:false,label:w<mid?'夏窗已关闭':'冬窗已关闭',weeks:0};
  }
  function transferWindow(state){
    const total=fixtureCount(state); const w=state.week, mid=Math.floor(total/2);
    if(w<=2) return {open:true,label:'夏季转会窗',daysLeft:(3-w)*10};
    if(w>=mid-1&&w<=mid+1) return {open:true,label:'冬季转会窗',daysLeft:(mid+2-w)*10};
    return {open:false,label:'转会窗已关闭',daysLeft:0};
  }

  function defaultNumberRules(teamId,world){
    if(teamId===47) return {reserved:[],locks:{'2':206058}};
    return {reserved:[],locks:{}};
  }
  function lockOwner(rules,n){ for(const k in rules.locks) if(Number(k)===Number(n)) return rules.locks[k]; return null; }
  function usedNumbers(world,state,teamId){
    const s=new Set(); for(const id of state.squads[teamId]||[]) s.add(getJersey(state,world.players[id])); return s;
  }
  function freeNumber(world,state,teamId,extraExcluded){
    const used=usedNumbers(world,state,teamId); const rules=(state.numberRules||{})[teamId]||{reserved:[],locks:{}};
    const bans=new Set((rules.reserved||[]).map(Number)); for(const n of activeRetiredNumbers(state,teamId)) bans.add(Number(n)); for(const k in rules.locks) bans.add(Number(k));
    if(extraExcluded) for(const n of extraExcluded) bans.add(Number(n));
    for(let n=2;n<=99;n++) if(!used.has(n)&&!bans.has(n)) return n;
    for(let n=1;n<=99;n++) if(!used.has(n)&&!bans.has(n)) return n;
    return 99;
  }

  const TIER_GROUPS=[
    {key:'eng',leagues:[13,14,60,61]},
    {key:'ita',leagues:[31,32]},
    {key:'esp',leagues:[53,54]},
    {key:'ger',leagues:[19,20]},
    {key:'fra',leagues:[16,17]}
  ];
  const CUP_ROUND_NAMES={32:'1/16 决赛',16:'1/8 决赛',8:'1/4 决赛',4:'半决赛',2:'决赛'};
  // 4 clubs from each big-five league and 2 from six strong secondary leagues = 32.
  const EURO_SLOTS=[[13,4],[31,4],[53,4],[19,4],[16,4],[308,2],[10,2],[67,2],[7,2],[353,2],[39,2]];
  function eligibleLeagueIds(world){ return Object.keys(world.leagues).map(Number).filter(id=>id!==78&&id!==2028&&world.leagues[id].teamIds.length>=8); }
  function initLeagueMembership(world,state){
    state.leagueMembers={}; state.teamLeague={};
    for(const lid of eligibleLeagueIds(world)){ state.leagueMembers[lid]=world.leagues[lid].teamIds.slice(); for(const tid of state.leagueMembers[lid]) state.teamLeague[tid]=lid; }
  }
  function zeroTable(ids){ const t={}; for(const id of ids)t[id]={p:0,w:0,d:0,l:0,gf:0,ga:0,pts:0}; return t; }
  function initWorldSeason(world,state){
    state.worldTables={}; state.worldFixtures={}; state.worldWeek={};
    for(const lid of eligibleLeagueIds(world)){
      if(lid===state.leagueId) continue;
      const ids=(state.leagueMembers&&state.leagueMembers[lid])||world.leagues[lid].teamIds;
      state.worldTables[lid]=zeroTable(ids);
      state.worldFixtures[lid]=makeFixtures(ids,(state.seed+state.seasonIndex*100003+lid*7919)>>>0);
      state.worldWeek[lid]=0;
    }
  }
  function memberIds(world,state,lid){ return (state.leagueMembers&&state.leagueMembers[lid])||world.leagues[lid].teamIds; }
  function teamLeagueOf(world,state,tid){ return (state.teamLeague&&state.teamLeague[tid])||(world.teams[tid]&&world.teams[tid].leagueId); }
  function leagueTableFor(state,lid){ return lid===state.leagueId?state.table:((state.worldTables&&state.worldTables[lid])||{}); }
  function sortedLeagueTeamIds(state,lid){
    const tab=leagueTableFor(state,lid);
    return Object.keys(tab).map(Number).sort((a,b)=>cmpTable(tab[a],tab[b])||a-b);
  }
  function leagueWeekPlayed(state,lid){ return lid===state.leagueId?state.week:((state.worldWeek&&state.worldWeek[lid])||0); }

  function simulateWorldRound(world,state,rng,lid){
    const fixtures=state.worldFixtures&&state.worldFixtures[lid]; if(!fixtures) return 0;
    const idx=state.worldWeek[lid]||0; if(idx>=fixtures.length) return 0;
    const tab=state.worldTables[lid]; const strengths={};
    const getStrength=tid=>{ if(strengths[tid]===undefined) strengths[tid]=teamStrength(world,state,tid); return strengths[tid]; };
    for(const m of fixtures[idx]){
      const h=m[0],a=m[1]; if(!tab[h]||!tab[a]) continue; const hs=getStrength(h),as=getStrength(a);
      const xgH=clamp(1.25+(hs-as)*0.055+0.16,0.2,3.5), xgA=clamp(1.1+(as-hs)*0.055,0.2,3.5);
      const hg=poisson(xgH,rng),ag=poisson(xgA,rng); const rh=tab[h],ra=tab[a];
      rh.p++; ra.p++; rh.gf+=hg; rh.ga+=ag; ra.gf+=ag; ra.ga+=hg;
      if(hg>ag){rh.w++;rh.pts+=3;ra.l++;} else if(hg<ag){ra.w++;ra.pts+=3;rh.l++;} else {rh.d++;ra.d++;rh.pts++;ra.pts++;}
      // All 34 leagues contribute real player-level performance to the season-end attribute model.
      updateWorldQuickStats(world,state,h,hg,ag,rng); updateWorldQuickStats(world,state,a,ag,hg,rng);
    }
    state.worldWeek[lid]=idx+1; return 1;
  }
  function simulateWorldWeek(world,state,rng){
    if(!state.worldFixtures) return 0; let n=0;
    for(const lid of Object.keys(state.worldFixtures).map(Number)) n+=simulateWorldRound(world,state,rng,lid);
    return n;
  }
  function finishWorldSeason(world,state,rng){
    if(!state.worldFixtures) return []; const guardRng=rng||mulberry32((state.seed^0x9e3779b9)>>>0); let n=0;
    for(const lid of Object.keys(state.worldFixtures).map(Number)){ let guard=0; while((state.worldWeek[lid]||0)<state.worldFixtures[lid].length&&guard++<80){n+=simulateWorldRound(world,state,guardRng,lid);} }
    state.worldChampions={}; for(const lid of Object.keys(state.worldFixtures).map(Number)){ const s=sortedLeagueTeamIds(state,Number(lid)); state.worldChampions[lid]=s[0]||0; }
    return n;
  }
  function computePromotionChanges(state){
    const out=[];
    for(const g of TIER_GROUPS){
      for(let i=0;i<g.leagues.length-1;i++){
        const up=g.leagues[i],low=g.leagues[i+1]; const n=g.key==='eng'?3:2;
        const topUp=sortedLeagueTeamIds(state,up), topLow=sortedLeagueTeamIds(state,low); if(topUp.length<n||topLow.length<n) continue;
        for(const tid of topUp.slice(-n)) out.push({type:'relegated',teamId:tid,fromLeague:up,toLeague:low});
        for(const tid of topLow.slice(0,n)) out.push({type:'promoted',teamId:tid,fromLeague:low,toLeague:up});
      }
    }
    return out;
  }
  function applyPromotionChanges(state,changes){
    if(!changes||!changes.length) return [];
    for(const c of changes){ const from=state.leagueMembers[c.fromLeague],to=state.leagueMembers[c.toLeague]; if(!from||!to) continue; const k=from.indexOf(c.teamId); if(k>=0) from.splice(k,1); if(!to.includes(c.teamId)) to.push(c.teamId); state.teamLeague[c.teamId]=c.toLeague; }
    if(state.teamLeague&&state.teamLeague[state.teamId]) state.leagueId=state.teamLeague[state.teamId];
    return changes;
  }
  function accumulateTable(tab,h,a,hg,ag){
    if(!tab[h]||!tab[a]) return; tab[h].p++; tab[a].p++; tab[h].gf+=hg; tab[h].ga+=ag; tab[a].gf+=ag; tab[a].ga+=hg;
    if(hg>ag){tab[h].w++;tab[h].pts+=3;tab[a].l++;} else if(hg<ag){tab[a].w++;tab[a].pts+=3;tab[h].l++;} else {tab[h].d++;tab[a].d++;tab[h].pts++;tab[a].pts++;}
  }

  function shuffleWithRng(arr,rng){ const a=arr.slice(); for(let i=a.length-1;i>0;i--){ const j=Math.floor(rng()*(i+1)); const t=a[i];a[i]=a[j];a[j]=t; } return a; }
  function buildCup(key,name,teamIds,weeks,seed){
    const rng=mulberry32(seed>>>0); const arr=shuffleWithRng(teamIds.slice(0,32),rng); const ties=[];
    for(let i=0;i<arr.length;i+=2) ties.push({h:arr[i],a:arr[i+1],hg:-1,ag:-1,winner:null,penH:null,penA:null});
    if(!ties.length) return null;
    return {key,name,weeks:weeks.slice(),rounds:[{name:CUP_ROUND_NAMES[arr.length]||'淘汰赛',ties}],done:false,champion:null,userOut:false,userRound:0};
  }
  function domesticCupTeamIds(world,state){
    const g=TIER_GROUPS.find(x=>x.leagues.includes(state.leagueId)); const lids=g?g.leagues:[state.leagueId]; const allowed={};
    for(const lid of lids) for(const tid of memberIds(world,state,lid)) allowed[tid]=1;
    const arr=Object.keys(allowed).map(Number).sort((a,b)=>(world.teams[b].rating-world.teams[a].rating)||a-b).slice(0,32);
    if(!arr.includes(state.teamId)){ if(arr.length>=32) arr.pop(); arr.push(state.teamId); }
    return arr;
  }
  function chooseEuropeTeamIds(world,state){
    const out=[],seen=new Set();
    for(const [lid,slots] of EURO_SLOTS){
      const tab=leagueTableFor(state,lid); const played=Object.keys(tab).some(id=>tab[id].p>0);
      let ids=played?sortedLeagueTeamIds(state,lid):memberIds(world,state,lid).slice().sort((a,b)=>(world.teams[b].rating-world.teams[a].rating)||a-b);
      for(const tid of ids.slice(0,slots)) if(!seen.has(tid)){ seen.add(tid); out.push(tid); }
    }
    return out.slice(0,32);
  }
  function europeCupTeamIds(world,state){
    const pre=state.nextEuropeTeamIds;
    if(pre&&pre.length) return pre.slice(0,32);
    return chooseEuropeTeamIds(world,state);
  }
  function cupSchedule(total,offset){
    const out=[]; for(let r=0;r<5;r++){ let w=Math.max(1,Math.min(total-2+offset,Math.round(total*(r+1)/5.5)+offset)); if(out.length&&w<=out[out.length-1]) w=Math.min(total,out[out.length-1]+1); out.push(w); }
    return out;
  }
  function initSeasonCups(world,state){
    const total=state.fixtures.length; const dWeights=cupSchedule(total,0), eWeights=cupSchedule(total,1);
    state.cups={domestic:buildCup('domestic','国家杯',domesticCupTeamIds(world,state),dWeights,state.seed+state.seasonIndex*991+17),europe:buildCup('europe','欧洲冠军杯',europeCupTeamIds(world,state),eWeights,state.seed+state.seasonIndex*997+31)};
  }
  function shootoutWinner(h,a,rng){
    let ph=0,pa=0; for(let i=0;i<5;i++){ if(rng()<0.76)ph++; if(rng()<0.76)pa++; }
    let g=0; while(ph===pa&&g++<30){ if(rng()<0.76)ph++; if(rng()<0.76)pa++; }
    if(ph===pa){ ph++; }
    return {penH:ph,penA:pa,winner:ph>pa?h:a};
  }
  function playCupRound(world,state,cup,rng){
    const rd=cup.rounds[cup.rounds.length-1]; let userResult=null;
    for(const tie of rd.ties){
      const isUser=tie.h===state.teamId||tie.a===state.teamId;
      const res=isUser?simulateMatch(world,state,[tie.h,tie.a],rng):simulateQuick(world,state,[tie.h,tie.a],rng);
      tie.hg=res.hg; tie.ag=res.ag;
      if(tie.hg===tie.ag){ const so=shootoutWinner(tie.h,tie.a,rng); tie.penH=so.penH; tie.penA=so.penA; tie.winner=so.winner; } else tie.winner=tie.hg>tie.ag?tie.h:tie.a;
      if(isUser && !userResult){ res.cup={key:cup.key,name:cup.name,round:rd.name}; userResult=res; updateBoardForMatch(world,state,res); applyMatchCards(world,state,res); }
    }
    const winners=rd.ties.map(t=>t.winner).filter(Boolean);
    if(winners.includes(state.teamId)) cup.userRound=cup.rounds.length;
    else if(rd.ties.some(t=>t.h===state.teamId||t.a===state.teamId)) cup.userOut=true;
    if(winners.length===1){ cup.done=true; cup.champion=winners[0]; cup.championWonUser=winners[0]===state.teamId; const reward=cup.key==='europe'?12:6; if(cup.championWonUser){ state.budgetM=round1(state.budgetM+reward); state.board.confidence=clamp((state.board.confidence||50)+(cup.key==='europe'?10:6),1,99); } state.news.push({week:state.week,type:'cup',text:cup.name+'冠军：'+world.teams[cup.champion].name+(cup.championWonUser?'（我队！）':'')}); }
    else { const next=[]; for(let i=0;i<winners.length;i+=2) next.push({h:winners[i],a:winners[i+1],hg:-1,ag:-1,winner:null,penH:null,penA:null}); cup.rounds.push({name:CUP_ROUND_NAMES[winners.length]||'淘汰赛',ties:next}); }
    return {cup,userResult,roundName:rd.name};
  }
  function maybePlayCups(world,state,rng){
    const out=[]; if(!state.cups) return out;
    for(const key of ['domestic','europe']){ const cup=state.cups[key]; if(!cup||cup.done) continue; const idx=cup.rounds.length-1; if(cup.weeks[idx]!==state.week) continue; const r=playCupRound(world,state,cup,rng); if(r.userResult) out.push(r.userResult); }
    return out;
  }

  function startCareer(world,teamId,opts){
    const team=world.teams[teamId]; if(!team) throw new Error('unknown team '+teamId);
    const league=world.leagues[team.leagueId]; if(!league) throw new Error('team has no league');
    const seed=(opts&&opts.seed)||hash(String(teamId)+'|'+Date.now());
    const state={version:2,seed:seed>>>0,teamId:teamId,leagueId:league.id,seasonIndex:0,seasonStartYear:((opts&&Number(opts.seasonStartYear))||2013),week:0,
      formation:'4-3-3',tactics:{press:62,line:55,width:58,tempo:58},
      budgetM:team.budgetM,wageBudgetM:Math.max(5,Math.round(team.budgetM*0.55)),
      trainingIntensity:1,trainingDrill:'balanced',trainingWeeks:{},medical:clamp(8+Math.round((team.rating-70)*0.7),5,20),fitnessCoach:clamp(8+Math.round((team.rating-70)*0.5),5,20),
      table:{},fixtures:[],squads:{},jerseys:{},playerTeam:{},ratingOffset:{},stats:{},injuries:{},fatigue:{},offers:[],news:[],transfers:[],scout:{rating:12,assignments:[]},
      askingPrices:{},listed:{},numberRules:{},retiredNumberRules:defaultRetiredNumberRules(),seasonEnd:null,history:[],lastSeasonReport:null,
      attrShiftB64:'',suspensions:{},loans:[],contracts:{},leagueMembers:{},teamLeague:{},worldTables:{},worldFixtures:{},worldWeek:{},worldChampions:{},board:{},youth:{},cups:null,worldStatsB64:'',nextEuropeTeamIds:[],aiBudgets:{}
    };
    for(const [tid,ids] of world.squads) state.squads[tid]=ids.slice();
    initLeagueMembership(world,state); initAiBudgets(world,state); state.table=zeroTable(state.leagueMembers[state.leagueId]||league.teamIds);
    state.numberRules[teamId]=defaultNumberRules(teamId,world);
    state.fixtures=makeFixtures(state.leagueMembers[state.leagueId]||league.teamIds,state.seed);
    initWorldSeason(world,state); initSeasonCups(world,state); initContracts(world,state); initBoard(world,state); initYouth(world,state);
    // Club-retired numbers are vacant by default; #2 is a built-in Milan fix, not a configurable lock.
    applyRetiredNumbers(world,state);
    state.news.push({week:0,type:'info',text:'接过 '+team.name+' 教鞭，开始 2013/14 赛季。无在线、无充值。'});
    return state;
  }



  function playerWageFor(p,state){
    const ovr=effectiveOvr(p,state), age=effectiveAge(p,state); let w=0.2+Math.pow(Math.max(0,ovr-50),1.9)/120; if(age<=21)w*=0.65; else if(age>=33)w*=0.85; return round1(Math.max(0.3,w));
  }
  function wageBillM(state){ let s=0; for(const id of state.squads[state.teamId]||[]){ const c=state.contracts&&state.contracts[id]; if(c) s+=Number(c.wageM)||0; } return round1(s); }
  function wageHeadroomM(state){ return round1((state.wageBudgetM||0)-wageBillM(state)); }
  function initContracts(world,state){
    if(!state.contracts) state.contracts={};
    for(const pid of state.squads[state.teamId]||[]){ const c=state.contracts[pid]; if(!c||!c.wageM){ state.contracts[pid]={years:2+(hash(pid+':'+state.seed)%3),wageM:playerWageFor(world.players[pid],state)}; } else if(!c.years) c.years=2+(hash(pid+':'+state.seed)%3); }
    const fallback=round1(Math.max(5,wageBillM(state)*1.15+2));
    // First season derives the cap from the actual squad; later seasons carry the board-approved cap forward.
    if(!(state.wageBudgetM>0)||state.seasonIndex===0) state.wageBudgetM=fallback;
  }
  function renewContract(world,state,pid,years,wageM){
    if(!(state.squads[state.teamId]||[]).includes(pid)) return {ok:false,msg:'该球员不在本队'};
    years=Math.round(Number(years)); wageM=round1(Number(wageM)); if(!(years>=1&&years<=5)) return {ok:false,msg:'合同年限必须在 1–5 年'};
    const p=world.players[pid], need=playerWageFor(p,state); if(!(wageM>=need)) return {ok:false,msg:'球员要求年薪至少 €'+need+'M（你开出 €'+(wageM||0)+'M）'};
    const oldWage=Number((state.contracts[pid]||{}).wageM)||0;
    if(round1(wageBillM(state)-oldWage+wageM)>state.wageBudgetM+0.001) return {ok:false,msg:'工资预算不足：续约后年薪 €'+round1(wageBillM(state)-oldWage+wageM)+'M，超过预算 €'+state.wageBudgetM+'M'};
    state.contracts[pid]=Object.assign({},state.contracts[pid]||{},{years,wageM,loan:false}); delete state.contracts[pid].loan;
    state.news.push({week:state.week,type:'contract',text:p.name+' 续约 '+years+' 年，年薪 €'+wageM+'M'}); return {ok:true,msg:p.name+' 续约至 '+years+' 年（年薪 €'+wageM+'M）'};
  }
  function returnLoans(world,state){
    if(!state.loans||!state.loans.length) return [];
    const done=[]; const user=state.teamId;
    for(const ln of state.loans){ const pid=ln.playerId; if(ln.toTeam===user){ state.squads[user]=(state.squads[user]||[]).filter(id=>id!==pid); if(!(state.squads[ln.fromTeam]||[]).includes(pid)) (state.squads[ln.fromTeam]=state.squads[ln.fromTeam]||[]).push(pid); state.playerTeam[pid]=ln.fromTeam; if(state.contracts&&state.contracts[pid]&&state.contracts[pid].loan) delete state.contracts[pid]; }
      else if(ln.fromTeam===user){ state.squads[ln.toTeam]=(state.squads[ln.toTeam]||[]).filter(id=>id!==pid); if(!(state.squads[user]||[]).includes(pid)) (state.squads[user]=state.squads[user]||[]).push(pid); state.playerTeam[pid]=user; }
      done.push(ln); state.news.push({week:state.week,type:'loan',text:world.players[pid].name+' 租借期满，返回'+(ln.fromTeam===user?world.teams[user].name:world.teams[ln.fromTeam].name)});
    }
    state.loans=[]; return done;
  }
  function rolloverContracts(world,state){
    const user=state.teamId, released=[]; const ids=(state.squads[user]||[]).slice();
    for(const pid of ids){ const c=state.contracts&&state.contracts[pid]; if(!c) continue; if(c.loan) continue; c.years=(Number(c.years)||1)-1; if(c.years<=0){ state.squads[user]=state.squads[user].filter(id=>id!==pid); state.playerTeam[pid]=0; delete state.contracts[pid]; released.push({pid,name:world.players[pid].name}); state.news.push({week:0,type:'contract',text:world.players[pid].name+' 合同到期，以自由身离队'}); } }
    return released;
  }
  // Ignoring renewals for years can empty a squad; keep a playable XI rather than letting a
  // zero-player team crash the match simulation. Former club free agents are preferred.
  function ensureMinimumSquad(world,state){
    const user=state.teamId; if(!state.squads[user]) state.squads[user]=[]; const squad=state.squads[user];
    if(squad.length>=11) return []; state.contracts=state.contracts||{};
    const free=world.data.players.filter(p=>!squad.includes(p.id)&&playerTeamOf(world,state,p.id)===0&&!state.contracts[p.id]);
    free.sort((a,b)=>((b.teamId===user?1:0)-(a.teamId===user?1:0))||(effectiveOvr(b,state)-effectiveOvr(a,state))||a.id-b.id);
    const signed=[]; for(const p of free){ if(squad.length>=11) break; squad.push(p.id); state.playerTeam[p.id]=user; state.contracts[p.id]={years:2,wageM:playerWageFor(p,state)}; signed.push(p.id); }
    if(signed.length){ state.wageBudgetM=Math.max(Number(state.wageBudgetM)||0,wageBillM(state)); state.news.push({week:0,type:'contract',text:'阵容不足 11 人，俱乐部以免签自由球员补足到可比赛阵容（'+signed.length+' 人，2 年合同）。'}); }
    return signed;
  }
  function initBoard(world,state){
    const ids=memberIds(world,state,state.leagueId); const rank=ids.slice().sort((a,b)=>(world.teams[b].rating-world.teams[a].rating)||a-b).indexOf(state.teamId)+1;
    const prev=state.board||{}; const target=Math.max(1,Math.min(10,rank||6));
    state.board={confidence:prev.confidence==null?61:prev.confidence,targetPos:target,message:'董事会目标：联赛前 '+target+' 名；国家杯/欧战至少赢下一轮；工资不超预算。',history:prev.history||[],cupTarget:'至少赢下一轮',wageTarget:'工资不超预算'};
  }
  function updateBoardForMatch(world,state,res){
    if(!state.board||!res) return; const hg=res.hg,ag=res.ag; const win=res.hId===state.teamId?hg>ag:ag>hg; const draw=hg===ag;
    state.board.confidence=clamp((state.board.confidence||60)+(win?0.5:draw?0:-0.5),1,99);
  }
  function evaluateBoard(world,state,rep){
    const b=state.board||(state.board={confidence:60,targetPos:6}); const met=rep.position<=b.targetPos; let delta=met?12:-8; if(rep.position===1) delta+=6; if(rep.position>rep.teamCount-3) delta-=4;
    const cups=rep.cupSummaries||{}; const dc=cups.domestic, ec=cups.europe;
    const cupMet=!!dc&&(dc.userRound>=2||dc.championWonUser); const euroMet=!ec||ec.userRound>=2||ec.championWonUser;
    if(cupMet) delta+=5; else if(dc&&dc.userOut) delta-=2;
    if(ec) delta+=(ec.championWonUser?10:euroMet?3:-1);
    const wageOk=wageBillM(state)<=state.wageBudgetM+0.001; if(!wageOk) delta-=5;
    b.confidence=clamp((b.confidence||60)+delta,1,99); b.seasonGrade=met?'达成目标':'未达目标'; b.history=b.history||[]; b.history.push({year:rep.seasonYear,position:rep.position,target:b.targetPos,met,cupMet,euroMet,wageOk,confidence:b.confidence});
    b.message=(met?'董事会满意：联赛第 '+rep.position+'，完成前 '+b.targetPos+' 目标。':'董事会不满意：联赛第 '+rep.position+'，目标前 '+b.targetPos+'。')+' 杯赛'+(cupMet?'达到':'未达')+'目标，工资'+(wageOk?'合规':'超预算')+'。';
    return b.seasonGrade;
  }
  function newYouthCandidates(world,state){
    const pool=world.data.players.filter(p=>{ if(playerTeamOf(world,state,p.id)) return false; const age=effectiveAge(p,state); return age>=15&&age<=20; }).slice();
    pool.sort((a,b)=>{ const sa=(b.potential-effectiveOvr(b,state))*1.4+(22-effectiveAge(b,state))*0.6+(hash('y'+b.id+state.seasonStartYear)%100)/100; const sb=(a.potential-effectiveOvr(a,state))*1.4+(22-effectiveAge(a,state))*0.6+(hash('y'+a.id+state.seasonStartYear)%100)/100; return sa-sb; });
    return pool.slice(0,6).map(p=>p.id);
  }
  function initYouth(world,state){ state.youth={candidates:newYouthCandidates(world,state),seasonYear:state.seasonStartYear}; }
  function promoteYouth(world,state,pid){
    if(!state.youth||!(state.youth.candidates||[]).includes(pid)) return {ok:false,msg:'这名青训球员已不在候选名单'};
    const p=world.players[pid]; const fee=round1(Math.max(.2,(p.potential-effectiveOvr(p,state))*0.12+0.4)); if(state.budgetM<fee) return {ok:false,msg:'青训签约金不足 €'+fee+'M'};
    const wage=round1(playerWageFor(p,state)*0.72); if(round1(wageBillM(state)+wage)>state.wageBudgetM+0.001) return {ok:false,msg:'工资预算不足：提拔后年薪 €'+round1(wageBillM(state)+wage)+'M，超过预算 €'+state.wageBudgetM+'M'};
    state.budgetM=round1(state.budgetM-fee); state.squads[state.teamId]=(state.squads[state.teamId]||[]).concat(pid); state.playerTeam[pid]=state.teamId; state.jerseys[pid]=0;
    state.contracts[pid]={years:3,wageM:wage}; state.youth.candidates=state.youth.candidates.filter(x=>x!==pid);
    state.news.push({week:state.week,type:'youth',text:'青训提拔 '+p.name+' 进入一线队，签约金 €'+fee+'M'}); return {ok:true,msg:'已提拔 '+p.name+' 进入一线队（签约金 €'+fee+'M）',fee};
  }
  function loanIn(world,state,pid,rng){
    const win=transferWindow(state); if(!win.open) return {ok:false,msg:win.label}; const p=world.players[pid]; if(!p) return {ok:false,msg:'找不到球员'}; const from=playerTeamOf(world,state,pid); if(from===state.teamId) return {ok:false,msg:'这名球员已在本队'};
    if(isRivalBlocked(world,state,from,state.teamId)) return {ok:false,msg:'死敌规则：与 '+world.teams[from].name+' 永不交易，不能租借'};
    if((state.loans||[]).some(l=>l.playerId===pid)) return {ok:false,msg:'该球员已有租借安排'};
    if((state.loans||[]).filter(l=>l.toTeam===state.teamId).length>=4) return {ok:false,msg:'本队最多同时租借 4 人'};
    const fee=round1(Math.max(.2,playerValueBaseM(p,state)*0.09)); if(fee>state.budgetM) return {ok:false,msg:'租借预算不足：需要 €'+fee+'M'};
    const wage=round1(playerWageFor(p,state)*0.5); if(round1(wageBillM(state)+wage)>state.wageBudgetM+0.001) return {ok:false,msg:'工资预算不足：租入后年薪 €'+round1(wageBillM(state)+wage)+'M，超过预算 €'+state.wageBudgetM+'M'};
    state.budgetM=round1(state.budgetM-fee); state.squads[from]=(state.squads[from]||[]).filter(id=>id!==pid); state.squads[state.teamId]=(state.squads[state.teamId]||[]).concat(pid); state.playerTeam[pid]=state.teamId; state.jerseys[pid]=0;
    state.contracts[pid]={years:1,wageM:wage,loan:true}; state.loans.push({playerId:pid,fromTeam:from,toTeam:state.teamId,feeM:fee,season:state.seasonStartYear});
    state.news.push({week:state.week,type:'loan',text:'租借签下 '+p.name+'（租借费 €'+fee+'M，租期一季，分摊 50% 年薪）'}); return {ok:true,msg:'已租借 '+p.name+' 一季（€'+fee+'M）',fee};
  }
  function loanOut(world,state,pid,rng){
    const win=transferWindow(state); if(!win.open) return {ok:false,msg:win.label}; if(!(state.squads[state.teamId]||[]).includes(pid)) return {ok:false,msg:'球员不在本队'};
    if((state.loans||[]).some(l=>l.playerId===pid)) return {ok:false,msg:'该球员已有租借安排'};
    const p=world.players[pid]; const pool=(state.leagueMembers[state.leagueId]||[]).filter(tid=>tid!==state.teamId&&!isRivalBlocked(world,state,state.teamId,tid)); if(!pool.length) return {ok:false,msg:'没有可接收的俱乐部（死敌规则已排除了对手）'};
    const to=pool[Math.floor((rng||Math.random)()*pool.length)]; state.squads[state.teamId]=state.squads[state.teamId].filter(id=>id!==pid); state.squads[to]=(state.squads[to]||[]).concat(pid); state.playerTeam[pid]=to;
    state.loans.push({playerId:pid,fromTeam:state.teamId,toTeam:to,feeM:0,season:state.seasonStartYear});
    state.news.push({week:state.week,type:'loan',text:p.name+' 外租至 '+world.teams[to].name+' 一季'}); return {ok:true,msg:'已外租 '+p.name+' 至 '+world.teams[to].name+' 一季',to};
  }
  function tickSuspensions(state){ const s=state.suspensions||{}; for(const k of Object.keys(s)){ s[k]=(Number(s[k])||0)-1; if(s[k]<=0) delete s[k]; } }
  function applyMatchCards(world,state,res){
    if(!res||!res.events) return; state.suspensions=state.suspensions||{};
    for(const ev of res.events){ if(ev.type!=='card'||!ev.pid) continue; if(ev.card==='red'){ state.suspensions[ev.pid]=Math.max(state.suspensions[ev.pid]||0,1); state.news.push({week:state.week,type:'discipline',text:(world.players[ev.pid]?world.players[ev.pid].name:'球员')+' 红牌停赛 1 场'}); }
      else if(ev.card==='yellow'){ const st=statsFor(state,ev.pid); if(st.yellow>0&&st.yellow%5===0){ state.suspensions[ev.pid]=Math.max(state.suspensions[ev.pid]||0,1); state.news.push({week:state.week,type:'discipline',text:(world.players[ev.pid]?world.players[ev.pid].name:'球员')+' 累计 5 黄停赛 1 场'}); } }
    }
  }

  function pickXI(world,state,teamId,formationId){
    const def=FORMATION_DEFS.find(f=>f.id===formationId)||FORMATION_DEFS[0];
    const ids=state.squads[teamId]||[];
    const all=ids.map(id=>world.players[id]).filter(Boolean);
    const injured=state.injuries||{}, suspended=state.suspensions||{};
    let pool=all.filter(p=>(injured[p.id]||0)<=0&&(suspended[p.id]||0)<=0);
    if(pool.length<11) pool=all.filter(p=>(injured[p.id]||0)<=0);
    if(pool.length<11) pool=all.slice();
    const used=new Set(), slots=[];
    for(const slot of def.slots){
      let cands=pool.filter(p=>!used.has(p.id));
      if(slot.role==='GK') { const ks=cands.filter(p=>p.pos==='GK'); if(ks.length) cands=ks; }
      else cands=cands.filter(p=>p.pos!=='GK');
      if(!cands.length) cands=pool.filter(p=>!used.has(p.id));
      let best=null,bs=-1e9;
      for(const p of cands){
        const fit=roleFit(p.pos,slot.role);
        let sc=effectiveOvr(p,state)*(0.68+0.32*fit)+fit*7-(state.fatigue[p.id]||0)*0.1;
        if(slot.role==='GK'&&p.pos!=='GK') sc-=30;
        if(sc>bs){bs=sc;best=p;}
      }
      if(best){ used.add(best.id); slots.push({role:slot.role,x:slot.x,y:slot.y,pid:best.id,fit:roleFit(best.pos,slot.role)}); }
    }
    const bench=pool.filter(p=>!used.has(p.id)).sort((a,b)=>effectiveOvr(b,state)-effectiveOvr(a,state)).slice(0,9).map(p=>p.id);
    return {formationId:def.id,slots,bench,available:pool.length};
  }

  function teamSetup(world,state,teamId,formationId){
    const xi=pickXI(world,state,teamId,formationId);
    const rows=xi.slots.map(s=>{ const p=world.players[s.pid]; return {p,s,ovr:effectiveOvr(p,state),fit:s.fit}; });
    let a=[],m=[],d=[],gk=[]; let fitSum=0; let fat=0;
    for(const r of rows){ const rl=r.s.role; fitSum+=r.fit; fat+=(state.fatigue[r.p.id]||0); r.o=r.ovr*(0.8+0.2*r.fit); 
      if(rl==='ST'||rl==='LW'||rl==='RW'||rl==='CAM') a.push(r.o); else if(rl==='CM'||rl==='CDM'||rl==='RM'||rl==='LM') m.push(r.o); else if(rl==='GK') gk.push(r.o); else d.push(r.o);
    }
    const avg=x=>x.length?x.reduce((s,v)=>s+v,0)/x.length:65;
    const t={teamId,formationId:xi.formationId,slots:rows,bench:xi.bench,def:avg(d),mid:avg(m),att:avg(a),gk:avg(gk),fit:fitSum/11,fatigue:fat/11,
      wingers:rows.filter(r=>r.s.role==='LW'||r.s.role==='RW').length};
    t.attackScore=0.62*t.att+0.28*t.mid+0.10*t.def;
    t.defenceScore=0.65*t.def+0.22*t.gk+0.13*t.mid;
    t.overall=t.attackScore*0.55+t.defenceScore*0.45;
    return t;
  }

  function aiFormation(world,state,teamId){
    let best=FORMATION_DEFS[0].id,bs=-1;
    for(const f of FORMATION_DEFS){ const s=teamSetup(world,state,teamId,f.id); const v=s.overall+s.fit*4-s.wingers*0.3; if(v>bs){bs=v;best=f.id;} }
    return best;
  }
  function aiTactics(world,state,teamId){
    const t=world.teams[teamId]||{rating:72}; const h=hash('tac'+teamId+(state.seasonIndex||0));
    return {press:clamp(45+Math.round((t.rating-72)*1.1)+(h%9)-4,25,85),line:clamp(45+((h>>4)%21)-10,25,75),width:52+((h>>8)%17),tempo:52+((h>>12)%19)};
  }
  function currentRulebook(state){ const y=state.seasonStartYear; let r=RULEBOOK[0]; for(const x of RULEBOOK) if(y>=x.from) r=x; return r; }

  function timeTactic(setup,tactics,isHome,rulebook){
    let xg=1.18+(setup.attackScore-setup.defenceScore)*0.0; // team-vs-opponent term added by caller
    xg+= (tactics.tempo-50)*0.004 + (tactics.press-50)*0.0025 + (isHome?0.12:0);
    if(setup.wingers>0) xg+=0.035*(tactics.width/100)+0.02;
    xg*=0.82+0.18*setup.fit;
    xg*=1-Math.min(0.25,setup.fatigue/350);
    if(rulebook.var) xg+=0.015;
    return clamp(xg,0.2,3.5);
  }

  function sampleGoalTimes(n,rng){ const a=[]; for(let i=0;i<n;i++) a.push(1+Math.floor(rng()*90)); return a.sort((x,y)=>x-y); }
  function scorerWeight(r,state){
    const role=r.s.role; let w=role==='ST'?6:role==='LW'||role==='RW'?3.6:role==='CAM'?2.4:role==='CM'?1.25:role==='LM'||role==='RM'?1.9:role==='CDM'?0.45:role==='GK'?0.01:0.35;
    const fin=(effectiveAttr(r.p,state,'finishing')||50); return w*(0.5+fin/100);
  }
  function assistWeight(r,scorer,state){ if(r.p.id===scorer.p.id) return 0; const role=r.s.role; let w=role==='CAM'?3:role==='RW'||role==='LW'||role==='LM'||role==='RM'?2.6:role==='CM'?2:role==='ST'?1.4:role==='CDM'?0.8:role==='GK'?0.05:0.6; return w*(0.5+(effectiveAttr(r.p,state,'crossing')||50)/150); }

  function matchStatsShell(pid){ return {pid,min:0,goals:0,assists:0,rating:6.3,starter:false}; }
  function ensureMatch(pid,ms){ return ms[pid]||(ms[pid]=matchStatsShell(pid)); }

  /** Full match simulation for the user's match. Mutates state/stats/fatigue and returns a report. */
  function simulateMatch(world,state,fixture,rng){
    const [hId,aId]=fixture; const isHome=(hId===state.teamId);
    const homeFormation=hId===state.teamId?state.formation:aiFormation(world,state,hId);
    const homeSet=teamSetup(world,state,hId,homeFormation);
    const awayFormation=aId===state.teamId?state.formation:aiFormation(world,state,aId);
    const awaySet=teamSetup(world,state,aId,awayFormation);
    const homeTac=hId===state.teamId?state.tactics:aiTactics(world,state,hId);
    const awayTac=aId===state.teamId?state.tactics:aiTactics(world,state,aId);
    const rb=currentRulebook(state);
    let xgH=timeTactic(homeSet,homeTac,true,rb), xgA=timeTactic(awaySet,awayTac,false,rb);
    xgH+=Math.max(0,(homeSet.attackScore-awaySet.defenceScore))*0.042 + (homeSet.mid-awaySet.mid)*0.012;
    xgA+=Math.max(0,(awaySet.attackScore-homeSet.defenceScore))*0.042 + (awaySet.mid-homeSet.mid)*0.012;
    let goalsH=poisson(clamp(xgH,0.15,3.4),rng), goalsA=poisson(clamp(xgA,0.15,3.4),rng);
    const events=[], shotsH=[], shotsA=[];
    const ms={};
    for(const side of [homeSet,awaySet]) for(const r of side.slots){ r.m=ensureMatch(r.p.id,ms); r.m.starter=true; }
    // off-ball movement and pressing workload metrics; all outfield players participate, not only the ball carrier
    const stats={home:{xg:xgH,shots:0,poss:0,press:0,overlaps:0,crossRuns:0,handballs:0},away:{xg:xgA,shots:0,poss:0,press:0,overlaps:0,crossRuns:0,handballs:0}};
    for(const [side,key] of [[homeSet,'home'],[awaySet,'away']]){
      const tac=side===homeSet?homeTac:awayTac;
      stats[key].press=Math.round(tac.press/100*95+rng()*16);
      stats[key].overlaps=Math.round((side.wingers?1:0.45)*(tac.width/100)*(tac.tempo/100)*16+rng()*4);
      stats[key].crossRuns=Math.round((tac.tempo/100)*(tac.press/100)*18+rng()*5);
      // give the running metric to the widest / central runners
      const runners=side.slots.filter(r=>r.s.role!=='GK').sort((a,b)=>('LW RW LM RM CAM CM'.includes(b.s.role)?1:0)-('LW RW LM RM CAM CM'.includes(a.s.role)?1:0));
      for(let j=0;j<Math.min(6,runners.length);j++){ const m=ensureMatch(runners[j].p.id,ms); m.runs=(m.runs||0)+Math.round((stats[key].overlaps+stats[key].crossRuns)/6); m.press=(m.press||0)+Math.round(stats[key].press/11); }
      for(const r of side.slots) if(r.s.role!=='GK') ensureMatch(r.p.id,ms).press=(ensureMatch(r.p.id,ms).press||0)+Math.round(stats[key].press/11);
    }
    // handballs depend on the rules of the current year (example of year-aware laws)
    let penHome=0, penAway=0;
    for(let it=0;it<2;it++) if(rng()<0.16){
      const atk=it===0?homeSet:awaySet, def=it===0?awaySet:homeSet, atkKey=it===0?'home':'away', defKey=it===0?'away':'home';
      const year=state.seasonStartYear;
      let pen=false, why='';
      if(year<2017){ pen=rng()<rb.penaltyBias; why=pen?'球打手：手臂离开身体轮廓，旧规直接判点':'球打手但手臂紧贴躯干，主裁示意继续'; }
      else { const intent=rng()<0.45, unnatural=rng()<rb.penaltyBias; pen=intent||unnatural; why=pen?(intent?'主动伸手触球':'手臂非自然扩大防守面积'):'手臂未扩大防守面积且无主动触球，不判'; }
      const hbMin=10+Math.floor(rng()*75);
      stats[atkKey].handballs++; events.push({min:hbMin,type:'handball',team:atk.teamId,text:'手球判罚 · '+why+'（'+rb.title+'）'});
      if(pen && rng()<0.76){
        const taker=pickWeighted(atk.slots,atk.slots.map(r=>scorerWeight(r,state)),rng); ensureMatch(taker.p.id,ms).goals++;
        if(atkKey==='home'){ goalsH++; penHome++; } else { goalsA++; penAway++; }
        events.push({min:hbMin,type:'goal',team:atk.teamId,pid:taker.p.id,text:'点球命中（手球） · '+taker.p.name});
      }
    }
    // goal events: pick a scorer weighted by role/finishing at a random minute
    function addGoals(side, key, n){
      const times=sampleGoalTimes(n,rng);
      for(const minute of times){
        const sc=pickWeighted(side.slots,side.slots.map(r=>scorerWeight(r,state)),rng); const sm=ensureMatch(sc.p.id,ms); sm.goals++;
        let as=null; const aw=side.slots.map(r=>assistWeight(r,sc,state)); const an=pickWeighted(side.slots,aw,rng); as=ensureMatch(an.p.id,ms); as.assists++;
        events.push({min:minute,type:'goal',team:side.teamId,pid:sc.p.id,assistPid:an.p.id,text:sc.p.name+' 进球，'+an.p.name+' 助攻'});
      }
    }
    addGoals(homeSet,'home',goalsH-penHome); addGoals(awaySet,'away',goalsA-penAway);
    // shots and xG totals; a normal match has both teams producing a plausible volume
    for(const [side,key] of [[homeSet,'home'],[awaySet,'away']]){
      stats[key].shots=Math.max(1,Math.round(stats[key].xg*6.8+rng()*4)); stats[key].poss=0; // possession below
      for(let k=0;k<stats[key].shots;k++){ const sh=pickWeighted(side.slots,side.slots.map(r=>scorerWeight(r,state)),rng); ensureMatch(sh.p.id,ms).shots=(ensureMatch(sh.p.id,ms).shots||0)+1; }
    }
    let possH=clamp(0.5+(homeSet.mid-awaySet.mid)*0.006+(homeTac.tempo-awayTac.tempo)*0.001+(homeTac.press-awayTac.press)*0.001,0.28,0.72);
    stats.home.poss=Math.round(possH*100); stats.away.poss=100-stats.home.poss;

    // Substitutions by the assistant (auto): fitness, game state, and workload.
    const maxSubs=rb.maxSubs;
    function applySubs(side,key){
      const usedIn=new Set(); let n=0; const times=maxSubs>=5?[55,61,67,74,81]:[56,68,78];
      for(const minute of times){ if(n>=maxSubs) break; if(rng()<0.2 && minute!==times[times.length-1]) continue;
        const cands=side.slots.filter(r=>r.s.role!=='GK'&&!r.subbed&&!r.m._sub);
        if(!cands.length) break;
        cands.sort((a,b)=>effMatchRating(a)+rng()*0.8-(effMatchRating(b)+rng()*0.8));
        const out=cands[0]; const inPid=side.bench.find(id=>!usedIn.has(id)&&id!==undefined&&(state.injuries[id]||0)<=0);
        if(!inPid) break; usedIn.add(inPid); out.subbed=true; out.m.min=minute; // starter minutes are finalised below
        const inM=ensureMatch(inPid,ms); inM.starter=false; inM.subOn=true; inM.min=90-minute; inM.goals=inM.goals||0; inM.assists=inM.assists||0; inM.rating=6.3;
        out.m._sub=true; out.m.subOffMinute=minute; n++;
        if(minute<60) stats[key].subBefore60=(stats[key].subBefore60||0)+1;
        events.push({min:minute,type:'sub',team:side.teamId,text:'换下 '+out.p.name+' → '+world.players[inPid].name});
      }
    }
    function effMatchRating(r){ const m=ensureMatch(r.p.id,ms); return Math.max(0,(m.goals*4+m.assists*2.5+m.shots*0.12)-Math.max(0,(r.ovr-72))*0.03); }
    applySubs(homeSet,'home'); applySubs(awaySet,'away');
    // Finalise minutes and per-player rating; update persistent season stats.
    function finishSide(side,key,goalsFor,goalsAgainst){
      for(const r of side.slots){
        const m=ensureMatch(r.p.id,ms); if(m.min==null||m.min===0) m.min=m._sub&&m.subOffMinute?m.subOffMinute:90;
        if(m.starter&&!m._sub&&m.min===0) m.min=90;
        const s=statsFor(state,r.p.id); s.apps++; if(m.starter||m.subOn) s.starts+=(m.starter?1:0); if(m.subOn) s.subOn++;
        s.minutes+=m.min; s.goals+=m.goals||0; s.assists+=m.assists||0; s.shots=(s.shots||0)+(m.shots||0); s.runs=(s.runs||0)+(m.runs||0); s.press=(s.press||0)+(m.press||0);
        if(m._sub){ s.subOff++; if(m.subOffMinute<60) s.subOffBefore60++; }
        let rt=6.35 + (goalsFor>goalsAgainst?0.35:goalsFor<goalsAgainst?-0.25:0) + (m.goals||0)*0.9 + (m.assists||0)*0.55 + (m.shots||0)*0.025;
        rt-=Math.max(0,r.ovr-80)*0.015; rt=clamp(rt+ (rng()-0.5)*0.8,4.5,9.9); m.rating=rt; s.ratingSum+=rt; s.ratingN++;
      }
    }
    finishSide(homeSet,'home',goalsH,goalsA); finishSide(awaySet,'away',goalsA,goalsH);
    // fatigue: all 10 outfield players press; runners and high lines cost more.
    function drainSide(side,tac){ for(const r of side.slots){ const m=ensureMatch(r.p.id,ms); const minutes=m.min||90; const aggress=1+(tac.press-50)/150+(tac.line-50)/220;
        const roleLoad=r.s.role==='ST'?0.9:r.s.role==='CM'||r.s.role==='CDM'?1.08:r.s.role==='LW'||r.s.role==='RW'||r.s.role==='LW'||r.s.role==='RW'?0.96:0.82;
        const drain=minutes/90*(18+(tac.press*0.13))*aggress*roleLoad*(1.3-(effectiveAttr(r.p,state,'stamina')||60)/180);
        state.fatigue[r.p.id]=clamp(0,100,(state.fatigue[r.p.id]||0)+drain);
      }
      // bench minutes also count as workload
      for(const pid of side.bench){ const m=ms[pid]; if(m&&m.min>0) state.fatigue[pid]=clamp(0,100,(state.fatigue[pid]||0)+m.min/90*12); }
    }
    drainSide(homeSet,homeTac); drainSide(awaySet,awayTac);
    // Can a card happen? a small yellow/red event is enough for this vertical slice.
    if(rng()<0.26){ const side=rng()<0.5?homeSet:awaySet; const p=pickWeighted(side.slots,side.slots.map(()=>1),rng).p; statsFor(state,p.id).yellow++; events.push({min:20+Math.floor(rng()*65),type:'card',card:'yellow',pid:p.id,team:side.teamId,text:'黄牌 · '+p.name}); }
    if(rng()<0.035){ const side=rng()<0.5?homeSet:awaySet; const p=pickWeighted(side.slots,side.slots.map(()=>1),rng).p; statsFor(state,p.id).red++; events.push({min:30+Math.floor(rng()*55),type:'card',card:'red',pid:p.id,team:side.teamId,text:'红牌 · '+p.name}); }
    events.sort((a,b)=>a.min-b.min);
    return {hId,aId,hg:goalsH,ag:goalsA,events,stats,homeSet,awaySet,xg:{h:xgH,a:xgA},rulebook:rb,
      lineup:{home:homeSet.slots.map(r=>({pid:r.p.id,name:r.p.name,role:r.s.role,fit:round1(r.fit)})),away:awaySet.slots.map(r=>({pid:r.p.id,name:r.p.name,role:r.s.role,fit:round1(r.fit)}))},
      playerRows:Object.values(ms).map(m=>({pid:m.pid,name:world.players[m.pid].name,min:m.min||0,goals:m.goals||0,assists:m.assists||0,rating:round1(m.rating)}))};
  }


  function addTableResult(state,h,a,hg,ag){
    const t=state.table; if(!t[h]||!t[a]) return;
    t[h].gf+=hg; t[h].ga+=ag; t[a].gf+=ag; t[a].ga+=hg;
    if(hg>ag){t[h].w++;t[h].pts+=3;t[a].l++;} else if(hg<ag){t[a].w++;t[a].pts+=3;t[h].l++;} else {t[h].d++;t[a].d++;t[h].pts++;t[a].pts++;}
  }
  function quickRating(world,state,tid){
    const ids=(state.squads[tid]||[]).map(id=>world.players[id]).filter(Boolean);
    const avail=ids.filter(p=>(state.injuries[p.id]||0)<=0&&(state.suspensions[p.id]||0)<=0).sort((x,y)=>effectiveOvr(y,state)-effectiveOvr(x,state));
    let eleven=avail.slice(0,11); if(eleven.length<11){ const rest=ids.filter(p=>!eleven.includes(p)); eleven=eleven.concat(rest.slice(0,11-eleven.length)); }
    if(!eleven.length) return [];
    return eleven;
  }
  function updateQuickStats(world,state,tid,gf,ga,rng){
    const eleven=quickRating(world,state,tid); if(!eleven.length) return;
    const w=[]; for(const p of eleven) w.push(p.pos==='ST'?6:p.pos==='LW'||p.pos==='RW'?3.6:p.pos==='CAM'?2.4:p.pos==='CM'?1.2:p.pos==='LM'||p.pos==='RM'?1.8:p.pos==='GK'?0.02:0.4);
    for(const p of eleven){ const s=statsFor(state,p.id); s.apps++; s.starts++; s.minutes+=90; const rt=clamp(6.3+(gf>ga?0.35:gf<ga?-0.22:0)+(rng()-0.5)*0.9,4.5,9.7); s.ratingSum+=rt; s.ratingN++; state.fatigue[p.id]=clamp(0,100,(state.fatigue[p.id]||0)+18); }
    for(let i=0;i<gf;i++){ const sc=pickWeighted(eleven,w,rng); statsFor(state,sc.id).goals++; const ass=pickWeighted(eleven,eleven.map(p=>p.id===sc.id?0:1),rng); if(ass.id!==sc.id) statsFor(state,ass.id).assists++; }
    // some matches include a pre-60 substitution, tracked for the willingness model
    if(rng()<0.41&&eleven.length>4){ const out=eleven[4+Math.floor(rng()*Math.min(5,eleven.length-4))]; if(out){ statsFor(state,out.id).subOff++; statsFor(state,out.id).subOffBefore60++; } }
  }
  function simulateQuick(world,state,fixture,rng){
    const [h,a]=fixture; const hs=teamStrength(world,state,h),as=teamStrength(world,state,a);
    const xgH=clamp(1.25+(hs-as)*0.055+0.16,0.2,3.5), xgA=clamp(1.1+(as-hs)*0.055,0.2,3.5);
    const hg=poisson(xgH,rng),ag=poisson(xgA,rng);
    updateQuickStats(world,state,h,hg,ag,rng); updateQuickStats(world,state,a,ag,hg,rng);
    return {h,a,hg,ag,xgH,xgA};
  }

  function weeklyInjuryRoll(world,state,rng){
    const out=[]; const teamSet=new Set();
    for(const lid of Object.keys(state.leagueMembers||{})) for(const tid of state.leagueMembers[lid]||[]) teamSet.add(Number(tid));
    if(!teamSet.size) for(const tid of Object.keys(state.squads)) teamSet.add(Number(tid));
    const teams=Array.from(teamSet);
    for(const tid of teams){
      const team=world.teams[tid]; if(!team) continue;
      const user=tid===state.teamId; const med=user?state.medical:clamp(8+Math.round((team.rating-70)*0.7),5,20);
      const fit=user?state.fitnessCoach:clamp(8+Math.round((team.rating-70)*0.5),5,20);
      const intensity=user?state.trainingIntensity:1;
      for(const pid of state.squads[tid]||[]){ if((state.injuries[pid]||0)>0) continue; const p=world.players[pid]; if(!p) continue;
        const age=effectiveAge(p,state);
        const ageF=age>=34?1.9:age>=32?1.6:age>=30?1.3:age<=20?0.82:1;
        const trF=intensity===2?1.5:intensity===0?0.72:1;
        const medF=clamp(1+(12-med)*0.035,0.62,1.36); const fitF=clamp(1+(12-fit)*0.02,0.8,1.24);
        const fatF=1+(state.fatigue[pid]||0)*0.008; const stamF=1+(100-(effectiveAttr(p,state,'stamina')||60))*0.003;
        const risk=0.0042*ageF*trF*medF*fitF*fatF*stamF;
        if(rng()<risk){ let u=rng(), weeks=u<0.48?1+Math.floor(rng()*2):u<0.78?3+Math.floor(rng()*3):u<0.93?6+Math.floor(rng()*5):11+Math.floor(rng()*14);
          const types=['大腿后侧拉伤','脚踝扭伤','膝盖内侧副韧带','小腿肌肉拉伤','腹股沟拉伤','肩部撞击','跖骨损伤','十字韧带重伤']; let ti=u<0.48?0:u<0.78?1:u<0.93?2:3; if(u>=0.93)ti=7; const name=types[ti];
          state.injuries[pid]=weeks; const s=statsFor(state,pid); s.injuryWeeks+=weeks; s.injuryCount++;
          out.push({teamId:tid,pid,weeks,name}); if(user) state.news.push({week:state.week+1,type:'injury',text:p.name+' '+name+'，预计缺席 '+weeks+' 周'});
        }
      }
    }
    return out;
  }

  function recoverAndTickInjuries(world,state){
    for(const pid of Object.keys(state.injuries)){ const n=state.injuries[pid]-1; if(n<=0) delete state.injuries[pid]; else state.injuries[pid]=n; }
    for(const pid of Object.keys(state.fatigue)){ state.fatigue[pid]=clamp(0,100,(state.fatigue[pid]||0)-22); }
  }

  function advanceWeek(world,state,rng){
    if(state.seasonEnd) return {finished:true,seasonEnd:state.seasonEnd,cupUserResults:[]};
    if(state.week>=state.fixtures.length) return {finished:true,seasonEnd:state.seasonEnd,cupUserResults:[]};
    const round=state.fixtures[state.week]; const results=[]; let userResult=null;
    for(const fx of round){
      if(fx[0]===state.teamId||fx[1]===state.teamId){ const res=simulateMatch(world,state,fx,rng); fx[2]=res.hg; fx[3]=res.ag; addTableResult(state,fx[0],fx[1],fx[2],fx[3]); userResult=res; results.push({h:fx[0],a:fx[1],hg:fx[2],ag:fx[3]}); }
      else { const res=simulateQuick(world,state,fx,rng); fx[2]=res.hg; fx[3]=res.ag; addTableResult(state,fx[0],fx[1],fx[2],fx[3]); results.push({h:fx[0],a:fx[1],hg:fx[2],ag:fx[3]}); }
    }
    if(userResult){ updateBoardForMatch(world,state,userResult); }
    tickSuspensions(state); if(userResult) applyMatchCards(world,state,userResult);
    recoverAndTickInjuries(world,state);
    const injuries=weeklyInjuryRoll(world,state,rng);
    state.week++;
    { const td=state.trainingDrill||'balanced'; if(td!=='balanced'&&TRAINING_DRILLS[td]){ state.trainingWeeks=state.trainingWeeks||{}; state.trainingWeeks[td]=(state.trainingWeeks[td]||0)+1; } }
    simulateWorldWeek(world,state,rng);
    if(transferWindow(state).open) runAiTransferWindow(world,state,rng);
    const cupUserResults=maybePlayCups(world,state,rng);
    if(state.week>=state.fixtures.length){ finishWorldSeason(world,state,rng); state.seasonEnd=finishSeason(world,state); }
    state.worldStatsB64=encodeWorldStats(state);
    return {finished:false,userResult,results,injuries,cupUserResults,seasonEnd:state.seasonEnd};
  }

  function finishSeason(world,state){
    const ranked=sortedTable(state); const pos=ranked.indexOf(state.teamId)+1;
    const seasonYear=state.seasonStartYear;
    const report={seasonYear,seasonLabel:seasonYear+'/'+String((seasonYear+1)%100).padStart(2,'0'),championId:ranked[0],position:pos,teamCount:ranked.length,table:ranked.map((id,i)=>({pos:i+1,teamId:id,pts:state.table[id].pts,gd:state.table[id].gf-state.table[id].ga})),changes:[],topGainers:[],topDecliners:[],count:0};
    const all=world.data.players; const deltas=[]; const userSquad=state.squads[state.teamId]||[]; const trainingQ=trainingQualityFactor(state), trainingWeeks=state.trainingWeeks||{};
    for(const p of all){
      const age=effectiveAge(p,state); const cur=effectiveOvr(p,state); const st=seasonStatsFor(state,p); const played=!!(st&&st.apps>0);
      const gap=Math.max(0,p.potential-cur);
      const before=userSquad.includes(p.id)?effectiveAttrs(p,state):null;
      let base; if(age<=18) base=2.85; else if(age<=20) base=2.4; else if(age<=22) base=1.9; else if(age<=24) base=1.1; else if(age<=26) base=0.45; else if(age<=28) base=0.05; else if(age<=30) base=-0.5; else if(age<=32) base=-1.3; else if(age<=34) base=-2.1; else if(age<=36) base=-3.0; else base=-3.8;
      if(age<=24 && gap>0) base+=Math.min(1.0,gap*0.09);
      let perf=0;
      if(played){
        const avgR=st.ratingN?st.ratingSum/st.ratingN:6.3; const minutesRate=st.minutes/Math.max(1,state.week*90); const startRate=st.starts/Math.max(1,st.apps); const c90=(st.goals+st.assists*0.7)/Math.max(0.1,st.minutes/90);
        perf+=clamp((avgR-6.55)*0.72,-1.2,1.5); perf+=clamp((minutesRate-0.48)*1.0,-0.6,0.8); perf+=clamp(c90*0.11,0,1.0);
        perf-=clamp((st.subOffBefore60/Math.max(1,st.apps))*0.35,0,0.6);
      } else if(st){ perf=-0.25; } else { perf=(hash(String(p.id)+':'+seasonYear)%1000/1000-0.5)*0.5; }
      perf-=Math.min(1.2,((st&&st.injuryWeeks)||0)*0.04);
      let d=clamp(base+perf,-4.5,4.5); if(age<=25&&gap>0) d=Math.min(d,gap); if(userSquad.includes(p.id)) d+=(trainingQ-1)*0.8; d=round1(d);
      let nxt=updateAttrsByDelta(state,p,d);
      if(userSquad.includes(p.id)){ const wks=state.trainingWeeks||{}, arr=attrShiftArray(state), ab=(p._ai||0)*ATTR_KEYS.length, af=trainingAgeFactor(age), avail=clamp(1-((st&&st.injuryWeeks)||0)/Math.max(1,state.week*7),0.55,1); for(const did in wks){ const def=TRAINING_DRILLS[did]; if(!def||!def.attrs||!wks[did]) continue; for(const ak of def.attrs){ const ix=ATTR_KEYS.indexOf(ak); if(ix<0) continue; arr[ab+ix]+=Math.round(Number(wks[did])*0.045*trainingQ*af*avail*100); } } nxt=rating(effectiveAttrs(p,state),p.pos); }
      state.ratingOffset[p.id]=nxt-p.ovr; if(!state.ratingOffset[p.id]) delete state.ratingOffset[p.id];
      deltas.push({pid:p.id,name:p.name,delta:nxt-cur,from:cur,to:nxt});
      if(userSquad.includes(p.id)){ report.changes.push({pid:p.id,name:p.name,from:cur,to:nxt,delta:nxt-cur}); if(before){ const keys=Object.keys(before).map(k=>({k:k,from:Math.round(before[k]),to:Math.round(effectiveAttrs(p,state)[k])})).filter(x=>x.from!==x.to).slice(0,4); report.attrSamples=report.attrSamples||{}; report.attrSamples[p.id]={name:p.name,attrs:keys}; } }
      report.count++;
    }
    report.training={quality:trainingQ,weeks:Object.keys(trainingWeeks).reduce((s,k)=>s+(Number(trainingWeeks[k])||0),0),drills:Object.assign({},trainingWeeks)};
    state.trainingWeeks={};
    state.attrShiftB64=encodeAttrShift(state); report.attrUpdated=all.length;
    state.worldStatsB64=encodeWorldStats(state);
    deltas.sort((a,b)=>b.delta-a.delta); report.topGainers=deltas.slice(0,12); report.topDecliners=deltas.slice(-12).reverse();
    report.changes.sort((a,b)=>b.delta-a.delta);
    report.promotionChanges=computePromotionChanges(state);
    const move=report.promotionChanges.find(c=>c.teamId===state.teamId); report.userMovement=move?{type:move.type,toLeague:move.toLeague,toLeagueName:(world.leagues[move.toLeague]||{}).name||''}:null;
    report.cupSummaries={}; for(const k of ['domestic','europe']){ const c=state.cups&&state.cups[k]; report.cupSummaries[k]=c?{name:c.name,champion:c.champion,championWonUser:!!c.championWonUser,done:!!c.done,userOut:!!c.userOut,userRound:c.userRound||0}:null; }
    report.boardGrade=evaluateBoard(world,state,report);
    report.europeQualifiers=chooseEuropeTeamIds(world,state); state.nextEuropeTeamIds=report.europeQualifiers.slice();
    // Season summaries are already baked into the report; prune global stats before the long offseason save.
    state.worldStatsB64=''; try{ delete state._worldStats; }catch(e){ state._worldStats=null; }
    const keep=new Set(userSquad); for(const k of Object.keys(state.stats||{})) if(!keep.has(Number(k))) delete state.stats[k];
    state.lastSeasonReport=report; return report;
  }

  function startNextSeason(world,state,rng){
    if(!state.seasonEnd) return false;
    const rep=state.seasonEnd; state.history.push({year:rep.seasonYear,position:rep.position,championId:rep.championId,boardGrade:rep.boardGrade||null});
    const changes=rep.promotionChanges||computePromotionChanges(state); applyPromotionChanges(state,changes);
    state.seasonIndex++; state.seasonStartYear++; state.week=0; state.seasonEnd=null; state.lastSeasonReport=rep;
    returnLoans(world,state); const released=rolloverContracts(world,state);
    const ids=state.leagueMembers[state.leagueId]||world.leagues[state.leagueId].teamIds;
    state.table=zeroTable(ids); state.fixtures=makeFixtures(ids,state.seed+state.seasonIndex*7919);
    state.stats={}; state.injuries={}; state.fatigue={}; state.offers=[]; state.seasonBest={}; state.suspensions={};
    state.worldStatsB64=''; try{ delete state._worldStats; }catch(e){ state._worldStats=null; }
    state.budgetM=round1(state.budgetM+8+Math.max(0,Math.round((10-rep.position)*1.2)));
    const boardBonus=Math.max(0,Math.round(((state.board&&state.board.confidence)||60)-50)/25);
    state.wageBudgetM=round1((state.wageBudgetM||wageBillM(state)*1.15+2)+2+boardBonus);
    initContracts(world,state); ensureMinimumSquad(world,state); initBoard(world,state); initYouth(world,state); initWorldSeason(world,state); initSeasonCups(world,state); state.aiBudgets=null; initAiBudgets(world,state); runAiAcademyIntake(world,state,rng);
    state.news.push({week:0,type:'info',text:'进入 '+ (state.seasonStartYear)+'/'+String((state.seasonStartYear+1)%100).padStart(2,'0')+' 赛季；全部球员的 25 项能力已按上赛季表现与伤病重新评估。'+(released.length?' '+released.length+' 人合同到期离队。':'')});
    return true;
  }


  function rebuildAllSquads(world,state){
    const map={}; for(const [tid] of world.squads) map[tid]=[];
    for(const p of world.data.players){ const owner=(state.playerTeam&&state.playerTeam[p.id]!==undefined)?state.playerTeam[p.id]:p.teamId; if(!owner) continue; if(!map[owner]) map[owner]=[]; map[owner].push(p.id); }
    state.squads=map;
  }
  // Compatibility bridge for loaded v0.1 careers. New games call startCareer and already have these fields.
  function ensureCareer(world,state){
    if(!state||!world.teams[state.teamId]) return false;
    const oldVersion=state.version||1; state.version=2;
    state.playerTeam=state.playerTeam||{}; state.jerseys=state.jerseys||{}; state.numberRules=state.numberRules||{}; state.stats=state.stats||{}; state.injuries=state.injuries||{}; state.fatigue=state.fatigue||{}; state.offers=state.offers||[]; state.news=state.news||[]; state.transfers=state.transfers||[]; state.ratingOffset=state.ratingOffset||{}; if(!state.trainingDrill||!TRAINING_DRILLS[state.trainingDrill])state.trainingDrill='balanced'; if(!state.trainingWeeks||typeof state.trainingWeeks!=='object')state.trainingWeeks={};
    if(!state.squads||Object.keys(state.squads).length<100) rebuildAllSquads(world,state);
    migrateRetiredNumberRules(world,state);
    if(!state.leagueMembers||!Object.keys(state.leagueMembers).length) initLeagueMembership(world,state); if(!state.aiBudgets||!Object.keys(state.aiBudgets).length) initAiBudgets(world,state);
    if(!state.teamLeague||!Object.keys(state.teamLeague).length){ state.teamLeague={}; for(const lid of Object.keys(state.leagueMembers).map(Number)) for(const tid of state.leagueMembers[lid]) state.teamLeague[tid]=lid; if(state.leagueId!==state.teamLeague[state.teamId]) state.leagueId=state.teamLeague[state.teamId]||state.leagueId; }
    if(!state.worldFixtures||!Object.keys(state.worldFixtures).length){ initWorldSeason(world,state); const rng=mulberry32((state.seed^0x51ed270b^state.seasonStartYear*7919)>>>0); for(let w=0;w<state.week;w++) simulateWorldWeek(world,state,rng); }
    if(!state.cups) initSeasonCups(world,state);
    state.nextEuropeTeamIds=state.nextEuropeTeamIds||[];
    if(!state.loans) state.loans=[]; if(!state.suspensions) state.suspensions={};
    if(!state.contracts||!Object.keys(state.contracts).length) state.contracts={}; initContracts(world,state); ensureMinimumSquad(world,state);
    if(!state.board||!state.board.targetPos) initBoard(world,state);
    if(!state.youth||!state.youth.candidates||!state.youth.candidates.length) initYouth(world,state);
    if(!state.attrShiftB64) migrateAttrDelta(world,state);
    worldStatsArray(state);
    if(oldVersion===1){ state.news.push({week:state.week,type:'info',text:'v0.2 已升级存档：联赛世界、杯赛、合同、青训与 25 项属性已接入。'}); }
    return true;
  }

  function playerTeamOf(world,state,pid){
    if(state.playerTeam&&Object.prototype.hasOwnProperty.call(state.playerTeam,pid)) return state.playerTeam[pid];
    return world.players[pid].teamId;
  }

  function performanceFactor(world,state,p){
    const st=seasonStatsFor(state,p); if(!st||!st.apps) return {factor:1,note:'尚无本赛季出场数据'};
    const avg=st.ratingN?st.ratingSum/st.ratingN:6.3; const g90=(st.goals+0.7*st.assists)/Math.max(0.1,st.minutes/90);
    let f=1+clamp((avg-6.6)*0.16,-0.14,0.24)+clamp(g90*0.055,0,0.24)-Math.min(0.12,st.injuryWeeks*0.006)-clamp((st.subOffBefore60/Math.max(1,st.apps))*0.08,0,0.1);
    f=round1(clamp(f,0.82,1.45)); return {factor:f,note:'赛季评分 '+avg.toFixed(2)+' · '+st.goals+'球/'+st.assists+'助 · 缺阵 '+st.injuryWeeks+' 周'};
  }
  function rivalRuleFor(world,state,a,b){
    if(!state||!state.rivalRules||!a||!b||a===b) return null;
    var k=Math.min(Number(a),Number(b))+'-'+Math.max(Number(a),Number(b));
    return state.rivalRules[k]||null;
  }
  function isRivalBlocked(world,state,a,b){ const r=rivalRuleFor(world,state,a,b); return !!(r&&r.mode==='block'); }
  function relationshipFactor(world,state,sellerId,buyerId){
    const seller=world.teams[sellerId],buyer=world.teams[buyerId]; let f=1,why=[];
    if(sellerId===buyerId) return {factor:1,why:'本队估值'}; if(!seller||!buyer) return {factor:1,why:'未知俱乐部关系'};
    const rr=rivalRuleFor(world,state,sellerId,buyerId);
    if(rr&&rr.mode==='block') return {factor:1,why:'死敌规则：'+seller.name+' ↔ '+buyer.name+' 永不交易',blocked:true};
    if(rr&&rr.mode==='premium'){ const pct=Math.max(0,Number(rr.pct)||0); f*=1+pct/100; why.push('死敌规则 溢价 +'+pct+'%'); }
    else if((seller.rivals||[]).includes(buyerId)){ f*=1.18; why.push('死敌购买 +18%'); }
    else if(teamLeagueOf(world,state,sellerId)===teamLeagueOf(world,state,buyerId)){ f*=1.05; why.push('同联赛购买 +5%'); }
    else why.push('跨联赛购买 基础');
    if(buyer.rating-seller.rating>=6){ f*=1.05; why.push('豪门议价 +5%'); }
    return {factor:round1(f),why:why.join(' · ')};
  }
  function urgencyFactor(world,state,p,buyerId){
    const ids=(state.squads[buyerId])||world.squads.get(buyerId)||[]; let n=0;
    for(const id of ids){ if(id===p.id) continue; const q=world.players[id]; if(q.pos===p.pos || roleFit(q.pos,p.pos)>=0.82) n++; }
    let f=1,why=[]; if(n<=1){f*=1.22;why.push('同位置深度仅 '+n+' 人 +22%');} else if(n<=3){f*=1.1;why.push('需要即战力 +10%');} else {f*=0.97;why.push('位置充足 -3%');}
    const win=transferWindow(state); if(win.open&&win.daysLeft<=10){f*=1.15;why.push('窗口最后 10 天 +15%');}
    const tb=state.budgetM||0; if(buyerId===state.teamId&&tb<playerValueBaseM(p,state)){f*=0.92;why.push('预算偏紧 -8%');}
    return {factor:round1(f),why:why.join(' · '),positionCount:n};
  }
  function willingnessFactor(world,state,p){
    const st=seasonStatsFor(state,p); if(!st||!st.apps) return {factor:1,score:50,why:'本赛季尚无样本，按中性处理'};
    const minutesShare=st.minutes/Math.max(1,state.week*90); const startShare=st.starts/Math.max(1,st.apps); const sub60=st.subOffBefore60/Math.max(1,st.apps);
    const desire=clamp(0.5*(1-minutesShare)+0.28*(1-startShare)+0.25*sub60,0,1); const factor=round1(1.06-desire*0.12);
    const why='上场时间 '+Math.round(minutesShare*100)+'%，首发率 '+Math.round(startShare*100)+'%，60分钟前被换下 '+st.subOffBefore60+' 次 → 离队意愿 '+Math.round(desire*100)+'%';
    return {factor,score:Math.round(desire*100),why};
  }
  function valueBreakdown(world,state,p,buyerId){
    const base=playerValueBaseM(p,state); const perf=performanceFactor(world,state,p); const rel=relationshipFactor(world,state,playerTeamOf(world,state,p.id),buyerId); const urg=urgencyFactor(world,state,p,buyerId); const wil=willingnessFactor(world,state,p);
    const total=round1(base*perf.factor*rel.factor*urg.factor*wil.factor);
    return {base,perf,relationship:rel,urgency:urg,willingness:wil,total,parts:[['基础身价',base],['赛季表现',perf.factor],['购买球队关系',rel.factor],['购买紧迫性',urg.factor],['球员本人意愿',wil.factor]]};
  }
  function askingPriceFor(world,state,p){ const n=state.askingPrices&&state.askingPrices[p.id]; return n?round1(n):valueBreakdown(world,state,p,state.teamId).total; }

  function changeNumber(world,state,teamId,pid,newNo){
    const win=numberWindow(state); if(!win.open) return {ok:false,msg:win.label+'已关闭：只能在夏窗/冬窗的号码窗口内改号'};
    const ids=state.squads[teamId]||[]; if(!ids.includes(pid)) return {ok:false,msg:'球员不在该队'}; newNo=Number(newNo); if(!Number.isInteger(newNo)||newNo<1||newNo>99) return {ok:false,msg:'号码必须在 1–99 之间'};
    const rules=(state.numberRules||{})[teamId]||{reserved:[],locks:{}}; if(isRetiredNumber(state,teamId,newNo)||(rules.reserved||[]).includes(newNo)) return {ok:false,msg:'#'+newNo+' 是球队永久空缺号码，不可启用'};
    const p=world.players[pid]; const old=getJersey(state,p); const owner=ids.find(id=>id!==pid&&getJersey(state,world.players[id])===newNo); const lock=lockOwner(rules,newNo);
    if(lock&&lock!==pid&&lock!==owner) return {ok:false,msg:'#'+newNo+' 已由内置保护归 '+(world.players[lock]?world.players[lock].name:lock)+'；普通换号不可占用，新援选号时可手动抢号'};
    if(owner&&lock===owner) return {ok:false,msg:'#'+newNo+' 是 '+world.players[owner].name+' 的内置保护号码；普通换号不可抢占，新援选号时可先给老将选空号再抢号'};
    if(owner){ state.jerseys[pid]=newNo; state.jerseys[owner]=old; return {ok:true,msg:p.name+' 换至 #'+newNo+'；'+world.players[owner].name+' 换至 #'+old,swapped:owner}; }
    state.jerseys[pid]=newNo; return {ok:true,msg:p.name+' 换至 #'+newNo};
  }

  function completeTransfer(world,state,playerId,fromTeam,toTeam,feeM){
    const p=world.players[playerId]; if(!p) return false;
    if(state.squads[fromTeam]) state.squads[fromTeam]=state.squads[fromTeam].filter(id=>id!==playerId);
    if(state.squads[toTeam]){ if(!state.squads[toTeam].includes(playerId)) state.squads[toTeam].push(playerId); state.jerseys[playerId]=toTeam===state.teamId?0:freeNumber(world,state,toTeam); }
    state.playerTeam[playerId]=toTeam; state.transfers.push({playerId,fromTeam,toTeam,feeM:round1(feeM),week:state.week,season:state.seasonStartYear});
    if(toTeam===state.teamId){ state.contracts=state.contracts||{}; state.contracts[playerId]={years:3,wageM:playerWageFor(p,state)}; }
    if(fromTeam===state.teamId){ if(state.contracts) delete state.contracts[playerId]; if(state.suspensions) delete state.suspensions[playerId]; }
    if(fromTeam===state.teamId) state.budgetM=round1(state.budgetM+feeM); if(toTeam===state.teamId) state.budgetM=round1(state.budgetM-feeM);
    state.news.push({week:state.week,type:(fromTeam!==state.teamId&&toTeam!==state.teamId?'ai-transfer':'transfer'),text:p.name+' 以 €'+round1(feeM)+'M 从 '+world.teams[fromTeam].name+' 转会至 '+world.teams[toTeam].name});
    return true;
  }

  function attemptBuy(world,state,playerId,bidM,rng){
    const p=world.players[playerId], seller=playerTeamOf(world,state,playerId), buyer=state.teamId; const win=transferWindow(state);
    if(!win.open) return {ok:false,msg:win.label}; if(seller===buyer) return {ok:false,msg:'这名球员已经在本队'};
    if(isRivalBlocked(world,state,seller,buyer)) return {ok:false,msg:'死敌规则：'+world.teams[seller].name+' 与 '+world.teams[buyer].name+' 永不交易'};
    if(!(bidM>0)) return {ok:false,msg:'请输入报价'}; if(bidM>state.budgetM) return {ok:false,msg:'转会预算不足：现有 €'+state.budgetM+'M'};
    if((state.loans||[]).some(l=>l.playerId===playerId)) return {ok:false,msg:'该球员正处于租借期，赛季末租借结束后再报价'};
    const wage=playerWageFor(p,state); if(round1(wageBillM(state)+wage)>state.wageBudgetM+0.001) return {ok:false,msg:'工资预算不足：签下后年薪 €'+round1(wageBillM(state)+wage)+'M，超过预算 €'+state.wageBudgetM+'M'};
    const bd=valueBreakdown(world,state,p,buyer); const need=round1(bd.total*0.99);
    if(bidM<need) return {ok:false,msg:'卖方还价 €'+bd.total+'M（心理价位 €'+need+'M 起）',counter:bd.total,breakdown:bd};
    const fee=round1(Math.min(bidM,bd.total)); if(!completeTransfer(world,state,playerId,seller,buyer,fee)) return {ok:false,msg:'转会失败'};
    state.news.push({week:state.week,type:'transfer',text:'签下 '+p.name+'，费用 €'+fee+'M；基础身价 €'+bd.base+'M。'}); return {ok:true,msg:'已签下 '+p.name+'！费用 €'+fee+'M',fee,breakdown:bd};
  }

  function generateOffers(world,state,rng){
    const win=transferWindow(state); if(!win.open) return [];
    const pending=(state.offers||[]).filter(o=>o.status==='pending').length; if(pending>=3) return [];
    const ids=state.squads[state.teamId]||[]; if(!ids.length) return [];
    const already=new Set((state.offers||[]).filter(o=>o.status==='pending').map(o=>o.playerId));
    let cands=ids.filter(id=>!already.has(id)&&!((state.loans||[]).some(l=>l.playerId===id&&l.toTeam===state.teamId))); if(!cands.length) return [];
    if(state.listed) { const listed=cands.filter(id=>state.listed[id]); if(listed.length) cands=listed; }
    const p=world.players[cands[Math.floor(rng()*cands.length)]];
    const buyerPool=world.data.teams.filter(t=>t.id!==state.teamId&&t.id!==0&&t.leagueId!==78&&t.leagueId!==2028&&t.budgetM>=2&&!isRivalBlocked(world,state,state.teamId,t.id)); if(!buyerPool.length) return [];
    const buyer=buyerPool[Math.floor(rng()*buyerPool.length)]; const bd=valueBreakdown(world,state,p,buyer.id);
    const amount=round1(Math.max(0.3,bd.total*(0.82+rng()*0.25))); const max=round1(Math.max(amount,bd.total*(1.04+rng()*0.16)));
    const offer={id:'o'+(state.offers.length+1)+'-'+(state.week||0)+'-'+buyer.id,playerId:p.id,fromTeam:buyer.id,amount,max,week:state.week,status:'pending',breakdown:bd};
    state.offers.push(offer); state.news.push({week:state.week,type:'offer',text:buyer.name+' 报价 €'+amount+'M 求购 '+p.name+'（你的要价可自定）'}); return [offer];
  }
  function respondToOffer(world,state,offerId,askM,rng){
    const o=(state.offers||[]).find(x=>x.id===offerId); if(!o) return {ok:false,msg:'找不到报价'}; if(o.status!=='pending') return {ok:false,msg:'报价已处理'};
    if(isRivalBlocked(world,state,state.teamId,o.fromTeam)){ o.status='rejected'; return {ok:false,msg:'死敌规则：与 '+world.teams[o.fromTeam].name+' 永不交易，报价作废'}; }
    askM=round1(Number(askM)); if(!(askM>0)) return {ok:false,msg:'请输入有效要价'};
    if(askM<=o.max || askM<=o.amount){ const fee=Math.min(o.amount,askM)>=o.amount?o.amount:Math.min(o.max,askM); completeTransfer(world,state,o.playerId,state.teamId,o.fromTeam,Math.max(o.amount,askM<=o.max?askM:o.amount)); o.status='accepted'; return {ok:true,msg:'成交！'+world.players[o.playerId].name+' 以 €'+round1(Math.max(o.amount,askM<=o.max?askM:o.amount))+'M 售出',accepted:true}; }
    if(askM<=Math.round(o.max*1.05)){ const fee=askM; completeTransfer(world,state,o.playerId,state.teamId,o.fromTeam,fee); o.status='accepted'; return {ok:true,msg:'买方接受你的 €'+askM+'M 要价，成交！',accepted:true}; }
    o.status='rejected'; state.news.push({week:state.week,type:'offer',text:world.teams[o.fromTeam].name+' 认为 €'+askM+'M 要价过高，撤回报价'}); return {ok:false,msg:'买家认为 €'+askM+'M 过高（上限约 €'+o.max+'M），已撤回报价'};
  }

  function aiClubIds(world,state){
    const seen=new Set(), out=[]; for(const lid of Object.keys(state.leagueMembers||{}).map(Number)) for(const tid of state.leagueMembers[lid]||[]){ if(tid===state.teamId||seen.has(tid)) continue; const t=world.teams[tid]; if(t&&t.leagueId!==78&&t.leagueId!==2028){ seen.add(tid); out.push(tid); } } return out;
  }
  function initAiBudgets(world,state){
    const out={}; for(const tid of aiClubIds(world,state)) out[tid]=round1(Math.max(0.5,Number(world.teams[tid].budgetM)||2)); state.aiBudgets=out; return out;
  }
  function runAiTransferWindow(world,state,rng){
    const win=transferWindow(state); if(!win.open) return []; if(!state.aiBudgets) initAiBudgets(world,state);
    const rr=rng||Math.random, clubs=aiClubIds(world,state); if(!clubs.length) return [];
    const attempts=Math.max(8,Math.round(clubs.length*0.10)), moved=new Set(), done=[];
    for(let n=0;n<attempts;n++){
      const seller=clubs[Math.floor(rr()*clubs.length)], sq=state.squads[seller]||[]; if(sq.length<=19) continue;
      const cands=sq.filter(id=>!moved.has(id)&&!(state.loans||[]).some(l=>l.playerId===id)); if(cands.length<=11) continue;
      cands.sort((a,b)=>effectiveOvr(world.players[b],state)-effectiveOvr(world.players[a],state));
      const pid=cands[11+Math.floor(rr()*Math.max(1,cands.length-11))], p=world.players[pid]; if(!p) continue;
      let pool=memberIds(world,state,teamLeagueOf(world,state,seller)).filter(t=>t!==seller&&t!==state.teamId&&(state.squads[t]||[]).length<29);
      if(rr()>=0.55||!pool.length) pool=clubs.filter(t=>t!==seller&&t!==state.teamId&&(state.squads[t]||[]).length<29); if(!pool.length) continue;
      const buyer=pool[Math.floor(rr()*pool.length)]; if(isRivalBlocked(world,state,seller,buyer)) continue;
      const bd=valueBreakdown(world,state,p,buyer), fee=round1(bd.total*(0.93+rr()*0.24)), b=state.aiBudgets[buyer];
      if(b==null||b<fee) continue; if(playerWageFor(p,state)>Math.max(3,round1(b*0.25))) continue;
      if(!completeTransfer(world,state,pid,seller,buyer,fee)) continue; state.aiBudgets[buyer]=round1(Math.max(0,b-fee)); moved.add(pid); done.push({playerId:pid,fromTeam:seller,toTeam:buyer,feeM:fee});
    }
    return done;
  }
  function runAiAcademyIntake(world,state,rng){
    const rr=rng||Math.random, taken=new Set(((state.youth&&state.youth.candidates)||[]).map(Number));
    const free=world.data.players.filter(p=>!playerTeamOf(world,state,p.id)&&!taken.has(p.id)&&effectiveAge(p,state)>=15&&effectiveAge(p,state)<=20);
    free.sort((a,b)=>(b.potential-b.ovr)-(a.potential-a.ovr)||b.potential-a.potential||a.id-b.id);
    let count=0; const examples=[]; for(const tid of aiClubIds(world,state)){ if(!free.length) break; const p=free.splice(Math.floor(rr()*Math.min(28,free.length)),1)[0]; if(!state.squads[tid]) state.squads[tid]=[]; state.squads[tid].push(p.id); state.playerTeam[p.id]=tid; state.jerseys[p.id]=freeNumber(world,state,tid); count++; if(examples.length<3) examples.push(p.name+'→'+world.teams[tid].name); }
    if(count) state.news.push({week:0,type:'youth',text:'其他俱乐部青训：'+count+' 家俱乐部各提拔 1 名 15–20 岁新星（如 '+examples.join('、')+'）'}); return count;
  }
  function quickSimToEnd(world,state,rng,maxRounds){
    let done=0; while(!state.seasonEnd && state.week<state.fixtures.length && done<(maxRounds||999)){ advanceWeek(world,state,rng); done++; } return state.seasonEnd;
  }

  function assignScout(world,state,leagueId){
    if(!state.scout) state.scout={rating:12,assignments:[]}; if(!world.leagues[leagueId]) return false;
    if(state.scout.assignments.some(a=>a.leagueId===Number(leagueId)&&!a.done)) return false;
    state.scout.assignments.push({id:'sc'+state.scout.assignments.length+'-'+state.week,leagueId:Number(leagueId),weeksLeft:3,done:false,report:[],startedWeek:state.week});
    state.news.push({week:state.week,type:'scout',text:'球探启程前往 '+world.leagues[leagueId].name+'，3 周后汇报。'}); return true;
  }
  function tickScout(world,state,rng){
    if(!state.scout) return []; const done=[];
    for(const a of state.scout.assignments){ if(a.done) continue; a.weeksLeft--; if(a.weeksLeft>0) continue;
      a.done=true; const ids=new Set(memberIds(world,state,a.leagueId));
      const pool=world.data.players.filter(p=>ids.has(playerTeamOf(world,state,p.id))&&effectiveAge(p,state)<=25&&effectiveAge(p,state)>=15);
      pool.sort((x,y)=>((y.potential-effectiveOvr(y,state))*1.1+Math.random()*4)-((x.potential-effectiveOvr(x,state))*1.1+Math.random()*4));
      a.report=pool.slice(0,12).map(p=>p.id); done.push(a); state.news.push({week:state.week,type:'scout',text:world.leagues[a.leagueId].name+' 球探报告返回：'+a.report.length+' 名新星'});
    }
    return done;
  }

  const Engine={RETIRED_NUMBER_DEFAULTS,defaultRetiredNumberRules,retiredNumberRules,activeRetiredNumbers,isRetiredNumber,setRetiredNumberRuleActive,addRetiredNumberRule,removeRetiredNumberRule,numberChoices,assignIncomingNumber,setSquadNumbers,POS_NAMES,POS_ZH,ATTR_KEYS,ATTR_ZH,WEIGHTS,FIT,FORMATION_DEFS,RULEBOOK,TIER_GROUPS,EURO_SLOTS,rating,roleFit,buildWorld,effectiveAge,effectiveOvr,effectiveAttrs,effectiveAttr,attrShiftArray,encodeAttrShift,migrateAttrDelta,updateAttrsByDelta,attrGrowthFactors,getJersey,statsFor,worldStatsArray,encodeWorldStats,seasonStatsFor,makeFixtures,startCareer,numberWindow,transferWindow,pickXI,teamSetup,currentRulebook,simulateMatch,simulateQuick,addTableResult,advanceWeek,weeklyInjuryRoll,finishSeason,startNextSeason,playerValueBaseM,performanceFactor,relationshipFactor,rivalRuleFor,isRivalBlocked,urgencyFactor,willingnessFactor,valueBreakdown,askingPriceFor,changeNumber,completeTransfer,attemptBuy,generateOffers,respondToOffer,quickSimToEnd,sortedTable,teamStrength,teamPosition,playerTeamOf,lockOwner,freeNumber,usedNumbers,hash,mulberry32,poisson,assignScout,tickScout,eligibleLeagueIds,initLeagueMembership,initWorldSeason,memberIds,teamLeagueOf,leagueTableFor,sortedLeagueTeamIds,leagueWeekPlayed,simulateWorldRound,simulateWorldWeek,finishWorldSeason,computePromotionChanges,applyPromotionChanges,initSeasonCups,playCupRound,maybePlayCups,zeroTable,domesticCupTeamIds,europeCupTeamIds,chooseEuropeTeamIds,cupSchedule,playerWageFor,wageBillM,wageHeadroomM,initContracts,renewContract,returnLoans,rolloverContracts,ensureMinimumSquad,initBoard,updateBoardForMatch,evaluateBoard,initYouth,promoteYouth,loanIn,loanOut,tickSuspensions,applyMatchCards,ensureCareer,rebuildAllSquads,aiClubIds,initAiBudgets,runAiTransferWindow,runAiAcademyIntake,TRAINING_DRILLS,trainingQualityFactor,trainingAgeFactor};
  if(typeof module!=='undefined'&&module.exports) module.exports=Engine; else globalThis.Engine=Engine;
})();
