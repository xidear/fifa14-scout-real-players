(function () {
'use strict';

var DIALOG = null, active = null, shellBound = false;
var HL = 34, HW = 22, GOAL_HW = 2.4, GOAL_H = 1.9;
var SEG_MIN = 6, SEG_COUNT = 15;

function $(id){ return document.getElementById(id); }
function clamp(x,a,b){ return Math.max(a, Math.min(b,x)); }
function classifySwipe(dx,dy){ var x=Math.abs(Number(dx)||0),y=Math.abs(Number(dy)||0); if(Math.max(x,y)<24)return 'none'; if(x>y)return 'pass'; return (Number(dy)||0)<0?'shoot':'pass'; }
function lerp(a,b,t){ return a+(b-a)*t; }
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];}); }
function fmtClock(m){ m=clamp(Number(m)||0,0,90); var mm=Math.floor(m),ss=Math.floor((m-mm)*60); return (mm<10?'0':'')+mm+':'+(ss<10?'0':'')+ss; }
function hashInt(n){ var x=Math.imul((Number(n)||0)|0,2654435761); x^=x>>>15; x=Math.imul(x,2246822519); x^=x>>>13; return x>>>0; }
function dist(a,b){ var dx=a.pos.x-b.pos.x,dz=a.pos.z-b.pos.z; return Math.sqrt(dx*dx+dz*dz); }
function distXZ(a,b){ var dx=a.x-b.x,dz=a.z-b.z; return Math.sqrt(dx*dx+dz*dz); }
function damp(x,y,k,dt){ return x+(y-x)*(1-Math.exp(-k*dt)); }

var bannerTimer=0;
function banner(text,cls,ms){
  var b=$('match3dBanner'); if(!b)return;
  b.textContent=text; b.className='m3d-banner show'+(cls?' '+cls:'');
  clearTimeout(bannerTimer); bannerTimer=setTimeout(function(){ b.className='m3d-banner'; },ms||1500);
}
function setEvent(t){ var e=$('match3dEvent'); if(e) e.textContent=t; }
function setPressed(attr,value){
  var bs=DIALOG.querySelectorAll('['+attr+']');
  for(var i=0;i<bs.length;i++){ var v=bs[i].getAttribute(attr); bs[i].setAttribute('aria-pressed', String(v==String(value))); }
}
function pressedVars(){
  var out=''; if(!DIALOG)return out;
  var bs=DIALOG.querySelectorAll('[aria-pressed=true]');
  for(var i=0;i<bs.length;i++){ if(bs[i].hasAttribute('data-m3d-speed')) out+=' '+bs[i].getAttribute('data-m3d-speed')+'x'; if(bs[i].hasAttribute('data-m3d-camera')) out+=' '+bs[i].getAttribute('data-m3d-camera'); }
  return out;
}

function teamSideOfEvent(ctx,ev){
  if(ev.team===ctx.home.id||ev.team===ctx.home.name) return 'home';
  return 'away';
}
function renderScoreBlock(ctx){
  var s=ctx.kind==='training'?ctx.train.score:ctx.score;
  var label=ctx.kind==='training'?'3D 训练赛 · 不计入生涯':'3D 回放';
  if(ctx.kind==='training') label+=' · 射门 '+ctx.train.shots[0]+'–'+ctx.train.shots[1];
  else if(ctx.rule) label+=' · '+ctx.rule;
  $('match3dScore').innerHTML='<small>'+esc(label)+'</small> '+esc(ctx.home.name)+' '+s[0]+' : '+s[1]+' '+esc(ctx.away.name);
}
function syncPauseButton(ctx){
  var b=$('match3dPlayPause'); if(!b)return;
  b.textContent=(ctx.kind==='replay'&&ctx.finished)?'重播':(ctx.paused?'继续':'暂停');
}
function syncCameraButtons(ctx){
  setPressed('data-m3d-camera',ctx.cam.mode);
}

function normalizeTeam(t,fallback){
  t=t||{};
  var players=(t.players||[]).map(function(p,i){
    return {pid:p.pid!=null?p.pid:i,name:String(p.name||('球员 '+(i+1))),role:p.role||p.pos||'CM',pos:p.pos||p.role||'CM',x:Number(p.x),y:Number(p.y),number:p.number!=null?p.number:i+1,ovr:Number(p.ovr)||70};
  });
  return {id:t.id,name:String(t.name||fallback),players:players};
}

var KITS={milan:0xc8102e,inter:0x1764ce,juventus:0xeef1ef,barcelona:0xa50044,'real madrid':0xeeeeee,bayern:0xdc052d,arsenal:0xef0107,chelsea:0x034694,liverpool:0xc8102e,'manchester city':0x6cabdd,'manchester united':0xda291c,psg:0x004170,roma:0x8e1f2f,lazio:0x7ec9f2,napoli:0x008fd7,ajax:0xd2121c,'borussia dortmund':0xf2d500};
function kitColor(name,side){
  var n=String(name||'').toLowerCase();
  for(var k in KITS) if(n.indexOf(k)>=0) return KITS[k];
  return side==='home'?0xf3efdd:0x2f7dff;
}

