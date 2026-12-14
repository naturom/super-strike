import {test} from 'node:test';
import assert from 'node:assert/strict';
import {MAPS,footprint,solidTop,solidBottom,intersects,DOG_RULES,TREX_RULES,DT} from '@sirocco/shared';
import {Simulation} from '../apps/server/src/simulation';
import {TrexNavigation} from '../apps/server/src/trex-navigation';

test('indexed navigation preserves exact floor, water and obstacle checks on every map',()=>{
 let seed=4093;const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/2**32);
 for(const map of Object.values(MAPS))for(const profile of [DOG_RULES,TREX_RULES]){
  const nav=new TrexNavigation(map.solids,map,profile),b=nav.bounds;
  for(let n=0;n<400;n++){const x=b.minX+profile.radius+random()*(b.maxX-b.minX-profile.radius*2),z=b.minZ+profile.radius+random()*(b.maxZ-b.minZ-profile.radius*2);
   const floors=map.solids.filter(s=>s.kind==='floor'&&footprint({x,z},s,profile.radius));
   const levels=floors.map(s=>solidTop(s,{x,z}));
   if(!floors.some(s=>solidBottom(s,{x,z})<=0&&footprint({x,z},s,.001)))levels.push(0);
   const y=levels.sort((a,b)=>Math.abs(a)-Math.abs(b)).find(y=>
    (!map.water||y+profile.height>map.water.level+.02)&&
    !map.solids.some(s=>intersects({x,z,y:y+.012},s,profile.height,profile.radius)));
   assert.deepEqual(nav.point(x,z),y===undefined?undefined:{x,y,z},map.id);
  }
 }
});
test('cold cave searches share a bounded fair budget and produce the same valid route as a synchronous search',()=>{
 const map=MAPS.caverns,nav=new TrexNavigation(map.solids,map,{height:.8,radius:.26,cell:.8,maxStep:.4}),from=map.spawns.red[0],to=map.spawns.blue[0],jobs=Array.from({length:6},()=>nav.request(from,to));assert.ok(jobs.every(j=>!j.done&&j.iterations===0));
 assert.equal(nav.work(0,Infinity,6),6);assert.ok(jobs.every(j=>j.iterations===1),'each dog gets work before any gets a second turn');assert.equal(nav.work(0,Infinity,24),0,'a tick cannot spend its work budget twice');
 let tick=0;while(jobs.some(j=>!j.done)){assert.ok(++tick<800,'queued routes eventually complete');assert.ok(nav.work(tick,Infinity,24)<=24);}
 const expected=nav.path(from,to);assert.ok(expected.length>50);for(const job of jobs){assert.deepEqual(job.route,expected);for(let i=1;i<job.route.length;i++)assert.ok(nav.clear(job.route[i-1],job.route[i]));}
 const cancelled=nav.request(from,to);nav.cancel(cancelled);assert.equal(nav.work(++tick,Infinity,24),0);assert.deepEqual(cancelled.route,[]);
 const pending=nav.request(from,to);nav.clearWork();assert.equal(pending.done,true);assert.equal(nav.work(++tick,Infinity,24),0);
});

test('a live dog can follow players up and down the tunnel stairs and the Depot catwalk',()=>{
 for(const [map,base,top,yaw] of [
  ['dunes',{x:-22.8,y:.3,z:-11.4},{x:-22.8,y:3.2,z:-1.6},Math.PI],
  ['relay',{x:-19.4,y:0,z:0},{x:0,y:2.8,z:0},-Math.PI/2],
 ] as const){
  const sim=new Simulation(map),owner=sim.add('owner','Owner'),enemy=sim.add('enemy','Enemy');
  Object.assign(owner,base,{yaw});Object.assign(enemy,top);
  const dog=sim.companions.deploy(owner,0,[owner,enemy]);assert.ok(dog,map);
  let tick=0;
  for(const goal of [top,base]){
   Object.assign(enemy,goal);
   let hit=false;
   for(let i=0;i<250&&!hit;i++){
    const last=dog.y;
    sim.companions.step(++tick*DT*1000,[owner,enemy],()=>hit=true,()=>{});
    assert.ok(Math.abs(last-dog.y)<=.4001);
   }
   assert.ok(hit,map+' could not reach '+JSON.stringify(goal));
   assert.ok(Math.abs(dog.y-goal.y)<.41);
  }
 }
});
test('two levels at one position are separate and ladders do not connect them',()=>{
 const map=MAPS.relay,nav=new TrexNavigation(map.solids,map,{...DOG_RULES,cell:.8,maxStep:.4});
 const lower=nav.point(0,0,0)!,upper=nav.point(0,0,2.8)!;
 assert.equal(lower.y,0);assert.ok(Math.abs(upper.y-2.8)<.01);assert.ok(!nav.clear(lower,upper));
 assert.ok(nav.path(lower,upper).length>10,'must walk around to the stairs');
 const raised=new TrexNavigation([{x:0,z:0,y:6.9,w:4,h:.2,d:4,kind:'floor'}],map);
 assert.deepEqual(raised.path(lower,{...lower,y:7}),[]);
});
test('creatures pursue beyond the old range and skip a closer inaccessible player',()=>{
 const sim=new Simulation('island');sim.solids=[];
 const owner=sim.add('owner','Owner'),enemy=sim.add('enemy','Enemy'),perched=sim.add('perched','Perched');
 Object.assign(owner,{x:-40,z:0,y:0,yaw:-Math.PI/2});
 Object.assign(enemy,{x:40,z:0,y:0});Object.assign(perched,{team:enemy.team,x:-30,z:0,y:9});
 const dog=sim.companions.deploy(owner,0,[owner]),mech=sim.wildlife.summon(owner,0,[owner]);
 assert.ok(dog&&mech);
 const reached=new Set<string>();
 for(let i=1;i<=700&&reached.size<2;i++){
  for(const group of [sim.companions,sim.wildlife])group.step(i*DT*1000,[perched,enemy],(victim,actor)=>{
   assert.equal(victim.id,enemy.id);reached.add(actor.id);
  },()=>{});
 }
 assert.deepEqual(reached,new Set([dog.id,mech.id]));
});
test('the large unit rounds the narrow cavern corner on a full pursuit',()=>{
 const sim=new Simulation('caverns'),owner=sim.add('a','Owner'),enemy=sim.add('b','Enemy');
 Object.assign(owner,MAPS.caverns.spawns.red[0]);Object.assign(enemy,MAPS.caverns.spawns.blue[0]);
 assert.ok(sim.wildlife.summon(owner,0,[owner]));
 let hit=false;
 for(let i=1;i<=950&&!hit;i++)sim.wildlife.step(i*DT*1000,[enemy],()=>hit=true,()=>{});
 assert.ok(hit);
});
