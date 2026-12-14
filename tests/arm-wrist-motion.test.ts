import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {GUNS,isGun,type AvatarId,type Equipment} from '@sirocco/shared';
import {WorldArt,disposeGroup} from '../apps/web/components/world';
import {buildAvatar} from '../apps/web/components/avatar-models';
import {equipAvatarModel} from '../apps/web/components/avatar-equipment';
import {animateHands,type HeldPose} from '../apps/web/components/held-equipment';
import {gunGrip} from '../apps/web/components/weapon-grips';
import {boneClearsTorso} from '../apps/web/components/arm-ik';
import {firstPersonHold} from '../apps/web/components/first-person-hold';
import {animateAvatarMotion} from '../apps/web/components/avatar-motion';
import {reloadTilt} from '../apps/web/components/suit-motion';
import {mirrorAim,spawnMirrorMounts} from '../apps/web/components/spawn-mirrors';
function fixture(run:(art:WorldArt)=>void){
 const previous=globalThis.document,load=THREE.TextureLoader.prototype.load,ctx=new Proxy({createImageData:(w:number,h:number)=>({data:new Uint8ClampedArray(w*h*4)})},{get:(o,k)=>k in o?o[k as keyof typeof o]:()=>{}});
 globalThis.document={createElement:()=>({getContext:()=>ctx})} as unknown as Document;THREE.TextureLoader.prototype.load=function(){return new THREE.Texture();};const art=Object.create(WorldArt.prototype) as WorldArt;art.materials=[];art.textures=[];
 try{run(art);}finally{art.destroy();globalThis.document=previous;THREE.TextureLoader.prototype.load=load;}
}
function equipped(art:WorldArt,avatar:AvatarId,kind:Equipment,third:boolean){const model=third?buildAvatar(art,avatar):undefined,held=model?equipAvatarModel(art,model,kind,avatar):art.weapon(kind,true,false,avatar);return {model,held};}
function pose(kind:Equipment,p:number,reverseSlash=false):HeldPose{return {reload:isGun(kind)?p:0,plant:kind==='bomb'?p:0,throwProgress:kind==='grenade'?p:0,slash:kind==='knife'?p:1,reverseSlash};}

test('reflected models point along the visible trace while moving and crouching at either mirror',()=>fixture(art=>{
 for(const avatar of ['ironman','ultraman','wonder-woman'] as const){
  const model=buildAvatar(art,avatar);
  for(const kind of GUNS){
   const held=equipAvatarModel(art,model,kind,avatar),socket=held.getObjectByName('muzzle')!;
   for(const m of spawnMirrorMounts('dunes')){
    const normal=new THREE.Vector3(Math.sin(m.rotation),0,Math.cos(m.rotation));
    const side=new THREE.Vector3(normal.z,0,-normal.x);
    for(let step=0;step<6;step++){
     const crouched=step>=3,pitch=crouched?.22:-.18,yaw=m.rotation+.32;
     model.position.set(m.x,m.y-1.30,m.z).addScaledVector(normal,1.55).addScaledVector(side,step*.05);
     model.rotation.y=yaw;
     const eye=model.position.clone().addScaledVector(side,-.03);
     eye.y+=crouched?.95:1.6;
     const forward=new THREE.Vector3(0,0,-1).applyEuler(new THREE.Euler(pitch,yaw,0,'YXZ'));
     const aim=mirrorAim('dunes',eye,forward)!;
     assert.equal(aim.weight,1);
     animateAvatarMotion(model,kind,{...pose(kind,0),mirrorAim:aim},1/60,true,pitch,{crouched});
     const line=aim.point.clone().sub(socket.getWorldPosition(new THREE.Vector3())).normalize();
     const axis=socket.getWorldDirection(new THREE.Vector3()).negate();
     assert.ok(axis.dot(line)>1-1e-8,`${avatar} ${kind} ${m.team} mirror lost alignment`);
     for(const name of ['leftArm','rightArm']){
      const rig=held.getObjectByName(name)!.userData.ironArm;
      assert.ok(rig.elbow.position.distanceTo(rig.forearm.position)<rig.skin.userData.forearmLength+.001,`${avatar} ${kind} stretched ${name}`);
     }
    }
   }
  }
  disposeGroup(model);
 }
}));

