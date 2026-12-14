import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {ShotFlight} from '../apps/web/components/shot-flight';
import {FIRST_PERSON_SHOT_LAYER,heldShotOrigin,weaponMuzzlePosition} from '../apps/web/components/shot-origin';
import {MUZZLE_Z} from '../apps/web/components/weapon-models';
import {firstPersonHold} from '../apps/web/components/first-person-hold';
import {WorldArt,disposeGroup} from '../apps/web/components/world';
import {animateHands} from '../apps/web/components/held-equipment';
import {AVATARS,MAPS,wallDistance,type Weapon} from '@sirocco/shared';
import {mirrorTraceHit,spawnMirrorMounts} from '../apps/web/components/spawn-mirrors';
import {Arena} from '../apps/web/components/arena';
import {SniperScope,scopeFov} from '../apps/web/components/sniper-scope';
import {buildAvatar} from '../apps/web/components/avatar-models';
import {equipAvatarModel} from '../apps/web/components/avatar-equipment';
import {animateAvatarMotion} from '../apps/web/components/avatar-motion';

test('tracers project exactly onto every held muzzle across FOV, aspect and animated poses',()=>{
 for(const aspect of [1,16/9,21/9])for(const fov of [76,68])for(const weapon of Object.keys(MUZZLE_Z) as (keyof typeof MUZZLE_Z)[])for(const recoil of [0,.065]){
  const view=new THREE.PerspectiveCamera(65,aspect,.025,8),world=new THREE.PerspectiveCamera(fov,aspect,.06,350);
  world.position.set(31,4.2,-17);world.rotation.set(-.35,1.7,.02,'YXZ');
  const hold=firstPersonHold(weapon),gun=new THREE.Group();gun.position.set(hold.position[0],hold.position[1],hold.position[2]+recoil);gun.scale.setScalar(.75);gun.rotation.set(hold.pitch+.03,hold.yaw,-.015);
  const origin=heldShotOrigin(gun,weapon,view,world),screen=origin.clone().project(world),muzzle=gun.localToWorld(new THREE.Vector3(0,.035,MUZZLE_Z[weapon])).project(view);
  assert.ok(Math.hypot(screen.x-muzzle.x,screen.y-muzzle.y)<1e-10,`${weapon}: tracer detached from barrel`);
  assert.ok(screen.z>-1&&screen.z<1,'origin must stay in front of the near plane');
  const inView=gun.localToWorld(new THREE.Vector3(0,.035,MUZZLE_Z[weapon])).applyMatrix4(view.matrixWorldInverse),inWorld=origin.clone().applyMatrix4(world.matrixWorldInverse);
  assert.ok(Math.abs(inWorld.z-inView.z)<1e-10,'camera conversion must preserve muzzle depth, not copy incompatible NDC depths');
 }
});