function initShell(){
  DIALOG=$('match3d'); if(!DIALOG||shellBound)return;
  shellBound=true;
  $('match3dClose').addEventListener('click',function(){ close(); });
  DIALOG.addEventListener('close',function(){ disposeActive(); });
  $('match3dPlayPause').addEventListener('click',function(){ if(active&&active.togglePause)active.togglePause(); });
  $('match3dRestart').addEventListener('click',function(){ if(active&&active.restart){active.restart();active.paused=false;syncPauseButton(active);} });
  DIALOG.querySelectorAll('[data-m3d-speed]').forEach(function(b){ b.addEventListener('click',function(){ if(active&&active.setSpeed)active.setSpeed(Number(b.getAttribute('data-m3d-speed'))); }); });
  DIALOG.querySelectorAll('[data-m3d-camera]').forEach(function(b){ b.addEventListener('click',function(){ if(active&&active.setCamera)active.setCamera(b.getAttribute('data-m3d-camera')); }); });
  $('match3dTime').addEventListener('input',function(){ if(active&&active.seek)active.seek(Number(this.value)); });
  DIALOG.querySelectorAll('[data-m3d-dir]').forEach(function(b){
    var dir=b.getAttribute('data-m3d-dir');
    function down(){ if(active&&active.pressDir)active.pressDir(dir,true); b.classList.add('pressed'); }
    function up(){ if(active&&active.pressDir)active.pressDir(dir,false); b.classList.remove('pressed'); }
    b.addEventListener('pointerdown',function(e){ e.preventDefault(); try{b.setPointerCapture(e.pointerId);}catch(x){} down(); });
    ['pointerup','pointercancel','lostpointercapture'].forEach(function(n){b.addEventListener(n,up);});
    b.addEventListener('click',function(e){ if(e.detail===0){ down(); setTimeout(up,180); } });
  });
  DIALOG.querySelectorAll('[data-m3d-action]').forEach(function(b){
    b.addEventListener('click',function(){ if(active&&active.action)active.action(b.getAttribute('data-m3d-action')); });
  });
  var swipe=$('match3dSwipe'); if(swipe){
    var sw=null;
    swipe.addEventListener('pointerdown',function(e){ if(!active||!active.training||active.paused)return; e.preventDefault(); sw={id:e.pointerId,x:e.clientX,y:e.clientY}; try{swipe.setPointerCapture(e.pointerId)}catch(x){} swipe.classList.add('active'); });
    swipe.addEventListener('pointerup',function(e){ if(!sw||e.pointerId!==sw.id)return; var dx=e.clientX-sw.x,dy=e.clientY-sw.y; sw=null; swipe.classList.remove('active'); if(active&&active.training&&active.action){ var sa=classifySwipe(dx,dy); if(sa==='shoot'||sa==='pass')active.action(sa); } });
    swipe.addEventListener('pointercancel',function(e){ if(sw&&e.pointerId===sw.id){sw=null;swipe.classList.remove('active');} });
  }
  window.addEventListener('keydown',onKeyDown);
  window.addEventListener('keyup',onKeyUp);
}
function isTypingTarget(t){ return t&&t.tagName&&/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName); }
function onKeyDown(ev){
  if(!active||!active.training||!DIALOG||!DIALOG.open)return;
  if(isTypingTarget(ev.target))return;
  var map={ArrowUp:'up',KeyW:'up',ArrowDown:'down',KeyS:'down',ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right'};
  var dir=map[ev.code]||map[ev.key]; if(dir){ active.pressDir(dir,true); ev.preventDefault(); return; }
  if(ev.code==='Space'||ev.code==='KeyJ'||ev.key===' '){ if(!ev.repeat)active.action('shoot'); ev.preventDefault(); }
  else if(ev.code==='KeyK'||ev.key==='Enter'){ if(!ev.repeat)active.action('pass'); ev.preventDefault(); }
}
function onKeyUp(ev){
  if(!active||!active.training)return;
  var map={ArrowUp:'up',KeyW:'up',ArrowDown:'down',KeyS:'down',ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right'};
  var dir=map[ev.code]||map[ev.key]; if(dir)active.pressDir(dir,false);
}
function clearInputs(){
  if(!active||!active.clearInputs)return; active.clearInputs();
  if(DIALOG) DIALOG.querySelectorAll('.m3d-joy .pressed').forEach(function(b){b.classList.remove('pressed');});
}

function disposeActive(){
  if(!active)return;
  var a=active, cb=a.onClose; active=null;
  try{ a.dispose(); }catch(e){ if(window.console)console.error('3D dispose',e); }
  if(cb)cb();
}
function close(){
  if(DIALOG&&DIALOG.open){ DIALOG.close(); } else { disposeActive(); }
}
function isOpen(){ return !!(DIALOG&&DIALOG.open); }

function makeFallbackActive(opts,kind,msg){
  $('match3dCanvas').style.visibility='hidden';
  $('match3dFallback').hidden=false; $('match3dFallback').textContent=msg;
  $('match3dJoy').hidden=true; $('match3dAction').hidden=true;
  return {training:kind==='training',onClose:opts.onClose,dispose:function(){},togglePause:function(){},restart:function(){},setSpeed:function(){},setCamera:function(){},seek:function(){},pressDir:function(){},action:function(){},clearInputs:function(){}};
}

function open(opts){
  if(!DIALOG)initShell(); if(!DIALOG)return;
  if(active){ try{active.dispose();}catch(e){} active=null; }
  opts=opts||{};
  var kind=opts.kind==='training'?'training':'replay';
  var home=normalizeTeam(opts.home,'主队'), away=normalizeTeam(opts.away,'客队');
  DIALOG.dataset.mode=kind;
  $('match3dTitle').textContent=kind==='training'?'3D 训练赛':'3D 比赛回放';
  $('match3dEvent').textContent=kind==='training'?'用方向键/方向盘移动，射门、传球和抢断。训练赛不计入生涯。':'正在回放已结算的比赛：比分与事件来自本场模拟结果。';
  $('match3dHint').textContent=kind==='training'?'方向键/WASD 移动 · 空格射门/抢断 · K 传球/切换 · 手势区上滑射门、左右/下滑传球':'拖动旋转视角 · 滚轮/双指缩放 · 底部滑块可回看';
  $('match3dFallback').hidden=true; $('match3dFallback').textContent=''; $('match3dCanvas').style.visibility='';
  $('match3dJoy').hidden=false; $('match3dAction').hidden=false; $('match3dTime').value=0;
  $('match3dPlayPause').textContent='暂停'; $('match3dRestart').textContent=kind==='training'?'重新开球':'重播';
  $('match3dClock').textContent='00:00';
  $('match3dScore').textContent='';
  setPressed('data-m3d-speed',1); setPressed('data-m3d-camera','broadcast');
  if(!DIALOG.open){ try{ DIALOG.showModal(); }catch(e){} }
  if(typeof THREE==='undefined'){
    active=makeFallbackActive(opts,kind,'Three.js 未载入：APK 需要包含 vendor/three.min.js。');
    return;
  }
  var made=null;
  try{ made=start3D(opts,kind,home,away); }catch(err){
    if(window.console)console.error('3D init failed',err);
    made=null;
    active=makeFallbackActive(opts,kind,'无法创建 WebGL 3D 球场：'+((err&&err.message)||err)+'。请确认 Android System WebView 支持 WebGL。');
  }
  if(made) active=made;
  setTimeout(function(){ try{ if(active&&$('match3dCanvas').style.visibility!=='hidden')$('match3dCanvas').focus({preventScroll:true}); }catch(e){} },40);
}

function createLineMat(){ return new THREE.MeshBasicMaterial({color:0xe8f7ef}); }
function flatStrip(root,mat,x,z,w,d,y){
  var m=new THREE.Mesh(new THREE.PlaneGeometry(w,d),mat); m.rotation.x=-Math.PI/2; m.position.set(x,y==null?0.035:y,z); root.add(m); return m;
}
function buildStadium(scene){
  var root=new THREE.Group(); scene.add(root);
  var surround=new THREE.Mesh(new THREE.PlaneGeometry(2*HL+30,2*HW+30),new THREE.MeshLambertMaterial({color:0x091e15}));
  surround.rotation.x=-Math.PI/2; surround.position.y=-0.05; root.add(surround);
  for(var i=0;i<12;i++){
    var g=new THREE.PlaneGeometry(2*HL/12,2*HW); var mat=new THREE.MeshLambertMaterial({color:i%2?0x1a5137:0x1d5a3d});
    var s=new THREE.Mesh(g,mat); s.rotation.x=-Math.PI/2; s.position.set(-HL+(i+0.5)*2*HL/12,0.012,0); root.add(s);
  }
  var line=createLineMat();
  flatStrip(root,line,0,HW,2*HL+0.3,0.14); flatStrip(root,line,0,-HW,2*HL+0.3,0.14);
  flatStrip(root,line,HL,0,0.14,2*HW+0.3); flatStrip(root,line,-HL,0,0.14,2*HW+0.3);
  flatStrip(root,line,0,0,0.13,2*HW); flatStrip(root,line,0,0,2*HL,0.13);
  var circle=new THREE.Mesh(new THREE.RingGeometry(5.95,6.12,64),line); circle.rotation.x=-Math.PI/2; circle.position.y=0.04; root.add(circle);
  var dot=new THREE.Mesh(new THREE.CircleGeometry(0.18,18),line); dot.rotation.x=-Math.PI/2; dot.position.y=0.04; root.add(dot);
  var pa=10.7,pw=13.2,ga=3.9,gw=6.5;
  [-1,1].forEach(function(dir){
    var gx=dir*HL;
    flatStrip(root,line,gx-dir*pa/2,pw,pa,0.14); flatStrip(root,line,gx-dir*pa/2,-pw,pa,0.14); flatStrip(root,line,gx-dir*pa,0,0.14,2*pw);
    flatStrip(root,line,gx-dir*ga/2,gw,ga,0.14); flatStrip(root,line,gx-dir*ga/2,-gw,ga,0.14); flatStrip(root,line,gx-dir*ga,0,0.14,2*gw);
    var spot=new THREE.Mesh(new THREE.CircleGeometry(0.16,18),line); spot.rotation.x=-Math.PI/2; spot.position.set(gx-dir*7.6,0.04,0); root.add(spot);
  });
  var postMat=new THREE.MeshLambertMaterial({color:0xf7fbf7});
  var netMat=new THREE.LineBasicMaterial({color:0xd9f2e5,transparent:true,opacity:0.55});
  [-1,1].forEach(function(dir){
    var gx=dir*HL, back=gx+dir*1.8;
    [-GOAL_HW,GOAL_HW].forEach(function(z){
      var p=new THREE.Mesh(new THREE.CylinderGeometry(0.075,0.075,GOAL_H,8),postMat); p.position.set(gx,GOAL_H/2,z); root.add(p);
      var bp=new THREE.Mesh(new THREE.CylinderGeometry(0.055,0.055,GOAL_H,6),postMat); bp.position.set(back,GOAL_H/2,z); root.add(bp);
    });
    var bar=new THREE.Mesh(new THREE.CylinderGeometry(0.075,0.075,2*GOAL_HW,8),postMat); bar.rotation.x=Math.PI/2; bar.position.set(gx,GOAL_H,0); root.add(bar);
    var netPt=[];
    for(var z2=-GOAL_HW;z2<=GOAL_HW+0.01;z2+=0.48) netPt.push(new THREE.Vector3(back,0,z2),new THREE.Vector3(back,GOAL_H,z2));
    for(var y2=0;y2<=GOAL_H+0.01;y2+=0.38) netPt.push(new THREE.Vector3(back,y2,-GOAL_HW),new THREE.Vector3(back,y2,GOAL_HW));
    for(var z3=-GOAL_HW;z3<=GOAL_HW+0.01;z3+=0.6){ netPt.push(new THREE.Vector3(gx,GOAL_H,z3),new THREE.Vector3(back,GOAL_H,z3)); netPt.push(new THREE.Vector3(gx,0,z3),new THREE.Vector3(back,0,z3)); }
    var ng=new THREE.BufferGeometry().setFromPoints(netPt); root.add(new THREE.LineSegments(ng,netMat));
  });
  // Far stand and the two end stands.
  for(var t=0;t<3;t++){
    var far=new THREE.Mesh(new THREE.BoxGeometry(2*HL+18-t*2,1.5,4),new THREE.MeshLambertMaterial({color:t%2?0x153727:0x112d20}));
    far.position.set(0,0.75+t*1.5,-HW-5.5-t*3.2); root.add(far);
  }
  [-1,1].forEach(function(dir){
    for(var r=0;r<2;r++){
      var end=new THREE.Mesh(new THREE.BoxGeometry(4,1.5,2*HW+6-r*2),new THREE.MeshLambertMaterial({color:r?0x16392a:0x112e21}));
      end.position.set(dir*(HL+6.5+r*3.2),0.75+r*1.5,0); root.add(end);
    }
  });
  var adCols=[0x163b2b,0x274838,0xd4c05f,0x1f5bba,0x943442];
  for(var k=0;k<14;k++){
    var len=4.3,x0=-HL+len/2+k*len;
    flatStrip(root,new THREE.MeshLambertMaterial({color:adCols[k%adCols.length]}),x0,HW+1.15,len-0.2,0.62,0.06).rotation.x=Math.PI/2;
    flatStrip(root,new THREE.MeshLambertMaterial({color:adCols[(k+2)%adCols.length]}),x0,-HW-1.15,len-0.2,0.62,0.06).rotation.x=Math.PI/2;
  }
  // Four floodlight towers.
  [-1,1].forEach(function(dx){ [-1,1].forEach(function(dz){
    var pole=new THREE.Mesh(new THREE.CylinderGeometry(0.18,0.2,10,8),new THREE.MeshLambertMaterial({color:0x34483e})); pole.position.set(dx*(HL+4),5,dz*(HW+4)); root.add(pole);
    var lamp=new THREE.Mesh(new THREE.BoxGeometry(5.5,1.7,0.5),new THREE.MeshBasicMaterial({color:0xfff3c8})); lamp.position.set(dx*(HL+4),10,dz*(HW+4)); lamp.lookAt(0,0,0); root.add(lamp);
  }); });
  return root;
}

function formationPos(side,p){
  var x=Number(p.x),y=Number(p.y); if(!isFinite(x))x=50; if(!isFinite(y))y=50;
  var depth=clamp((100-y)/100,0,1); var z=(x-50)/100*(HW-1.8);
  if(side==='home')return {x:-HL+2+depth*(2*HL-4),z:z};
  return {x:HL-2-depth*(2*HL-4),z:-z};
}

function makeLabelSprite(p){
  var c=document.createElement('canvas'); c.width=256; c.height=64; var g=c.getContext('2d');
  g.fillStyle='rgba(4,15,10,0.68)'; g.fillRect(0,8,256,48);
  g.textBaseline='middle'; g.font='800 30px sans-serif'; g.fillStyle='#ffe28a'; g.fillText(String(p.data.number==null?'':p.data.number),10,33);
  g.font='700 22px sans-serif'; g.fillStyle='#f0faf4'; var shortName=String(p.data.name||'').split(' ').slice(-1)[0].slice(0,12); g.fillText(shortName,58,33);
  var tex=new THREE.CanvasTexture(c); tex.minFilter=THREE.LinearFilter;
  var sp=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,transparent:true,depthTest:false,depthWrite:false}));
  sp.scale.set(4.8,1.2,1); sp.position.set(0,3.15,0); return sp;
}
function makePlayerVisual(p,primary){
  var g=new THREE.Group(); var skinPalette=[0xe8bd9d,0xc98d68,0x9b6648,0xf0c7a4,0x6f4a34];
  var skin=new THREE.MeshLambertMaterial({color:skinPalette[hashInt(p.data.pid+91)%skinPalette.length]});
  var shirt=new THREE.MeshLambertMaterial({color:p.isGK?0x59dda6:primary});
  var dark=new THREE.MeshLambertMaterial({color:0x0c1b14});
  for(var s=-1;s<=1;s+=2){ var leg=new THREE.Mesh(new THREE.CylinderGeometry(0.115,0.1,0.6,7),dark); leg.position.set(s*0.16,0.32,0); g.add(leg); }
  var body=new THREE.Mesh(new THREE.CylinderGeometry(0.28,0.35,1.05,10),shirt); body.position.y=1.08; g.add(body);
  var head=new THREE.Mesh(new THREE.SphereGeometry(0.245,12,8),skin); head.position.y=1.77; g.add(head);
  for(var a=-1;a<=1;a+=2){ var arm=new THREE.Mesh(new THREE.CylinderGeometry(0.07,0.065,0.66,6),skin); arm.position.set(a*0.38,1.18,0.02); arm.rotation.z=a*0.32; g.add(arm); }
  var ring=new THREE.Mesh(new THREE.RingGeometry(0.67,0.86,20),new THREE.MeshBasicMaterial({color:p.team==='home'?0xffd166:0x76ccff,transparent:true,opacity:0.78,side:THREE.DoubleSide,depthWrite:false}));
  ring.rotation.x=-Math.PI/2; ring.position.y=0.04; g.add(ring);
  var shadow=new THREE.Mesh(new THREE.CircleGeometry(0.52,16),new THREE.MeshBasicMaterial({color:0x00120a,transparent:true,opacity:0.34,depthWrite:false}));
  shadow.rotation.x=-Math.PI/2; shadow.position.y=0.022; g.add(shadow);
  g.add(makeLabelSprite(p));
  p.obj=g; p.body=body; p.ring=ring;
}

