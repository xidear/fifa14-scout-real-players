/* Headless checks for the replica data + engine. Run: node tests/engine.test.js */
const fs=require('fs'), path=require('path'), assert=require('assert');
const vm=require('vm'); const ctx={window:{},console}; vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(__dirname,'../assets/modern/replica_data.js'),'utf8'),ctx); const D=ctx.window.REPLICA_DATA; const E=require('../assets/modern/engine.js');
const world=E.buildWorld(D); let passed=0;
function ok(cond,msg){assert.ok(cond,msg);passed++;console.log('ok',passed,msg)}
function eq(a,b,msg){assert.deepStrictEqual(a,b,msg);passed++;console.log('ok',passed,msg)}

// 1. DB export identity and known values
eq(D.players.length,32564,'all 32564 players exported'); eq(D.teams.length,631,'631 teams'); eq(D.leagues.length,36,'36 leagues');
const ds=world.players[206058], mb=world.players[186627];eq(ds.name,'Mattia De Sciglio','De Sciglio found');eq(ds.teamId,47,'De Sciglio plays for AC Milan, not Italy');eq(ds.jersey,2,'De Sciglio shirt 2 from DB');eq(ds.pos,'RB','De Sciglio primary pos is RB');eq(ds.attrs.finishing,32,'attr bits parsed (finishing 32)');
eq(mb.teamId,47,'Balotelli is club-linked Milan (not national team)');eq(world.players[158023].teamId,241,'Messi is club-linked Barcelona (not Argentina/World XI)');
const milanNums=D.players.filter(p=>p.teamId===47).map(p=>p.jersey);ok(!milanNums.includes(3)&&!milanNums.includes(6),'Milan 3 and 6 vacant at start');
ok(world.teams[47].rivals.length>0,'Milan has rival data for relationship factor');

// 2. fixture round-robin correctness
const ids=D.leagues.find(l=>l.id===31).teamIds; const fx=E.makeFixtures(ids,42);
eq(fx.length,38,'double round-robin has 38 rounds for 20 teams');
let allpairs=new Map(), appearances={}; for(const rd of fx){let seen=new Set();for(const m of rd){assert.ok(!seen.has(m[0])&&!seen.has(m[1]),'each team at most once per round');seen.add(m[0]);seen.add(m[1]);appearances[m[0]]=(appearances[m[0]]||0)+1;appearances[m[1]]=(appearances[m[1]]||0)+1; allpairs.set(Math.min(m[0],m[1])+':'+Math.max(m[0],m[1]),(allpairs.get(Math.min(m[0],m[1])+':'+Math.max(m[0],m[1]))||0)+1)}}
ok(appearances[47]===38,'Milan plays 38 fixtures');ok([...allpairs.values()].every(v=>v===2),'each pair meets home and away');

// 3. start career and number windows
let st=E.startCareer(world,47,{seed:20261225});eq(st.week,0,'career starts before round 1');ok(E.numberWindow(st).open,'number window is open at start');ok(E.transferWindow(st).open,'summer transfer window is open at start');eq(st.squads[47].length,30,'Milan squad from DB');
ok(!st.squads[47].includes(999999),'unknown not in squad');
let pz=st.squads[47].map(id=>world.players[id]).find(p=>p.jersey===11);ok(!!pz,'found #11 to test number change');
let cn=E.changeNumber(world,st,47,pz.id,10);ok(cn.ok,'can move #11 to vacant #10 in summer number window');eq(E.getJersey(st,world.players[pz.id]),10,'jersey override stored');
let r3=E.changeNumber(world,st,47,pz.id,3);ok(!r3.ok,'cannot use reserved 3');
let r2=E.changeNumber(world,st,47,pz.id,2);ok(!r2.ok,'built-in Milan #2 protection stops ordinary squad number takeover');
let rswap=E.changeNumber(world,st,47,pz.id,45);ok(rswap.ok,'can swap with team-mate 45');eq(E.getJersey(st,world.players[186627]),10,'Balotelli receives swapped number 10');
let stClosed=E.startCareer(world,47,{seed:1}); stClosed.week=10; ok(!E.numberWindow(stClosed).open,'number window closes outside summer/winter window'); ok(!E.changeNumber(world,stClosed,47,206058,7).ok,'change rejected when window closed');

// 4. value model factors and transfer flow
let st2=E.startCareer(world,47,{seed:77});st2.budgetM=500; const messi=world.players[158023]; const bd=E.valueBreakdown(world,st2,messi,47);
ok(bd.total>10&&bd.base>0&&bd.perf.factor>=0.8,'value breakdown present and positive');
eq(bd.total,Math.round(bd.base*bd.perf.factor*bd.relationship.factor*bd.urgency.factor*bd.willingness.factor*10)/10,'value total equals rounded product of five factors');
let low=E.attemptBuy(world,st2,158023,1,Math.random); ok(!low.ok,'very low bid rejected');
let buy=E.attemptBuy(world,st2,158023,500,Math.random); ok(buy.ok,'large bid accepted'); ok(st2.squads[47].includes(158023),'bought player joined squad'); eq(E.playerTeamOf(world,st2,158023),47,'playerTeam override stored'); eq((st2.stats[158023]||{}).apps||0,0,'stats object remains readable/optional');
let st3=E.startCareer(world,47,{seed:99});st3.week=1; let offs=E.generateOffers(world,st3,E.mulberry32(123)); ok(offs.length===1,'incoming offer generated in open window'); let ro=offs[0]; let ask=Math.round(ro.amount*10)/10; let resp=E.respondToOffer(world,st3,ro.id,ask,Math.random); ok(resp.ok,'custom asking price accepted at buyer amount');ok(ro.status==='accepted','offer marked accepted');

// 5. full season, injuries, ratings, next-season rollover
let st4=E.startCareer(world,47,{seed:20261225}); let rng=E.mulberry32(7); let injuries=0; while(st4.week<st4.fixtures.length){let rr=E.advanceWeek(world,st4,rng);injuries+=rr.injuries.length}
ok(!!st4.seasonEnd,'season end reached after final round');ok(injuries>=60,'the season has many injuries, not FIFA14 sparse ('+injuries+')');
ok(st4.seasonEnd.count===32564,'season review covers all 32564 players');ok(st4.seasonEnd.changes.length>0,'Milan players got rating changes');
ok(Object.keys(st4.ratingOffset).length>1000,'rating offsets persisted for a wide player set');
let man=E.startCareer(world,47,{seed:42});let rng2=E.mulberry32(9);let nil=null;while(man.week<man.fixtures.length)nil=E.advanceWeek(world,man,rng2); let oldYear=man.seasonStartYear; let okNext=E.startNextSeason(world,man,E.mulberry32(55));ok(okNext,'next season starts');eq(man.seasonStartYear,oldYear+1,'year increments for year-aware rules');eq(man.seasonEnd,null,'seasonEnd cleared');eq(man.week,0,'week resets');ok(Object.keys(man.injuries).length===0,'injuries cleared in pre-season');ok(E.currentRulebook(man).from===2013,'2014/15 still uses the 2013-era handball interpretation');man.seasonStartYear=2017;ok(E.currentRulebook(man).from===2017,'2017/18 switches to deliberate/non-natural arm rule');man.seasonStartYear=2020;ok(E.currentRulebook(man).from===2020,'2020/21 has modern five-sub/arm-position rules');man.seasonStartYear=2021;ok(E.currentRulebook(man).from===2021,'2021/22 strict arm outline rule');
console.log('\nPASS',passed,'checks');
