import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {WorldArt,disposeGroup} from '../apps/web/components/world';
import {buildTrex,poseTrex,TrexModels} from '../apps/web/components/trex-model';
import {TREX_RULES,type Solid,type Trex} from '@sirocco/shared';
test('RX-78-2 retains articulated armour, V-fin, shield, saber and grounded animated limbs',()=>{
 const before=globalThis.document,ctx=new Proxy({},{get:()=>()=>{}});globalThis.document={createElement:()=>({getContext:()=>ctx})} as unknown as Document;
 const art=Object.create(WorldArt.prototype) as WorldArt;art.materials=[];art.textures=[];
 try{
  const model=buildTrex(art),t:Trex={id:'trex-1',x:0,y:0,z:0,hp:1000,yaw:0,state:'roam',targetId:null,attackAt:0,deadAt:0};for(const name of ['gundam-head','gundam-v-fin','gundam-left-leg','gundam-right-leg','gundam-shield','gundam-beam-rifle','gundam-beam-saber'])assert.ok(model.getObjectByName(name));
  const head=model.getObjectByName('gundam-head')!;
  head.updateWorldMatrix(true,true);
  const origin=head.getWorldPosition(new THREE.Vector3());
  const front=(x:number,y:number)=>{
   const ray=new THREE.Raycaster(origin.clone().add(new THREE.Vector3(x,y,-1)),new THREE.Vector3(0,0,1));
   const hit=ray.intersectObject(head,true)[0];
   assert.ok(hit,'missing face surface');
   return (hit.object as THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>).material;
  };
  for(const side of [-1,1]){
   const eye=front(side*.065,0);
   assert.ok(eye.emissiveIntensity>0&&eye.emissive.getHex()!==0,'brow must not cover the eye');
   for(let i=0;i<5;i++){
    const vent=front(side*.163,.02-.039*i),divider=front(side*.163,.039-.039*i);
    assert.notEqual(vent,divider,'intake slots must be visible between the white ribs');
   }
  }
  poseTrex(model,t,0,1/60);const bounds=new THREE.Box3().setFromObject(model,true);assert.ok(bounds.max.y>3.3&&bounds.max.y<3.8);assert.ok(bounds.min.y>-.05&&bounds.min.y<.10);assert.ok(bounds.max.z-bounds.min.z<2.8);
  let meshes=0;model.traverse(o=>{if(o instanceof THREE.Mesh){meshes++;for(const a of ['position','normal'])assert.ok(Array.from(o.geometry.attributes[a].array).every(Number.isFinite));}});assert.ok(meshes<55,'rigid detail should batch into a bounded number of draws');
  for(let i=0;i<90;i++){model.position.z-=.04;poseTrex(model,t,i*16,1/60);for(const side of [-1,1]){const foot=new THREE.Box3().setFromObject(model.getObjectByName(`gundam-foot-${side}`)!,true);assert.ok(foot.min.y>-.045,'armoured feet must not sink through the street during walking');}}assert.ok(Math.abs(model.getObjectByName('gundam-left-leg')!.rotation.x)>.01);
  model.position.set(0,0,0);
  t.state='attack';t.attackAt=1000;poseTrex(model,t,1300,1/60);assert.ok(model.getObjectByName('gundam-beam-saber')!.visible);assert.equal(model.getObjectByName('gundam-beam-rifle')!.visible,false);assert.ok(Math.abs(model.getObjectByName('gundam-right-arm')!.rotation.x)>.7);
  t.hp=0;t.state='dead';t.deadAt=1500;poseTrex(model,t,3000,1/60);assert.ok(Math.abs(new THREE.Box3().setFromObject(model,true).min.y-.008)<.001,'a settled corpse must touch the ground, not merely stay above it');assert.ok(Math.abs(model.getObjectByName('gundam-body')!.rotation.x-Math.PI/2)<1e-6);assert.ok(model.getObjectByName('gundam-head')!.getWorldPosition(new THREE.Vector3()).y<.95,'the shield must not prop the destroyed torso above the road');for(const side of [-1,1]){const foot=model.getObjectByName(`gundam-foot-${side}`)!,up=new THREE.Vector3(0,1,0).applyQuaternion(foot.getWorldQuaternion(new THREE.Quaternion()));assert.ok(up.y>.98,'destroyed boots should rest level instead of pointing upward');assert.ok(new THREE.Box3().setFromObject(foot,true).min.y<.07,'destroyed feet must settle onto the street');}disposeGroup(model);
  const scene=new THREE.Scene(),models=new TrexModels(art,scene),camera=new THREE.PerspectiveCamera();models.update([{...t,hp:450,state:'hunt'}],3100,.016,camera,()=>{});assert.equal(scene.children.length,1);models.update([],3200,.016,camera,()=>{});assert.equal(scene.children.length,0);models.clear();
 }finally{art.destroy();globalThis.document=before;}
});