function buildPlayerMap(scene,team,side,color){
  var list=[];
  team.players.slice(0,11).forEach(function(pd,idx){
    var fp=formationPos(side,pd);
    var p={data:pd,team:side,side:side,role:pd.role||pd.pos||'CM',isGK:(pd.role==='GK'||pd.pos==='GK'),idx:idx,base:{x:fp.x,z:fp.z},pos:{x:fp.x,z:fp.z}};
    makePlayerVisual(p,color);
    p.obj.position.set(fp.x,0,fp.z); scene.add(p.obj); list.push(p);
  });
  team.list=list; return list;
}

function updateCamera(ctx,dt){
  var cam=ctx.cam; var b=ctx.ball;
  if(cam.mode==='broadcast'){ cam.yaw=0; cam.pitch=0.56; cam.dist=50; cam.tx=clamp(b.x*0.45,-17,17); cam.tz=clamp(b.z*0.25,-7,7); cam.ty=0.8; }
  else if(cam.mode==='tactical'){ cam.yaw=0; cam.pitch=1.24; cam.dist=56; cam.tx=0; cam.tz=0; cam.ty=0; }
  else if(cam.mode==='goal'){ cam.yaw=Math.PI/2; cam.pitch=0.45; cam.dist=45; cam.tx=clamp(b.x*0.25,-8,8); cam.tz=0; cam.ty=0.8; }
  else { cam.tx=clamp(b.x*0.32,-16,16); cam.tz=clamp(b.z*0.2,-8,8); cam.ty=0.8; }
  var k=1-Math.exp(-dt*2.8);
  ctx.focus.x+=(cam.tx-ctx.focus.x)*k; ctx.focus.y+=(cam.ty-ctx.focus.y)*k; ctx.focus.z+=(cam.tz-ctx.focus.z)*k;
  ctx.camera.position.set(ctx.focus.x+Math.sin(cam.yaw)*Math.cos(cam.pitch)*cam.dist, ctx.focus.y+Math.sin(cam.pitch)*cam.dist, ctx.focus.z+Math.cos(cam.yaw)*Math.cos(cam.pitch)*cam.dist);
  ctx.camera.lookAt(ctx.focus.x,ctx.focus.y*0.9,ctx.focus.z);
}