test('Wonder Woman shoulder caps share the torso surface and shading as the arms move',()=>fixture(art=>{
 const {held,model}=equipped(art,'wonder-woman','p90',true);
 const torso=held.parent!;
 const body=torso.children.find(o=>o.name==='anatomy-Skin') as THREE.SkinnedMesh;
 const {position,normal}=body.geometry.attributes;
 for(const name of ['leftArm','rightArm']){
  const skin=held.getObjectByName(name)!.userData.ironArm.skin as THREE.Mesh;
  const shape=skin.userData.anatomicalArm,cap=new Map<number,number>();
  for(const i of shape.shoulderEdge){
   const anchor=new THREE.Vector3().fromArray(shape.position,i*3);
   if(anchor.y<1.43)continue;
   const vertex=new THREE.Vector3();
   for(let j=0;j<position.count;j++){
    if(vertex.fromBufferAttribute(position,j).distanceToSquared(anchor)<1e-12){cap.set(i,j);break;}
   }
   assert.ok(cap.has(i),'missing shoulder anchor');
  }
  assert.ok(cap.size>10);
  for(const phase of [0,.25,.45,.75,1]){
   animateAvatarMotion(model!,'p90',pose('p90',phase),1/60,true,phase-.5);
   const toBody=body.matrixWorld.clone().invert().multiply(skin.matrixWorld);
   for(const [i,j] of cap){
    const point=new THREE.Vector3().fromBufferAttribute(skin.geometry.attributes.position,i).applyMatrix4(toBody);
    const direction=new THREE.Vector3().fromBufferAttribute(skin.geometry.attributes.normal,i).transformDirection(toBody);
    assert.ok(point.distanceTo(body.getVertexPosition(j,new THREE.Vector3()))<1e-5,'open shoulder seam');
    assert.ok(direction.dot(new THREE.Vector3().fromBufferAttribute(normal,j).normalize())>.9999,'visible shading seam');
   }
  }
 }
 disposeGroup(model!);
}));

test('Wonder Woman has a rounded inner elbow throughout the reflected P90 reach',()=>fixture(art=>{
 const {held,model}=equipped(art,'wonder-woman','p90',true);
 const rig=held.getObjectByName('leftArm')!.userData.ironArm,skin=rig.skin as THREE.Mesh;
 for(const phase of [0,.10,.16,.22,.3,.4,.46,.59,.72,.82,.92,1]){
  animateAvatarMotion(model!,'p90',pose('p90',phase),1/60,true);
  const joint=skin.localToWorld(rig.elbow.position.clone());
  const upper=joint.clone().sub(skin.localToWorld(rig.upper.position.clone())).normalize();
  const fore=skin.localToWorld(rig.forearm.position.clone()).sub(joint).normalize();
  const inside=fore.clone().sub(upper).normalize(),across=upper.clone().add(fore).normalize();
  // Sample the actual skin at the crease and 1 cm to either side. A sharp
  // V sinks much farther toward the bone than either neighbouring sample.
  const depth=(offset:number)=>{
   const origin=joint.clone().addScaledVector(across,offset).addScaledVector(inside,.12);
   const [hit]=new THREE.Raycaster(origin,inside.clone().negate(),0,.12).intersectObject(skin,false);
   assert.ok(hit,`open elbow at phase ${phase}`);
   return .12-hit.distance;
  };
  const middle=depth(0),edges=(depth(-.01)+depth(.01))/2;
  assert.ok(middle>.043&&middle<.071&&Math.abs(edges-middle)<.006,`incorrect crease at phase ${phase}: ${middle} m`);
 }
 disposeGroup(model!);
}));

