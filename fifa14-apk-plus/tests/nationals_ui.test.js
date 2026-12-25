const fs=require('fs'),path=require('path'),assert=require('assert');
const {JSDOM}=require('/Users/xidear/Projects/fifa14-replica/work/domtest/node_modules/jsdom');
const root=path.join(__dirname,'..','assets','modern');
const dom=new JSDOM(fs.readFileSync(path.join(root,'index.html'),'utf8'),{url:'http://localhost/',runScripts:'outside-only',pretendToBeVisual:true});
const w=dom.window;
if(!w.HTMLDialogElement.prototype.showModal){w.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','');this.dispatchEvent(new w.Event('open'))};w.HTMLDialogElement.prototype.close=function(){if(!this.hasAttribute('open'))return;this.removeAttribute('open');this.dispatchEvent(new w.Event('close'))}}
let errors=[]; const origErr=w.console.error; w.console.error=function(){errors.push([...arguments].join(' '))};
for(const f of ['engine.js','replica_data.js','match3d.js','nations.js','native_sync.js','app.js']) w.eval(fs.readFileSync(path.join(root,f),'utf8'));
const doc=w.document,q=s=>doc.querySelector(s),tick=()=>new Promise(r=>setTimeout(r,0));
(async()=>{
 assert.equal(q('#start').hidden,false,'start screen shown'); q('[data-act=start-new]').click(); await tick();
 assert.equal(q('#app').hidden,false,'app shown after starting');
 for(const tab of ['overview','squad','tactics','transfers','scouts','medical','fixtures','table','competitions','nationals','club','about']){q('[data-act=tab][data-tab='+tab+']').click();await tick();assert.ok((q('#screen').textContent||'').length>100,'screen '+tab+' has content')}
 q('[data-act=tab][data-tab=nationals]').click(); await tick(); let txt=q('#screen').textContent;
 assert.ok(txt.includes('国家队')&&txt.includes('2026 世界杯')&&txt.includes('64 队')&&txt.includes('大名单 23 / 23'),'national tab renders country select, 23-man squad and 64-team World Cup card');
 assert.ok(doc.querySelectorAll('[data-act=nat-toggle]').length>=20,'candidate squad toggles exist');
 const t0=q('[data-act=nat-toggle]'),pid=t0.getAttribute('data-pid'); t0.click(); await tick(); assert.ok(q('#screen').textContent.includes('大名单 22 / 23'),'removing one player updates count to 22');
 q('[data-act=nat-toggle][data-pid="'+pid+'"]').click(); await tick(); assert.ok(q('#screen').textContent.includes('大名单 23 / 23'),'adding the same player restores 23');
 q('[data-act=nat-cup-start][data-cup=wc2026]').click(); await tick(); assert.ok(q('#screen').textContent.includes('模拟本轮（32 场）'),'World Cup starts with 32 first-round ties');
 for(let i=0;i<6;i++){const b=q('[data-act=nat-cup-next]'); assert.ok(b,'round '+(i+1)+' next button'); b.click(); await tick();}
 assert.ok(q('#screen').textContent.includes('夺冠'),'six clicks complete the 64-team World Cup and show a champion'); assert.ok(!q('[data-act=nat-cup-next]'),'next-round button disappears after champion');
 const jp=w.Nations.ROWS.find(r=>r.name==='Japan').nat, sel=q('#natSelect'); sel.value=String(jp); sel.dispatchEvent(new w.Event('change',{bubbles:true})); await tick();
 assert.ok(q('#screen').textContent.includes('Japan')&&q('#screen').textContent.includes('亚洲'),'changing country rerenders Japan as the active national team');
 assert.equal(errors.length,0,'no console errors: '+errors.join('; ')); console.log('UI national-team smoke PASS');
})().catch(e=>{console.error(e.stack||e);process.exit(1)});