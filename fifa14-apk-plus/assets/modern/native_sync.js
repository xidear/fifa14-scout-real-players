(function(){
'use strict';
function err(m){return {ok:false,error:String(m||'原生存档不可用')}}
function round1(x){return Math.round((Number(x)||0)*10)/10}
function seasonForDate(date){var p=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(date||''));if(!p)return null;var y=Number(p[1]),m=Number(p[2]);if(m<1||m>12)return null;return m>=7?y:y-1}
function formatSeason(y){y=Number(y);return y?y+'/'+String((y+1)%100).padStart(2,'0'):'—'}
function normalize(raw){
  var o=raw; if(typeof raw==='string'){try{o=JSON.parse(raw)}catch(e){return err('原生存档桥返回的不是 JSON：'+e.message)}}
  if(!o)return err('未检测到 FifaNative 桥'); if(o.ok===false)return err(o.error||'原生存档不可读');
  var teamId=Math.floor(Number(o.teamId)); if(!(teamId>0))return err('原生存档缺球队头');
  var date=String(o.date||''); var season=seasonForDate(date); if(!season)return err('原生存档日期无法解析：'+date);
  var funds=Math.round(Number(o.funds)); if(!isFinite(funds)||funds<0)return err('原生存档资金无效');
  var roster=Array.isArray(o.roster)?o.roster.map(function(r){return {pid:Number(r.pid),number:Number(r.number)||0}}).filter(function(r){return r.pid>0}):[];
  return {ok:true,path:String(o.path||''),file:String(o.file||''),teamId:teamId,date:date,seasonStartYear:season,fundsEuro:funds,roster:roster,rosterCount:roster.length};
}
function merge(state,ctx,b){
  b=b||{}; if(!state)return err('还没有现代生涯'); if(!ctx||!ctx.ok)return err(ctx&&ctx.error||'未检测到原生存档'); var world=b.world||{}; var team=world.teams&&world.teams[ctx.teamId]; if(!team)return err('原版球队 #'+ctx.teamId+' 不在现代数据库');
  if(state.teamId!==ctx.teamId)return err('原版执教 '+team.name+'，现代执教 '+((world.teams&&world.teams[state.teamId]&&world.teams[state.teamId].name)||state.teamId)+'；请选同一队或用原版存档新开');
  var prev=state.nativeSave&&isFinite(Number(state.nativeSave.fundsEuro))?state.nativeSave:null; var before=Number(state.budgetM)||0; var fundsM=round1(ctx.fundsEuro/1e6);
  var after=prev?round1(before+(ctx.fundsEuro-Number(prev.fundsEuro))/1e6):fundsM; if(after<0)after=0; state.budgetM=after;
  var seasonBefore=state.seasonStartYear, seasonAfter=seasonBefore, aligned=false, notes=[];
  if(seasonBefore!==ctx.seasonStartYear){ if(!((state.history||[]).length)){ state.seasonStartYear=ctx.seasonStartYear;seasonAfter=ctx.seasonStartYear;aligned=true;notes.push('首个赛季对齐为 '+formatSeason(seasonAfter)); } else notes.push('现代已有完成赛季，保留 '+formatSeason(seasonBefore)+'；原版日期对应 '+formatSeason(ctx.seasonStartYear)); }
  var sq={}; (state.squads[state.teamId]||[]).forEach(function(id){sq[id]=1}); var overlap=0,unknown=0,known=0; ctx.roster.forEach(function(r){if(world.players&&world.players[r.pid])known++;else unknown++;if(sq[r.pid])overlap++});
  var now=b.now?new Date(b.now):new Date();
  state.nativeSave={path:ctx.path,file:ctx.file,teamId:ctx.teamId,date:ctx.date,seasonStartYear:ctx.seasonStartYear,fundsEuro:ctx.fundsEuro,roster:ctx.roster,rosterCount:ctx.rosterCount,mergedAt:now.toISOString(),overlapCount:overlap,unknownCount:unknown,knownCount:known};
  return {ok:true,first:!prev,teamName:team.name,date:ctx.date,fundsM:fundsM,budgetBefore:before,budgetAfter:after,budgetDelta:round1(after-before),seasonBefore:seasonBefore,seasonAfter:seasonAfter,seasonAligned:aligned,notes:notes,rosterCount:ctx.rosterCount,overlapCount:overlap,unknownCount:unknown,knownCount:known};
}
window.NativeSync={normalize:normalize,seasonForDate:seasonForDate,formatSeason:formatSeason,merge:merge};
})();