test('mirror grenade throws keep a continuous elbow and skin through pin pull, wind-up, release and recovery',()=>fixture(art=>{
 for(const avatar of ['ironman','ultraman','wonder-woman'] as const)for(const pitch of [0,-.55,.55]){
  const {model,held}=equipped(art,avatar,'grenade',true),previous=new Map<string,{elbow:THREE.Vector3;vertices:Float32Array}>();let grip:THREE.Matrix4|undefined;
  for(let frame=0;frame<=120;frame++){
   animateAvatarMotion(model!,'grenade',pose('grenade',frame/120),1/120,true,pitch);
   const right=held.userData.handRig.right.userData.ironArm,body=held.userData.handRig.body as THREE.Group,contact=body.matrixWorld.clone().invert().multiply(right.palm.matrixWorld);grip??=contact.clone();assert.ok(contact.elements.every((v:number,i:number)=>Math.abs(v-grip!.elements[i])<1e-6),`${avatar}: grenade separates from the gripping palm`);
   for(const side of ['leftArm','rightArm']){
    const arm=held.getObjectByName(side)!,rig=arm.userData.ironArm,skin=rig.skin as THREE.Mesh,positions=skin.geometry.attributes.position,vertices=new Float32Array(positions.count*3),point=new THREE.Vector3();for(let i=0;i<positions.count;i++){point.fromBufferAttribute(positions,i).applyMatrix4(skin.matrixWorld);vertices.set(point.toArray(),i*3);}
    const elbow=arm.localToWorld(rig.elbow.position.clone()),old=previous.get(side);if(old){assert.ok(elbow.distanceTo(old.elbow)<.045,`${avatar} ${pitch} ${side} ${frame}: elbow flips across the arm`);let jump=0;for(let i=0;i<vertices.length;i+=3)jump=Math.max(jump,Math.hypot(vertices[i]-old.vertices[i],vertices[i+1]-old.vertices[i+1],vertices[i+2]-old.vertices[i+2]));assert.ok(jump<.065,`${avatar} ${pitch} ${side} ${frame}: skin twists or snaps ${jump}m`);}
    previous.set(side,{elbow,vertices});
   }
  }
  disposeGroup(model!);
 }
}));

test('all hero arms keep real limb lengths and attainable wrists throughout each separate action',()=>fixture(art=>{
 for(const avatar of ['ironman','ultraman','wonder-woman'] as const)for(const third of [false,true])for(const kind of [...GUNS,'knife','grenade','bomb'] as Equipment[]){
  const {model,held}=equipped(art,avatar,kind,third);
  for(let frame=0;frame<=10;frame++){
   animateHands(held,kind,pose(kind,frame/10));held.updateWorldMatrix(true,true);
   for(const name of ['leftArm','rightArm']){
    const arm=held.getObjectByName(name)!,rig=arm.userData.ironArm,wrist=new THREE.Vector3(0,0,.12).applyMatrix4(rig.palm.matrix),elbow=rig.elbow.position as THREE.Vector3,shoulder=rig.upper.position as THREE.Vector3;
    const label=`${avatar} ${third?'mirror':'first'} ${kind} ${name} ${frame}`;
    assert.ok(Math.abs(shoulder.distanceTo(elbow)-rig.skin.userData.upperLength)<.001,label+': stretched upper arm');assert.ok(Math.abs(wrist.distanceTo(elbow)-rig.skin.userData.forearmLength)<.001,label+': stretched forearm');
    const bend=new THREE.Vector3(0,0,1).applyQuaternion(rig.palm.quaternion).angleTo(elbow.clone().sub(wrist).normalize());
    assert.ok(bend<THREE.MathUtils.degToRad(60),label+`: wrist folded ${THREE.MathUtils.radToDeg(bend)} degrees`);
    if(rig.relaxedWrist)assert.ok(bend<=rig.relaxedWrist.maxAngle+1e-6,label+': guard wrist bent back');
    if(!third&&isGun(kind)&&name==='leftArm'){
     const at=held.worldToLocal(arm.localToWorld(elbow.clone())),anchor=held.worldToLocal(arm.localToWorld(shoulder.clone())),end=held.worldToLocal(arm.localToWorld(wrist.clone()));
     assert.ok(end.y-at.y>.02,label+': support forearm must rise from a lowered elbow to the hand');
     const hold=firstPersonHold(kind),arc=Math.sin(Math.PI*frame/10),turn=new THREE.Quaternion().setFromEuler(new THREE.Euler(hold.pitch-.3*arc,hold.yaw,-.24*arc));
     at.applyQuaternion(turn);end.applyQuaternion(turn);anchor.applyQuaternion(turn);
     assert.equal(rig.upper.visible,false,label+': detached upper-arm proxy must never appear in first-person view');
     assert.equal(rig.elbow.visible,false,label+': detached elbow proxy must never appear in first-person view');
     assert.ok(end.y-at.y>.02,label+': elbow rises in the actual first-person reload tilt');
     assert.ok(at.x<end.x-.02,label+': support elbow folds inward across the gun');
    }
    if(model){const at=model.worldToLocal(arm.localToWorld(elbow.clone())),anchor=model.worldToLocal(arm.localToWorld(shoulder.clone())),end=model.worldToLocal(arm.localToWorld(wrist.clone())),width=avatar==='ironman'?.20:avatar==='wonder-woman'?.17:.18,depth=avatar==='ironman'?.175:.16;assert.ok(at.y<=anchor.y+.036,label+': elbow rises above shoulder');assert.ok(at.y>=1.43||(at.x/.235)**2+(at.z/.18)**2>=1.029,label+': elbow enters torso');assert.ok(boneClearsTorso(anchor,at,0,width,depth)&&boneClearsTorso(at,end,0,width,depth),label+': arm crosses the chest');}
    const skin=rig.skin as THREE.Mesh,p=skin.geometry.attributes.position,toPalm=rig.palm.matrixWorld.clone().invert().multiply(skin.matrixWorld),[width,depth]=skin.userData.wristRadii;
    for(const i of skin.userData.anatomicalArm.wristEdge){const v=new THREE.Vector3().fromBufferAttribute(p,i).applyMatrix4(toPalm);assert.ok(Math.abs(v.z-.12)<1e-5,label+': separated cuff');assert.ok(Math.abs((v.x/width)**2+(v.y/depth)**2-1)<1e-4,label+': distorted wrist contour');}
   }
  }
  disposeGroup(model??held);
 }
}));

