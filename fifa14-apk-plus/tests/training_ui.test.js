const fs=require('fs'),path=require('path'),assert=require('assert');
const {JSDOM}=require('/Users/xidear/Projects/fifa14-replica/work/domtest/node_modules/jsdom');
const root=path.join(__dirname,'..','assets','modern'); const dom=new JSDOM(fs.readFileSync(path.join(root,'index.html'),'utf8'),{url:'http://localhost/',runScripts:'outside-only',pretendToBeVisual:true}); const w=dom.window;
if(!w.HTMLDialogElement.prototype.showModal){w.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','');this.dispatchEvent(new w.Event('open'))};w.HTMLDialogElement.prototype.close=function(){if(!this.hasAttribute('open'))return;this.removeAttribute('open');this.dispatchEvent(new w.Event('close'))}}
let errors=[]; w.console.error=function(){errors.push([...arguments].join(' '))}; for(const f of ['engine.js','replica_data.js','match3d.js','nations.js','native_sync.js','app.js']) w.eval(fs.readFileSync(path.join(root,f),'utf8'));
const doc=w.document,q=s=>doc.querySelector(s),tick=()=>new Promise(r=>setTimeout(r,0));
(async()=>{
 q('[data-act=start-new]').click(); await tick(); assert.equal(q('#app').hidden,false,'new career opened');
 q('[data-act=tab][data-tab=medical]').click(); await tick(); let txt=q('#screen').textContent;
 assert.ok(txt.includes('每周训练专项')&&txt.includes('训练质量'),'训练医疗 page shows weekly programmes and a training-quality readout');
 for(const label of ['跑位','配合','套边','无球跑位','阵型保持','主动逼抢','主动收缩']) assert.ok(txt.includes(label),'training choice '+label+' is present');
 assert.equal(doc.querySelectorAll('[data-act=training-drill]').length,8,'balanced + 7 programme buttons rendered');
 q('[data-act=training-drill][data-drill=linkup]').click(); await tick();
 assert.equal(q('[data-act=training-drill][data-drill=linkup]').getAttribute('aria-pressed'),'true','selected 配合 button becomes pressed');
 let saved=JSON.parse(w.localStorage.getItem('fifa14replica.career.v1')); assert.equal(saved.trainingDrill,'linkup','selection persisted'); assert.ok(q('#screen').textContent.includes('本季已累计 0 周'),'no weeks counted before advancing');
 q('[data-act=tab][data-tab=overview]').click(); await tick(); const adv=q('[data-act=advance]'); assert.ok(adv,'overview has advance button'); assert.ok(!q('[data-act=match3d-play]'),'3D training moved out of overview into manager-mode training'); adv.click(); await tick(); let guard=0;
 while(q('#modal').open&&guard<5){ const f=q('#modalForm'); assert.ok(f,'modal has form'); f.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true})); await tick(); guard++; }
 assert.ok(!q('#modal').open,'advance/report dialog flow closed'); saved=JSON.parse(w.localStorage.getItem('fifa14replica.career.v1')); assert.equal(saved.trainingWeeks.linkup,1,'one UI advance credited one 配合 training week');
 q('[data-act=tab][data-tab=medical]').click(); await tick(); assert.ok(q('#screen').textContent.includes('本季已累计 1 周'),'medical page reflects the accumulated week');
 q('[data-act=tab][data-tab=medical]').click(); await tick(); assert.ok(q('[data-act=match3d-play]'),'3D training entry sits inside manager-mode 训练'); q('[data-act=match3d-play]').click(); await tick(); assert.ok(w.Match3D.isOpen(),'3D training dialog opened');
 assert.ok(q('#match3dHint').textContent.includes('手势区上滑射门'),'training instructions explain the gesture pad'); const pad=q('#match3dSwipe'); assert.ok(pad,'dedicated swipe pad exists'); assert.ok(pad.textContent.includes('上滑 射门')&&pad.textContent.includes('左右 / 下 滑 = 传球'),'pad clearly separates shot and pass gestures');
 let active=w.Match3D.active; assert.ok(active.training,'fallback active context is a training session'); let calls=[]; active.action=function(a){calls.push(a)};
 function swipe(dx,dy,id){let a=new w.Event('pointerdown');a.clientX=600;a.clientY=500;a.pointerId=id||11;pad.dispatchEvent(a);let b=new w.Event('pointerup');b.clientX=600+dx;b.clientY=500+dy;b.pointerId=id||11;pad.dispatchEvent(b);} 
 swipe(0,-30); assert.deepEqual(calls,['shoot'],'pad up-swipe invokes shot'); calls=[]; swipe(-40,0); assert.deepEqual(calls,['pass'],'pad left-swipe invokes pass'); calls=[]; swipe(40,0); assert.deepEqual(calls,['pass'],'pad right-swipe invokes pass'); calls=[]; swipe(0,40); assert.deepEqual(calls,['pass'],'pad down-swipe invokes pass'); calls=[]; swipe(6,5); assert.deepEqual(calls,[],'a tiny movement is ignored, not guessed');
 assert.ok(errors.length===0,'no console errors: '+errors.join('; ')); console.log('UI training programmes + swipe pad smoke PASS');
})().catch(e=>{console.error(e.stack||e);process.exit(1)});