function resetToBase(ctx){ for(var i=0;i<ctx.players.length;i++){ var p=ctx.players[i]; p.pos.x=p.base.x; p.pos.z=p.base.z; } }

function nearestOutfield(ctx,side,x,z){
  var best=null,bd=1e9,list=ctx.teams[side].list;
  for(var i=0;i<list.length;i++){ var p=list[i]; if(p.isGK)continue; var d=(p.pos.x-x)*(p.pos.x-x)+(p.pos.z-z)*(p.pos.z-z); if(d<bd){bd=d;best=p;} }
  return best||list[0]||null;
}
function getMove(ctx){
  var inp=ctx.input,keys=ctx.keys; var mx=(inp.right||keys.right?1:0)-(inp.left||keys.left?1:0), mz=(inp.up||keys.up?1:0)-(inp.down||keys.down?1:0);
  if(!mx&&!mz)return {x:0,z:0};
  var f=ctx.camera.getWorldDirection(new THREE.Vector3()); f.y=0; if(f.lengthSq()<0.0001)f.set(0,0,-1); f.normalize();
  var rx=-f.z,rz=f.x;
  var x=rx*mx+f.x*mz, z=rz*mx+f.z*mz; var l=Math.sqrt(x*x+z*z)||1; return {x:x/l,z:z/l};
}
function setBall(ctx,x,z,y){ ctx.ball.x=x; ctx.ball.z=z; ctx.ball.y=y==null?0.32:y; }
function ownerBall(ctx){ var T=ctx.train,o=T.owner; if(!o)return; var dir=o.team==='home'?1:-1; setBall(ctx,o.pos.x+dir*0.48,o.pos.z,0.32); }
function giveKickoff(ctx,side){
  var T=ctx.train; resetToBase(ctx);
  var t=ctx.teams[side], list=t.list;
  var pick=null;
  for(var i=0;i<list.length;i++) if(!list[i].isGK && /ST|CAM|LW|RW/.test(list[i].role)){pick=list[i];break;}
  if(!pick) for(var j=0;j<list.length;j++) if(!list[j].isGK){pick=list[j];break;}
  if(!pick)pick=list[0];
  if(pick){pick.pos.x=0;pick.pos.z=0;}
  T.owner=pick||null; T.flight=null; T.kickoffTimer=0; T.kickoffTeam=null; T.cooldown=0.3; T.aiShotTimer=1.8; T.aiTackleTimer=0.9; T.tackleTimer=0;
  T.active=side==='home'?T.owner:nearestOutfield(ctx,'home',0,0);
  setBall(ctx,0,0,0.32);
}
function startTraining(ctx){
  ctx.train={score:[0,0],shots:[0,0],owner:null,active:null,flight:null,kickoffTimer:0,kickoffTeam:null,cooldown:0,aiShotTimer:1.4,tackleTimer:0,aiTackleTimer:0};
  giveKickoff(ctx,'home'); renderScoreBlock(ctx); syncPauseButton(ctx);
  setEvent('训练赛开始：用方向键或方向盘带球；空格或“上滑”射门，K 或“左右/下滑”传球。');
}
function stealBall(ctx,p,msg){
  var T=ctx.train; if(!p)return;
  T.owner=p; T.flight=null; T.cooldown=0.4; T.aiShotTimer=1.4; T.aiTackleTimer=0.8; T.tackleTimer=0.4;
  if(p.team==='home')T.active=p; else T.active=nearestOutfield(ctx,'home',p.pos.x,p.pos.z);
  banner(msg,'info',700); setEvent(msg+' · '+p.data.name);
}
function takeShot(ctx,side){
  var T=ctx.train,o=T.owner; if(!o||o.team!==side||T.flight)return;
  var dir=side==='home'?1:-1, goalX=dir*HL, d=Math.abs(goalX-o.pos.x);
  T.shots[side==='home'?0:1]++; renderScoreBlock(ctx);
  var chance=clamp((side==='home'?0.20:0.15)+(o.data.ovr-70)*0.004+Math.max(0,27-d)*0.012,0.05,0.68);
  T.flight={kind:'shot',team:side,shooter:o,from:{x:o.pos.x,z:o.pos.z},to:{x:goalX,z:(Math.random()*2-1)*(GOAL_HW-0.45)},t:0,dur:clamp(d*0.032,0.42,0.9),chance:chance};
  T.owner=null; T.cooldown=0.45;
  setEvent((side==='home'?'射门！':'对方起脚射门！')+' '+o.data.name);
}
function scoreGoal(ctx,side){
  var T=ctx.train; T.score[side==='home'?0:1]++;
  T.owner=null; T.flight=null; T.kickoffTimer=1.7; T.kickoffTeam=side==='home'?'away':'home'; T.cooldown=0;
  resetToBase(ctx); setBall(ctx,0,0,0.32);
  banner('GOAL! '+ctx.teams[side].name+'  '+T.score[0]+' : '+T.score[1],'',1600);
  setEvent('进球！'+ctx.teams[side].name+' · 训练赛 '+T.score[0]+' : '+T.score[1]);
  renderScoreBlock(ctx);
}
function finishFlight(ctx,f){
  var T=ctx.train;
  if(f.kind==='pass'){ T.flight=null; T.owner=f.target; T.active=f.target; T.cooldown=0.25; T.aiTackleTimer=0.8; return; }
  T.flight=null;
  if(Math.random()<f.chance){ scoreGoal(ctx,f.team); return; }
  banner(f.team==='home'?'射门被扑出/偏出！':'对方射门被化解！','info',800);
  setEvent(f.team==='home'?'射门被扑出/偏出。':'对方射门被化解。');
  var defSide=f.team==='home'?'away':'home'; var ox=f.team==='home'?-HL:HL;
  var p=nearestOutfield(ctx,defSide,ox,0);
  T.owner=p; T.active=defSide==='home'?p:nearestOutfield(ctx,'home',p.pos.x,p.pos.z); T.cooldown=0.5; T.aiShotTimer=1.5;
}
function passBall(ctx){
  var T=ctx.train,o=T.owner; if(!o||o.team!=='home'||T.flight)return;
  var best=null,bs=-1e9;
  for(var i=0;i<ctx.teams.home.list.length;i++){ var p=ctx.teams.home.list[i]; if(p===o||p.isGK)continue; var dx=p.pos.x-o.pos.x,dz=p.pos.z-o.pos.z,d=Math.sqrt(dx*dx+dz*dz); if(d<1.5)continue; var sc=dx*0.95-d*0.15+(/ST|LW|RW|CAM/.test(p.role)?4:0); if(sc>bs){bs=sc;best=p;} }
  if(!best){ setEvent('没有可传的队友，继续带球。'); return; }
  var d=Math.sqrt(Math.pow(best.pos.x-o.pos.x,2)+Math.pow(best.pos.z-o.pos.z,2));
  T.flight={kind:'pass',team:'home',target:best,from:{x:o.pos.x,z:o.pos.z},to:{x:best.pos.x,z:best.pos.z},t:0,dur:clamp(d*0.025,0.18,0.42)};
  T.owner=null; T.active=best; T.cooldown=0.25;
  setEvent('传球给 '+best.data.name);
}
function switchUser(ctx){
  var T=ctx.train; if(T.owner&&T.owner.team==='home')return;
  var b=ctx.ball,list=ctx.teams.home.list.filter(function(p){return !p.isGK;});
  list.sort(function(a,b){return (Math.pow(a.pos.x-b.pos.x,2)+Math.pow(a.pos.z-b.pos.z,2))-(Math.pow(b.pos.x-b.pos.x,2)+Math.pow(b.pos.z-b.pos.z,2));});
  var idx=list.indexOf(T.active); var p=list[(idx+1)%list.length]; if(p){T.active=p; setEvent('切换控制：'+p.data.name);}
}
function attemptTackle(ctx){
  var T=ctx.train,o=T.owner,a=T.active; if(!o||o.team==='home'||!a||T.flight)return;
  var d=dist(a,o); T.tackleTimer=0.45;
  if(d<1.85&&Math.random()<(d<1.1?0.68:0.38)){ stealBall(ctx,a,'抢断成功！'); }
  else { banner('抢断未果','info',600); setEvent('抢断未果 · 靠近持球人再试。'); }
}
function updateFlight(ctx,dt){
  var T=ctx.train,f=T.flight; f.t+=dt; var q=clamp(f.t/f.dur,0,1);
  var x=lerp(f.from.x,f.to.x,q),z=lerp(f.from.z,f.to.z,q),y=f.kind==='shot'?0.32+Math.sin(Math.PI*q)*1.1:0.32;
  setBall(ctx,x,z,y);
  if(q>=1)finishFlight(ctx,f);
}
function updateTraining(ctx,dt){
  if(ctx.paused)return; dt*=ctx.speed; var T=ctx.train;
  if(T.kickoffTimer>0){ T.kickoffTimer-=dt; if(T.kickoffTimer<=0)giveKickoff(ctx,T.kickoffTeam); return; }
  if(T.flight){ updateFlight(ctx,dt); return; }
  var mv=getMove(ctx);
  if(T.active&&(mv.x||mv.z)){
    var sp=T.owner===T.active?10.4:11.0; T.active.pos.x=clamp(T.active.pos.x+mv.x*sp*dt,-HL+0.7,HL-0.7); T.active.pos.z=clamp(T.active.pos.z+mv.z*sp*dt,-HW+0.7,HW-0.7);
  }
  if(T.owner&&T.owner.team==='home')T.active=T.owner;
  T.cooldown=Math.max(0,T.cooldown-dt); T.aiShotTimer=Math.max(0,T.aiShotTimer-dt); T.aiTackleTimer=Math.max(0,T.aiTackleTimer-dt); T.tackleTimer=Math.max(0,T.tackleTimer-dt);
  var poss=T.owner?T.owner.team:null;
  if(poss==='away'&&T.owner){
    var ai=T.owner, tx=-HL+2, tz=clamp(ai.pos.z+Math.sin(ctx.time*1.1+ai.idx)*1.2,-9,9);
    var dx=tx-ai.pos.x,dz=tz-ai.pos.z,d=Math.sqrt(dx*dx+dz*dz)||1; var step=Math.min(d,6.3*dt); ai.pos.x+=dx/d*step; ai.pos.z+=dz/d*step;
    if(ai.pos.x<-HL+17&&T.aiShotTimer<=0)takeShot(ctx,'away');
  }
  var chaser={};
  if(poss){ var ds=poss==='home'?'away':'home'; chaser[ds]=nearestOutfield(ctx,ds,ctx.ball.x,ctx.ball.z); }
  for(var i=0;i<ctx.players.length;i++){
    var p=ctx.players[i]; if(p===T.active||p===T.owner)continue;
    var dir=p.team==='home'?1:-1,btx=p.base.x,btz=p.base.z,spd=6.0;
    if(p.isGK){ btx=-dir*(HL-1.25); btz=clamp(ctx.ball.z*0.28,-GOAL_HW*0.82,GOAL_HW*0.82); spd=6.5; }
    else if(chaser[p.team]===p){ btx=ctx.ball.x; btz=ctx.ball.z; spd=8.2; }
    else if(poss===p.team){ btx=p.base.x+dir*(4.5+(/ST|LW|RW/.test(p.role)?2.2:0))+(ctx.ball.x-p.base.x)*0.07; btz=p.base.z+(ctx.ball.z-p.base.z)*0.11+Math.sin(ctx.time*0.9+p.idx)*0.8; }
    else { btx=p.base.x-dir*2.2+(ctx.ball.x-p.base.x)*0.12; btz=p.base.z+(ctx.ball.z-p.base.z)*0.09; }
    btx=clamp(btx,-HL+0.7,HL-0.7); btz=clamp(btz,-HW+0.7,HW-0.7);
    var ddx=btx-p.pos.x,ddz=btz-p.pos.z,dd=Math.sqrt(ddx*ddx+ddz*ddz); if(dd>0.01){var st=Math.min(dd,spd*dt);p.pos.x+=ddx/dd*st;p.pos.z+=ddz/dd*st;}
  }
  if(T.owner&&T.owner.team==='home'&&T.cooldown<=0){
    var mc=chaser.away; if(mc&&dist(mc,T.owner)<1.12&&T.aiTackleTimer<=0){ T.aiTackleTimer=0.85; if(Math.random()<0.28)stealBall(ctx,mc,'被抢断了！'); }
  } else if(T.owner&&T.owner.team==='away'&&T.active&&T.cooldown<=0){
    if(dist(T.active,T.owner)<1.35&&T.tackleTimer<=0){ T.tackleTimer=0.7; if(Math.random()<0.30)stealBall(ctx,T.active,'抢断成功！'); }
  }
  if(T.owner)ownerBall(ctx);
}
function resetTraining(ctx){ startTraining(ctx); ctx.paused=false; syncPauseButton(ctx); }