test('M249 left wrist stays aligned and forearm clears the box in both views during reload',()=>fixture(art=>{
 for(const avatar of ['ironman','ultraman','wonder-woman'] as const)for(const third of [false,true]){
  const {model,held}=equipped(art,avatar,'m249',third);
  const root=model??new THREE.Group().add(held);
  const box=held.userData.handRig.magazine as THREE.Group;
  const rig=held.getObjectByName('leftArm')!.userData.ironArm;
  const skin=rig.skin as THREE.Mesh;
  const {position}=skin.geometry.attributes,index=skin.geometry.index!;
  // Compare both meshes in box space, so the bounds follow the moving prop
  // without expanding when the camera or the torso rotates.
  const bounds=new THREE.Box3(),triangle=new THREE.Triangle();
  box.traverseVisible(child=>{
   if(!(child instanceof THREE.Mesh))return;
   const p=child.geometry.attributes.position;
   for(let i=0;i<p.count;i++)bounds.expandByPoint(box.worldToLocal(child.localToWorld(new THREE.Vector3().fromBufferAttribute(p,i))));
  });
  assert.ok(!bounds.isEmpty());
  for(let frame=0;frame<=40;frame++){
   const t=frame/40;
   if(model)animateAvatarMotion(model,'m249',pose('m249',t),1/60,true);
   else {
    root.rotation.set(-.3*reloadTilt(t),0,-.24*reloadTilt(t));
    animateHands(held,'m249',pose('m249',t));
   }
   root.updateMatrixWorld(true);
   const forearm=new THREE.Vector3().subVectors(rig.elbow.position,rig.forearm.position);
   const handAxis=new THREE.Vector3(0,0,1).applyQuaternion(rig.palm.quaternion);
   const angle=THREE.MathUtils.radToDeg(handAxis.angleTo(forearm));
   const label=`${avatar} ${third?'mirror':'first person'} at ${t}`;
   assert.ok(angle<(frame===0?15:35),`${label} left wrist bends ${angle} degrees`);
   if(frame===0)assert.ok(forearm.y<-.01,`${label} left elbow should sit below the wrist`);
   const toBox=box.matrixWorld.clone().invert().multiply(skin.matrixWorld);
   for(let i=0;i<index.count;i+=3){
    triangle.a.fromBufferAttribute(position,index.getX(i)).applyMatrix4(toBox);
    triangle.b.fromBufferAttribute(position,index.getX(i+1)).applyMatrix4(toBox);
    triangle.c.fromBufferAttribute(position,index.getX(i+2)).applyMatrix4(toBox);
    if(bounds.intersectsTriangle(triangle))assert.fail(`${avatar} ${third?'mirror':'first person'} forearm clips at ${t}`);
   }
  }
  disposeGroup(root);
 }
}));