test('shield plate clears the arm through motion while its mount reaches the forearm',()=>{
 const before=globalThis.document,ctx=new Proxy({},{get:()=>()=>{}});
 globalThis.document={createElement:()=>({getContext:()=>ctx})} as unknown as Document;
 const art=Object.create(WorldArt.prototype) as WorldArt;art.materials=[];art.textures=[];
 try{
  const model=buildTrex(art);
  const unit:Trex={id:'shield',x:0,y:0,z:0,yaw:0,hp:1000,state:'roam',attackAt:1000,deadAt:2000,targetId:null};
  const shield=model.getObjectByName('gundam-shield')!,elbow=shield.parent!;
  const arm=[elbow.parent!,elbow,model.getObjectByName('gundam-hand--1')!];
  const v=new THREE.Vector3();
  function checkClearance(ms:number){
   poseTrex(model,unit,ms,1/60);
   model.updateMatrixWorld(true);
   const inverse=shield.matrixWorld.clone().invert();
   // Only direct meshes belong to each segment. The shield is itself an elbow child.
   for(const segment of arm){
    let nearest=Infinity;
    for(const mesh of segment.children)if(mesh instanceof THREE.Mesh){
     const matrix=inverse.clone().multiply(mesh.matrixWorld),positions=mesh.geometry.attributes.position;
     for(let i=0;i<positions.count;i++)nearest=Math.min(nearest,v.fromBufferAttribute(positions,i).applyMatrix4(matrix).z);
    }
    // Rear face of the 10 cm plate plus its 3 mm bevel.
    assert.ok(Number.isFinite(nearest)&&nearest>.053,`${segment.name} intersects shield at ${ms} ms`);
   }
  }
  checkClearance(0);
  const axis=shield.getWorldDirection(new THREE.Vector3());
  const hub=shield.localToWorld(new THREE.Vector3(.126,0,0));
  const mount=new THREE.Raycaster(hub.clone().add(axis),axis.clone().negate()).intersectObject(shield,true)[0];
  const shell=new THREE.Raycaster(hub,axis).intersectObjects(elbow.children,false)[0];
  assert.ok(mount&&shell&&mount.distance+shell.distance<=1,'shield mount must reach forearm');
  unit.state='hunt';checkClearance(500);
  unit.state='attack';
  for(let ms=0;ms<=TREX_RULES.attackMs;ms+=30)checkClearance(unit.attackAt+ms);
  unit.hp=0;unit.state='dead';checkClearance(unit.deadAt+1500);
  disposeGroup(model);
 }finally{art.destroy();globalThis.document=before;}
});