function updateReplay(ctx,dt){
  if(ctx.paused)return;
  ctx.matchMin=Math.min(90,ctx.matchMin+dt*ctx.speed*1.5);
  while(ctx.nextEvent<ctx.events.length&&ctx.events[ctx.nextEvent].min<=ctx.matchMin){
    var ev=ctx.events[ctx.nextEvent++]; ctx.lastEvent=ev; var side=teamSideOfEvent(ctx,ev);
    if(ev.type==='goal'){ ctx.score[side==='home'?0:1]++; ctx.goalFreeze=1.5; ctx.goalSide=side; ctx.goalX=side==='home'?HL+0.45:-HL-0.45; ctx.goalZ=clamp(ctx.ball.z,-GOAL_HW,GOAL_HW); banner('GOAL! '+(ev.text||''), '',1800); }
    else if(ev.type==='handball')banner(ev.text||'手球','info',1500);
    else banner(ev.text||'', ev.type==='card'?'bad':'info', 1300);
    setEvent((ev.min==null?0:Math.floor(ev.min))+"' "+String(ev.text||'')); renderScoreBlock(ctx);
  }
  if(ctx.goalFreeze>0){ ctx.goalFreeze-=dt; setBall(ctx,ctx.goalX,ctx.goalZ,0.42); }
  if(ctx.matchMin>=90&&!ctx.finished){
    ctx.finished=true; ctx.paused=true; ctx.score=[Number(ctx.result.hg)||0,Number(ctx.result.ag)||0];
    renderScoreBlock(ctx); syncPauseButton(ctx); setEvent('全场结束 · 3D 回放完成 · '+ctx.score[0]+' : '+ctx.score[1]);
  }
  var t=clamp(ctx.matchMin,0,89.999), si=Math.floor(t/SEG_MIN), seg=ctx.segs[si]||ctx.segs[0];
  var q=clamp((t-si*SEG_MIN)/SEG_MIN,0,1), ease=q*q*(3-2*q);
  for(var i=0;i<ctx.players.length;i++){
    var p=ctx.players[i]; var dir=p.team==='home'?1:-1, att=p.team===seg.team, b=p.base, tx=b.x,tz=b.z;
    if(p.isGK){ tx=-dir*(HL-1.25); tz=clamp(ctx.ball.z*0.25,-GOAL_HW*0.8,GOAL_HW*0.8); }
    else if(p===seg.carrier){ tx=b.x+(seg.endX-b.x)*ease; tz=b.z+(seg.endZ-b.z)*ease; }
    else {
      tx=b.x+(att?3.2+2.6*q:-2.0)*dir+(ctx.ball.x-b.x)*0.06;
      tz=b.z+(ctx.ball.z-b.z)*0.10+Math.sin(ctx.time*0.8+p.idx*1.7)*(att?1.15:0.65);
    }
    tx=clamp(tx,-HL+0.7,HL-0.7); tz=clamp(tz,-HW+0.7,HW-0.7);
    var k=1-Math.exp(-(p===seg.carrier?4.2:2.5)*dt); p.pos.x+=(tx-p.pos.x)*k; p.pos.z+=(tz-p.pos.z)*k;
  }
  if(ctx.goalFreeze<=0&&seg.carrier){ var d=seg.team==='home'?1:-1; setBall(ctx,seg.carrier.pos.x+d*0.52,seg.carrier.pos.z,0.32); }
}
function prepareReplay(ctx,result){
  ctx.result=result||{};
  ctx.events=((ctx.result.events)||[]).slice().sort(function(a,b){return (a.min||0)-(b.min||0);});
  ctx.matchMin=0; ctx.nextEvent=0; ctx.score=[0,0]; ctx.finished=false; ctx.paused=false; ctx.goalFreeze=0; ctx.goalX=0; ctx.goalZ=0;
  ctx.homePoss=(ctx.result.stats&&ctx.result.stats.home&&ctx.result.stats.home.poss)||50;
  var goalSeg={}; for(var i=0;i<ctx.events.length;i++){ var e=ctx.events[i]; if(e.type==='goal'&&e.team){var k=Math.floor(clamp(e.min||0,0,89.999)/SEG_MIN); if(!goalSeg[k])goalSeg[k]=e;} }
  ctx.segs=[];
  for(var s=0;s<SEG_COUNT;s++){
    var ev=goalSeg[s],side=null;
    if(ev)side=teamSideOfEvent(ctx,ev);
    else side=((hashInt(ctx.seed+s*97)%100)<ctx.homePoss)?'home':'away';
    var list=ctx.teams[side].list.filter(function(p){return !p.isGK;}), carrier=null;
    if(ev&&ev.pid){for(var j=0;j<list.length;j++)if(list[j].data.pid===ev.pid){carrier=list[j];break;}}
    if(!carrier){
      var pool=list.filter(function(p){return /ST|LW|RW|CAM|LM|RM|CM/.test(p.role);}); if(!pool.length)pool=list;
      carrier=pool[hashInt(ctx.seed+s*131+7)%pool.length];
    }
    var dir=side==='home'?1:-1;
    var endX=dir*(HL-(ev?3.6:12+hashInt(s*31+3)%5));
    var endZ=ev?((hashInt(s*53+5)%100)/100-0.5)*GOAL_HW*1.15:((hashInt(s*59+9)%100)/100-0.5)*10;
    ctx.segs[s]={team:side,carrier:carrier,endX:endX,endZ:endZ};
  }
  setBall(ctx,0,0,0.32); renderScoreBlock(ctx); syncPauseButton(ctx); setEvent('3D 回放开始 · 事件与比分来自本场比赛。');
}
function seekReplay(ctx,val){
  ctx.matchMin=clamp(Number(val)||0,0,90); ctx.score=[0,0]; ctx.nextEvent=ctx.events.length; ctx.goalFreeze=0; ctx.finished=false;
  for(var i=0;i<ctx.events.length;i++){ var e=ctx.events[i]; if((e.min||0)<=ctx.matchMin){ if(e.type==='goal')ctx.score[teamSideOfEvent(ctx,e)==='home'?0:1]++; ctx.nextEvent=i+1; ctx.lastEvent=e; } }
  if(ctx.matchMin>=90){ctx.finished=true;ctx.paused=true;ctx.score=[Number(ctx.result.hg)||0,Number(ctx.result.ag)||0];}
  renderScoreBlock(ctx); syncPauseButton(ctx); setEvent(ctx.matchMin>=90?'全场结束 · 3D 回放完成':'第 '+Math.floor(ctx.matchMin)+' 分钟 · 拖动滑块回看关键事件');
}