test('every gun reload keeps the support palm on its own magazine and returns exactly to ready',()=>fixture(art=>{
 for(const avatar of ['ironman','ultraman','wonder-woman'] as const)for(const third of [false,true])for(const kind of GUNS){
  const {model,held}=equipped(art,avatar,kind,third),rig=held.userData.handRig,mag=rig.magazine as THREE.Object3D;
  animateHands(held,kind,pose(kind,0));held.updateWorldMatrix(true,true);
  const rest=mag.position.clone(),rotation=mag.quaternion.clone(),left=rig.left.userData.ironArm.palm.matrixWorld.clone();
  animateHands(held,kind,pose(kind,.48));held.updateWorldMatrix(true,true);
  const palm=rig.left.userData.ironArm.palm.getWorldPosition(new THREE.Vector3()),contact=mag.localToWorld(new THREE.Vector3(...gunGrip(kind).magazineContact));
  assert.ok(palm.distanceTo(contact)<1e-6,`${avatar} ${third} ${kind}: supporting hand detached from extracted magazine`);
  if(kind==='p90')assert.ok(mag.position.y>rest.y+.1,'top magazine must lift clear of the receiver');
  if(kind==='m249'){assert.ok(mag.position.x<rest.x-.06,'belt box must release to the side');assert.ok(rig.body.getObjectByName('feed-cover').rotation.x<-1,'feed cover must open');}
  animateHands(held,kind,pose(kind,0));held.updateWorldMatrix(true,true);
  assert.ok(mag.position.distanceTo(rest)<1e-8&&mag.quaternion.angleTo(rotation)<1e-7,`${kind}: magazine drifted after reload`);
  assert.ok(rig.left.userData.ironArm.palm.matrixWorld.elements.every((v:number,i:number)=>Math.abs(v-left.elements[i])<1e-7),`${kind}: support grip did not return to ready`);
  disposeGroup(model??held);
 }
}));

test('P90 top-magazine reload stays compact and its elbow skin moves continuously',()=>fixture(art=>{
 for(const avatar of ['ironman','ultraman','wonder-woman'] as const){
  const held=art.weapon('p90',true,false,avatar),mount=new THREE.Group(),camera=new THREE.PerspectiveCamera(65,16/9,.025,8),hold=firstPersonHold('p90');mount.scale.setScalar(.75);mount.position.fromArray(hold.position);mount.add(held);
  const rig=held.getObjectByName('leftArm')!.userData.ironArm,skin=rig.skin as THREE.Mesh;let previous:Float32Array|undefined,older:Float32Array|undefined,idle:Float32Array|undefined,idleGrip:THREE.Quaternion|undefined;
  for(let frame=0;frame<=60;frame++){
   const p=frame/60,arc=Math.sin(Math.PI*p);mount.rotation.set(hold.pitch-.3*arc,hold.yaw,-.24*arc);animateHands(held,'p90',pose('p90',p));mount.updateWorldMatrix(true,true);
   const grip=new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(held.matrixWorld.clone().invert().multiply(rig.palm.matrixWorld)));idleGrip??=grip.clone();assert.ok(grip.angleTo(idleGrip)<Math.PI/3,`${avatar}: P90 magazine grab unnecessarily rolls the support hand and elbow`);
   const points=skin.geometry.attributes.position,world=new Float32Array(points.count*3),at=new THREE.Vector3();for(let i=0;i<points.count;i++){at.fromBufferAttribute(points,i).applyMatrix4(skin.matrixWorld);world.set(at.toArray(),i*3);}
   if(previous){let step=0,acceleration=0;for(let i=0;i<world.length;i+=3){step=Math.max(step,Math.hypot(world[i]-previous[i],world[i+1]-previous[i+1],world[i+2]-previous[i+2]));if(older)acceleration=Math.max(acceleration,Math.hypot(world[i]-2*previous[i]+older[i],world[i+1]-2*previous[i+1]+older[i+1],world[i+2]-2*previous[i+2]+older[i+2]));}assert.ok(step<.085&&acceleration<.04,`${avatar} P90 phase ${p}: elbow surface snaps or folds (${step}m, acceleration ${acceleration}m)`);}
   if(p>=.4&&p<=.6){
    const elbow=skin.parent!.localToWorld(rig.elbow.position.clone()).project(camera),mag=held.userData.handRig.magazine.getWorldPosition(new THREE.Vector3()).project(camera);
    assert.ok(elbow.y<-.45,`${avatar}: top-magazine reach lifts the elbow into the middle of the view`);
    assert.ok(mag.y>-.65&&mag.y<.4,`${avatar}: reloading magazine must stay visible`);
   }
   if(frame===0)idle=world.slice();if(frame===60)assert.ok(world.every((value,i)=>Math.abs(value-idle![i])<1e-6),`${avatar}: reload must return to the original arm pose`);older=previous;previous=world;
  }
  disposeGroup(held);
 }
}));