test('saber sweeps across the front on the server hit frame and recovers with planted feet',()=>{
 const before=globalThis.document,ctx=new Proxy({},{get:()=>()=>{}});
 globalThis.document={createElement:()=>({getContext:()=>ctx})} as unknown as Document;
 const art=Object.create(WorldArt.prototype) as WorldArt;art.materials=[];art.textures=[];
 try{
  const model=buildTrex(art);
  const unit:Trex={id:'swing',x:0,y:0,z:0,yaw:0,hp:1000,state:'attack',attackAt:1000,deadAt:0,targetId:null};
  const blade=model.getObjectByName('gundam-saber-blade')!,trail=model.getObjectByName('gundam-saber-trail')!;
  const feet=[-1,1].map(side=>model.getObjectByName(`gundam-foot-${side}`)!);
  function tip(ms:number){
   poseTrex(model,unit,unit.attackAt+ms,1/60);
   return blade.localToWorld(new THREE.Vector3(0,0,-1.48));
  }
  const ready=tip(0),planted=feet.map(foot=>foot.getWorldPosition(new THREE.Vector3()));
  const {windup,attackMs}=TREX_RULES;
  const high=tip(windup-140);
  assert.ok(high.y>4&&high.x>1&&!trail.visible);
  const prior=tip(windup-20),contact=tip(windup);
  assert.ok(prior.x>.5&&Math.abs(contact.x)<.25&&contact.z< -2.4&&contact.y>0&&contact.y<1.8);
  assert.ok(trail.visible);
  const low=tip(windup+90);
  assert.ok(low.x< -1&&low.y>0&&low.y<1);
  feet.forEach((foot,i)=>assert.ok(foot.getWorldPosition(new THREE.Vector3()).distanceTo(planted[i])<.01));
  assert.ok(tip(attackMs).distanceTo(ready)<.05&&!trail.visible);
  tip(windup-18);tip(windup);
  unit.state='roam';tip(windup+16);
  assert.ok(!trail.visible&&!blade.parent!.visible);
  assert.equal(model.getObjectByName('gundam-waist')!.rotation.y,0);
  disposeGroup(model);
 }finally{art.destroy();globalThis.document=before;}
});

test('Gundam wrecks settle against raised roads and slopes at every facing and stay fixed after interpolation',()=>{
 const before=globalThis.document,ctx=new Proxy({},{get:()=>()=>{}});globalThis.document={createElement:()=>({getContext:()=>ctx})} as unknown as Document;
 const art=Object.create(WorldArt.prototype) as WorldArt;art.materials=[];art.textures=[];
 try{
  for(const axis of [undefined,'x','z'] as const)for(const yaw of [0,.7,Math.PI/2,Math.PI]){
   const floor:Solid={x:0,y:1.5,z:0,w:30,h:3,d:30,kind:'floor',...(axis?{ramp:{axis,from:0,to:6}}:{})};
   const t:Trex={id:'trex-ground',x:0,y:3,z:0,hp:0,yaw,state:'dead',targetId:null,attackAt:0,deadAt:1000};
   const model=buildTrex(art);model.position.set(t.x,t.y,t.z);model.rotation.y=yaw;
   const normal=new THREE.Vector3(axis==='x'?-.2:0,1,axis==='z'?-.2:0).normalize(),v=new THREE.Vector3();
   for(const elapsed of [0,300,700,1200,2500]){
    poseTrex(model,t,1000+elapsed,1/60,[floor]);let clearance=Infinity;
    model.traverseVisible(part=>{if(!(part instanceof THREE.Mesh))return;const p=part.geometry.attributes.position;for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i).applyMatrix4(part.matrixWorld).sub(new THREE.Vector3(0,3,0));clearance=Math.min(clearance,v.dot(normal));}});
    assert.ok(Math.abs(clearance-.008)<.001,`${axis??'flat'}, yaw ${yaw}, ${elapsed}ms: body clearance ${clearance}`);
   }
   const body=model.getObjectByName('gundam-body')!,at=body.position.clone(),rotation=body.quaternion.clone();poseTrex(model,t,4500,1/60,[floor]);assert.ok(at.equals(body.position)&&rotation.equals(body.quaternion),'settled corpses must not keep moving');disposeGroup(model);
  }
  const scene=new THREE.Scene(),models=new TrexModels(art,scene),camera=new THREE.PerspectiveCamera(),t:Trex={id:'trex-network',x:0,y:3,z:0,hp:1000,yaw:0,state:'roam',targetId:null,attackAt:0,deadAt:0};
  models.update([t],0,.016,camera,()=>{});Object.assign(t,{x:1,y:3.2,z:1,yaw:1,hp:0,state:'dead',deadAt:1000});
  models.update([t],2300,.016,camera,()=>{});const body=scene.children[0].getObjectByName('gundam-body')!,at=body.getWorldPosition(new THREE.Vector3());models.update([t],2400,.016,camera,()=>{});
  assert.ok(at.equals(body.getWorldPosition(new THREE.Vector3())),'death must finish position/yaw interpolation before caching ground contact');models.clear();
 }finally{art.destroy();globalThis.document=before;}
});