function start3D(opts,kind,home,away){
  var canvas=$('match3dCanvas'), stage=$('match3dStage');
  var renderer=new THREE.WebGLRenderer({canvas:canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.75));
  renderer.setClearColor(0x06120d,1);
  var scene=new THREE.Scene(); scene.background=new THREE.Color(0x06120d);
  scene.add(new THREE.HemisphereLight(0xc9e9ff,0x15341f,1.05));
  var sun=new THREE.DirectionalLight(0xffffff,1.15); sun.position.set(-20,38,24); scene.add(sun);
  buildStadium(scene);
  var homeColor=kitColor(home.name,'home'), awayColor=kitColor(away.name,'away'); if(homeColor===awayColor)awayColor=homeColor===0x2f7dff?0xf3efdd:0x2f7dff;
  var teams={home:home,away:away};
  var players=[];
  var hp=buildPlayerMap(scene,home,'home',homeColor), ap=buildPlayerMap(scene,away,'away',awayColor); players=hp.concat(ap);
  var ballMesh=new THREE.Mesh(new THREE.SphereGeometry(0.24,18,12),new THREE.MeshLambertMaterial({color:0xf8f7ef})); scene.add(ballMesh);
  var ballShadow=new THREE.Mesh(new THREE.CircleGeometry(0.28,14),new THREE.MeshBasicMaterial({color:0x00120a,transparent:true,opacity:0.3,depthWrite:false})); ballShadow.rotation.x=-Math.PI/2; scene.add(ballShadow);
  var marker=new THREE.Mesh(new THREE.RingGeometry(0.93,1.11,26),new THREE.MeshBasicMaterial({color:0xffd166,transparent:true,opacity:0.95,side:THREE.DoubleSide,depthWrite:false})); marker.rotation.x=-Math.PI/2; marker.visible=false; scene.add(marker);
  var camera=new THREE.PerspectiveCamera(46,1,0.1,250);
  var ctx={kind:kind,home:home,away:away,result:opts.result||null,rule:opts.rule||null,training:kind==='training',teams:teams,players:players,scene:scene,camera:camera,renderer:renderer,ball:{x:0,z:0,y:0.32},ballMesh:ballMesh,ballShadow:ballShadow,marker:marker,
    cam:{mode:'broadcast',yaw:0,pitch:0.56,dist:50,tx:0,tz:0,ty:0.8},focus:new THREE.Vector3(0,0.8,0),time:0,speed:1,paused:false,finished:false,input:{up:false,down:false,left:false,right:false},keys:{up:false,down:false,left:false,right:false},
    seed:hashInt(String(home.name)+'|'+String(away.name)+'|'+String(opts.rule||'')),onClose:opts.onClose};
  ctx.setSpeed=function(s){ ctx.speed=s; setPressed('data-m3d-speed',s); };
  ctx.setCamera=function(m){ ctx.cam.mode=m; setPressed('data-m3d-camera',m); };
  ctx.pressDir=function(d,on){ if(ctx.input)d&&(ctx.input[d]=!!on); };
  ctx.clearInputs=function(){ for(var k in ctx.input)ctx.input[k]=false; for(var k2 in ctx.keys)ctx.keys[k2]=false; };
  ctx.togglePause=function(){ if(ctx.kind==='replay'&&ctx.finished){ ctx.restart(); ctx.paused=false; } else ctx.paused=!ctx.paused; syncPauseButton(ctx); };
  ctx.action=function(a){ if(ctx.paused)return; if(ctx.kind!=='training')return; if(a==='shoot'){ if(ctx.train.owner&&ctx.train.owner.team==='home')takeShot(ctx,'home'); else attemptTackle(ctx); } else if(a==='pass'){ if(ctx.train.owner&&ctx.train.owner.team==='home')passBall(ctx); else switchUser(ctx); } };
  ctx.restart=function(){ if(ctx.kind==='training')startTraining(ctx); else prepareReplay(ctx,ctx.result); ctx.paused=false; syncPauseButton(ctx); };
  ctx.seek=function(m){ if(ctx.kind==='replay')seekReplay(ctx,m); };
  if(ctx.kind==='training')startTraining(ctx); else prepareReplay(ctx,ctx.result);

  // Mouse / touch camera control.
  var pointers=new Map(), drag=null, pinch=0;
  function pdist(){ var a=[]; pointers.forEach(function(v){a.push(v);}); if(a.length<2)return 0; return Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y); }
  function onDown(ev){ try{canvas.setPointerCapture(ev.pointerId);}catch(e){} pointers.set(ev.pointerId,{x:ev.clientX,y:ev.clientY}); if(pointers.size===1)drag={x:ev.clientX,y:ev.clientY}; else pinch=pdist(); }
  function onMove(ev){ if(!pointers.has(ev.pointerId))return; pointers.set(ev.pointerId,{x:ev.clientX,y:ev.clientY}); if(pointers.size===1&&drag){ var dx=ev.clientX-drag.x,dy=ev.clientY-drag.y; drag={x:ev.clientX,y:ev.clientY}; if(Math.abs(dx)+Math.abs(dy)>0){ ctx.cam.mode='free'; ctx.cam.yaw-=dx*0.006; ctx.cam.pitch=clamp(ctx.cam.pitch+dy*0.004,0.25,1.32); setPressed('data-m3d-camera','free'); } }
    else if(pointers.size===2){ var nd=pdist(); if(pinch&&nd){ ctx.cam.mode='free'; ctx.cam.dist=clamp(ctx.cam.dist*(pinch/nd),24,82); setPressed('data-m3d-camera','free'); } pinch=nd; } }
  function onUp(ev){ pointers.delete(ev.pointerId); pinch=0; if(pointers.size===1){ pointers.forEach(function(v){drag={x:v.x,y:v.y};}); } else drag=null; }
  function onWheel(ev){ ev.preventDefault(); ctx.cam.mode='free'; ctx.cam.dist=clamp(ctx.cam.dist+ev.deltaY*0.03,24,82); setPressed('data-m3d-camera','free'); }
  canvas.addEventListener('pointerdown',onDown); canvas.addEventListener('pointermove',onMove); canvas.addEventListener('pointerup',onUp); canvas.addEventListener('pointercancel',onUp); canvas.addEventListener('wheel',onWheel,{passive:false});
  function resize(){ var w=stage.clientWidth||canvas.clientWidth||window.innerWidth; var h=stage.clientHeight||canvas.clientHeight||window.innerHeight; if(!w||!h)return; renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.75)); renderer.setSize(w,h,false); camera.aspect=w/h; camera.updateProjectionMatrix(); }
  resize();
  var ro=null; if(window.ResizeObserver){ ro=new ResizeObserver(resize); ro.observe(stage); }
  window.addEventListener('resize',resize);

  var disposed=false, raf=0, last=0;
  function syncVisuals(){
    for(var i=0;i<players.length;i++){ var p=players[i]; p.obj.position.set(p.pos.x,0,p.pos.z); }
    ctx.ballMesh.position.set(ctx.ball.x,ctx.ball.y==null?0.32:ctx.ball.y,ctx.ball.z);
    ctx.ballShadow.position.set(ctx.ball.x,0.025,ctx.ball.z);
    if(ctx.kind==='training'&&ctx.train&&ctx.train.active){ marker.visible=true; marker.position.set(ctx.train.active.pos.x,0.055,ctx.train.active.pos.z); } else marker.visible=false;
    if(ctx.kind==='training'&&ctx.train&&ctx.train.active){ ctx.train.active.ring.material.color.set(0xffd166); }
    var shootBtn=DIALOG.querySelector('[data-m3d-action=shoot]'), passBtn=DIALOG.querySelector('[data-m3d-action=pass]');
    if(shootBtn&&ctx.kind==='training'){ var own=ctx.train.owner&&ctx.train.owner.team==='home'; shootBtn.textContent=own?'射门':'抢断'; passBtn.textContent=own?'传球':'切换'; }
  }
  function loop(ts){
    if(disposed)return; raf=requestAnimationFrame(loop);
    var dt=last?Math.min(0.1,Math.max(0,(ts-last)/1000)):0; last=ts; ctx.time+=dt;
    if(ctx.kind==='training')updateTraining(ctx,dt); else updateReplay(ctx,dt);
    $('match3dClock').textContent=ctx.kind==='training'?'训练':fmtClock(ctx.matchMin||0);
    if(ctx.kind==='replay')$('match3dTime').value=ctx.matchMin||0;
    syncVisuals(); updateCamera(ctx,dt); renderer.render(scene,camera);
  }
  ctx.raf=requestAnimationFrame(loop);
  ctx.dispose=function(){
    if(disposed)return; disposed=true;
    cancelAnimationFrame(ctx.raf); if(ro)ro.disconnect();
    window.removeEventListener('resize',resize);
    canvas.removeEventListener('pointerdown',onDown); canvas.removeEventListener('pointermove',onMove); canvas.removeEventListener('pointerup',onUp); canvas.removeEventListener('pointercancel',onUp); canvas.removeEventListener('wheel',onWheel);
    if(DIALOG) DIALOG.querySelectorAll('.m3d-joy .pressed').forEach(function(b){b.classList.remove('pressed');});
    scene.traverse(function(o){ if(o.geometry)o.geometry.dispose(); if(o.material){ if(Array.isArray(o.material))o.material.forEach(function(m){if(m.map)m.map.dispose();m.dispose();}); else { if(o.material.map)o.material.map.dispose(); o.material.dispose(); } }});
    renderer.dispose(); renderer=null;
  };
  // bind keyboard state through active controller (installed after start3D returns)
  return ctx;
}

initShell();

window.Match3D={
  open:open,
  close:close,
  isOpen:isOpen,
  get active(){ return active; },
  classifySwipe:classifySwipe,
  getThree:function(){ return typeof THREE!=='undefined'; }
};
})();
