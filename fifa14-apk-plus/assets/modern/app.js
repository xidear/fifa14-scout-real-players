(function(){
'use strict';
const E=window.Engine, D=window.REPLICA_DATA;
const SAVE_KEY='fifa14replica.career.v1';
const TABS=[['home','主页'],['overview','总览'],['squad','阵容'],['tactics','战术'],['transfers','转会'],['scouts','球探'],['medical','训练'],['fixtures','赛程'],['table','积分榜'],['competitions','赛事'],['nationals','国家队'],['club','俱乐部'],['about','资料']];
let world=null,state=null,currentTab='overview',transferTab='buy',squadQuery='',transferQuery='',transferPos='ALL',transferSort='ovr',fixtureRound=-1;
let startLeagueId=31,startTeamId=47,modalCtx=null,modalAfterClose=null,toastTimer=0,nationalQuery='',nativeContext=null;

function $(id){return document.getElementById(id)}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function log(){try{console.log.apply(console,['[REPLICA]'].concat(Array.prototype.slice.call(arguments)))}catch(e){}}
function money(x){x=Number(x);return (x<0?'-':'')+'€'+Math.abs(x).toFixed(1)+'M'}
function seasonYear(){return state.seasonStartYear}
function seasonLabel(){var y=seasonYear();return y+'/'+String((y+1)%100).padStart(2,'0')}
function teamOf(id){return world.teams[id]||{id:id,name:'未知球队',rating:60,leagueId:0,rivals:[],budgetM:0}}
function leagueOf(id){return world.leagues[id]||{id:id,name:'未知联赛',teamIds:[]}}
function pname(id){var p=world.players[id];return p?p.name:'pid '+id}
function teamLabel(id){return esc(teamOf(id).name)}
function currentTeamId(pid){return E.playerTeamOf(world,state,pid)}
function stepLabel(){ if(state.seasonEnd) return '赛季结束'; var total=state.fixtures.length; return '第 '+Math.min(total,state.week+1)+' / '+total+' 轮'; }
function toast(msg,bad){var t=$('toast');t.textContent=msg;t.className='show'+(bad?' bad':'');clearTimeout(toastTimer);toastTimer=setTimeout(function(){t.className=''},2800)}

function init(){
  try{
    world=E.buildWorld(D);
    var raw=null; try{raw=localStorage.getItem(SAVE_KEY)}catch(e){}
    if(raw){ try{var s=JSON.parse(raw); if(s&&(s.version===1||s.version===2)&&world.teams[s.teamId]){state=s;ensureState();startLeagueId=state.leagueId;startTeamId=state.teamId; try{localStorage.setItem(SAVE_KEY,JSON.stringify(state))}catch(e){}}else if(s&&s.version&&s.version!==1&&s.version!==2){state=null}}catch(e){log('load/migrate failed',e);state=null} }
    nativeContext=readNativeContext(); if(!state&&nativeContext.ok&&world.teams[nativeContext.teamId]){startTeamId=nativeContext.teamId;startLeagueId=world.teams[nativeContext.teamId].leagueId} bindUI(); showStart(); $('boot').hidden=true; log('ready',D.meta.players,D.meta.teams);
  }catch(err){showFatal(err)}
}
function ensureState(){ if(!state)return; if(!state.scout)state.scout={rating:12,assignments:[]}; if(!state.askingPrices)state.askingPrices={}; if(!state.listed)state.listed={}; if(!state.rivalRules)state.rivalRules={}; if(window.Nations)window.Nations.ensure(state); if(E.ensureCareer&&!E.ensureCareer(world,state))throw new Error('无法升级生涯存档'); }
function showFatal(err){var b=$('boot');if(b){b.hidden=false;b.innerHTML='<div class="brandmark">!</div><h1 style="margin:0">载入失败</h1><div class="bootline">'+esc(err&&err.message||err)+'<br>请返回桌面重新打开；若仍失败，清除应用数据。</div>'}try{log('FATAL',err&&err.stack||err)}catch(e){}}
window.addEventListener('error',function(ev){log('JSERROR',ev.message,ev.filename,ev.lineno);if($('boot')&&!$('boot').hidden)showFatal(ev.error||new Error(ev.message))});

function saveState(){try{localStorage.setItem(SAVE_KEY,JSON.stringify(state));return true}catch(e){console.error('save failed',e);toast('存档写入失败：'+e.message,true);return false}}
function readNativeContext(refresh){
  var raw=null,emsg='';
  try{ if(window.FifaNative&&typeof window.FifaNative.context==='function') raw=window.FifaNative.context(); }catch(e){ emsg=String(e&&e.message||e); }
  if(raw==null){ nativeContext={ok:false,error:emsg||'当前环境没有 FifaNative 桥；需要从 FIFA14 APK 的「现代足球」窗口打开。'}; return nativeContext; }
  var n=window.NativeSync.normalize(raw); if(!n.ok){ n.error=n.error||emsg||'原生存档不可读'; } nativeContext=n; return nativeContext;
}
function nativeStartBlock(){
  var n=nativeContext; if(!n||!n.ok) return '<div class="card" style="margin-bottom:12px"><div class="eyebrow" style="font-size:10px;letter-spacing:1px;font-weight:800">FIFA14 原生存档 · 只读</div><div class="muted small">'+esc((n&&n.error)||'未检测到原生存档')+'</div></div>';
  var t=teamOf(n.teamId), ns=state&&state.nativeSave;
  return '<div class="card" style="border-color:#3b82f6;margin-bottom:12px"><div class="rowgap"><div><div class="eyebrow" style="font-size:10px;letter-spacing:1px;font-weight:800;color:#9bc8ff">FIFA14 原生存档 · 只读</div><div style="font-size:20px;font-weight:850">'+esc(t.name)+' · '+window.NativeSync.formatSeason(n.seasonStartYear)+'</div><div class="muted small">'+esc(n.date)+' · 俱乐部资金 '+money(n.fundsEuro/1e6)+' · '+n.rosterCount+' 人 · '+esc(n.file||'')+'</div></div><button class="btn" data-act="start-native">用原版存档开局</button></div><div class="tiny muted" style="margin-top:6px">原版球队/日期→赛季/资金/阵容快照；不改写原版 SAVE。'+(ns&&state.teamId===n.teamId?' 已合并，'+((state.squads[state.teamId]||[]).filter(function(id){return (ns.roster||[]).some(function(r){return r.pid===id})}).length)+' / '+n.rosterCount+' 人同队。':' 已有现代生涯可在「资料」里合并。')+'</div></div>';
}
function nativeAboutHtml(){
  var n=nativeContext; if(!n||!n.ok) return '<div class="card" style="margin-bottom:9px"><h2>原版 FIFA14 存档</h2><p class="muted small">'+esc((n&&n.error)||'未检测到原生存档')+'</p></div>';
  var t=teamOf(n.teamId), ns=state.nativeSave, same=state.teamId===n.teamId;
  var last=ns?('上次合并 '+esc((function(){try{return new Date(ns.mergedAt).toLocaleString('zh-CN',{hour12:false})}catch(e){return String(ns.mergedAt||'').replace('T',' ').slice(0,19)+' UTC'}})())+' · 当时 '+esc(ns.file||'')+' · 同队球员 '+ns.overlapCount+'/'+ns.rosterCount+(ns.unknownCount?'，库外 '+ns.unknownCount+' 人':'')):'尚未合并。首次合并会用原版资金设置现代转会预算；之后按原版资金差额并入。';
  return '<div class="card" style="border-color:#3b82f6;margin-bottom:9px"><div class="rowgap"><div><div class="eyebrow" style="font-size:10px;letter-spacing:1px;font-weight:800;color:#9bc8ff">FifaNative · 原版 FIFA14 生涯存档（只读）</div><div style="font-size:20px;font-weight:850">'+esc(t.name)+' · '+window.NativeSync.formatSeason(n.seasonStartYear)+' · '+esc(n.date)+'</div><div class="muted small">俱乐部资金 '+money(n.fundsEuro/1e6)+' · 原版阵容 '+n.rosterCount+' 人 · '+esc(n.file||'')+'</div><div class="tiny muted">'+last+'</div></div>'+(same?'<button class="btn primary" data-act="native-merge">合并原生存档</button>':'<span class="chip bad">原版球队不同 · 请用原版开局</span>')+'</div><p class="tiny muted" style="margin-bottom:0">只读原版 SAVE：球队、日期、资金、阵容快照；不改写原版文件。合并会以原版资金校准现代转会预算（首次采用，之后按原版资金差额并入），首个赛季对齐原版日期赛季；现代赛程、联赛、伤员、训练和转会进度保留。</p></div>';
}
function startNativeCareer(){
  var ctx=readNativeContext(true); if(!ctx.ok){toast(ctx.error||'原生存档不可用',true);return} var t=world.teams[ctx.teamId]; if(!t){toast('原版球队 #'+ctx.teamId+' 不在现代数据库',true);return}
  var go=function(){ state=E.startCareer(world,ctx.teamId,{seed:(E.hash(ctx.teamId+'|'+Date.now())>>>0),seasonStartYear:ctx.seasonStartYear}); ensureState(); var r=window.NativeSync.merge(state,ctx,{world:world,now:Date.now()}); if(!r.ok){state=null;showStart();toast(r.error,true);return} currentTab='overview'; saveState(); refresh(false); toast('已用原版存档开局：'+t.name+' '+window.NativeSync.formatSeason(state.seasonStartYear)+' · '+money(state.budgetM)); };
  if(state) confirmBox('覆盖当前生涯？','将清空 '+teamLabel(state.teamId)+' 的 '+seasonLabel()+' 现代生涯，并以原版 FIFA14 存档的 '+t.name+' / '+window.NativeSync.formatSeason(ctx.seasonStartYear)+' 开始；原版存档不会被写入。','覆盖并用原版开局',go); else go();
}
function leagueOptions(selected){var arr=D.leagues.filter(function(l){return l.teamIds.length>=8&&l.id!==78&&l.id!==2028}).slice().sort(function(a,b){return a.name.localeCompare(b.name,'zh-CN')});return arr.map(function(l){return '<option value="'+l.id+'"'+(l.id===selected?' selected':'')+'>'+esc(l.name)+' ('+l.teamIds.length+'队)</option>'}).join('')}
function teamOptions(lid,selected){var l=world.leagues[lid];if(!l)return '';return l.teamIds.slice().sort(function(a,b){return teamOf(b).rating-teamOf(a).rating}).map(function(id){var t=teamOf(id);return '<option value="'+id+'"'+(id===selected?' selected':'')+'>'+esc(t.name)+' · 实力'+t.rating+'</option>'}).join('')}
function showStart(){
  $('app').hidden=true; $('start').hidden=false;
  if(!world.leagues[startLeagueId]||!leagueOf(startLeagueId).teamIds.includes(startTeamId)){startLeagueId=31;startTeamId=47}
  var savedBlock=state?('<div class="card" style="border-color:#5a7c3c;margin-bottom:12px"><div class="rowgap"><div><div class="eyebrow lime" style="font-size:10px;letter-spacing:1px;font-weight:800">上次的生涯存档</div><div style="font-size:20px;font-weight:850">'+teamLabel(state.teamId)+' · '+seasonLabel()+'</div><div class="muted small">'+stepLabel()+' · 阵容 '+state.squads[state.teamId].length+' 人 · 预算 '+money(state.budgetM)+'</div></div><button class="btn primary push" data-act="resume">继续生涯 →</button></div></div>'):'';
  $('start').innerHTML='<div class="startwrap">'+
   '<div class="starttop"><div class="logo">14</div><div class="logotype">FIFA14 PLUS<small>FIFA14 · 号码与足球中心 · 原版窗口内</small></div><div class="push"><span class="chip info">完全离线</span> <span class="chip">嵌在原版窗口</span></div></div>'+
   '<div class="startlead">用已有 FIFA14 数据库，重新做一遍经理模式。</div>'+
   '<div class="startnote">保留经理、阵容、战术、球探、转会、赛季与成长；移除在线对战与充值。v0.2 加入 34 联赛并行、国内杯/欧洲冠军杯、升降级、合同/工资/租借/青训/董事会/停赛、25 项属性逐季成长与 3D 球场。本模式嵌在 FIFA14 的「现代足球」窗口内（ModernActivity）；只读原版球队/日期/资金/阵容快照，不改写原 FIFA14 生涯存档或数据库。</div>'+
   '<div class="featuregrid">'+
    '<div class="feature"><b>俱乐部永久空缺 + 手动选号</b><span>默认 AC 米兰 3/6、塞维利亚 16 等可勾选/删除；新援不再顺位分号——手选空号、老将让号或新援抢号，亦可全队号码。Milan #2 为内置保护。</span></div>'+
    '<div class="feature"><b>依据表现重算 25 项能力</b><span>赛季末用出场、评分、进球助攻、被换下与伤病，逐项更新全部 32,564 名球员；门将/边后卫等位置按权重分配增长。</span></div>'+
    '<div class="feature"><b>身价不是常数</b><span>基础、赛季表现、购买球队关系、紧迫性、球员离队意愿五项相乘。</span></div>'+
    '<div class="feature"><b>年份规则生效</b><span>2013/14 球打手，到 2018/19 VAR、2020/21 现代手球逐年改变。</span></div>'+
    '<div class="feature"><b>现代无球足球</b><span>4-3-3 边锋等阵型；全队逼抢、套边与交叉跑位都会掉体能槽。</span></div>'+
    '<div class="feature"><b>伤病是有后果的</b><span>队医、体能教练、训练强度、疲劳和年龄共同决定风险与缺阵周数。</span></div>'+
    '<div class="feature"><b>34 联赛 + 杯赛 + 升降级</b><span>全球联赛每周并行；国内杯从首轮打到决赛，欧洲冠军杯按上季国内排名选出 32 队，英格兰四级、意西德法两级升降级。</span></div>'+
    '<div class="feature"><b>3D 球场可看也可操控</b><span>每场结算可用透视 3D 球场回放进球与关键事件；另开 3D 训练赛，用方向盘或键盘带球、传球、射门与抢断，不影响生涯。</span></div>'+
    '<div class="feature"><b>合同 · 工资 · 租借 · 青训 · 董事会 · 停赛</b><span>续约与到期离队、工资预算硬约束、一季租借、每年 6 名青训候选、杯赛/工资董事目标、红牌与累计黄牌停赛全部接入引擎。</span></div>'+
   '</div>'+
   '<div class="startpanel"><div><h2>选择你的俱乐部</h2>'+nativeStartBlock()+savedBlock+
     '<label class="fieldlabel" for="startLeague">联赛</label><select id="startLeague" class="field">'+leagueOptions(startLeagueId)+'</select>'+
     '<label class="fieldlabel" for="startTeam">俱乐部</label><select id="startTeam" class="field">'+teamOptions(startLeagueId,startTeamId)+'</select>'+
     '<div class="startbtns"><button class="btn primary" data-act="start-new">开始新生涯</button></div>'+
     '<div class="opened">当前来源：'+esc(D.meta.sourceMainMd5||'')+'（main） / '+(D.meta.players||0)+' 名球员 · '+(D.meta.teams||0)+' 队 · '+(D.meta.leagues||0)+' 联赛。'+(!state?'':'<br>“开始新生涯”会先确认并覆盖上面的旧存档。')+'</div>'+
    '</div><div><h2>数据库快照</h2><div class="startstats"><div><b>'+D.meta.players.toLocaleString('en-US')+'</b><span>球员</span></div><div><b>'+D.meta.leagues+'</b><span>联赛</span></div><div><b>'+D.meta.teams+'</b><span>俱乐部</span></div></div>'+
      '<div class="card"><h3 style="margin-bottom:4px">已有 FIFA14 数据库</h3><p class="small muted" style="margin:0">球员姓名、生日、位置、25 项细项与潜力、俱乐部、联赛、死敌关系均来自现有 <code>main</code> / <code>newdb</code> 两个 <code>fifa.db</code> 的只读导出。</p><div class="divider"></div><p class="tiny muted" style="margin:0">当前能力值是本项目的透明综合模型（非 EA 私有的 overall 公式）；它不改变原数据库。全部数据在本机，无网络请求。</p></div>'
      +'<p class="tiny dim" style="margin-top:9px">v0.13 · FIFA14 原版增强 · 不改 FIFA14 操作</p></div></div>'+
   '</div></div>';
}

function topbarHTML(){
  var t=teamOf(state.teamId),l=leagueOf(state.leagueId);
  return '<div class="brandmark">14</div><div class="brandname">FIFA14 PLUS<small>FIFA14 · 号码与足球中心</small></div>'+
    '<div class="clubchip"><div><b>'+esc(t.name)+'</b><span>'+esc(l.name)+' · 第 '+(state.seasonIndex+1)+' 个赛季</span></div></div>'+
    '<div class="topmeta"><div class="kv"><span>赛季</span><b>'+seasonLabel()+'</b></div><div class="kv"><span>进程</span><b>'+stepLabel()+'</b></div><div class="kv budget"><span>转会预算</span><b>'+money(state.budgetM)+'</b></div></div>';
}
function navHTML(){
  var pend=(state.offers||[]).filter(function(o){return o.status==='pending'}).length;
  return TABS.map(function(x){var badge=x[0]==='transfers'&&pend?'<span class="badge">'+pend+'</span>':'';return '<button class="navbtn" type="button" data-act="tab" data-tab="'+x[0]+'"'+(currentTab===x[0]?' aria-current="page"':'')+'>'+x[1]+badge+'</button>'}).join('');
}
function refresh(keepScroll){
  if(!state){showStart();return}
  $('start').hidden=true; $('app').hidden=false; $('boot').hidden=true;
  $('topbar').innerHTML=topbarHTML(); $('nav').innerHTML=navHTML();
  var sc=$('screen'), top=sc.scrollTop;
  sc.innerHTML=renderScreen();
  if(!keepScroll) sc.scrollTop=0; else sc.scrollTop=top;
}
function renderScreen(){
  switch(currentTab){case 'home':return renderPlusHome();case 'squad':return renderSquad();case 'tactics':return renderTactics();case 'transfers':return renderTransfers();case 'scouts':return renderScouts();case 'medical':return renderMedical();case 'fixtures':return renderFixtures();case 'table':return renderTable();case 'competitions':return renderCompetitions();case 'nationals':return renderNationals();case 'club':return renderClub();case 'about':return renderAbout();default:return renderOverview()}
}
function switchTab(tab){currentTab=tab;refresh(false);var s=$('screen');if(s&&s.focus)s.focus({preventScroll:true})}

function nextUserFixture(){if(!state.fixtures||state.week>=state.fixtures.length)return null;var rd=state.fixtures[state.week];for(var i=0;i<rd.length;i++)if(rd[i][0]===state.teamId||rd[i][1]===state.teamId)return rd[i];return null}
function pendingOffers(){return (state.offers||[]).filter(function(o){return o.status==='pending'})}
function injuredSquad(){var arr=[];for(var id of state.squads[state.teamId]||[]){var w=state.injuries[id]||0;if(w>0)arr.push([id,w])}arr.sort(function(a,b){return b[1]-a[1]});return arr}
function topUserScorer(){var best=null;for(var id of state.squads[state.teamId]||[]){var s=state.stats[id];if(s&&(s.goals+s.assists)>0&&(!best||s.goals*2+s.assists>best.score))best={id:id,s:s,score:s.goals*2+s.assists}}return best}
function plusTile(tab,label,desc){return '<button type="button" class="plus-tile" data-act="tab" data-tab="'+tab+'"><b>'+label+'</b><span>'+desc+'</span></button>'}
function renderPlusHome(){
  var t=teamOf(state.teamId),l=leagueOf(state.leagueId),total=state.fixtures.length,fx=nextUserFixture();
  var oppId=fx?(fx[0]===state.teamId?fx[1]:fx[0]):null,home=fx&&fx[0]===state.teamId;
  var nextText=state.seasonEnd?'赛季结束':(fx?((home?'主场':'客场')+' vs '+esc(teamOf(oppId).name)):'无下一场');
  var mgr=[['squad','阵容','球员 · 号码 · 体能'],['tactics','战术','阵型 · 首发 · 逼抢'],['transfers','转会','引援 · 出售 · 报价'],['medical','训练','每周专项 · 强度 · 3D 训练赛'],['fixtures','赛程','下一轮 · 赛果'],['table','积分榜','排名 · 积分'],['competitions','赛事','国内杯 · 欧战']];
  var other=[['scouts','球探','考察 · 签约'],['club','俱乐部','合同 · 财务 · 青训'],['nationals','国家队','大名单 · 杯赛'],['about','资料','规则 · 数据 · 版本']];
  var mgrHtml=mgr.map(function(x){return plusTile(x[0],x[1],x[2])}).join('');
  var otherHtml=other.map(function(x){return plusTile(x[0],x[1],x[2])}).join('');
  return '<div class="plus-home">'+
   '<section class="plus-hero"><div class="plus-hero-copy"><div class="plus-kicker">原版 FIFA14 增强 · 不改原版操作</div><h1>FIFA14 PLUS</h1><p>'+esc(t.name)+' · '+esc(l.name)+' · '+seasonLabel()+' · 第 '+Math.min(total,state.week+1)+' / '+total+' 轮</p>'+
    '<button type="button" class="btn primary plus-continue-btn" data-act="plus-continue">回到 FIFA14 继续经理生涯 →</button><span class="plus-caption">不接管 FIFA14 · 未确认前不结算任何比赛</span></div>'+
    '<div class="plus-hero-next"><span>'+(state.seasonEnd?'赛季':'下一场')+'</span><b>'+nextText+'</b><small>'+Math.min(total,state.week+1)+' / '+total+' 轮</small></div></section>'+
   '<section class="plus-category"><div class="plus-cat-head"><h2>经理模式</h2><span>比赛 · 阵容 · 转会 · 训练 · 赛程</span></div><div class="plus-tile-grid">'+mgrHtml+'</div></section>'+
   '<section class="plus-category"><div class="plus-cat-head"><h2>球探、俱乐部与数据</h2><span>经理模式的场外事务</span></div><div class="plus-tile-grid">'+otherHtml+'</div></section>'+
   '<section class="plus-category"><div class="plus-cat-head"><h2>球衣号码</h2><span>球队管理 · 号码</span></div><div class="plus-actiongrid"><button type="button" class="plus-tile action" data-act="number-rules"><b>号码设置</b><span>俱乐部永久空缺 · 停用 / 删除 / 新增</span></button><button type="button" class="plus-tile action" data-act="team-numbers"><b>全队号码</b><span>一次手动修改全队 1–99</span></button></div></section>'+
   '<p class="plus-foot">训练相关全部在 <button type="button" class="linkbtn" data-act="tab" data-tab="medical">经理模式 → 训练</button>：每周训练专项、强度、训练场 3D 训练赛。</p></div>';
}
function renderOverview(){
  var t=teamOf(state.teamId),l=leagueOf(state.leagueId);var total=state.fixtures.length;var pos=(state.week===0&&!state.seasonEnd)?'—':E.teamPosition(state,state.teamId);var row=state.table[state.teamId]||{gf:0,ga:0,pts:0,w:0,d:0,l:0};var fx=nextUserFixture();var oppId=fx?(fx[0]===state.teamId?fx[1]:fx[0]):null;var home=fx&&fx[0]===state.teamId;var win=E.transferWindow(state),nwin=E.numberWindow(state),rb=E.currentRulebook(state);var inj=injuredSquad();var offers=pendingOffers();
  var next='<div class="card nextmatch"><h2>'+(state.seasonEnd?'赛季结束':'下一场')+' <span class="sub">第 '+Math.min(total,state.week+1)+' / '+total+' 轮</span></h2>'+(fx?'<div><div class="matchmeta">'+esc(l.name)+'</div><div class="matchteams"><div class="side">'+(home?esc(t.name):esc(teamOf(oppId).name))+'<div class="tiny muted">'+(home?'主场':'客场')+'</div></div><div class="vs">VS</div><div class="side">'+(home?esc(teamOf(oppId).name):esc(t.name))+'<div class="tiny muted">实力 '+teamOf(oppId).rating+'</div></div></div></div>':'<div class="muted">赛季已全部结束。</div>')+'<div style="margin-top:11px">'+(state.seasonEnd?'<button class="btn primary block" data-act="season-review">查看赛季总结 →</button>':'<button class="btn primary block" data-act="advance">推进一周 · 模拟比赛…</button>')+'</div></div>';
  var news=(state.news||[]).filter(function(n){return n.type!=='ai-transfer'}).slice(-7).reverse().map(function(n){return '<li><span class="ntime">W'+(n.week||0)+'</span><div><div class="ntype">'+(n.type==='injury'?'医疗':n.type==='offer'?'报价':n.type==='transfer'?'转会':n.type==='scout'?'球探':n.type==='cup'?'杯赛':n.type==='loan'?'租借':n.type==='contract'?'合同':n.type==='youth'?'青训':n.type==='discipline'?'纪律':'俱乐部')+'</div><p>'+esc(n.text)+'</p></div></li>'}).join('')||'<li><p class="muted">还没有新闻。</p></li>';
  var injuredRows=inj.slice(0,6).map(function(x){return '<div class="injrow"><span>'+esc(pname(x[0]))+'</span><b>缺 '+x[1]+' 周</b></div>'}).join('')||'<div class="muted small">全员健康。</div>';
  var offerRows=offers.slice(0,3).map(function(o){return '<div class="injrow"><span>'+esc(teamOf(o.fromTeam).name)+' → '+esc(pname(o.playerId))+'</span><b>'+money(o.amount)+'</b></div>'}).join('')||'<div class="muted small">暂无报价。</div>';
  return '<div class="pagehead"><div><h1>'+esc(t.name)+'</h1><p>'+esc(l.name)+' · '+seasonLabel()+' 赛季 · 主教练模式。没有在线对战，没有充值。</p></div><div class="headright"><span class="chip '+(win.open?'ok':'')+'">'+esc(win.label)+(win.open?' · 剩'+win.daysLeft+'天':'')+'</span><span class="chip '+(nwin.open?'info':'')+'">号码窗 '+(nwin.open?nwin.label+'开放':'关闭')+'</span></div></div>'+
   '<div class="hero"><section class="card hero-main"><div class="eyebrow">'+seasonLabel()+' · '+esc(l.name)+'</div><div class="teamname">'+esc(t.name)+'</div><div class="subline">执教第 '+(state.seasonIndex+1)+' 个赛季 · 球队实力 '+t.rating+'</div><div class="herostats"><span>联赛排名<b>'+pos+'</b></span><span>积分<b>'+row.pts+'</b></span><span>战绩<b>'+row.w+'胜 '+row.d+'平 '+row.l+'负</b></span><span>进 / 失<b>'+row.gf+' / '+row.ga+'</b></span><span>伤病<b>'+(inj.length?sprintfNum(inj.length)+' 人':'0 人')+'</b></span></div></section>'+next+'</div>'+
   '<div class="spacer8"></div><div class="threecol"><div class="card"><h2>赛季进度</h2><div class="rowgap" style="justify-content:space-between"><span class="small muted">'+state.week+' / '+total+' 轮已结束</span><span class="small">'+Math.round(state.week/total*100)+'%</span></div><div class="progress" style="margin:6px 0 9px"><i style="width:'+Math.round(state.week/total*100)+'%"></i></div><p class="small muted">当前规则：<b class="lime">'+esc(rb.title)+'</b><br>'+esc(rb.note)+'</p><p class="small muted" style="margin-bottom:0">号码窗口：'+(nwin.open?'<b class="lime">开放中</b>，还剩 '+nwin.weeks+' 周。':'<b>已关闭</b>；下一次窗口到来后才能在阵容页改号码。')+'</p></div>'+
    '<div class="card"><h2>训练医疗</h2><div class="rowgap"><div class="kpi" style="flex:1"><div class="klabel">队医</div><div class="kval">'+state.medical+'<span class="muted" style="font-size:13px"> / 20</span></div><div class="ksub">伤病风险系数 '+medFactor().toFixed(2)+'×</div></div><div class="kpi" style="flex:1"><div class="klabel">体能教练</div><div class="kval">'+state.fitnessCoach+'<span class="muted" style="font-size:13px"> / 20</span></div><div class="ksub">训练强度 '+['轻量','标准','高强度'][state.trainingIntensity]+'</div></div></div><p class="small muted" style="margin:8px 0 0">去「训练医疗」可以升级设施、调整负荷并查看伤病名单。</p></div>'+
    '<div class="card"><h2>伤病室</h2>'+injuredRows+'<div class="divider"></div><h2>待处理报价</h2>'+offerRows+'</div></div>'+
   '<div class="spacer8"></div><div class="twocol"><div class="card"><h2>新闻中心 <span class="sub">俱乐部与合同的实时消息</span></h2><ul class="newslist">'+news+'</ul></div><div class="card"><h2>球队本季得分手</h2>'+(topUserScorer()?'<div class="statline"><b>'+esc(pname(topUserScorer().id))+'</b><span class="muted">'+topUserScorer().s.goals+' 球 · '+topUserScorer().s.assists+' 助攻</span></div>':'<p class="muted small">本赛季还没有进球或助攻。</p>')+'<div class="divider"></div><p class="small muted">比赛引擎会记录每位球员的出场、评分、进球、助攻、被换下分钟。赛季结束后，这些数据与伤病周数会进入能力值更新公式。</p><div class="rowgap" style="margin-top:9px"><button class="btn small" data-act="tab" data-tab="squad">查看阵容 →</button><button class="btn small" data-act="tab" data-tab="transfers">转会市场 →</button></div></div></div>';
}
function medFactor(){return Math.max(.62,Math.min(1.36,1+(12-state.medical)*.035))}
function sprintfNum(n){return n.toLocaleString('en-US')}

function advanceGame(){
  if(!state||state.seasonEnd)return;
  var res=E.advanceWeek(world,state,Math.random);
  E.tickScout(world,state,Math.random);
  if(E.transferWindow(state).open) E.generateOffers(world,state,Math.random);
  saveState(); refresh(true);
  var cupResults=res.cupUserResults||[];
  var afterAll=function(){if(state.seasonEnd)showSeasonReview()};
  var showCup=function(i){ if(i>=cupResults.length){afterAll();return;} var c=cupResults[i]; openMatchReport(c,function(){showCup(i+1)},'杯赛 · '+(c.cup?c.cup.name+' · '+c.cup.round:'比赛报告')); };
  if(res.userResult) openMatchReport(res.userResult,function(){showCup(0)});
  else if(cupResults.length) showCup(0);
  else afterAll();
}


function openModal(opts){
  modalCtx=opts; modalAfterClose=opts.afterClose||null;
  $('modalTitle').textContent=opts.title||'';
  var cancel=opts.cancelLabel===null?'':'<button type="button" class="btn" data-close-modal>'+esc(opts.cancelLabel||'取消')+'</button>';
  $('modalBody').innerHTML='<form id="modalForm">'+(opts.body||'')+'<div class="formaction">'+cancel+'<button type="submit" class="btn primary">'+esc(opts.submitLabel||'关闭')+'</button></div></form>';
  if(!$('modal').open) $('modal').showModal();
  var fa=$('modalBody').querySelector('[autofocus]'); if(fa)fa.focus();
}
function bindUI(){
  document.addEventListener('click',onClick);
  document.addEventListener('submit',onSubmit);
  document.addEventListener('input',onInput);
  document.addEventListener('change',onChange);
  $('modalClose').addEventListener('click',function(){$('modal').close()});
  $('modal').addEventListener('click',function(e){if(e.target===$('modal'))$('modal').close()});
  $('modal').addEventListener('close',function(){var f=modalAfterClose;modalAfterClose=null;modalCtx=null;if(f)f()});
}

function confirmBox(title,text,label,fn){
  openModal({title:title,body:'<p class="small">'+text+'</p>',submitLabel:label,onSubmit:function(){fn();return true}});
}
function startNewCareer(){
  var go=function(){
    state=E.startCareer(world,startTeamId,{seed:(E.hash(startTeamId+'|'+Date.now())>>>0)}); ensureState(); currentTab='overview'; saveState(); refresh(false); toast('已接手 '+teamOf(state.teamId).name+'。2013/14 赛季开始。');
  };
  if(state) confirmBox('覆盖当前生涯？','将清空 '+teamLabel(state.teamId)+' 的 '+seasonLabel()+' 生涯，并用所选俱乐部新建一个 2013/14 赛季。', '覆盖并开始',go); else go();
}
function pct(n){return Math.round(n)+'%'}

function openMatchReport(res,afterClose,title){
  window.__report3D=res; var us=state.teamId; var home=res.hId===us?res.hId:res.aId; var uGoals=res.hId===us?res.hg:res.ag; var og=res.hId===us?res.ag:res.hg; var opp=res.hId===us?res.aId:res.hId; var score=res.hId===us?res.hg+' : '+res.ag:res.ag+' : '+res.hg;
  var events=res.events.map(function(ev){var col=ev.type==='goal'?'var(--lime)':ev.type==='card'?'var(--gold)':ev.type==='handball'?'var(--blue)':'var(--muted)';return '<li style="border-bottom:1px solid #1d3b2e;padding:5px 0;font-size:12px"><b style="display:inline-block;width:36px;color:var(--dim)">'+ev.min+"'"+'</b> <span style="color:'+col+'">'+esc(ev.text)+'</span></li>'}).join('');
  var userPids=new Set((res.hId===state.teamId?res.lineup.home:res.lineup.away).map(function(x){return x.pid}));
  var rows=res.playerRows.filter(function(x){return userPids.has(x.pid)}).sort(function(a,b){return b.rating-a.rating}).slice(0,6).map(function(x){return '<li style="display:flex;justify-content:space-between;padding:5px 0;border-bottom:1px solid #1d3b2e;font-size:12px"><span>'+esc(x.name)+(x.goals?' <b class="lime">'+x.goals+'球</b>':'')+(x.assists?' · '+x.assists+'助':'')+'</span><b>'+(x.rating||0).toFixed(1)+'</b></li>'}).join('');
  var stats=res.stats; var x=res.xg; var earlySubs=res.events.filter(function(e){return e.type==='sub'&&e.min<60}).length;
  var body='<div style="display:flex;align-items:center;justify-content:center;gap:18px;text-align:center;padding:8px 0 12px"><div style="flex:1"><div class="tiny muted">主场</div><div style="font-size:20px;font-weight:800">'+esc(teamOf(res.hId).name)+'</div></div><div style="font-size:37px;line-height:1;font-weight:900;letter-spacing:-2px">'+res.hg+' <span class="dim">:</span> '+res.ag+'</div><div style="flex:1"><div class="tiny muted">客场</div><div style="font-size:20px;font-weight:800">'+esc(teamOf(res.aId).name)+'</div></div></div>'+
   '<div class="card" style="margin-bottom:9px;background:#0c2119"><div class="tiny muted" style="margin-bottom:5px">比赛数据 · '+esc(res.rulebook.title)+'</div><div style="display:grid;grid-template-columns:1fr 100px 1fr;gap:5px 10px;font-size:12px;text-align:center"><b>'+stats.home.poss+'%</b><span class="dim">控球</span><b>'+stats.away.poss+'%</b><b>'+Number(x.h).toFixed(2)+'</b><span class="dim">预期进球 xG</span><b>'+Number(x.a).toFixed(2)+'</b><b>'+stats.home.shots+'</b><span class="dim">射门</span><b>'+stats.away.shots+'</b><b>'+stats.home.press+'</b><span class="dim">全队逼抢动作</span><b>'+stats.away.press+'</b><b>'+stats.home.overlaps+'</b><span class="dim">套边跑位</span><b>'+stats.away.overlaps+'</b><b>'+stats.home.crossRuns+'</b><span class="dim">交叉无球跑动</span><b>'+stats.away.crossRuns+'</b></div><div class="tiny muted" style="margin-top:6px">全队 10 名非持球球员一起压迫、套边与交叉跑动；跑动计入体能消耗。本场 60 分钟前换人 '+earlySubs+' 次。</div></div>'+
   '<div class="twocol"><div><h3 style="margin:0 0 4px;font-size:13px">关键事件</h3><ol class="listplain">'+(events||'<li class="muted">没有重要事件</li>')+'</ol></div><div><h3 style="margin:0 0 4px;font-size:13px">本队评分</h3><ul class="listplain">'+rows+'</ul><div class="divider"></div><div class="tiny muted">规则提醒：'+esc(res.rulebook.note)+'</div></div></div>'+
   '<div class="rowgap" style="margin-top:9px"><button type="button" class="btn" data-act="match3d-replay">▶ 3D 回放</button><span class="tiny muted">用 3D 球场重看本场进球与关键事件；电脑端方向键/触屏可操控。</span></div>';
  openModal({title:title||('第 '+Math.max(1,state.week)+' 轮 · 比赛报告'),body:body,submitLabel:'继续',cancelLabel:null,onSubmit:function(){return true},afterClose:afterClose});
}

function threeDTeam(setup,name,id){
  return {id:id,name:name,players:setup.slots.map(function(r){return {pid:r.p.id,name:r.p.name,role:r.s.role,x:r.s.x,y:r.s.y,number:E.getJersey(state,r.p),pos:r.p.pos,ovr:r.ovr}})};
}
function openMatch3DReplay(){
  if(!window.Match3D){toast('3D 模块未载入',true);return}
  var res=window.__report3D; if(!res){toast('没有可回放的比赛',true);return}
  window.Match3D.open({kind:'replay',result:res,home:threeDTeam(res.homeSet,teamOf(res.hId).name,res.hId),away:threeDTeam(res.awaySet,teamOf(res.aId).name,res.aId),rule:res.rulebook?res.rulebook.title:''});
}
function openMatch3DTraining(){
  if(!window.Match3D){toast('3D 模块未载入',true);return}
  var lids=Object.keys(state.leagueMembers||{}).map(Number); var pool=[];
  for(var i=0;i<lids.length;i++) for(var j=0;j<(state.leagueMembers[lids[i]]||[]).length;j++){var id=state.leagueMembers[lids[i]][j];if(id!==state.teamId)pool.push(id)}
  var fx=nextUserFixture(); var opp=fx?(fx[0]===state.teamId?fx[1]:fx[0]):(pool[0]||state.teamId);
  var ae=E.teamSetup(world,state,opp,'4-3-3');
  window.Match3D.open({kind:'training',home:threeDTeam(E.teamSetup(world,state,state.teamId,state.formation),teamOf(state.teamId).name,state.teamId),away:threeDTeam(ae,teamOf(opp).name,opp)});
}
function openRenewDialog(pid){
  var p=world.players[pid], c=(state.contracts&&state.contracts[pid])||{years:2,wageM:E.playerWageFor(p,state)};
  var need=E.playerWageFor(p,state), head=E.wageHeadroomM(state);
  var body='<p class="small muted">'+esc(p.name)+' 当前合同剩 <b>'+c.years+'</b> 年，年薪 <b>'+money(c.wageM)+'</b>。本队工资空间 <b class="'+(head>=0?'lime':'red')+'">'+money(head)+'</b>，球员最低要求 <b>'+money(need)+'</b>。</p>'+
   '<div class="twocol"><div class="formfield"><label for="renewYears">新合同年限（1–5 年）</label><input id="renewYears" name="years" class="field" type="number" min="1" max="5" step="1" value="'+Math.min(5,Math.max(2,Number(c.years||2)+1))+'" autofocus></div>'+
   '<div class="formfield"><label for="renewWage">年薪（€M）</label><input id="renewWage" name="wage" class="field" type="number" min="0.1" step="0.1" value="'+Number(c.wageM||need).toFixed(1)+'"></div></div>'+
   '<p class="tiny muted">续约后年薪合计不得超过工资预算；合同到期未续约的球员会在新赛季以自由身离队。</p>';
  openModal({title:'合同续约 · '+p.name,body:body,submitLabel:'提交续约',onSubmit:function(f){var r=E.renewContract(world,state,pid,f.elements.years.value,f.elements.wage.value);toast(r.msg,!r.ok);if(!r.ok)return false;saveState();refresh(true);return true}});
}

function showSeasonReview(){
  if(!state.seasonEnd)return; var r=state.seasonEnd; var champ=teamOf(r.championId); var gains=r.changes.slice(0,9); var drops=r.changes.slice(-3).reverse();
  var tbl='<div class="tablewrap" tabindex="0" role="region" aria-label="赛季最终排名"><table><caption>'+r.seasonLabel+' · '+esc(champ.name)+' 冠军</caption><thead><tr><th>#</th><th>球队</th><th class="tnum">积分</th><th class="tnum">净胜</th></tr></thead><tbody>'+r.table.slice(0,8).map(function(x){return '<tr'+(x.teamId===state.teamId?' style="background:#193b2a"':'')+'><td>'+x.pos+'</td><td>'+esc(teamOf(x.teamId).name)+'</td><td class="tnum">'+x.pts+'</td><td class="tnum">'+(x.gd>0?'+':'')+x.gd+'</td></tr>'}).join('')+'</tbody></table></div>';
  var changeRow=function(x){var d=x.delta;return '<tr><td>'+esc(x.name)+'</td><td class="tnum">'+x.from+' → '+x.to+'</td><td class="tnum '+(d>=0?'lime':'red')+'">'+(d>0?'+':'')+d+'</td></tr>'};
  var body='<p class="small muted">'+r.seasonLabel+' 赛季结束 · 你的球队排第 <b class="lime">'+r.position+'</b> / '+r.teamCount+'。全部 '+r.count.toLocaleString('en-US')+' 名球员的未来能力值已重新计算。</p>'+tbl+
   '<div class="spacer8"></div><div class="twocol"><div class="card"><h3>本队能力值变化 · 上升</h3><table style="width:100%"><tbody>'+gains.map(changeRow).join('')+'</tbody></table></div><div class="card"><h3>本队 · 下降</h3><table style="width:100%"><tbody>'+drops.map(changeRow).join('')+'</tbody></table></div></div>'+
   '<div class="spacer8"></div><div class="card"><h3>全联盟变化前五</h3><div class="small muted">'+r.topGainers.slice(0,5).map(function(x){return esc(x.name)+' '+(x.delta>0?'+':'')+x.delta}).join(' · ')+'</div><div class="divider"></div><p class="tiny muted">算法：年龄/潜力曲线 + 本季平均评分 + 分钟与首发率 + 进球助攻 + 60分钟前被换下次数的负项 − 伤病周数。缺少本季样本的球员使用年龄和潜力阶梯与微小波动。青训/外部联赛没有比赛样本，不能假装已经分析他们本季每一分钟。</p></div>';
  openModal({title:r.seasonLabel+' 赛季总结',body:body,submitLabel:'进入 '+((r.seasonYear+1)+'/'+String((r.seasonYear+2)%100).padStart(2,'0'))+' 赛季',cancelLabel:'稍后再看',onSubmit:function(){var old=state.seasonStartYear;if(!E.startNextSeason(world,state,Math.random))return false; saveState(); currentTab='overview'; return true},afterClose:function(){refresh(false);toast(state.seasonStartYear!==r.seasonYear?'征战 '+seasonLabel()+' 赛季':'')}});
}


var squadPos='ALL';
function posGroup(pos){if(pos==='GK')return 'GK';if(pos==='RB'||pos==='CB'||pos==='LB')return 'DEF';if(pos==='ST'||pos==='LW'||pos==='RW')return 'FWD';return 'MID'}
function renderSquad(){
  var ids=(state.squads[state.teamId]||[]).slice(); var q=(squadQuery||'').trim().toLowerCase();
  ids=ids.filter(function(id){var p=world.players[id];if(!p)return false;if(q&&p.name.toLowerCase().indexOf(q)<0)return false;if(squadPos!=='ALL'&&posGroup(p.pos)!==squadPos)return false;return true});
  ids.sort(function(a,b){return E.effectiveOvr(world.players[b],state)-E.effectiveOvr(world.players[a],state)});
  var nw=E.numberWindow(state); var rules=(state.numberRules||{})[state.teamId]||{reserved:[],locks:{}}; var inj=injuredSquad();
  var rows=ids.map(function(id){var p=world.players[id],s=state.stats[id]||E.statsFor(state,id),o=E.effectiveOvr(p,state),a=E.effectiveAge(p,state),jn=E.getJersey(state,p),jh=jn>0?('<span class="pillnum">'+jn+'</span>'):'<span class="chip warn">待选号</span>';var wt=state.injuries[id]||0,sus=state.suspensions[id]||0;var fat=Math.round(state.fatigue[id]||0);var st=sus>0?'<span class="chip bad">停 '+sus+' 场</span>':wt>0?'<span class="chip bad">伤 '+wt+' 周</span>':'<span class="chip ok">可出场</span>';return '<tr><td class="tnum">'+jh+'</td><th scope="row"><button class="playerlink" data-act="player-detail" data-pid="'+id+'">'+esc(p.name)+'</button><div class="tiny muted">'+(p.nat?'国籍码 '+p.nat:'')+'</div></th><td><span class="pos '+p.pos+'">'+p.pos+'</span></td><td class="tnum">'+a+'</td><td class="tnum"><b>'+o+'</b></td><td class="tnum muted">'+p.potential+'</td><td><div class="bars"><span><i style="width:'+(100-fat)+'%"></i></span><span class="tiny">'+(100-fat)+'</span></div></td><td class="tnum">'+s.apps+'<span class="tiny muted">/'+s.starts+'首</span></td><td class="tnum">'+s.goals+' <span class="dim">·</span> '+s.assists+'</td><td>'+st+'</td><td><button class="btn small" data-act="player-detail" data-pid="'+id+'">详情</button></td></tr>'}).join('');
  if(!rows) rows='<tr><td colspan="11" class="muted" style="padding:20px;text-align:center">没有符合条件的球员。</td></tr>';
  var waiting=(state.squads[state.teamId]||[]).filter(function(id){return E.getJersey(state,world.players[id])===0}); var waitingNotice=waiting.length?'<div class="card" style="border-color:#f0b94f;margin-bottom:10px"><div class="rowgap"><div><b class="small">新援待选号（'+waiting.length+'）</b> <span class="tiny muted">'+waiting.map(function(id){return esc(pname(id))}).join('、')+' · 不自动顺序分号</span></div><span class="push">'+waiting.map(function(id){return '<button type="button" class="btn small" data-act="new-signing-number" data-pid="'+id+'">'+esc(pname(id))+' 选号</button>'}).join(' ')+'</span></div></div>':'';
  return '<div class="pagehead"><div><h1>阵容</h1><p>'+state.squads[state.teamId].length+' 名球员 · 平均年龄 '+Math.round(state.squads[state.teamId].reduce(function(s,id){return s+E.effectiveAge(world.players[id],state)},0)/Math.max(1,state.squads[state.teamId].length))+' 岁 · '+inj.length+' 人受伤 · '+((state.squads[state.teamId]||[]).filter(function(id){return (state.suspensions[id]||0)>0}).length)+' 人停赛。点击球员查看细项、体能、比赛数据和身价。</p></div><div class="headright">'+(nw.open?'<span class="chip ok">号码窗口开放 · '+nw.label+'还剩 '+nw.weeks+' 周</span>':'<span class="chip">号码窗口已关闭</span>')+'<button class="btn small" data-act="number-rules">号码设置</button><button class="btn small" data-act="team-numbers">全队号码</button></div></div>'+
   '<div class="card" style="margin-bottom:10px;padding:10px 13px"><div class="rowgap"><div><b class="small">号码设置</b> <span class="tiny muted">永久空缺：'+esc(activeRetiredLabel(state.teamId))+(state.teamId===47?' · 2号内置保护 Mattia De Sciglio':'')+'</span></div><span class="push tiny muted">'+(nw.open?'新援待选号：不自动分配；老将可先改号让号，新援也可抢号。':'号码窗口只在夏/冬窗开放。')+'</span></div></div>'+waitingNotice+
   '<div class="searchrow" style="margin-bottom:8px"><input id="squadSearch" class="field" type="search" placeholder="搜索本队球员…" aria-label="搜索本队球员" value="'+esc(squadQuery)+'"><select id="squadPos" class="field" aria-label="按位置筛选"><option value="ALL"'+(squadPos==='ALL'?' selected':'')+'>全部位置</option><option value="GK"'+(squadPos==='GK'?' selected':'')+'>门将</option><option value="DEF"'+(squadPos==='DEF'?' selected':'')+'>后卫</option><option value="MID"'+(squadPos==='MID'?' selected':'')+'>中场</option><option value="FWD"'+(squadPos==='FWD'?' selected':'')+'>前锋 / 边锋</option></select><span class="tiny muted">共 '+ids.length+' 人</span></div>'+
   '<div class="tablewrap" tabindex="0" role="region" aria-label="本队阵容"><table><caption>本队阵容 · OVR 为本项目综合模型；潜力来自 FIFA14 数据；体能 = 100 − 本周疲劳。</caption><thead><tr><th class="tnum">#</th><th>球员</th><th>位置</th><th class="tnum">年龄</th><th class="tnum">OVR</th><th class="tnum">潜力</th><th>体能槽</th><th class="tnum">出场</th><th class="tnum">进球·助攻</th><th>状态</th><th></th></tr></thead><tbody>'+rows+'</tbody></table></div>';
}

function attrsHTML(p){var arr=Object.keys(p.attrs), a=E.effectiveAttrs(p,state);return '<div class="attrgrid">'+arr.map(function(k){var v=Math.round(a[k]),d=v-p.attrs[k];return '<div class="attrline"><span>'+esc(E.ATTR_ZH[k]||k)+'</span><b>'+v+(d?' <i class="adelta '+(d>0?'lime':'red')+'">'+(d>0?'+':'')+d+'</i>':'')+'</b></div>'}).join('')+'</div>'}
function openPlayerDetail(pid){
  var p=world.players[pid]; if(!p)return; var own=currentTeamId(pid)===state.teamId; var s=E.statsFor(state,pid); var age=E.effectiveAge(p,state), ovr=E.effectiveOvr(p,state);
  var avg=s.ratingN?(s.ratingSum/s.ratingN).toFixed(2):'—'; var natText=p.nat?' · 国籍码 '+p.nat:''; var bd=E.valueBreakdown(world,state,p,state.teamId); var wf=E.willingnessFactor(world,state,p);
  var contract=state.contracts&&state.contracts[pid]; var ct=contract?('合同剩 '+contract.years+' 年 · 年薪 '+money(contract.wageM)+(contract.loan?' · 租借':'') ): '无合同信息'; var actions=own?'<div class="rowgap" style="margin-top:10px"><button type="button" class="btn" data-act="number-dialog" data-pid="'+pid+'">'+(E.getJersey(state,p)>0?'改号码':'选号')+'</button><button type="button" class="btn" data-act="ask-dialog" data-pid="'+pid+'">设置要价</button><button type="button" class="btn" data-act="toggle-list" data-pid="'+pid+'">'+(state.listed[pid]?'取消挂牌':'挂牌出售')+'</button><button type="button" class="btn" data-act="renew-dialog" data-pid="'+pid+'">续约</button><button type="button" class="btn" data-act="loan-out" data-pid="'+pid+'">外租一季</button></div>':'';
  var st='<div class="threecol" style="margin-top:9px"><div class="kpi"><div class="klabel">本季出场</div><div class="kval">'+s.apps+'</div><div class="ksub">首发 '+s.starts+' · '+s.minutes+' 分钟</div></div><div class="kpi"><div class="klabel">进球 / 助攻</div><div class="kval">'+s.goals+' / '+s.assists+'</div><div class="ksub">平均评分 '+avg+'</div></div><div class="kpi"><div class="klabel">60分钟前被换下</div><div class="kval">'+s.subOffBefore60+'</div><div class="ksub">伤病 '+s.injuryWeeks+' 周 · '+s.injuryCount+' 次</div></div></div>';
  var body='<div class="rowgap"><div><div class="tiny muted">'+esc(teamOf(currentTeamId(pid)).name)+' · '+esc(p.pos)+' · '+age+' 岁'+natText+'</div><div style="font-size:26px;font-weight:900;line-height:1.15">'+esc(p.name)+'</div><div class="rowgap" style="margin-top:5px"><span class="chip">'+(E.getJersey(state,p)>0?'#'+E.getJersey(state,p):'待选号')+'</span><span class="chip ok">OVR '+ovr+'</span><span class="chip">潜力 '+p.potential+'</span><span class="chip info">身价 '+money(bd.total)+'</span>'+(state.injuries[pid]?'<span class="chip bad">伤 '+state.injuries[pid]+' 周</span>':'')+(state.suspensions[pid]?'<span class="chip bad">停 '+state.suspensions[pid]+' 场</span>':'')+'<span class="chip">'+esc(ct)+'</span></div></div></div>'+
    actions+'<div class="spacer8"></div><div class="card"><h3>25 项细项 + 潜力（FIFA14 原字段）</h3>'+attrsHTML(p)+'</div>'+st+
    '<div class="card" style="margin-top:9px"><h3>身价拆解 · 对 '+esc(teamOf(state.teamId).name)+' 的估值</h3><div class="valuebox"><div class="vrow"><span>基础身价（能力/年龄/潜力）</span><b>'+money(bd.base)+'</b></div><div class="vrow"><span>赛季表现 × '+bd.perf.factor+'</span><b class="tiny muted">'+esc(bd.perf.note)+'</b></div><div class="vrow"><span>球队关系 × '+bd.relationship.factor+'</span><b class="tiny muted">'+esc(bd.relationship.why)+'</b></div><div class="vrow"><span>购买紧迫性 × '+bd.urgency.factor+'</span><b class="tiny muted">'+esc(bd.urgency.why)+'</b></div><div class="vrow"><span>球员意愿 × '+bd.willingness.factor+'</span><b class="tiny muted">'+esc(bd.willingness.why)+'</b></div><div class="vrow totalrow"><span>合计估值</span><b>'+money(bd.total)+'</b></div></div><p class="valuenote">球员要价：'+(state.askingPrices[pid]?money(state.askingPrices[pid]):'自动估值 '+money(bd.total))+'。买家报价时会读取你设的要价。'+(own?'':'')+'</p></div>';
  openModal({title:'球员详情',body:body,submitLabel:'关闭',cancelLabel:null});
}
function jerseyShown(n){return n>0?String(n):'待选号'}
function activeRetiredLabel(tid){var a=E.activeRetiredNumbers(state,tid);return a.length?a.join('、'):'无';}
function openNumberDialog(pid){
  var p=world.players[pid], old=E.getJersey(state,p), nw=E.numberWindow(state);
  var retired=activeRetiredLabel(state.teamId);
  var body='<p class="small muted">'+esc(p.name)+' 当前 '+ (old>0?'#'+old:'待选号')+'。号码窗口：<b class="'+(nw.open?'lime':'red')+'">'+(nw.open?nw.label+'开放中，还剩 '+nw.weeks+' 周':'已关闭')+'</b>。<br>本队永久空缺：'+esc(retired)+'。'+(state.teamId===47?' AC 米兰 #2 是 Mattia De Sciglio 的内置保护（无需开关）。':'')+'</p><div class="formfield"><label for="newNumber">新号码（1–99）</label><input id="newNumber" name="newNumber" class="field" type="number" min="1" max="99" inputmode="numeric" value="'+old+'" autofocus></div><p class="tiny muted">给已有球员改号：新号空闲就直接改；新号被队友占用则二人交换。想让老将给新人让号，可先在这里把老将改到空号，再给新人选原号码。永久空缺号码要先到「号码设置」取消勾选。</p>';
  openModal({title:'手动分配号码 · 限时窗口',body:body,submitLabel:'确认改号',onSubmit:function(f){var val=f.elements.newNumber.value;var r=E.changeNumber(world,state,state.teamId,pid,val);if(!r.ok){toast(r.msg,true);return false}saveState();refresh(true);toast(r.msg);return true}});
}
function retiredRulesRowHtml(r,i){
  var tm=teamOf(r.teamId).name; return '<div class="rowgap" style="justify-content:space-between;border-bottom:1px solid #1d3b2e;padding:6px 0"><label class="small" style="display:flex;align-items:center;gap:7px;flex:1"><input type="checkbox" data-act="retired-toggle" data-idx="'+i+'"'+(r.active?' checked':'')+' aria-label="'+esc(tm+' #'+r.number+' 生效')+'"><span><b>'+esc(tm)+' #'+r.number+'</b> '+(r.who?'<span class="tiny muted">'+esc(r.who)+'</span>':'')+(r.active?'':' <span class="chip">已停用</span>')+'</span></label><button type="button" class="btn small" data-act="retired-delete" data-idx="'+i+'">删除</button></div>';
}
function retiredSettingsHtml(){
  var rs=E.retiredNumberRules(state); var act=rs.filter(function(r){return r.active}); var ls=act.map(function(r){return teamOf(r.teamId).name+' #'+r.number}).join(' · ')||'无';
  return '<div class="card" style="border-color:#b59a43;margin-bottom:9px"><div class="rowgap"><div><h2>号码设置 · 俱乐部永久空缺</h2><p class="small muted">可按俱乐部设置永远空缺的号码；勾选生效，取消勾选或删除即解除封存，让该号码重新可用。默认内置：AC 米兰 3/6、塞维利亚 16（普埃尔塔）、布雷西亚 10（巴乔）、那不勒斯 10（马拉多纳）、阿贾克斯 14（克鲁伊夫）。</p><p class="tiny muted">当前生效：'+esc(ls)+'。AC 米兰 #2 的 Mattia De Sciglio 保护是无开关的内置 bugfix，不属于永久空缺规则。</p></div><button class="btn small push" data-act="number-rules">号码设置</button></div></div>';
}
function openNumberRules(){
  var rs=E.retiredNumberRules(state); var list=rs.map(retiredRulesRowHtml).join('')||'<p class="tiny muted">还没有永久空缺规则。</p>';
  var ts=world.data.teams.filter(function(t){return t.id&&t.id!==0&&t.leagueId!==78&&t.leagueId!==2028}).slice().sort(function(a,b){return a.name.localeCompare(b.name,'zh-CN')});
  var opts=ts.map(function(t){return '<option value="'+t.id+'"'+(t.id===state.teamId?' selected':'')+'>'+esc(t.name)+'</option>'}).join('');
  var body='<p class="small muted">勾选 = 这个俱乐部永久空缺此号，不能分配；取消勾选或「删除」= 解除封存，之后可重新使用这个号码（例如布雷西亚为巴乔封存的 10 号）。停用的规则还会保留，方便再次勾选。</p>'+
   '<div class="card" style="background:#0c2119">'+list+'</div>'+
   '<div class="formfield"><label for="nrTeam">新增永久空缺 · 俱乐部</label><select id="nrTeam" name="teamId" class="field">'+opts+'</select></div>'+
   '<div class="twocol"><div class="formfield"><label for="nrNumber">号码（1–99）</label><input id="nrNumber" name="number" class="field" type="number" min="1" max="99" placeholder="如 16"></div><div class="formfield"><label for="nrWho">纪念球员 / 备注（可选）</label><input id="nrWho" name="who" class="field" type="text" placeholder="如 Antonio Puerta"></div></div>'+
   '<div class="rowgap" style="margin-bottom:7px"><button type="button" class="btn primary" data-act="retired-add">添加永久空缺</button><button type="button" class="btn" data-act="team-numbers">全队号码…</button></div>'+
   '<div class="rowgap" style="margin-bottom:7px"><button type="button" class="btn small" data-act="native-jersey">原版换号（直接改存档）</button><button type="button" class="btn small" data-act="native-protect">原版号码保护</button></div>'+
   '<p class="tiny muted">新援不再自动顺序分号。新人可手动选空号、让老将先改号再用其旧号，或直接要老将的号码（下一步给老将选新空号）。AC 米兰 #2 的 Mattia De Sciglio 由内置 bugfix 自动保留，不是这里的开关。</p>';
  openModal({title:'号码设置 · 俱乐部永久空缺',body:body,submitLabel:'完成',cancelLabel:null,onSubmit:function(){return true}});
}
function openNewSigningNumberDialog(pid){
  var p=world.players[pid]; if(!p||currentTeamId(pid)!==state.teamId)return;
  var opts=E.numberChoices(world,state,state.teamId,pid).map(function(x){var why=x.retired?'永久空缺':x.ownerPid?('现由 '+world.players[x.ownerPid].name+' 使用'):'空号';return '<option value="'+x.number+'"'+(x.retired?' disabled':'')+'>#'+x.number+' · '+esc(why)+'</option>'}).join('');
  var body='<p class="small muted">新援 <b>'+esc(p.name)+'</b> 尚未选号。直接选空号即可；若选已被占用的号码，会先请老将在下一步选择换穿的新空号，再把原号码交给新援（如 C 罗要卡瓦尼的 7 号）。</p><p class="tiny muted">要老将主动让号：先在球员详情或「全队号码」里把老将改到空号，再来这里选他原来的号码。永久空缺的号码必须先到「号码设置」取消勾选。</p><div class="formfield"><label for="signingNumber">新援号码（1–99）</label><select id="signingNumber" name="signingNumber" class="field" autofocus><option value="">请选择号码…</option>'+opts+'</select></div>';
  openModal({title:'新援手动选号 · '+p.name,body:body,submitLabel:'确认选号',cancelLabel:'稍后再选',onSubmit:function(f){var no=Number(f.elements.signingNumber.value);if(!no){toast('请先选一个号码',true);return false}var r=E.assignIncomingNumber(world,state,state.teamId,pid,no);if(!r.ok&&r.needOwner){replaceModal(function(){openNewSigningOwnerNumber(pid,no,r.ownerPid)});return false}if(!r.ok){toast(r.msg,true);return false}saveState();refresh(true);toast(r.msg);return true}});
}
function openNewSigningOwnerNumber(pid,newNo,ownerPid){
  var p=world.players[pid], owner=world.players[ownerPid]; var opts=E.numberChoices(world,state,state.teamId,ownerPid).filter(function(x){return !x.retired&&!x.ownerPid&&x.number!==Number(newNo)}).map(function(x){return '<option value="'+x.number+'">#'+x.number+' · 空号</option>'}).join('');
  var body='<p class="small muted">新援 <b>'+esc(p.name)+'</b> 要 <b>#'+newNo+'</b>。这个号码现在是 <b>'+esc(owner.name)+'</b> 的。<br>请先手动给 '+esc(owner.name)+' 选一个新空号；他改过去后，#'+newNo+' 才交给新援。这就是老将让号 / 新援抢号的顺序。</p><div class="formfield"><label for="ownerNewNumber">'+esc(owner.name)+' 的新号码</label><select id="ownerNewNumber" name="ownerNewNumber" class="field" autofocus><option value="">请选择一个空号…</option>'+opts+'</select></div>';
  openModal({title:'老将改号 · '+owner.name,body:body,submitLabel:'让出 #'+newNo+' 并给新援',cancelLabel:'取消选号',onSubmit:function(f){var on=Number(f.elements.ownerNewNumber.value);if(!on){toast('请先给老将选一个新号',true);return false}var r=E.assignIncomingNumber(world,state,state.teamId,pid,newNo,on);if(!r.ok){toast(r.msg,true);return false}saveState();refresh(true);toast(r.msg);return true}});
}
function openTeamNumbers(){
  var nw=E.numberWindow(state), ids=(state.squads[state.teamId]||[]).slice(); ids.sort(function(a,b){return (E.getJersey(state,world.players[a])||999)-(E.getJersey(state,world.players[b])||999)||a-b});
  var rows=ids.map(function(id,i){var p=world.players[id],jn=E.getJersey(state,p);return '<tr><td><b>'+esc(p.name)+'</b> <span class="tiny muted">'+esc(p.pos)+'</span></td><td class="tnum"><input name="num'+i+'" class="field numfield" type="number" min="1" max="99" inputmode="numeric" value="'+(jn>0?jn:'')+'" placeholder="待选号" aria-label="'+esc(p.name)+' 的号码"></td></tr>'}).join('');
  var body='<p class="small muted">直接填写全队每个人的 1–99 号码；提交时一次生效，不允许重复。号码窗口：<b class="'+(nw.open?'lime':'red')+'">'+esc(nw.label)+(nw.open?'开放':'已关闭')+'</b>。永久空缺：'+esc(activeRetiredLabel(state.teamId))+'；如需启用，请先到「号码设置」取消勾选。</p><div class="tablewrap" tabindex="0" role="region" aria-label="全队号码编辑"><table><caption>全队号码 · '+ids.length+' 人 · 手动填写</caption><thead><tr><th>球员</th><th class="tnum">号码</th></tr></thead><tbody>'+rows+'</tbody></table></div><p class="tiny muted">全队号码可用于：老将先改到空号、把原本空缺的号码手动分配、纠正旧档号码。新援选号流程也可以单独完成。</p>';
  openModal({title:'全队号码 · 手动指定',body:body,submitLabel:'保存全队号码',cancelLabel:'取消',onSubmit:function(f){var nums={};for(var i=0;i<ids.length;i++)nums[ids[i]]=Number(f.elements['num'+i].value);var r=E.setSquadNumbers(world,state,state.teamId,nums);if(!r.ok){toast(r.msg,true);return false}saveState();refresh(true);toast(r.msg);return true}});
}
function renderTactics(){
  var setup=E.teamSetup(world,state,state.teamId,state.formation); var fdef=E.FORMATION_DEFS.find(function(f){return f.id===state.formation})||E.FORMATION_DEFS[0]; var fitAvg=Math.round(setup.fit*100); var fat=Math.round(setup.fatigue||0);
  var slots=setup.slots.map(function(r){var fitp=Math.round(r.fit*100);var low=fitp<85;return '<button class="slot" type="button" style="left:'+r.s.x+'%;top:'+r.s.y+'%" data-act="player-detail" data-pid="'+r.p.id+'" aria-label="'+esc(r.p.name)+'，'+r.s.role+'，适配'+fitp+'%"><span class="shirt">'+E.getJersey(state,r.p)+'</span><span class="slotrole">'+r.s.role+'</span><span class="slotname">'+esc(r.p.name.split(' ').slice(-1)[0])+'</span><span class="fit" style="'+(low?'color:#ffc46b':'')+'">'+r.ovr+' · '+fitp+'%</span></button>'}).join('');
  var forms=E.FORMATION_DEFS.map(function(f){return '<button class="formbtn" type="button" data-act="formation" data-formation="'+f.id+'" aria-pressed="'+(f.id===state.formation?'true':'false')+'"><b>'+esc(f.name)+'</b><span>'+esc(f.tag)+'</span></button>'}).join('');
  var sliders=[['press','全队逼抢强度',state.tactics.press,'越高越抢，10 名非持球球员的体能一起掉；也更容易赢回球权。'],['line','防线高度',state.tactics.line,'越高压上越靠前，身后空间与消耗增大。'],['width','进攻宽度',state.tactics.width,'进攻时把边路拉宽，套边/交叉跑位更有威胁。'],['tempo','比赛节奏',state.tactics.tempo,'更多向前与无球移动，带来更多机会和体能消耗。']].map(function(z){return '<label for="tac_'+z[0]+'"><div class="slidertop"><span>'+z[1]+'</span><output id="out_'+z[0]+'">'+z[2]+'</output></div><input id="tac_'+z[0]+'" data-tactic="'+z[0]+'" type="range" min="0" max="100" step="1" value="'+z[2]+'"><span class="teamtips">'+z[3]+'</span></label>'}).join('');
  var xi=setup.slots.map(function(r){return '<li><span class="pr">'+r.s.role+'</span><span class="pn">'+esc(r.p.name)+'</span><span class="po">'+r.ovr+'</span></li>'}).join('');
  var bench=setup.bench.slice(0,7).map(function(id){var p=world.players[id];return '<li><span class="pr">'+p.pos+'</span><span class="pn">'+esc(p.name)+'</span><span class="po">'+E.effectiveOvr(p,state)+'</span></li>'}).join('');
  return '<div class="pagehead"><div><h1>阵型与战术</h1><p>现代无球足球：边锋宽度、全队逼抢、套边、交叉跑位与体能槽都在同一个引擎里。当前阵型适配 '+fitAvg+'%，全队平均疲劳 '+fat+' / 100。</p></div><div class="headright"><span class="chip '+(setup.wingers?'ok':'warn')+'">边锋 '+setup.wingers+' 人</span><span class="chip">规则 · '+esc(E.currentRulebook(state).title)+'</span></div></div>'+
   '<div class="twocol"><div class="card pitchcard"><div class="rowgap" style="justify-content:space-between"><h2>球场 · '+esc(fdef.name)+'</h2><span class="tiny muted">点击球员看详情</span></div><div class="pitch"><div class="midline"></div><div class="circle"></div><div class="box top"></div><div class="box bottom"></div>'+slots+'</div><p class="teamtips" style="margin:7px 0 0">白色球衣号码是当前球衣号；金色是阵型角色。适配度低于 85% 的球员被放在非自然位置。边锋数字显示当前首发里有几名 LW / RW。</p></div>'+
   '<div class="stack"><div class="card"><h2>阵型选择</h2><div class="formationgrid">'+forms+'</div></div>'+
    '<div class="card"><h2>球队战术</h2><div class="presets"><button class="btn small" data-act="preset" data-preset="high">高位逼抢</button><button class="btn small" data-act="preset" data-preset="balanced">均衡</button><button class="btn small" data-act="preset" data-preset="low">低位防反</button><span class="tiny muted push">改动立即保存</span></div><div class="sliders">'+sliders+'</div></div></div></div>'+
   '<div class="spacer8"></div><div class="twocol"><div class="card"><h2>自动首发 · 角色适配</h2><ul class="playing11">'+xi+'</ul><p class="tiny muted" style="margin:8px 0 0">自动选人按位置适配、能力和疲劳；伤病球员自动排除。你可以在阵型/战术里改变球队对无球端的指令。</p></div><div class="card"><h2>替补席</h2><ul class="playing11">'+(bench||'<li class="muted">无可用替补</li>')+'</ul><p class="tiny muted" style="margin:8px 0 0">每场自动换人上限：'+E.currentRulebook(state).maxSubs+' 人（随规则年份变化）。</p></div></div>';
}



function aiTransferFeedHTML(){
  var all=(state.transfers||[]).filter(function(t){return t.fromTeam!==state.teamId&&t.toTeam!==state.teamId}); var season=all.filter(function(t){return t.season===state.seasonStartYear}); var latest=season.slice(-12).reverse();
  var rows=latest.map(function(t){var p=world.players[t.playerId];return '<li><span class="ntime">W'+(t.week||0)+'</span><div><div class="ntype">转会</div><p>'+esc(p?p.name:t.playerId)+' · '+esc(teamOf(t.fromTeam).name)+' → '+esc(teamOf(t.toTeam).name)+' · '+money(t.feeM)+'</p></div></li>'}).join('');
  if(!rows) rows='<li><p class="muted">本季转会窗还没有其他俱乐部之间的交易。点「推进一周」进入转会窗，市场就会活跃起来。</p></li>';
  return '<details class="card" style="margin-bottom:9px"><summary><b>其他俱乐部转会动态</b> <span class="chip info">本季 '+season.length+' 笔</span></summary><ul class="newslist">'+rows+'</ul><p class="tiny muted">只显示本季最近 12 笔。其他俱乐部的买、卖会直接改变对方阵容与转会预算；不会进入你的球队预算。</p></details>';
}
function renderTransfers(){
  var win=E.transferWindow(state); var pending=pendingOffers().length;
  var tabs='<div class="subtabs" role="tablist" aria-label="转会子页"><button type="button" role="tab" class="subtab" id="ttabBuy" aria-selected="'+(transferTab==='buy'?'true':'false')+'" data-act="transfer-tab" data-ttab="buy">引援市场</button><button type="button" role="tab" class="subtab" id="ttabSell" aria-selected="'+(transferTab==='sell'?'true':'false')+'" data-act="transfer-tab" data-ttab="sell">出售 · 报价'+(pending?' ('+pending+')':'')+'</button></div>';
  var panel='<div role="tabpanel" aria-labelledby="'+(transferTab==='buy'?'ttabBuy':'ttabSell')+'">'+(transferTab==='buy'?renderBuy():renderSell())+'</div>';
  return aiTransferFeedHTML()+ '<div class="pagehead"><div><h1>转会</h1><p>身价 = 基础身价 × 赛季表现 × 买方关系 × 买方紧迫性 × 球员离队意愿。所有数字都来自当前赛季数据，不是固定常数。</p></div><div class="headright"><span class="chip '+(win.open?'ok':'')+'">'+esc(win.label)+(win.open?' · 还剩 '+win.daysLeft+' 天':'')+'</span><span class="chip info">预算 '+money(state.budgetM)+'</span><button class="btn small" type="button" data-act="rival-rules">死敌规则 '+Object.keys(state.rivalRules||{}).length+'</button></div></div>'+tabs+panel;
}
function transferCandidates(){
  var q=(transferQuery||'').trim().toLowerCase(); var arr=D.players.filter(function(p){var tid=currentTeamId(p.id);if(!tid||tid===state.teamId)return false;var tt=world.teams[tid];if(!tt||tt.leagueId===78||tt.leagueId===2028)return false;if(q&&p.name.toLowerCase().indexOf(q)<0)return false;if(transferPos!=='ALL'&&posGroup(p.pos)!==transferPos)return false;return true});
  if(transferSort==='potential')arr.sort(function(a,b){return b.potential-a.potential||b.ovr-a.ovr}); else if(transferSort==='value')arr.sort(function(a,b){return E.playerValueBaseM(b,state)-E.playerValueBaseM(a,state)}); else if(transferSort==='age')arr.sort(function(a,b){return E.effectiveAge(a,state)-E.effectiveAge(b,state)}); else arr.sort(function(a,b){return b.ovr-a.ovr||b.potential-a.potential});
  return arr;
}
function renderBuy(){
  var win=E.transferWindow(state); var arr=transferCandidates(); var total=arr.length; var vis=arr.slice(0,70);
  var rows=vis.map(function(p){var bd=E.valueBreakdown(world,state,p,state.teamId);var age=E.effectiveAge(p,state);var t=teamOf(currentTeamId(p.id));return '<tr><th scope="row"><button class="playerlink" data-act="transfer-detail" data-pid="'+p.id+'">'+esc(p.name)+'</button></th><td>'+esc(t.name)+'</td><td><span class="pos '+p.pos+'">'+p.pos+'</span></td><td class="tnum">'+age+'</td><td class="tnum"><b>'+E.effectiveOvr(p,state)+'</b></td><td class="tnum muted">'+p.potential+'</td><td class="tnum">'+money(bd.total)+'</td><td><button class="btn small" data-act="transfer-detail" data-pid="'+p.id+'">报价</button></td></tr>'}).join('');
  if(!rows)rows='<tr><td colspan="8" class="muted" style="padding:20px;text-align:center">没有符合搜索条件的球员。</td></tr>';
  return '<div class="card" style="margin-bottom:9px;padding:10px 13px"><div class="rowgap"><span class="small">转会窗：<b class="'+(win.open?'lime':'red')+'">'+esc(win.label)+(win.open?'（还剩 '+win.daysLeft+' 天）':'')+'</b></span><span class="tiny muted push">共 '+total.toLocaleString('en-US')+' 名可搜索球员 · 显示前 '+Math.min(70,total)+' 名</span></div></div>'+
   '<div class="searchrow" style="margin-bottom:8px"><input id="transferSearch" class="field" type="search" placeholder="搜索球员姓名…" aria-label="搜索转会球员" value="'+esc(transferQuery)+'"><select id="transferPos" class="field" aria-label="按位置筛选"><option value="ALL"'+(transferPos==='ALL'?' selected':'')+'>全部位置</option><option value="GK"'+(transferPos==='GK'?' selected':'')+'>门将</option><option value="DEF"'+(transferPos==='DEF'?' selected':'')+'>后卫</option><option value="MID"'+(transferPos==='MID'?' selected':'')+'>中场</option><option value="FWD"'+(transferPos==='FWD'?' selected':'')+'>前锋 / 边锋</option></select><select id="transferSort" class="field" aria-label="排序方式"><option value="ovr"'+(transferSort==='ovr'?' selected':'')+'>按 OVR 排序</option><option value="potential"'+(transferSort==='potential'?' selected':'')+'>按潜力排序</option><option value="value"'+(transferSort==='value'?' selected':'')+'>按基础身价排序</option><option value="age"'+(transferSort==='age'?' selected':'')+'>按年轻排序</option></select></div>'+
   '<div class="tablewrap" tabindex="0" role="region" aria-label="转会市场球员列表"><table><caption>身价为当前买方视角的动态估值。点击姓名或「报价」会看到五项拆解。</caption><thead><tr><th>球员</th><th>俱乐部</th><th>位置</th><th class="tnum">年龄</th><th class="tnum">OVR</th><th class="tnum">潜力</th><th class="tnum">动态身价</th><th></th></tr></thead><tbody>'+rows+'</tbody></table></div>';
}
function offerHTML(o){
  var p=world.players[o.playerId]; var ask=state.askingPrices[o.playerId]||o.breakdown.total;
  return '<article class="offer"><div class="rowgap" style="justify-content:space-between;align-items:flex-start"><div><h3>'+esc(teamOf(o.fromTeam).name)+' 求购 '+esc(p.name)+'</h3><div class="buyer">'+esc(p.pos)+' · '+(E.effectiveAge(p,state))+' 岁 · OVR '+E.effectiveOvr(p,state)+' · 第 '+(o.week+1)+' 周报价</div></div><div class="amt">'+money(o.amount)+'</div></div>'+
   '<div class="small muted" style="margin-top:5px">买家的动态估值 '+money(o.breakdown.total)+'（表现 ×'+o.breakdown.perf.factor+' · 关系 ×'+o.breakdown.relationship.factor+' · 紧迫 ×'+o.breakdown.urgency.factor+' · 意愿 ×'+o.breakdown.willingness.factor+'）。你可以拒绝，也可以直接提你的卖出要价。</div>'+
   '<form class="offerForm" data-offer-id="'+esc(o.id)+'"><label class="tiny muted" for="ask_'+esc(o.id)+'">你的要价（€M）</label><input id="ask_'+esc(o.id)+'" name="ask" type="number" min="0.1" step="0.1" value="'+Number(ask).toFixed(1)+'" autocomplete="off"><button class="btn primary small" type="submit">提出要价</button><button class="btn small" type="button" data-act="reject-offer" data-offer-id="'+esc(o.id)+'">拒绝</button></form></article>';
}
function renderSell(){
  var pend=pendingOffers(); var offers=pend.map(offerHTML).join('')||'<div class="card" style="margin-bottom:9px"><p class="muted small" style="margin:0">目前没有待处理报价。把球员设置为「挂牌出售」并在转会窗推进周次，买家更可能主动来报价。</p></div>';
  var ids=(state.squads[state.teamId]||[]).slice().sort(function(a,b){return E.askingPriceFor(world,state,world.players[b])-E.askingPriceFor(world,state,world.players[a])});
  var rows=ids.map(function(id){var p=world.players[id];var cur=state.askingPrices[id];var auto=E.valueBreakdown(world,state,p,state.teamId).total;return '<tr><th scope="row"><button class="playerlink" data-act="player-detail" data-pid="'+id+'">'+esc(p.name)+'</button>'+(state.listed[id]?' <span class="chip warn">挂牌</span>':'')+'</th><td><span class="pos '+p.pos+'">'+p.pos+'</span></td><td class="tnum">'+E.effectiveOvr(p,state)+'</td><td class="tnum">'+money(auto)+'</td><td class="tnum">'+(cur?money(cur):'<span class="muted">自动</span>')+'</td><td><button class="btn small" data-act="ask-dialog" data-pid="'+id+'">改要价</button> <button class="btn small" data-act="toggle-list" data-pid="'+id+'">'+(state.listed[id]?'取消挂牌':'挂牌')+'</button></td></tr>'}).join('');
  var done=(state.offers||[]).filter(function(o){return o.status!=='pending'}).slice(-3).reverse().map(function(o){return '<li>'+esc(teamOf(o.fromTeam).name)+' → '+esc(pname(o.playerId))+' · '+money(o.amount)+' · '+(o.status==='accepted'?'已成交':'已拒绝/已撤回')+'</li>'}).join('');
  return '<div class="rowgap" style="margin-bottom:9px"><h2 style="margin:0;font-size:16px">待处理报价 <span class="muted small">'+pend.length+'</span></h2><span class="tiny muted push">「同意/拒绝/等涨价」→ 你主动设要价，买家按上限回应</span></div>'+offers+
   '<div class="rowgap" style="margin:10px 0 6px"><h2 style="margin:0;font-size:16px">我的球员 · 自定义要价</h2><span class="tiny muted push">转会窗关闭时仍可设价，但不能成交</span></div>'+
   '<div class="tablewrap" tabindex="0" role="region" aria-label="我的球员要价"><table><caption>主动设置要价和挂牌；买家报价出现后可在上方输入你的要价。</caption><thead><tr><th>球员</th><th>位置</th><th class="tnum">OVR</th><th class="tnum">自动估值</th><th class="tnum">你的要价</th><th></th></tr></thead><tbody>'+rows+'</tbody></table></div>'+
   (done?'<div class="card" style="margin-top:9px"><h3>最近已处理</h3><ul class="listplain">'+done+'</ul></div>':'');
}
function openTransferDetail(pid){
  var p=world.players[pid]; var seller=currentTeamId(pid); if(seller===state.teamId){openPlayerDetail(pid);return} var bd=E.valueBreakdown(world,state,p,state.teamId);
  var loanFee=Math.round(Math.max(.2,E.playerValueBaseM(p,state)*.09)*10)/10, loanWage=Math.round(E.playerWageFor(p,state)*.5*10)/10, head=E.wageHeadroomM(state);
  var body='<div class="rowgap"><div><div class="tiny muted">'+esc(teamOf(seller).name)+' · '+esc(p.pos)+' · '+E.effectiveAge(p,state)+' 岁</div><div style="font-size:27px;font-weight:900;line-height:1.1">'+esc(p.name)+'</div><div class="rowgap" style="margin-top:5px"><span class="chip ok">OVR '+E.effectiveOvr(p,state)+'</span><span class="chip">潜力 '+p.potential+'</span><span class="chip">正式要价 '+money(bd.total)+'</span></div></div></div>'+
   '<div class="valuebox" style="margin-top:11px"><div class="vrow"><span>基础身价（能力/年龄/潜力）</span><b>'+money(bd.base)+'</b></div><div class="vrow"><span>赛季表现 × '+bd.perf.factor+'</span><b class="tiny muted">'+esc(bd.perf.note)+'</b></div><div class="vrow"><span>购买球队关系 × '+bd.relationship.factor+'</span><b class="tiny muted">'+esc(bd.relationship.why)+'</b></div><div class="vrow"><span>购买紧迫性 × '+bd.urgency.factor+'</span><b class="tiny muted">'+esc(bd.urgency.why)+'</b></div><div class="vrow"><span>球员本人意愿 × '+bd.willingness.factor+'</span><b class="tiny muted">'+esc(bd.willingness.why)+'</b></div><div class="vrow totalrow"><span>卖方心理总价</span><b>'+money(bd.total)+'</b></div></div>'+
   '<div class="formfield"><label for="bidAmount">你的报价（€M），预算 '+money(state.budgetM)+'</label><input id="bidAmount" name="bid" class="field" type="number" min="0.1" step="0.1" value="'+bd.total.toFixed(1)+'"></div><p class="tiny muted">报价低于心理价约 1% 会被还价，可以再改数字提交；成交会立即扣除预算并把球员加入本队。签约后年薪约 '+money(E.playerWageFor(p,state))+'，工资空间 '+money(head)+'。</p>'+
   '<div class="card" style="background:#0c2119;margin-top:10px"><div class="rowgap"><div><b class="small">或者先租借一季</b><div class="tiny muted">租借费 '+money(loanFee)+'，分摊年薪 '+money(loanWage)+'，赛季末自动返回 '+esc(teamOf(seller).name)+'。</div></div><button type="button" class="btn push" data-act="loan-in" data-pid="'+pid+'">租借一季</button></div></div>';
  openModal({title:'转会目标 · '+p.name,body:body,submitLabel:'提交报价',onSubmit:function(f){var bid=Number(f.elements.bid.value);var r=E.attemptBuy(world,state,pid,bid,Math.random);toast(r.msg,!r.ok);if(!r.ok)return false;saveState();refresh(true);return true},afterClose:function(){if(currentTeamId(pid)===state.teamId&&E.getJersey(state,world.players[pid])===0)openNewSigningNumberDialog(pid)}});
}


var scoutLeagueId=31;
function renderScouts(){
  if(!state.scout)state.scout={rating:12,assignments:[]}; var sc=state.scout; var active=(sc.assignments||[]).filter(function(a){return !a.done}); var done=(sc.assignments||[]).filter(function(a){return a.done}).slice(-3).reverse();
  var activeHtml=active.map(function(a){return '<div class="scoutcard"><h3>'+esc(leagueOf(a.leagueId).name)+'</h3><div class="chip info">考察中 · 还剩 '+a.weeksLeft+' 周</div><div class="rpt">'+esc(leagueOf(a.leagueId).teamIds.length)+' 支球队 · 目标 15–25 岁年轻球员</div></div>'}).join('')||'<div class="muted small">当前没有外出考察。派出球探后，3 周后会带着该联赛的青年才俊报告回来。</div>';
  var reportHtml=done.map(function(a){var rows=(a.report||[]).map(function(pid){var p=world.players[pid];return '<li style="display:flex;align-items:center;gap:7px"><span class="pos '+p.pos+'">'+p.pos+'</span><button class="playerlink" data-act="transfer-detail" data-pid="'+pid+'">'+esc(p.name)+'</button><span class="muted">'+esc(teamOf(currentTeamId(pid)).name)+' · '+E.effectiveAge(p,state)+'岁</span><span class="push tnum"><b class="lime">'+E.effectiveOvr(p,state)+'</b> / '+p.potential+'</span></li>'}).join('');return '<div class="scoutcard" style="margin-top:8px"><h3>'+esc(leagueOf(a.leagueId).name)+' · 球探报告</h3><ul class="listplain">'+(rows||'<li class="muted">没有符合年龄条件的报告。</li>')+'</ul><p class="tiny muted">年轻球员按潜力差与球探判断筛选；点击姓名查看完整身价与报价。</p></div>'}).join('')||'<div class="card"><p class="muted small" style="margin:0">还没有球探报告。先从左侧选择联赛并派出球探。</p></div>';
  return '<div class="pagehead"><div><h1>球探</h1><p>保留 FIFA14 的球探网络：派往一个联赛，等待 3 周带回针对 15–25 岁球员的离线数据库报告，再进入同一套身价/报价流程。</p></div><div class="headright"><span class="chip info">球探评级 '+sc.rating+' / 20</span><span class="chip">寻找年轻球员</span></div></div>'+
   '<div class="twocol"><div class="card"><h2>派出新考察</h2><div class="formfield"><label for="scoutLeague">目标联赛</label><select id="scoutLeague" class="field">'+leagueOptions(scoutLeagueId)+'</select></div><p class="small muted">任务固定 3 周；一次只能在同一个联赛有一支活跃任务。每个任务费用 €1.5M。</p><button class="btn primary" data-act="send-scout">派出球探（€1.5M）</button><div class="divider"></div><h3>进行中的考察</h3>'+activeHtml+'</div>'+
    '<div class="card"><h2>最近报告</h2>'+reportHtml+'</div></div>'+
   '<p class="tiny muted" style="margin-top:9px">这里没有联网搜索：全部依据本机 FIFA14 数据库的位置、年龄、能力和潜力。球探评级是 UI 的信任层，不修改数据。</p>';
}
function upgradeCostMedical(){return Math.round((state.medical*0.5+1)*10)/10}
function upgradeCostFitness(){return Math.round((state.fitnessCoach*0.45+1)*10)/10}
function renderMedical(){
  var inj=injuredSquad(); var avgFat=Math.round((state.squads[state.teamId]||[]).reduce(function(s,id){return s+(state.fatigue[id]||0)},0)/Math.max(1,state.squads[state.teamId].length));
  var mc=upgradeCostMedical(),fc=upgradeCostFitness();
  var levels=[['轻量','强度 0.82 × 教练','成长更慢，伤病风险 ×0.72。'],['标准','强度 1.00 × 教练','默认训练负荷。'],['高强度','强度 1.16 × 教练','成长更快，伤病风险 ×1.50。']];
  var levelBtns=levels.map(function(z,i){return '<button class="formbtn" type="button" data-act="training-level" data-level="'+i+'" aria-pressed="'+(state.trainingIntensity===i?'true':'false')+'"><b>'+z[0]+'</b><span>'+z[1]+'</span></button>'}).join('');
  var injRows=inj.map(function(x){return '<div class="injrow"><span>'+esc(pname(x[0]))+'</span><b>'+x[1]+' 周</b></div>'}).join('')||'<div class="muted small">全员健康。</div>';
  var hist=(state.squads[state.teamId]||[]).map(function(id){var s=state.stats[id];return s&&s.injuryCount?{id:id,n:s.injuryCount,w:s.injuryWeeks}:null}).filter(Boolean).sort(function(a,b){return b.w-a.w}).slice(0,8);
  var histHtml=hist.map(function(x){return '<div class="injrow"><span>'+esc(pname(x.id))+'</span><span>'+x.n+' 次 · '+x.w+' 周</span></div>'}).join('')||'<div class="muted small">还没有本季伤病记录。</div>';
  var TD=E.TRAINING_DRILLS,tq=E.trainingQualityFactor(state),tw=state.trainingWeeks||{};
  var drillBtns=Object.keys(TD).map(function(id){var d=TD[id],w=Number(tw[id])||0;return '<button class="formbtn" type="button" data-act="training-drill" data-drill="'+id+'" aria-pressed="'+(state.trainingDrill===id?'true':'false')+'"><b>'+esc(d.label)+(w?' · '+w+'周':'')+'</b><span>'+esc(d.desc)+'</span></button>'}).join('');
  var usedWeeks=Object.keys(tw).reduce(function(s,k){return s+(Number(tw[k])||0)},0);
  var drillHtml='<div class="card" style="margin-top:9px"><div class="rowgap"><h2 style="margin:0">每周训练专项</h2><span class="chip info push">本季已累计 '+usedWeeks+' 周</span><span class="chip">训练质量 ×'+tq.toFixed(2)+'</span></div><p class="small muted">每周推进时，按当前专项累计 1 周。赛季末除了年龄曲线和表现，还会给该专项对应的属性小额成长；训练质量由训练强度 × 体能教练系数构成，并乘以年龄系数与伤病出勤影响。年龄曲线已经从 ≤18 的 +2.85 到 ≥37 的 −3.8 OVR/季。</p><div class="formationgrid">'+drillBtns+'</div><p class="tiny muted">专项成长是定向属性加成，不覆盖年龄/表现/伤病造成的总体 OVR 变化；本周更换后从下一次推进开始累计。</p></div>';
  return '<div class="pagehead"><div><h1>经理模式 · 训练</h1><p>一支球队的队医配置、体能教练和训练负荷会直接影响伤病频率。FIFA14 原版伤病偏少；这里每周按年龄、疲劳、体能、训练强度、队医/体能教练和运气滚动风险。</p></div><div class="headright"><span class="chip '+(inj.length?'bad':'ok')+'">当前伤病 '+inj.length+' 人</span><span class="chip info">全队平均疲劳 '+avgFat+' / 100</span></div></div>'+
   '<div class="threecol"><div class="card"><div class="rowgap"><div class="kpi" style="flex:1"><div class="klabel">队医</div><div class="kval">'+state.medical+'<span class="muted" style="font-size:13px"> / 20</span></div><div class="ksub">风险系数 '+medFactor().toFixed(2)+'×</div></div></div><p class="small muted" style="margin:8px 0">队医每升 1 级，伤病风险下降约 3.5%；低配队医会放大风险。</p><button class="btn block" data-act="upgrade-medical"'+(state.medical>=20||state.budgetM<mc?' disabled':'')+'>升级队医 · '+money(mc)+'</button></div>'+
    '<div class="card"><div class="kpi"><div class="klabel">体能教练</div><div class="kval">'+state.fitnessCoach+'<span class="muted" style="font-size:13px"> / 20</span></div><div class="ksub">风险系数 '+Math.max(.8,Math.min(1.24,1+(12-state.fitnessCoach)*.02)).toFixed(2)+'×</div></div><p class="small muted" style="margin:8px 0">体能教练影响训练恢复和疲劳控制；低配教练带来的风险会与训练强度相乘。</p><button class="btn block" data-act="upgrade-fitness"'+(state.fitnessCoach>=20||state.budgetM<fc?' disabled':'')+'>升级体能教练 · '+money(fc)+'</button></div>'+
    '<div class="card"><h2>本周训练强度</h2><div class="formationgrid">'+levelBtns+'</div><p class="small muted" style="margin:8px 0 0">高强度：风险 ×1.50，轻量 ×0.72。你的选择每周与队医、体能教练、球员年龄、体能与疲劳相乘。</p></div></div>'+
   '<div class="spacer8"></div><div class="twocol"><div class="card"><h2>当前伤病名单</h2>'+injRows+'</div><div class="card"><h2>赛季累计 · 伤病榜</h2>'+histHtml+'</div></div>'+
   '<div class="card" style="margin-top:9px"><div class="rowgap"><div><h2>3D 训练赛 <span class="sub">经理模式 → 训练 → 训练场</span></h2><p class="small muted" style="margin:0">可操控的 3D 训练场；用方向键/方向盘带球，上滑射门，左右或下滑传球。训练赛不计入生涯。</p></div><button type="button" class="btn primary push" data-act="match3d-play">进入 3D 训练赛</button></div></div>'+'<div class="card" style="margin-top:9px"><h3>伤病模型（每周每名球员）</h3><p class="small muted">基础风险 0.42% × 年龄系数（34+ 为 1.9×，32+ 为 1.6×，≤20 为 0.82×） × 训练强度（0.72 / 1 / 1.5） × 队医系数 × 体能教练系数 × 疲劳系数（1 + 疲劳×0.008） × 体能属性系数。命中后按概率得到 1–2 周、3–5 周、6–10 周或 11–24 周缺阵。</p><p class="tiny muted">基准上，一支 20 队联赛一个赛季大约会出现 6–10 次/队的伤病；不好的队医/高强度/高疲劳会进一步推高。数值不是医学预测，只是可解释的游戏模型。</p></div>'+drillHtml;
}
function cupBlock(cup){
  if(!cup)return '';
  var latest=cup.rounds[cup.rounds.length-1]; var week=cup.weeks[cup.rounds.length-1];
  var ties=latest.ties.map(function(t){
    var played=t.hg>=0&&t.ag>=0; var mine=t.h===state.teamId||t.a===state.teamId;
    var pen=t.penH!=null?' <span class="tiny muted">点球 '+t.penH+'-'+t.penA+'</span>':'';
    return '<div class="bracketline'+(mine?' me':'')+'"><span class="bh">'+esc(teamOf(t.h).name)+'</span><b class="tnum">'+(played?t.hg:'—')+' – '+(played?t.ag:'—')+'</b><span class="ba">'+esc(teamOf(t.a).name)+'</span>'+pen+'</div>';
  }).join('');
  var path=cup.rounds.map(function(r,i){var t=r.ties.find(function(x){return x.h===state.teamId||x.a===state.teamId}); if(!t)return ''; var played=t.hg>=0&&t.ag>=0; var usHome=t.h===state.teamId; return '<li><span class="muted">'+r.name+'</span> · '+(played?((usHome?t.hg:t.ag)+'–'+(usHome?t.ag:t.hg)+' '+esc(teamOf(usHome?t.a:t.h).name)):'待赛')+'</li>'}).join('');
  var status=cup.done?'冠军：<b class="lime">'+esc(teamOf(cup.champion).name)+'</b>':(cup.userOut?'<span class="red">我队已出局</span>':'<span class="lime">我队仍在竞争中</span>');
  return '<div class="card compcard"><div class="rowgap"><div><h2 style="margin:0">'+esc(cup.name)+' <span class="sub">32 队 · 单场淘汰</span></h2><p class="tiny muted" style="margin:4px 0 0">32 支球队；单场淘汰、平局点球。赛程在联赛第 '+cup.weeks.join('、')+' 轮后插入。</p></div><span class="chip push '+(cup.done?'ok':'info')+'">'+status+'</span></div>'+
   '<div class="spacer8"></div><div class="twocol"><div><h3>'+latest.name+' <span class="tiny muted">第 '+week+' 轮赛后</span></h3><div class="bracketgrid">'+ties+'</div></div><div><h3>我的晋级路</h3>'+(path?'<ul class="listplain small">'+path+'</ul>':'<p class="muted small">我队本项赛事没有留下晋级记录。</p>')+'</div></div></div>';
}
function renderCompetitions(){
  var lids=Object.keys(state.leagueMembers||{}).map(Number).sort(function(a,b){return leagueOf(a).name.localeCompare(leagueOf(b).name,'zh-CN')});
  var leaders=lids.map(function(lid){var ids=E.sortedLeagueTeamIds(state,lid); var top=ids[0]; var row=(E.leagueTableFor(state,lid)||{})[top]; var done=E.leagueWeekPlayed(state,lid); var nm=row&&row.p?teamOf(top).name:'—'; var pts=row&&row.p?row.pts:0; return '<button type="button" class="leadline'+(top===state.teamId?' me':'')+'" data-act="table-league" data-league="'+lid+'"><span class="leadlg">'+esc(leagueOf(lid).name)+'</span><b>'+esc(nm)+'</b><span class="tnum">'+pts+' 分</span><span class="tiny muted">'+done+' 轮</span></button>'}).join('');
  return '<div class="pagehead"><div><h1>赛事</h1><p>'+lids.length+' 个联赛并行进行；国内杯与欧洲冠军杯穿插在联赛周中。点「积分榜」可切换任意联赛查看完整排名。</p></div><div class="headright"><span class="chip info">国内杯 + 欧洲冠军杯</span><span class="chip">升降级：英格兰四级、意/西/德/法两级</span></div></div>'+
   cupBlock(state.cups&&state.cups.domestic)+'<div class="spacer8"></div>'+cupBlock(state.cups&&state.cups.europe)+
   '<div class="spacer8"></div><div class="card"><h2>世界联赛领跑者 <span class="sub">全部 '+lids.length+' 个联赛每周同步推进</span></h2><div class="leaders">'+leaders+'</div><p class="tiny muted" style="margin-bottom:0">其他联赛不会生成逐球员事件；我队所在联赛有完整赛程、球员统计和出勤。赛季末 5 组联赛按排名升降级。</p></div>';
}
function renderClub(){
  var b=state.board||{confidence:60,targetPos:6,message:''}; var conf=Math.round(b.confidence||0); var bill=E.wageBillM(state),wb=state.wageBudgetM||0;
  var ids=(state.squads[state.teamId]||[]).slice().sort(function(a,b){var ca=state.contracts[a]||{},cb=state.contracts[b]||{};return (ca.years||9)-(cb.years||9)||(cb.wageM||0)-(ca.wageM||0)});
  var contractRows=ids.map(function(id){var p=world.players[id],c=state.contracts[id]||{years:0,wageM:0};var soon=c.years<=1;return '<tr><th scope="row"><button class="playerlink" data-act="player-detail" data-pid="'+id+'">'+esc(p.name)+'</button><span class="pos '+p.pos+'" style="margin-left:5px">'+p.pos+'</span></th><td class="tnum">'+c.years+' 年'+(c.loan?' <span class="tiny blue">租借</span>':'')+'</td><td class="tnum">'+money(c.wageM)+'</td><td>'+(soon?'<span class="chip bad">即将到期</span>':'<span class="chip">稳定</span>')+'</td><td><button class="btn small" data-act="renew-dialog" data-pid="'+id+'">续约</button></td></tr>'}).join('');
  var susp=Object.keys(state.suspensions||{}).map(Number).filter(function(id){return (state.suspensions[id]||0)>0&&(state.squads[state.teamId]||[]).includes(id)}).map(function(id){return '<div class="injrow"><span>'+esc(pname(id))+'</span><b>停 '+state.suspensions[id]+' 场</b></div>'}).join('')||'<div class="muted small">没有停赛球员。</div>';
  var loans=(state.loans||[]).map(function(l){var inc=l.toTeam===state.teamId;return '<div class="injrow"><span>'+(inc?'租入 ← ':'外租 → ')+esc(pname(l.playerId))+' <span class="muted tiny">'+esc(teamOf(inc?l.fromTeam:l.toTeam).name)+'</span></span><b>'+money(l.feeM||0)+'</b></div>'}).join('')||'<div class="muted small">现在没有租借球员。</div>';
  var yc=(state.youth&&state.youth.candidates)||[]; var youth=yc.map(function(id){var p=world.players[id]; var fee=Math.max(.2,(p.potential-E.effectiveOvr(p,state))*0.12+0.4); return '<div class="youthrow"><div><button class="playerlink" data-act="player-detail" data-pid="'+id+'">'+esc(p.name)+'</button> <span class="tiny muted">'+p.pos+' · '+E.effectiveAge(p,state)+'岁</span><div class="tiny muted">OVR '+E.effectiveOvr(p,state)+' / 潜力 '+p.potential+'</div></div><button class="btn small" data-act="youth-promote" data-pid="'+id+'">提拔 · €'+fee.toFixed(1)+'M</button></div>'}).join('')||'<p class="muted small">本季青训候选已全部提拔或结束。</p>';
  return '<div class="pagehead"><div><h1>俱乐部</h1><p>董事会、工资、合同、租借、青训与停赛都在这里管理。俱乐部事务只影响本 app 的生涯存档。</p></div><div class="headright"><span class="chip '+(conf>=60?'ok':'bad')+'">董事会信心 '+conf+' / 100</span><span class="chip">目标：联赛前 '+(b.targetPos||6)+'</span></div></div>'+
   '<div class="threecol"><div class="card"><h2>董事会</h2><p class="small">'+esc(b.message||'')+'</p><div class="progress"><i style="width:'+clampApp(conf)+'%"></i></div><p class="tiny muted" style="margin:6px 0 0">胜/负/平会改变信心；赛季末按名次与杯赛结算。低于 20 时董事会公开表达不满。</p></div>'+
   '<div class="card"><h2>工资预算 <span class="sub">年薪</span></h2><div class="rowgap"><div class="kpi" style="flex:1"><div class="klabel">当前工资支出</div><div class="kval">'+money(bill)+'</div><div class="ksub">预算 '+money(wb)+(bill>wb?' · 超支 ':' · 空间 ')+money(Math.abs(wb-bill))+'</div></div></div><div class="progress" style="margin-top:6px"><i style="width:'+Math.min(100,Math.round(bill/Math.max(1,wb)*100))+'%"></i></div><p class="tiny muted" style="margin:6px 0 0">合同年薪只统计一线队工资；超支会压低董事会信心。租借店铺按 50% 年薪记账。</p></div>'+
   '<div class="card"><h2>停赛名单 <span class="sub">本周禁赛</span></h2>'+susp+'<p class="tiny muted" style="margin-bottom:0">红牌停 1 场；赛季累计第 5 张黄牌后再停 1 场。停赛球员不能进入首发与快速模拟名单。</p></div></div>'+
   '<div class="spacer8"></div><div class="twocol"><div class="card"><h2>合同 <span class="sub">'+ids.length+' 名一线队球员 · 到期未续约将自由身离队</span></h2><div class="tablewrap" style="max-height:58vh"><table><thead><tr><th>球员</th><th class="tnum">剩余</th><th class="tnum">年薪</th><th>状态</th><th></th></tr></thead><tbody>'+contractRows+'</tbody></table></div></div>'+
   '<div class="stack"><div class="card"><h2>青训营 <span class="sub">免费球员池 · 每季更新</span></h2>'+youth+'<p class="tiny muted">提拔会支付签约金、占用转会预算，并签 3 年新秀合同。</p></div><div class="card"><h2>租借</h2>'+loans+'<p class="tiny muted">租期一季，下季滚动时自动返回。转会目标详情中可租入，球员详情中可外租。</p></div></div></div>';
}
function clampApp(x){return Math.max(0,Math.min(100,x))}
function renderFixtures(){
  var total=state.fixtures.length; var rd=fixtureRound>=0&&fixtureRound<total?fixtureRound:Math.min(state.week,total-1); var fxs=state.fixtures[rd]||[];
  var options=''; for(var i=0;i<total;i++)options+='<option value="'+i+'"'+(i===rd?' selected':'')+'>第 '+(i+1)+' 轮</option>';
  var rows=fxs.map(function(x){var played=x[2]>=0&&x[3]>=0;var me=(x[0]===state.teamId||x[1]===state.teamId);return '<li'+(me?' class="current"':'')+'><span class="fnum">'+(rd+1)+'轮</span><span class="fh">'+esc(teamOf(x[0]).name)+'</span><span class="fscore">'+(played?x[2]+' – '+x[3]:'—')+'</span><span class="fa">'+esc(teamOf(x[1]).name)+'</span></li>'}).join('');
  var mine=''; state.fixtures.forEach(function(list,i){list.forEach(function(x){if(x[0]===state.teamId||x[1]===state.teamId){var home=x[0]===state.teamId,opp=home?x[1]:x[0],played=x[2]>=0&&x[3]>=0;var us=home?x[2]:x[3],them=home?x[3]:x[2];mine+='<li'+(i===state.week?' class="current"':'')+'><span class="fnum">第'+(i+1)+'轮</span><span class="'+(home?'fh':'fa')+'">'+esc(teamOf(state.teamId).name)+'</span><span class="fscore">'+(played?us+' – '+them:'—')+'</span><span class="'+(home?'fa':'fh')+'">'+esc(teamOf(opp).name)+'</span></li>'}})});
  return '<div class="pagehead"><div><h1>赛程</h1><p>'+seasonLabel()+' 赛季 · '+leagueOf(state.leagueId).name+'。所有比赛都在本机模拟；其它场次是快速引擎，我队场次是带事件、跑动、换人与评分的详细引擎。</p></div><div class="headright"><span class="chip">已赛 '+state.week+' / '+total+' 轮</span><button class="btn small" data-act="advance">推进一周</button></div></div>'+
   '<div class="twocol"><div class="card"><div class="rowgap" style="justify-content:space-between"><h2>本轮结果</h2><select id="fixtureRound" class="field" style="min-height:31px;width:auto" aria-label="选择轮次">'+options+'</select></div><ul class="fixturelist">'+(rows||'<li class="muted">无比赛</li>')+'</ul></div>'+
   '<div class="card"><h2>我的赛程</h2><div class="tablewrap" style="max-height:60vh;background:transparent;border:0"><ul class="fixturelist">'+(mine||'<li class="muted">无</li>')+'</ul></div></div></div>';
}
var tableLeagueId=null;
function renderTable(){
  var lids=Object.keys(state.leagueMembers||{}).map(Number).sort(function(a,b){return leagueOf(a).name.localeCompare(leagueOf(b).name,'zh-CN')});
  var lid=(tableLeagueId&&state.leagueMembers[tableLeagueId])?tableLeagueId:state.leagueId;
  var tab=E.leagueTableFor(state,lid), ranked=E.sortedLeagueTeamIds(state,lid);
  var opts=lids.map(function(x){return '<option value="'+x+'"'+(x===lid?' selected':'')+'>'+esc(leagueOf(x).name)+'</option>'}).join('');
  var rows=ranked.map(function(id,i){var r=tab[id];var me=id===state.teamId;return '<div class="standrow'+(me?' me':'')+'"><span><span class="posbadge">'+(i+1)+'</span></span><span class="teamname">'+esc(teamOf(id).name)+(me?' <span class="chip">你</span>':'')+'</span><span class="p">'+r.p+'</span><span class="p">'+r.w+'</span><span class="p">'+r.d+'</span><span class="p">'+r.l+'</span><span class="p">'+r.gf+'</span><span class="p">'+r.ga+'</span><span class="pts">'+r.pts+'</span></div>'}).join('');
  var wp=E.leagueWeekPlayed(state,lid); var isMine=lid===state.leagueId;
  return '<div class="pagehead"><div><h1>积分榜 <span class="sub" style="font-weight:500;font-size:13px">'+lids.length+' 个联赛</span></h1><p>'+seasonLabel()+' · '+esc(leagueOf(lid).name)+'。'+(wp===0?'赛季尚未开打。':(isMine?'你的球队当前第 '+E.teamPosition(state,state.teamId)+' 位。':'该联赛已赛 '+wp+' 轮。'))+'</p></div><div class="headright"><span class="chip info">已赛 '+wp+' 轮</span><select id="leagueTableSelect" class="field" style="min-height:32px;max-width:330px" aria-label="选择联赛">'+opts+'</select></div></div>'+
    '<div class="card"><div class="standrow head"><span>#</span><span>俱乐部</span><span class="p">赛</span><span class="p">胜</span><span class="p">平</span><span class="p">负</span><span class="p">进</span><span class="p">失</span><span class="pts">分</span></div>'+rows+'<div class="legend">排序：积分 → 净胜球 → 进球数。其它联赛由同一引擎每周快速模拟，积分同步更新。</div></div>';
}
function natCupTable(cup,ri){
  var rd=cup.rounds[ri];
  var rows=rd.matches.map(function(m){var played=m.w!=null,aWin=played&&m.w===m.a,bWin=played&&m.w===m.b;return '<tr><td'+(aWin?' class="lime"':'')+'>'+esc(Nations.name(m.a))+'</td><td class="tnum"><b>'+(played?m.sa+' : '+m.sb:'—')+'</b>'+(m.pen?' <span class="tiny muted">点球</span>':'')+'</td><td'+(bWin?' class="lime"':'')+'>'+esc(Nations.name(m.b))+'</td></tr>'}).join('');
  return '<details'+(ri===cup.rounds.length-1?' open':'')+'><summary class="small"><b>'+esc(Nations.roundLabel(cup,ri))+'</b> · '+rd.matches.length+' 场</summary><div class="tablewrap"><table><thead><tr><th>主队</th><th class="tnum">比分</th><th>客队</th></tr></thead><tbody>'+rows+'</tbody></table></div></details>';
}
function renderNationals(){
  var ns=Nations.ensure(state),nat=ns.nat; var ranks=Nations.ranking(state),rk=0,i;
  for(i=0;i<ranks.length;i++)if(ranks[i].nat===nat)rk=i;
  var me=ranks[rk]||{name:Nations.name(nat),score:Nations.strength(state,nat),confLabel:'',count:0};
  var opts=ranks.map(function(r,i){return '<option value="'+r.nat+'"'+(r.nat===nat?' selected':'')+'>#'+(i+1)+' '+esc(r.name)+' · '+r.confLabel+' · '+r.score.toFixed(1)+' · '+r.count+'人</option>'}).join('');
  var sq=Nations.squad(state,nat),chosen={}; sq.forEach(function(id){chosen[id]=1});
  var pool=Nations.pool(nat).map(function(id){var p=world.players[id];return {p:p,ovr:E.effectiveOvr(p,state),age:E.effectiveAge(p,state)}});
  var q=(nationalQuery||'').trim().toLowerCase(); if(q)pool=pool.filter(function(x){return x.p.name.toLowerCase().indexOf(q)>=0});
  pool.sort(function(a,b){return b.ovr-a.ovr||b.p.id-a.p.id}); var shown=pool.slice(0,q?80:60);
  var rows=shown.map(function(x){var p=x.p,sel=!!chosen[p.id];return '<tr><th scope="row">'+esc(p.name)+'</th><td>'+esc(teamOf(p.teamId).name)+'</td><td><span class="pos '+p.pos+'">'+p.pos+'</span></td><td class="tnum">'+x.age+'</td><td class="tnum"><b>'+x.ovr+'</b></td><td class="tnum muted">'+p.potential+'</td><td><button class="btn small '+(sel?'primary':'')+'" type="button" data-act="nat-toggle" data-pid="'+p.id+'" aria-pressed="'+(sel?'true':'false')+'">'+(sel?'已入选':'＋ 入选')+'</button></td></tr>'}).join('');
  var listNote=q?('搜索匹配 '+pool.length+' 人，显示前 '+shown.length+' 名'):('候选池共 '+Nations.pool(nat).length+' 人，按 OVR 显示前 '+shown.length+' 名；搜姓名可找任何人');
  var poolHtml='<div class="card" style="margin-top:9px"><div class="rowgap"><h2 style="margin:0">候选球员</h2><span class="tiny muted push">'+listNote+'</span></div><div class="searchrow" style="margin:8px 0"><input id="natSearch" class="field" type="search" placeholder="搜索该国籍球员姓名…" aria-label="搜索国家队候选球员" value="'+esc(nationalQuery)+'"><button class="btn small" type="button" data-act="nat-auto">按总评自动选 23 人</button></div><div class="tablewrap" tabindex="0" role="region" aria-label="国家队候选球员"><table><thead><tr><th>球员</th><th>俱乐部</th><th>位置</th><th class="tnum">年龄</th><th class="tnum">OVR</th><th class="tnum">潜力</th><th></th></tr></thead><tbody>'+(rows||'<tr><td colspan="7" class="muted" style="padding:16px;text-align:center">没有符合搜索条件的该国籍球员。</td></tr>')+'</tbody></table></div></div>';
  var keys=['euro','copa','asia','wc2026'];
  var cfgCards=keys.map(function(key){var c=Nations.CUPS[key],ok=Nations.canEnter(state,key),active=ns.cup&&ns.cup.key===key;return '<div class="card" style="margin:0"><div class="rowgap"><h3 style="margin:0">'+esc(c.name)+'</h3><span class="chip info push">'+c.size+' 队</span>'+(active?'<span class="chip ok">进行中</span>':'')+'</div><p class="small muted">'+esc(c.format)+' · '+(c.confs?c.confs.map(function(x){return Nations.CONF_LABEL[x]}).join('/'):'全球各洲')+'</p>'+(ok.ok?'<button class="btn small" type="button" data-act="nat-cup-start" data-cup="'+key+'">'+(active?'重开这项杯赛':'开赛')+'</button>':'<button class="btn small" type="button" disabled title="'+esc(ok.msg)+'">需改选该大洲国家队</button>')+'</div>'});
  var cupsHtml='<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:9px;margin-top:9px">'+cfgCards.join('')+'</div>';
  var cup=ns.cup,chHtml='';
  if(cup){var ri=cup.rounds.length-1,left=cup.size>>ri,done=!!cup.champion,roundsHtml='';for(i=0;i<=ri;i++)roundsHtml+=natCupTable(cup,i);chHtml='<div class="card" style="margin-top:9px"><div class="rowgap"><div><div class="eyebrow lime">NATIONAL TOURNAMENT</div><h2 style="margin:2px 0">'+esc(cup.name)+' · '+esc(Nations.name(cup.nat))+'</h2><div class="small muted">'+(done?'冠军已产生':'当前 '+esc(Nations.roundLabel(cup,ri))+' · '+left+' 队')+'</div></div><div class="push">'+(done?'<span class="chip ok">冠军 '+esc(Nations.name(cup.champion))+'</span>':'<button class="btn primary" data-act="nat-cup-next">模拟本轮（'+cup.rounds[ri].matches.length+' 场）</button>')+'</div></div>'+(done?'<div class="card" style="margin:9px 0;border-color:#8ebc3d"><h3 style="margin:0">'+esc(Nations.name(cup.champion))+' 夺冠</h3><p class="small muted">模拟完成；全轮比分保留在下方。你可以改选其他国家队，或点另一项杯赛开始新赛事。</p></div>':'')+roundsHtml+'</div>';}
  return '<div class="pagehead"><div><h1>国家队</h1><p>从 FIFA14 的 32,564 名真实球员按国籍挑人，组成 23 人国家队；欧洲杯、美洲杯、亚洲杯为 16 强单场淘汰，2026 世界杯为 64 队单场淘汰。你选的名单直接决定国家队实力。</p></div><div class="headright"><span class="chip info">'+esc(me.name)+' · '+esc(me.confLabel)+'</span><span class="chip">世界第 '+(rk+1)+' / '+ranks.length+'</span><span class="chip '+(sq.length>=11?'ok':'bad')+'">大名单 '+sq.length+' / 23</span></div></div>'+
   '<div class="card"><div class="twocol"><div><h2>选择国家队</h2><div class="formfield"><label for="natSelect">国家队</label><select id="natSelect" class="field">'+opts+'</select></div><div class="rowgap" style="margin-top:8px"><span class="chip info">当前综合 '+me.score.toFixed(2)+'</span><span class="chip">候选 '+me.count+' 人</span><span class="chip">大洲 '+esc(me.confLabel)+'</span></div></div><div><h2>怎么组队</h2><p class="small muted">每一位球员都是数据里已有国籍的人。候选列表默认列出该国籍 OVR 最高的 60 人；点右侧「＋ 入选」加入，再点「已入选」移出。大名单最多 23 人、至少 11 人。国家队综合 = 大名单中能力最高 11 人的平均 OVR（含本赛季成长）。</p></div></div></div>'+
   '<div class="card" style="margin-top:9px"><div class="rowgap"><h2 style="margin:0">国家队赛事</h2><span class="tiny muted push">当前国家队：'+esc(me.name)+'</span></div>'+cupsHtml+'</div>'+chHtml+poolHtml+
   '<p class="tiny muted" style="margin-top:9px">国家队数据来自 EA 国家/大洲表：球员 nat 码 = countryid−1；大洲来自同一张表。杯赛为透明概率模拟（实力差 → 泊松进球；淘汰赛平局按实力点球）。不改动 FIFA14 原版国家队和数据库，独立于原版生涯。</p>';
}
function renderAbout(){
  var rules=E.RULEBOOK.map(function(r){var active=E.currentRulebook(state).from===r.from;return '<div style="padding:6px 0;border-bottom:1px dashed #1f3d2f"><div class="rulename '+(active?'lime':'')+'">'+esc(r.title)+(active?' · 当前':'')+'</div><div class="rulenote">'+esc(r.note)+'</div></div>'}).join('');
  var hist=(state.history||[]).slice(-8).reverse().map(function(h){return '<li>'+h.year+'/'+String((h.year+1)%100).padStart(2,'0')+' · 第 '+h.position+' 位 · 冠军 '+esc(teamOf(h.championId).name)+'</li>'}).join('')||'<li class="muted">还没有完成的赛季。</li>';
  return '<div class="pagehead"><div><h1>资料 · 数据与规则</h1><p>FIFA14 PLUS 与 FIFA14 同包同窗口；只读原版球队/日期/资金/阵容快照，原版 SAVECAREER 与数据库不写入。</p></div></div>'+nativeAboutHtml()+retiredSettingsHtml()+
   '<div class="aboutgrid"><div class="card"><h2>数据来源</h2><p class="small">球员姓名、生日、位置、25 项细项、潜力、国籍码、俱乐部、联赛、死敌关系均从现有 FIFA14 两个数据库只读导出：<code>scout/main_fifa.db</code> 与 <code>scout/newdb_fifa.db</code>。转换时按原 <code>AttrBackend</code> / <code>PlayerIndex</code> 已验证的位偏移解析。</p><div class="valuebox"><div class="vrow"><span>球员</span><b>'+D.meta.players.toLocaleString('en-US')+'</b></div><div class="vrow"><span>俱乐部 / 联赛</span><b>'+D.meta.teams+' / '+D.meta.leagues+'</b></div><div class="vrow"><span>有俱乐部归属</span><b>'+D.meta.linked.toLocaleString('en-US')+'</b></div><div class="vrow"><span>父库 md5（main）</span><b class="hash">'+esc(D.meta.sourceMainMd5||'')+'</b></div><div class="vrow"><span>父库 md5（newdb）</span><b class="hash">'+esc(D.meta.sourceNewMd5||'')+'</b></div></div><p class="tiny muted">当前 OVR 是本项目透明的位置加权合成，不代表 EA 私有 overall 公式。原始 DB 与原始 FIFA14 存档未被本项目写入。</p></div>'+
    '<div class="card"><h2>同窗口与存档</h2><div class="valuebox"><div class="vrow"><span>FIFA14 包名</span><b>com.ea.game.fifa14_row</b></div><div class="vrow"><span>现代生涯</span><b>WebView localStorage（原版 SAVE 不改写）</b></div><div class="vrow"><span>原生存档</span><b>SAVECAREER.*（只读上下文）</b></div><div class="vrow"><span>FifaNative</span><b>球队 / 日期 / 资金 / 阵容 / 号码</b></div></div><p class="small muted">同包同窗口；Fifa14Activity 的「现代足球」打开 ModernActivity。原版 SAVE 只读，现代进度写 WebView localStorage；FifaNative 桥只读原生存档上下文供合并。</p><p class="tiny muted">版本 0.12 · 2026-12-26 · Android WebView 86。</p></div></div>'+
   '<div class="spacer8"></div><div class="twocol"><div class="card"><h2>按年份生效的规则</h2>'+rules+'</div><div class="card"><h2>历史赛季</h2><ul class="listplain">'+hist+'</ul><div class="divider"></div><h2>本版已知限制</h2><ul class="listplain"><li>3D 回放显示的是本场结算后的关键事件与推进位置，不逐帧复算战术；可操控的 3D 训练赛不计入联赛。</li><li>34 个联赛并行、国内杯/欧洲冠军杯与升降级已接入；杯赛使用简化的单场淘汰制，欧洲冠军杯按上季国内排名取 32 队。</li><li>合同、工资、租借、青训、董事会与停赛已实现；红牌固定停 1 场，累计 5 张黄牌停 1 场，细节比原版简化。</li><li>每季结束逐项更新 25 项属性并存为增量；原始能力保留在基础数据中，OVR 由本项目的透明位置权重模型合成。</li><li>2017 年后的手球/VAR/换人规则由引擎自动切换；真机跨季验证记录见 docs/TEST_LOG.md。</li></ul></div></div>'+
   '<div class="spacer8"></div><div class="card"><div class="rowgap"><button class="btn" data-act="save-now">立即存档</button><button class="btn danger" data-act="reset-career">重置生涯</button><span class="tiny muted push">公开的只有技术资料与文档；源码和 APK 不开源。</span></div></div>';
}


function refreshKeepingFocus(id){var el=$(id);var pos=el&&el.selectionStart!=null?el.selectionStart:null;refresh(true);var n=$(id);if(n){n.focus();if(pos!=null){try{n.setSelectionRange(pos,pos)}catch(e){}}}}
function replaceModal(fn){modalAfterClose=fn;$('modal').close()}

function rivalKeyName(k){var z=String(k).split('-');var a=Number(z[0]),b=Number(z[1]);return (world.teams[a]?world.teams[a].name:'队'+a)+' ↔ '+(world.teams[b]?world.teams[b].name:'队'+b)}
function openRivalRules(){
  var rr=state.rivalRules||(state.rivalRules={});
  var teams=world.data.teams.filter(function(t){return t.id&&t.id!==0&&t.leagueId!==78&&t.leagueId!==2028&&world.teams[t.id]}).slice().sort(function(a,b){return (world.teams[a.id].name||'').localeCompare(world.teams[b.id].name||'','zh-CN')});
  var defaultA=state.teamId;var rivals=world.teams[defaultA].rivals||[];var defaultB=rivals[0]||(teams[0]?teams[0].id:defaultA);
  var optsA=teams.map(function(t){return '<option value="'+t.id+'"'+(t.id===defaultA?' selected':'')+'>'+esc(world.teams[t.id].name)+' · '+esc(leagueOf(t.leagueId).name)+'</option>'}).join('');
  var optsB=teams.map(function(t){return '<option value="'+t.id+'"'+(t.id===defaultB?' selected':'')+'>'+esc(world.teams[t.id].name)+' · '+esc(leagueOf(t.leagueId).name)+'</option>'}).join('');
  var rows=Object.keys(rr).map(function(k){var r=rr[k];var desc=r.mode==='block'?'永不交易':'必须溢价 +'+Number(r.pct||0)+'%';return '<div class="rowgap" style="justify-content:space-between;border-bottom:1px solid #1d3b2e;padding:5px 0"><span class="small">'+esc(rivalKeyName(k))+'</span><span><span class="chip">'+esc(desc)+'</span> <button type="button" class="btn small" data-act="rival-rule-del" data-key="'+k+'">删除</button></span></div>'}).join('')||'<p class="tiny muted">尚无自定义规则：死敌仍按默认 +18%；其他对阵按同联赛/豪门等基础关系。</p>';
  var body='<p class="small muted">配置两支俱乐部之间的转会规则（双向生效）。<b>永不交易</b> 会阻止买、卖、报价和租借；<b>必须溢价</b> 会用你填写的百分比替代默认关系系数，仍允许交易。未配置的死敌默认 +18%。</p>'+'<div class="twocol"><div class="formfield"><label for="rivalA">球队 A</label><select id="rivalA" name="rivalA" class="field">'+optsA+'</select></div><div class="formfield"><label for="rivalB">球队 B</label><select id="rivalB" name="rivalB" class="field">'+optsB+'</select></div></div>'+'<div class="twocol"><div class="formfield"><label for="rivalMode">规则</label><select id="rivalMode" name="rivalMode" class="field"><option value="premium">必须溢价（才可交易）</option><option value="block">永不交易</option></select></div><div class="formfield"><label for="rivalPct">溢价（%）</label><input id="rivalPct" name="rivalPct" class="field" type="number" min="0" max="500" step="1" value="25"></div></div>'+'<h3 style="margin-bottom:4px">已配置（'+Object.keys(rr).length+'）</h3>'+rows;
  openModal({title:'死敌转会规则',body:body,submitLabel:'保存这条规则',onSubmit:function(f){
    var a=Number(f.elements.rivalA.value),b=Number(f.elements.rivalB.value),mode=f.elements.rivalMode.value,pct=Number(f.elements.rivalPct.value);
    if(!a||!b||a===b){toast('请选择两支不同的球队',true);return false}
    var key=Math.min(a,b)+'-'+Math.max(a,b);
    if(mode==='block') state.rivalRules[key]={mode:'block',pct:0};
    else {if(!(pct>=0)||pct>500){toast('溢价请输入 0–500 的百分数',true);return false} state.rivalRules[key]={mode:'premium',pct:Math.round(pct*10)/10};}
    saveState();refresh(true);toast('已保存死敌规则：'+rivalKeyName(key));return true;
  }});
}
function onClick(ev){
  var closer=ev.target.closest&&ev.target.closest('[data-close-modal]'); if(closer){$('modal').close();return}
  var el=ev.target.closest&&ev.target.closest('[data-act]'); if(!el)return;
  var act=el.getAttribute('data-act'); var pid=el.getAttribute('data-pid')?Number(el.getAttribute('data-pid')):null;
  try{
    if(act==='rival-rules'){openRivalRules()}
    else if(act==='rival-rule-del'){var rk=el.getAttribute('data-key');if(state.rivalRules){delete state.rivalRules[rk];saveState();refresh(true);if($('modal').open)replaceModal(function(){openRivalRules()});toast('已删除死敌规则')}}
    else if(act==='nat-toggle'){var nt=Nations.toggle(state,state.national.nat,pid);if(nt.ok){saveState();refresh(true);toast(nt.added?'已加入国家队大名单':'已移出大名单')}else toast(nt.msg,true)}
    else if(act==='nat-auto'){Nations.autoSquad(state,state.national.nat);saveState();refresh(true);toast('已按总评自动选出最强 23 人')}
    else if(act==='nat-cup-start'){var ck=el.getAttribute('data-cup');var cr=Nations.startTournament(state,ck,Date.now());if(cr.ok){saveState();refresh(true);toast(cr.msg)}else toast(cr.msg,true)}
    else if(act==='nat-cup-next'){var nr=Nations.playNext(state,Date.now());if(nr.ok){saveState();refresh(true);toast(nr.finished?'杯赛冠军：'+Nations.name(nr.champion):'本轮模拟完成')}else toast(nr.msg,true)}
    else if(act==='tab'){switchTab(el.getAttribute('data-tab'))}
    else if(act==='plus-continue'){if(window.FifaNative&&typeof FifaNative.leave==='function'){FifaNative.leave()}else{switchTab('overview')}}
    else if(act==='resume'){currentTab='overview';refresh(false);switchTab('overview')}
    else if(act==='start-new'){startNewCareer()}
    else if(act==='start-native'){startNativeCareer()}
    else if(act==='native-merge'){var nc=readNativeContext(true); if(!nc.ok){toast(nc.error||'原生存档不可用',true);return} if(state.teamId!==nc.teamId){toast('原版执教 '+teamOf(nc.teamId).name+'，现代执教 '+teamLabel(state.teamId)+'；请用原版存档新开。',true);return} confirmBox('合并原版 FIFA14 存档？','原版 '+teamLabel(nc.teamId)+' · '+window.NativeSync.formatSeason(nc.seasonStartYear)+' · 资金 '+money(nc.fundsEuro/1e6)+' · '+nc.rosterCount+' 人。首次会以原版资金设置现代转会预算；以后按原版资金差额并入。赛季 '+seasonLabel()+'、现代赛程和进度保留。原生存档只读。','合并原生存档',function(){var mm=window.NativeSync.merge(state,nc,{world:world,now:Date.now()}); if(!mm.ok){toast(mm.error,true);return} saveState(); refresh(true); toast('已合并原版 FIFA14 存档：预算 '+money(mm.budgetBefore)+' → '+money(mm.budgetAfter));}); }
    else if(act==='advance'){var znext=nextUserFixture();confirmBox('推进一周并模拟比赛？','将推进到第 '+Math.min(state.fixtures.length,state.week+1)+' / '+state.fixtures.length+' 轮。只有点「开始模拟」才会结算比赛；退出此窗不会模拟。','开始模拟',function(){advanceGame()})}
    else if(act==='season-review'){showSeasonReview()}
    else if(act==='match3d-play'){openMatch3DTraining()}
    else if(act==='match3d-replay'){openMatch3DReplay()}
    else if(act==='renew-dialog'){openRenewDialog(pid)}
    else if(act==='loan-out'){var lr=E.loanOut(world,state,pid,Math.random); if(lr.ok){saveState(); refresh(true); if($('modal').open)replaceModal(function(){openPlayerDetail(pid)}); toast(lr.msg)}else toast(lr.msg,true)}
    else if(act==='loan-in'){var li=E.loanIn(world,state,pid,Math.random); if(li.ok){saveState(); $('modal').close(); refresh(true); toast(li.msg+'；请给新援选号'); openNewSigningNumberDialog(pid)}else toast(li.msg,true)}
    else if(act==='youth-promote'){var yr=E.promoteYouth(world,state,pid); if(yr.ok){saveState(); refresh(true); toast(yr.msg+'；请给新援选号'); openNewSigningNumberDialog(pid)}else toast(yr.msg,true)}
    else if(act==='table-league'){tableLeagueId=Number(el.getAttribute('data-league')); switchTab('table')}
    else if(act==='player-detail'){openPlayerDetail(pid)}
    else if(act==='transfer-detail'){openTransferDetail(pid)}
    else if(act==='number-rules'){openNumberRules()}
    else if(act==='number-dialog'){var nfn=function(){if(E.getJersey(state,world.players[pid])===0)openNewSigningNumberDialog(pid);else openNumberDialog(pid)};if($('modal').open)replaceModal(nfn);else nfn()}
    else if(act==='new-signing-number'){openNewSigningNumberDialog(pid)}
    else if(act==='team-numbers'){if($('modal').open)replaceModal(function(){openTeamNumbers()});else openTeamNumbers()}
    else if(act==='retired-toggle'){var ri=Number(el.getAttribute('data-idx'));var rc=E.retiredNumberRules(state)[ri];if(rc){var rt=E.setRetiredNumberRuleActive(world,state,ri,!rc.active);if(rt.ok){saveState();refresh(true);toast(rt.msg);if($('modal').open)openNumberRules()}else toast(rt.msg,true)}}
    else if(act==='retired-delete'){var rd=E.removeRetiredNumberRule(state,Number(el.getAttribute('data-idx')));if(rd.ok){saveState();refresh(true);toast(rd.msg);if($('modal').open)openNumberRules()}else toast(rd.msg,true)}
    else if(act==='retired-add'){var rteam=Number(($('nrTeam')||{}).value),rnum=Number(($('nrNumber')||{}).value),rwho=($('nrWho')||{}).value||'';var ra=E.addRetiredNumberRule(world,state,rteam,rnum,rwho);if(ra.ok){saveState();refresh(true);toast(ra.msg);openNumberRules()}else toast(ra.msg,true)}
    else if(act==='native-jersey'){if(window.FifaNative&&typeof FifaNative.openJersey==='function')FifaNative.openJersey();else toast('只可从 FIFA14 APK 内打开',true)}
    else if(act==='native-protect'){if(window.FifaNative&&typeof FifaNative.protectNumbers==='function')FifaNative.protectNumbers();else toast('只可从 FIFA14 APK 内打开',true)}
    else if(act==='ask-dialog'){if($('modal').open)replaceModal(function(){openAskDialog(pid)});else openAskDialog(pid)}
    else if(act==='toggle-list'){state.listed[pid]=!state.listed[pid];saveState();refresh(true);toast((state.listed[pid]?'已挂牌：':'已取消挂牌：')+pname(pid));if($('modal').open)replaceModal(function(){openPlayerDetail(pid)})}
    else if(act==='formation'){state.formation=el.getAttribute('data-formation');saveState();refresh(true);toast('已切换阵型：'+state.formation)}
    else if(act==='preset'){var pr=el.getAttribute('data-preset');var sets={high:{press:86,line:76,width:70,tempo:76},balanced:{press:62,line:55,width:58,tempo:58},low:{press:33,line:32,width:45,tempo:43}};var v=sets[pr];if(v){state.tactics.press=v.press;state.tactics.line=v.line;state.tactics.width=v.width;state.tactics.tempo=v.tempo;saveState();refresh(true);toast('已套用战术预设')}}
    else if(act==='transfer-tab'){transferTab=el.getAttribute('data-ttab');refresh(false)}
    else if(act==='reject-offer'){var oid=el.getAttribute('data-offer-id');var oo=(state.offers||[]).find(function(x){return x.id===oid});if(oo&&oo.status==='pending'){oo.status='rejected';saveState();refresh(true);toast('已拒绝 '+teamOf(oo.fromTeam).name+' 的报价')}}
    else if(act==='send-scout'){var sel=$('scoutLeague');if(!sel)return;var lid=Number(sel.value);if(state.budgetM<1.5){toast('转会预算不足 €1.5M',true);return}if(E.assignScout(world,state,lid)){state.budgetM=Math.round((state.budgetM-1.5)*10)/10;saveState();refresh(true);toast('球探已派往 '+leagueOf(lid).name)}else toast('该联赛已有进行中的考察',true)}
    else if(act==='training-drill'){state.trainingDrill=el.getAttribute('data-drill');saveState();refresh(true);toast('本周训练专项：'+((E.TRAINING_DRILLS[state.trainingDrill]||{}).label||state.trainingDrill))}
    else if(act==='training-level'){state.trainingIntensity=Number(el.getAttribute('data-level'));saveState();refresh(true);toast('训练强度：'+['轻量','标准','高强度'][state.trainingIntensity])}
    else if(act==='upgrade-medical'){var c=upgradeCostMedical();if(state.medical>=20)return;if(state.budgetM<c){toast('预算不足，需要 '+money(c),true);return}state.medical++;state.budgetM=Math.round((state.budgetM-c)*10)/10;saveState();refresh(true);toast('队医已升级到 '+state.medical+' 级')}
    else if(act==='upgrade-fitness'){var cf=upgradeCostFitness();if(state.fitnessCoach>=20)return;if(state.budgetM<cf){toast('预算不足，需要 '+money(cf),true);return}state.fitnessCoach++;state.budgetM=Math.round((state.budgetM-cf)*10)/10;saveState();refresh(true);toast('体能教练已升级到 '+state.fitnessCoach+' 级')}
    else if(act==='save-now'){saveState();toast('已写入本 app 的本地存档')}
    else if(act==='reset-career'){confirmBox('重置整个生涯？','会删除本 app 的本地生涯存档（不影响任何 FIFA14 文件）。之后可以选择新俱乐部开始。', '确认重置', function(){try{localStorage.removeItem(SAVE_KEY)}catch(e){}state=null;currentTab='overview';showStart()})}
  }catch(err){console.error('onClick failed',act,err);toast('操作失败：'+(err.message||err),true)}
}

function onSubmit(ev){
  var form=ev.target;
  if(form.id==='modalForm'){ev.preventDefault();try{if(modalCtx&&modalCtx.onSubmit){var ret=modalCtx.onSubmit(form);if(ret!==false)$('modal').close()}else $('modal').close()}catch(err){console.error('modal submit',err);toast('操作失败：'+(err.message||err),true)}return}
  if(form.classList&&form.classList.contains('offerForm')){ev.preventDefault();var oid=form.getAttribute('data-offer-id');var inp=form.elements.ask;var ask=Number(inp.value);try{var r=E.respondToOffer(world,state,oid,ask,Math.random);saveState();refresh(true);toast(r.msg,!r.ok)}catch(err){console.error('offer submit',err);toast('要价提交失败：'+err.message,true)}return}
}

function onInput(ev){
  var t=ev.target; if(t.id==='squadSearch'){squadQuery=t.value;refreshKeepingFocus('squadSearch')} else if(t.id==='transferSearch'){transferQuery=t.value;refreshKeepingFocus('transferSearch')} else if(t.id==='natSearch'){nationalQuery=t.value;refreshKeepingFocus('natSearch')} else if(t.getAttribute&&t.getAttribute('data-tactic')){var k=t.getAttribute('data-tactic');state.tactics[k]=Number(t.value);var out=$('out_'+k);if(out)out.textContent=t.value}
}
function onChange(ev){
  var t=ev.target;
  if(t.id==='startLeague'){startLeagueId=Number(t.value);var lg=leagueOf(startLeagueId);var a=lg.teamIds.slice().sort(function(x,y){return teamOf(y).rating-teamOf(x).rating});startTeamId=a[0]||0;showStart();var s=$('startLeague');if(s)s.focus();}
  else if(t.id==='startTeam'){startTeamId=Number(t.value)}
  else if(t.id==='squadPos'){squadPos=t.value;refresh(true)}
  else if(t.id==='transferPos'){transferPos=t.value;refresh(true)}
  else if(t.id==='transferSort'){transferSort=t.value;refresh(true)}
  else if(t.id==='fixtureRound'){fixtureRound=Number(t.value);refresh(true)}
  else if(t.id==='natSelect'){state.national.nat=Number(t.value);Nations.ensure(state);nationalQuery='';saveState();refresh(true)}
  else if(t.id==='scoutLeague'){scoutLeagueId=Number(t.value)}
  else if(t.id==='leagueTableSelect'){tableLeagueId=Number(t.value);refresh(true)}
  else if(t.getAttribute&&t.getAttribute('data-tactic')){var k=t.getAttribute('data-tactic');state.tactics[k]=Number(t.value);saveState()}
}

window.__openPlusTraining=function(){try{if(!state){toast('请先开始生涯',true);return false}switchTab('medical');return true}catch(e){log('openPlusTraining failed',e);return false}};
window.__openPlusHome=function(){try{if(!state){toast('请先开始生涯',true);return false}switchTab('home');return true}catch(e){log('openPlusHome failed',e);return false}};
window.__openPlusNumbers=function(){try{if(!state){toast('请先开始生涯',true);return false}switchTab('about');openNumberRules();return true}catch(e){log('openPlusNumbers failed',e);return false}};
window.__replicaBack=function(){try{if(window.Match3D&&window.Match3D.isOpen&&window.Match3D.isOpen()){window.Match3D.close();return true}if($('modal').open){$('modal').close();return true}if(state&&$('start').hidden){if(currentTab!=='overview'){switchTab('overview');return true}return false}}catch(e){}return false};
init();
})();