test('forehand and backhand knife swings preserve the grip and move the actual arms continuously',()=>fixture(art=>{
 for(const avatar of ['ironman','ultraman','wonder-woman'] as const)for(const third of [false,true]){
  const {model,held}=equipped(art,avatar,'knife',third),rig=held.userData.handRig,right=rig.right.userData.ironArm,skin=right.skin as THREE.Mesh;
  let grip:THREE.Matrix4|undefined,idle:Float32Array|undefined;
  for(const reverse of [false,true]){let previous:THREE.Vector3|undefined,vertices:Float32Array|undefined;
   for(let frame=0;frame<=60;frame++){
    animateHands(held,'knife',pose('knife',frame/60,reverse));held.updateWorldMatrix(true,true);
    const relative=rig.body.matrixWorld.clone().invert().multiply(right.palm.matrixWorld);grip??=relative.clone();assert.ok(relative.elements.every((v:number,i:number)=>Math.abs(v-grip!.elements[i])<1e-6),'the knife must stay in the gripping hand');
    const elbow=rig.right.localToWorld(right.elbow.position.clone()),p=skin.geometry.attributes.position.array as Float32Array,world=Float32Array.from(p),at=new THREE.Vector3();for(let i=0;i<p.length;i+=3){at.fromArray(p,i).applyMatrix4(skin.matrixWorld);world.set(at.toArray(),i);}
    if(previous)assert.ok(previous.distanceTo(elbow)<.04,`${avatar} ${third} ${reverse} ${frame}: elbow snapped during knife swing`);
    if(vertices){let max=0;for(let i=0;i<world.length;i+=3)max=Math.max(max,Math.hypot(world[i]-vertices[i],world[i+1]-vertices[i+1],world[i+2]-vertices[i+2]));assert.ok(max<.065,`${avatar} ${third} ${reverse} ${frame}: skin twists or snaps ${max}m`);}
    previous=elbow;vertices=world;
    if(frame===0)idle??=Float32Array.from(p);if(frame===60)assert.ok(p.every((v,i)=>Math.abs(v-idle![i])<1e-6),'opposing attacks return exactly to the ready pose');
   }
  }
  disposeGroup(model??held);
 }
}));

test('item-specific fingers share the wrist seam and C4 typing morph topology',()=>fixture(art=>{
 for(const avatar of ['ultraman','wonder-woman'] as const)for(const kind of ['knife','grenade','bomb'] as Equipment[]){
  const {held}=equipped(art,avatar,kind,false);
  for(const side of ['leftArm','rightArm']){const rig=held.getObjectByName(side)!.userData.ironArm,hand=rig.palm.children[0] as THREE.Mesh,p=hand.geometry.attributes.position;let seam=0;for(let i=0;i<p.count;i++){assert.ok(p.getZ(i)<=.120001,'no hand stub should protrude beyond the common wrist plane');if(Math.abs(p.getZ(i)-.12)<1e-6)seam++;}assert.ok(seam>20);if(kind==='bomb'&&side==='rightArm'){assert.equal(hand.geometry.morphAttributes.position![0].count,p.count);assert.equal(hand.geometry.morphAttributes.normal![0].count,p.count);}}
  disposeGroup(held);
 }
}));


