const fs=require('fs'),path=require('path'),assert=require('assert');
const {JSDOM}=require('/Users/xidear/Projects/fifa14-replica/work/domtest/node_modules/jsdom');
const root=path.join(__dirname,'..','assets','modern');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const dom=new JSDOM(html,{url:'http://localhost/',runScripts:'outside-only',pretendToBeVisual:true}); const w=dom.window;
if(!w.HTMLDialogElement.prototype.showModal){w.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','');this.dispatchEvent(new w.Event('open'))};w.HTMLDialogElement.prototype.close=function(){if(!this.hasAttribute('open'))return;this.removeAttribute('open');this.dispatchEvent(new w.Event('close'))}}
let errors=[]; w.console.error=function(){errors.push([...arguments].join(' '))};
for(const f of ['engine.js','replica_data.js','match3d.js','nations.js','native_sync.js']) w.eval(fs.readFileSync(path.join(root,f),'utf8'));
const E=w.Engine,D=w.REPLICA_DATA,world=E.buildWorld(D); let st=E.startCareer(world,47,{seed:123}); E.quickSimToEnd(world,st,E.mulberry32(888));
const ai=st.transfers.filter(t=>t.fromTeam!==47&&t.toTeam!==47); assert.ok(ai.length>=120,'generated '+ai.length+' AI deals');
w.localStorage.setItem('fifa14replica.career.v1',JSON.stringify(st));
w.eval(fs.readFileSync(path.join(root,'app.js'),'utf8'));
const q=s=>w.document.querySelector(s),tick=()=>new Promise(r=>setTimeout(r,0));
(async()=>{
 assert.ok(q('[data-act=resume]'),'start screen shows saved season with AI transfers'); q('[data-act=resume]').click(); await tick();
 assert.equal(q('#app').hidden,false,'app resumes');
 q('[data-act=tab][data-tab=transfers]').click(); await tick(); let txt=q('#screen').textContent;
 assert.ok(txt.includes('其他俱乐部转会动态'),'transfer tab has a dedicated other-club transfer feed');
 assert.ok(txt.includes('本季 '+ai.length+' 笔'),'feed shows the actual season AI deal count');
 const det=q('#screen details'); assert.ok(det,'AI feed is a details element'); det.open=true; let t2=q('#screen').textContent;
 const first=ai[ai.length-1]; const p=world.players[first.playerId];
 assert.ok(t2.includes(p.name)&&t2.includes(world.teams[first.fromTeam].name)&&t2.includes(world.teams[first.toTeam].name),'expanding the feed shows latest deal: '+p.name);
 assert.ok(t2.includes('本季')&&t2.includes('最近 12 笔'),'feed gives count and explains latest-12 scope');
 q('[data-act=tab][data-tab=overview]').click(); await tick(); const nt=q('#screen .newslist');
 assert.ok(nt&&!nt.textContent.includes(p.name+' · '+world.teams[first.fromTeam].name+' → '+world.teams[first.toTeam].name),'overview normal news excludes flood of AI-transfer items');
 assert.equal(errors.length,0,'no console errors: '+errors.join('; ')); console.log('UI AI-transfer feed smoke PASS, deals '+ai.length);
})().catch(e=>{console.error(e.stack||e);process.exit(1)});