test('actual barrel sockets drive tracers for every avatar, weapon and animated hand offset',()=>{
 const before=globalThis.document,load=THREE.TextureLoader.prototype.load,ctx=new Proxy({createImageData:(w:number,h:number)=>({data:new Uint8ClampedArray(w*h*4)})},{get:(o,k)=>k in o?o[k as keyof typeof o]:()=>{}});
 globalThis.document={createElement:()=>({getContext:()=>ctx})} as unknown as Document;THREE.TextureLoader.prototype.load=function(){return new THREE.Texture();};
 const art=Object.create(WorldArt.prototype) as WorldArt;art.materials=[];art.textures=[];
 try{
  for(const avatar of AVATARS)for(const weapon of Object.keys(MUZZLE_Z) as Weapon[]){
   const model=art.weapon(weapon,true,false,avatar.id),root=new THREE.Group(),view=new THREE.PerspectiveCamera(65,16/9,.025,8),world=new THREE.PerspectiveCamera(76,16/9,.06,350),hold=firstPersonHold(weapon);root.add(model);root.scale.setScalar(.75);root.position.fromArray(hold.position);root.rotation.set(hold.pitch,hold.yaw,0);world.position.set(12,5,-30);world.rotation.set(-.2,.8,.01,'YXZ');
   for(const reload of [0,.2,.48,.85]){
    animateHands(model,weapon,{reload,plant:0,throwProgress:0});const slide=model.getObjectByName('slide');if(slide)slide.position.z=reload*.04;
    const muzzle=model.getObjectByName('muzzle')!;assert.ok(muzzle,'each actual weapon must supply its bore-face socket');
    const rendered=muzzle.getWorldPosition(new THREE.Vector3()),origin=heldShotOrigin(model,weapon,view,world),screen=origin.clone().project(world),expected=rendered.clone().project(view);
    assert.ok(Math.hypot(screen.x-expected.x,screen.y-expected.y)<1e-9,`${avatar.id} ${weapon}: use the visible gun, including hand lift/reload/slide offsets`);
    assert.ok(Math.abs(origin.clone().applyMatrix4(world.matrixWorldInverse).z-rendered.clone().applyMatrix4(view.matrixWorldInverse).z)<1e-9);
    assert.ok(weaponMuzzlePosition(model,weapon).distanceTo(rendered)<1e-9,'world/reflected weapon reports must use the same actual muzzle');
    if(reload===0){
     const behind=muzzle.localToWorld(new THREE.Vector3(0,0,.10)).project(view),start=rendered.clone().project(view),axis=new THREE.Vector2(start.x-behind.x,start.y-behind.y).normalize(),aim=new THREE.Vector2(-start.x,-start.y).normalize();
     assert.ok(axis.dot(aim)>1-1e-8,`${avatar.id} ${weapon}: the barrel must point along the visible tracer toward the crosshair`);
    }
   }
   // A weapon switch must resolve the explicitly selected model, never an older
   // hidden gun's socket elsewhere under the common viewmodel root.
   const hidden=art.weapon('pistol',true,false,avatar.id);hidden.visible=false;root.add(hidden);const beforeSwitch=weaponMuzzlePosition(model,weapon);hidden.position.set(2,2,2);assert.ok(weaponMuzzlePosition(model,weapon).distanceTo(beforeSwitch)<1e-9);
   disposeGroup(root);
  }
 }finally{art.destroy();globalThis.document=before;THREE.TextureLoader.prototype.load=load;}
});

test('close shots stop at either mirror, without a backwards reflection or a detached overlay',()=>{
 for(const m of spawnMirrorMounts('dunes'))for(const gap of [.3,.85,1.15,3])for(const angle of [-.35,0,.35]){
  const normal=new THREE.Vector3(Math.sin(m.rotation),0,Math.cos(m.rotation));
  const center=new THREE.Vector3(m.x,m.y,m.z);
  const from=center.clone().addScaledVector(normal,gap);
  const camera=new THREE.PerspectiveCamera(76,16/9,.06,350),view=new THREE.PerspectiveCamera(65,16/9,.025,8);
  camera.position.copy(from);camera.rotation.y=m.rotation+angle;
  const direction=camera.getWorldDirection(new THREE.Vector3());
  const wall=from.clone().addScaledVector(direction,wallDistance(from,direction,MAPS.dunes.solids));
  const glass=from.clone().addScaledVector(direction,-gap/direction.dot(normal));
  assert.ok(wall.distanceTo(glass)>.02);
  assert.equal(mirrorTraceHit('dunes',from,from.clone().lerp(glass,.95)),undefined,'nearer hits stay in front');
  assert.equal(mirrorTraceHit('relay',from,wall),undefined);
  const offset=new THREE.Vector3(0,m.height,0);
  assert.equal(mirrorTraceHit('dunes',from.clone().add(offset),wall.clone().add(offset)),undefined);
  const body=new THREE.Group(),held=new THREE.Group(),gun=new THREE.Group(),scene=new THREE.Scene();
  held.name='equippedWeapon';body.add(held);body.position.copy(from);body.quaternion.copy(camera.quaternion);
  held.position.set(.16,-.21,-.1);gun.position.set(.32,-.22,-.7);
  const arena=Object.create(Arena.prototype) as Arena;
  const traces:{object:THREE.Line;flight?:ShotFlight}[]=[];
  Object.assign(arena,{mapId:'dunes',id:'me',avatars:new Map([['me',body]]),gunKind:'rifle',flash:new THREE.Group(),gunModels:new Map([['rifle',gun]]),camera,viewCamera:view,scene,traces,audio:{shot:()=>{}}});
  // During a strafe the predicted eye can be ahead of the rendered camera.
  const drift=new THREE.Vector3(normal.z,0,-normal.x).multiplyScalar(angle*.3);
  const eventStart=from.clone().add(drift),eventEnd=wall.clone().add(drift);
  arena.combat({id:1,type:'shot',shooter:'me',team:m.team,weapon:'rifle',from:eventStart,to:eventEnd},true);
  assert.ok(eventEnd.equals(wall.clone().add(drift)),'the simulation hit is unchanged');
  const update=arena['updateShotTraces'].bind(arena);
  update(1000);
  const [local,world]=traces,first=local.flight!,reflected=world.flight!;
  const projected=first.origin.clone().project(camera),screen=weaponMuzzlePosition(gun,'rifle').project(view);
  assert.ok(Math.hypot(projected.x-screen.x,projected.y-screen.y)<1e-6);
  assert.ok(first.direction.dot(normal)<0,'screen streak travels toward the glass');
  assert.ok(first.direction.dot(direction)>0,'an angled shot cannot travel back toward the camera');
  assert.ok(first.target.distanceTo(glass)<1e-6&&reflected.target.distanceTo(glass)<1e-6);
  const muzzle=weaponMuzzlePosition(held,'rifle');
  assert.equal(world.object.visible,muzzle.clone().sub(center).dot(normal)>0);
  if(world.object.visible)assert.ok(reflected.origin.distanceTo(muzzle)<1e-6);
  else assert.equal(reflected.distance,0,'no segment behind the mirror');
  update(Infinity);
 }
});