test('pistols use a raised two-handed hold and preserve the firing grip through reload',()=>fixture(art=>{
 for(const avatar of ['ironman','ultraman','wonder-woman'] as const)for(const third of [false,true])for(const kind of ['pistol','deagle'] as const){
  const {model,held}=equipped(art,avatar,kind,third);animateHands(held,kind,pose(kind,0));held.updateWorldMatrix(true,true);
  const left=held.getObjectByName('leftArm')!.userData.ironArm,right=held.getObjectByName('rightArm')!.userData.ironArm,body=held.getObjectByName('equipmentBody')!;
  const a=left.palm.getWorldPosition(new THREE.Vector3()),b=right.palm.getWorldPosition(new THREE.Vector3());
  assert.ok(a.distanceTo(b)<.19,`${avatar} ${kind}: support hand must wrap the firing hand`);
  const grip=body.matrixWorld.clone().invert().multiply(right.palm.matrixWorld);
  for(const p of [.2,.48,.78,0]){
   animateHands(held,kind,pose(kind,p));held.updateWorldMatrix(true,true);
   const at=body.matrixWorld.clone().invert().multiply(right.palm.matrixWorld);assert.ok(at.elements.every((v:number,i:number)=>Math.abs(v-grip.elements[i])<1e-7),'reload cannot release or rotate the firing grip');
  }
  if(model){
   for(const name of ['leftArm','rightArm']){
    const arm=held.getObjectByName(name)!,rig=arm.userData.ironArm,wrist=model.worldToLocal(rig.palm.localToWorld(new THREE.Vector3(0,0,.12))),elbow=model.worldToLocal(arm.localToWorld(rig.elbow.position.clone()));
    assert.ok(wrist.y>1.22&&wrist.z<-.40,`${avatar}: pistol must be raised and extended beyond the torso`);assert.ok(elbow.y<wrist.y,`${avatar}: elbow must sit below the pistol wrist`);
   }
  }
  disposeGroup(model??held);
 }
}));

for(const avatar of ['ironman','ultraman','wonder-woman'] as const)test(avatar+' elbows remain clear through moving reloads and keypad reaches',()=>fixture(art=>{
 const model=buildAvatar(art,avatar);
 const width=avatar==='ironman'?.20:avatar==='wonder-woman'?.17:.18,depth=avatar==='ironman'?.175:.16;
 for(const kind of ['p90','bomb'] as const){
  const held=equipAvatarModel(art,model,kind,avatar),left=kind==='p90';
  const arm=held.getObjectByName(left?'leftArm':'rightArm')!,rig=arm.userData.ironArm;
  let last:THREE.Vector3|undefined;
  for(let frame=0;frame<=112;frame++){
   model.position.z-=8/60;
   animateAvatarMotion(model,kind,pose(kind,frame/112),1/60,true);
   const elbow=model.worldToLocal(arm.localToWorld(rig.elbow.position.clone()));
   assert.ok(elbow.x*(left?-1:1)>.10,kind+' elbow crossed the torso');
   const torso=model.getObjectByName('avatarTorso')!;
   const local=(v:THREE.Vector3)=>torso.worldToLocal(arm.localToWorld(v.clone()));
   const joint=local(rig.elbow.position);
   assert.ok(boneClearsTorso(local(rig.upper.position),joint,0,width,depth)&&boneClearsTorso(joint,local(rig.forearm.position),0,width,depth),kind+' arm entered the chest');
   if(last)assert.ok(last.distanceTo(elbow)<.055,kind+' elbow flipped on frame '+frame);
   last=elbow;
  }
 }
 disposeGroup(model);
}));

test('Wonder Woman arm surfaces clear the fitted bodice through the moving reach',()=>fixture(art=>{
 const model=buildAvatar(art,'wonder-woman');
 // The bodice is rigid below the neck. Probe its actual triangles in torso
 // space, including the raised trim, rather than testing just the bone axes.
 const surfaces=['anatomy-Skin','wonder-woman-eagle-trim'].map(name=>{
  const part=(name==='anatomy-Skin'?model.children.find(o=>o.name===name):model.getObjectByName(name)) as THREE.Mesh;
  return new THREE.Mesh(part.geometry,part.material);
 });
 const v=new THREE.Vector3(),ray=new THREE.Raycaster();
 ray.ray.direction.set(0,0,1);
 for(const kind of [...GUNS,'bomb','knife','grenade'] as Equipment[]){
  const held=equipAvatarModel(art,model,kind,'wonder-woman');
  for(const progress of [0,.15,.24,.46,.55,.8,1]){
   animateAvatarMotion(model,kind,pose(kind,progress),1/60,true);
   const torso=model.getObjectByName('avatarTorso')!;
   for(const side of ['leftArm','rightArm']){
    const rig=held.getObjectByName(side)!.userData.ironArm,skin=rig.skin as THREE.Mesh;
    const toBody=torso.matrixWorld.clone().invert().multiply(skin.matrixWorld);
    const positions=skin.geometry.attributes.position;
    for(let i=0;i<positions.count;i++){
     v.fromBufferAttribute(positions,i).applyMatrix4(toBody);
     if(Math.abs(v.x)>.153||v.y<1.19||v.y>1.36||v.z<-.255||v.z>-.065)continue;
     ray.ray.origin.set(v.x,v.y,-.4);
     ray.far=.4+v.z-.001;
     assert.equal(ray.intersectObjects(surfaces,false).length,0,`${kind} ${side} at ${progress} clips the bodice at ${v.toArray()}`);
    }
   }
  }
 }
 disposeGroup(model);
}));