test('a scoped AWP shot keeps both zoom levels and still anchors to the barrel',()=>{
 for(const level of [1,2] as const)for(const predicted of [true,false]){
 const arena=Object.create(Arena.prototype) as Arena,camera=new THREE.PerspectiveCamera(scopeFov(level),16/9,.06,350),view=new THREE.PerspectiveCamera(65,16/9,.025,8),gun=new THREE.Group(),model=new THREE.Group(),muzzle=new THREE.Object3D(),scene=new THREE.Scene();
 muzzle.name='muzzle';muzzle.position.set(0,.035,-1.149);model.position.y=.06;model.add(muzzle);gun.add(model);gun.position.set(.32,-.25,-.72);gun.scale.setScalar(.75);gun.visible=false;
 const traces:{object:THREE.Line;localWeapon?:Weapon}[]=[],scope=new SniperScope();scope.level=level;
 Object.assign(arena,{id:'local',avatars:new Map(),gunKind:'marksman',flash:new THREE.Group(),gun,gunModels:new Map([['marksman',model]]),camera,viewCamera:view,scene,traces,scope,shownScope:level,callbacks:{scope:()=>assert.fail('a shot must not reset zoom')},audio:{shot:()=>{}}});
 arena.combat({id:1,type:'shot',shooter:'local',team:'red',weapon:'marksman',from:{x:0,y:0,z:0},to:{x:0,y:0,z:-50}},predicted);
 assert.equal(camera.fov,scopeFov(level));assert.equal(scope.level,level);assert.equal(traces[0].localWeapon,'marksman','the hidden scope view must not force a shot from the player eye');
 const origin=new THREE.Vector3().fromBufferAttribute(traces[0].object.geometry.attributes.position,0),screen=origin.project(camera),expected=muzzle.getWorldPosition(new THREE.Vector3()).project(view);
 assert.ok(Math.hypot(screen.x-expected.x,screen.y-expected.y)<1e-6);
 for(const trace of traces){trace.object.geometry.dispose();(trace.object.material as THREE.Material).dispose();}
 }
});

test('shots leave each animated muzzle once, then keep their world path during turns and weapon switches',()=>{
 const before=globalThis.document,load=THREE.TextureLoader.prototype.load,ctx=new Proxy({createImageData:(w:number,h:number)=>({data:new Uint8ClampedArray(w*h*4)})},{get:(o,k)=>k in o?o[k as keyof typeof o]:()=>{}});
 globalThis.document={createElement:()=>({getContext:()=>ctx})} as unknown as Document;THREE.TextureLoader.prototype.load=function(){return new THREE.Texture();};
 const art=Object.create(WorldArt.prototype) as WorldArt;art.materials=[];art.textures=[];
 type Trace={object:THREE.Line;until:number;flight?:ShotFlight;localWeapon?:Weapon;worldWeapon?:Weapon;shooter:string};
 type Rig={traces:Trace[];updateShotTraces(now:number):void;gunKind:Weapon;spectator:{targetId:string|null}};
 try{
  for(const avatar of AVATARS){
   const body=buildAvatar(art,avatar.id),scene=new THREE.Scene();scene.add(body);
   const camera=new THREE.PerspectiveCamera(76,16/9,.06,350),view=new THREE.PerspectiveCamera(65,16/9,.025,8);camera.layers.enable(FIRST_PERSON_SHOT_LAYER);
   const reflection=new THREE.PerspectiveCamera();reflection.layers.enable(1);
   for(const weapon of Object.keys(MUZZLE_Z) as Weapon[]){
    const held=equipAvatarModel(art,body,weapon,avatar.id),model=art.weapon(weapon,true,false,avatar.id),gun=new THREE.Group();gun.add(model);gun.scale.setScalar(.75);gun.position.fromArray(firstPersonHold(weapon).position);
    const arena=Object.create(Arena.prototype) as Arena,rig=arena as unknown as Rig;
    Object.assign(arena,{id:'local',avatars:new Map([['local',body]]),gunKind:weapon,flash:new THREE.Group(),gun,gunModels:new Map([[weapon,model]]),camera,viewCamera:view,scene,traces:[],scope:new SniperScope(),shownScope:0,callbacks:{scope:()=>{}},audio:{shot:()=>{}},spectator:{targetId:null},soundOccluded:()=>false});
    const target={x:13,y:4,z:-30};arena.combat({id:1,type:'shot',shooter:'local',team:'red',weapon,from:{x:0,y:1.6,z:0},to:target});
    assert.equal(rig.traces.length,2);const first=rig.traces.find(t=>t.localWeapon)!,world=rig.traces.find(t=>t.worldWeapon)!;
    assert.ok(camera.layers.test(first.object.layers)&&!reflection.layers.test(first.object.layers),'a mirror cannot reuse the screen-aligned tracer');
    assert.ok(!camera.layers.test(world.object.layers)&&reflection.layers.test(world.object.layers),'local world tracer is only shown with the reflected body');
    rig.updateShotTraces(1000);
    const firstOrigin=heldShotOrigin(model,weapon,view,camera),worldOrigin=weaponMuzzlePosition(held,weapon);
    assert.ok(first.flight!.origin.distanceTo(firstOrigin)<2e-6,'first frame begins at the held muzzle');
    assert.ok(world.flight!.origin.distanceTo(worldOrigin)<2e-6,'mirror begins at the actual world muzzle');
    for(const phase of [.2,.55,.85]){
     body.position.set(12+phase,3,-7);body.rotation.y=.8+phase;animateAvatarMotion(body,weapon,{reload:phase,plant:0,throwProgress:0,slash:1},1/60,true,-.25);
     gun.position.x+=.1;camera.rotation.y+=.4;rig.updateShotTraces(1000+phase*20);
     assert.ok(world.flight!.origin.distanceTo(worldOrigin)<2e-6,'a moving avatar must not drag an already released shot');
     assert.ok(first.flight!.origin.distanceTo(firstOrigin)<2e-6,'turning the camera must not drag the released first-person shot');
     assert.ok(world.flight!.target.distanceTo(new THREE.Vector3(target.x,target.y,target.z))<1e-6,'the frozen path retains its hit point');
     const points=world.object.geometry.attributes.position,tail=new THREE.Vector3().fromBufferAttribute(points,0),head=new THREE.Vector3().fromBufferAttribute(points,1);
     assert.ok(tail.clone().sub(worldOrigin).cross(world.flight!.direction).length()<2e-6);
     assert.ok(head.clone().sub(worldOrigin).cross(world.flight!.direction).length()<2e-6,'the streak remains on its original straight trajectory');
    }
    rig.spectator.targetId='other';rig.updateShotTraces(1020);assert.equal(first.object.visible,false);assert.ok(camera.layers.test(world.object.layers));
    rig.spectator.targetId='local';rig.updateShotTraces(1021);assert.equal(first.object.visible,true);assert.ok(!camera.layers.test(world.object.layers));
    body.userData.weapon='pistol';rig.updateShotTraces(1022);assert.equal(world.object.visible,true,'switching guns does not erase a bullet already in flight');
    rig.updateShotTraces(first.until+1);assert.equal(rig.traces.length,0);assert.equal(first.object.parent,null);assert.equal(world.object.parent,null);disposeGroup(gun);
   }
   disposeGroup(body);
  }
 }finally{art.destroy();globalThis.document=before;THREE.TextureLoader.prototype.load=load;}
});