test('actual hand edges match every forearm vertex and the fingers share one continuous palm',()=>fixture(art=>{
 for(const avatar of ['ironman','ultraman','wonder-woman'] as const)for(const kind of ['rifle','knife','grenade','bomb'] as const){
  const {held}=equipped(art,avatar,kind,false);
  animateHands(held,kind,pose(kind,.45));held.updateMatrixWorld(true);
  for(const name of ['leftArm','rightArm']){
   const {skin,palm}=held.getObjectByName(name)!.userData.ironArm as {skin:THREE.Mesh;palm:THREE.Group};
   const toPalm=palm.matrixWorld.clone().invert().multiply(skin.matrixWorld);
   const rim=(skin.userData.anatomicalArm.wristEdge as number[]).map(i=>
    new THREE.Vector3().fromBufferAttribute(skin.geometry.attributes.position,i).applyMatrix4(toPalm));
   const label=avatar+' '+kind+' '+name;
   const hand=palm.children[0] as THREE.Mesh,geometry=hand.geometry;
   const p=geometry.attributes.position,edge:THREE.Vector3[]=[];
   for(let i=0;i<p.count;i++)if(Math.abs(p.getZ(i)-.12)<1e-6){
    const at=new THREE.Vector3().fromBufferAttribute(p,i);
    edge.push(at);
    for(const target of geometry.morphAttributes.position??[]){
     assert.ok(at.distanceTo(new THREE.Vector3().fromBufferAttribute(target,i))<1e-6,label+' moving wrist seam');
    }
   }
   assert.ok(rim.length>20&&edge.length>20,label+' missing glove or forearm edge');
   for(const v of rim)assert.ok(edge.some(w=>v.distanceTo(w)<1e-6),label+' open wrist');
   if(avatar==='ironman')continue; // Separate plates sit on the armored glove.
   const index=geometry.index!,links=Array.from({length:p.count},()=>new Set<number>());
   for(let i=0;i<index.count;i+=3)for(let j=0;j<3;j++){
    const a=index.getX(i+j),b=index.getX(i+(j+1)%3);
    links[a].add(b);links[b].add(a);
   }
   const reached=new Set([0]);
   for(const i of reached)for(const j of links[i])reached.add(j);
   assert.equal(reached.size,p.count,label+' detached finger or thumb');
  }
  disposeGroup(held);
 }
}));

test('Wonder Woman keeps both wrists in line with the bracers in reflected holds and reloads',()=>fixture(art=>{
 const model=buildAvatar(art,'wonder-woman');
 for(const kind of GUNS){
  const held=equipAvatarModel(art,model,kind,'wonder-woman');
  for(const [pitch,reload] of [[0,0],[-.32,0],[.32,0],[0,.20],[0,.50],[0,.78]]){
   const mirrorAim={point:new THREE.Vector3(0,1.6+1.6*Math.tan(pitch),-1.6),weight:1};
   animateAvatarMotion(model,kind,{...pose(kind,reload),mirrorAim},1/60,true,pitch,{crouched:false,vy:0});
   for(const arm of ['leftArm','rightArm']){
    const rig=held.getObjectByName(arm)!.userData.ironArm;
    const fromWrist=new THREE.Vector3().subVectors(rig.elbow.position,rig.forearm.position);
    const handAxis=new THREE.Vector3(0,0,1).applyQuaternion(rig.palm.quaternion);
    const angle=THREE.MathUtils.radToDeg(handAxis.angleTo(fromWrist));
    const limit=pitch===0&&reload===0?15:30;
    assert.ok(angle<limit,`${kind} ${arm} bends ${angle} degrees at pitch ${pitch}, reload ${reload}`);
   }
  }
 }
 disposeGroup(model);
}));
