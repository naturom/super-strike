import * as THREE from 'three';
import {handSurface,type HandProfile} from './hand-surface';

type Grip='knife'|'grenade'|'bomb'|'gun'|'support'|'pin'|'sidearm'|'sidearm-support';
function shape(angles:number[],kind:Grip,left:boolean,profile:HandProfile,typing=false,relaxed=false){
 const fingers:number[][][]=[];
 for(let i=0;i<4;i++){
  const x=(i-1.5)*.023,short=[.005,0,.004,.014][i];
  let points:number[][];
  if(relaxed){
   // The index stays looser than the ring and little fingers at rest.
   const curl=i*.006,spread=x*.11;
   points=[[x,0,-.012],[x+spread*.4,-.006-curl*.3,-.051+short],[x+spread,-.019-curl,-.079+short],[x+spread,-.036-curl*1.35,-.095+short+curl],[x,-.056-curl,-.101+short+curl*1.9]];
  }
  else if(kind==='sidearm-support')points=[[x,0,-.012],[x,-.012,-.062+short],[x,-.046,-.082+short],[x,-.080,-.060+short],[x,-.076,-.020+short]];
  else if((kind==='gun'||kind==='sidearm')&&i===0&&!left)points=[[x,0,-.012],[x,-.008,-.062],[x,-.028,-.094],[x,-.045,-.075]];
  else if(kind==='support'){
   const reach=profile.female?.019:0;
   points=[[x,0,-.012],[x,-.011,-.058+short-reach*.5],[x,-.037,-.078+short-reach],[x,-.061+i*.003,-.076+short-reach],[x,-.070+i*.003,-.057+short-reach]];
  }
  else if(kind==='gun'||kind==='sidearm')points=[[x,0,-.012],[x,-.008,-.054+short],[x,-.038,-.068+short],[x,-.060,-.044+short],[x,-.055,-.010+short]];
  else if(kind==='knife'||kind==='pin')points=[[x,.002,-.012],[x,-.007,-.058+short],[x,-.036,-.075+short],[x,-.064,-.052+short],[x,-.059,-.018+short]];
  else if(kind==='grenade'){
   const radius=Math.sqrt(.071**2-x*x);points=[[x,-.004,-.016]];
   for(const a of [.55,1.05,1.60,2.1-short*5])points.push([x,-.080+Math.cos(a)*radius,-.015-Math.sin(a)*radius]);
  }else if(typing){
   points=i===0?[[x,0,-.015],[x,-.007,-.060],[x,-.023,-.104],[x,-.035,-.135]]:[[x,0,-.015],[x,-.005,-.055+short],[x,-.032,-.077+short],[x,-.048,-.052+short]];
  }else points=[[x,0,-.015],[x,-.004,-.055+short],[x,-.013,-.095+short],[x,-.040,-.120+short],[x,-.061,-.115+short]];
  fingers.push(points);
 }

 const thumb=relaxed?[[-.037,-.004,.05],[-.056,-.018,.022],[-.061,-.041,-.002],[-.052,-.058,-.024]]
  :kind==='sidearm-support'?[[-.036,-.003,.050],[-.060,-.012,.005],[-.073,-.020,-.050],[-.075,-.025,-.10]]
  :kind==='sidearm'?[[-.036,-.003,.050],[-.052,-.012,.005],[-.044,-.020,-.050],[-.035,-.025,-.10]]
  :kind==='grenade'?[[-.037,-.004,.055],[-.060,-.026,.035],[-.069,-.066,.018],[-.056,-.092,-.001]]
  :kind==='support'?[[-.036,-.003,.050],[-.056,-.016,.024],[-.052,-.045,.006],[-.038,-.063,-.006]]
  :kind==='knife'||kind==='gun'?[[-.036,-.003,.050],[-.058,-.024,.018],[-.048,-.052,-.004],[-.022,-.060,-.011]]
  :typing?[[-.036,-.003,.05],[-.059,-.012,.014],[-.067,-.024,-.016],[-.053,-.039,-.031]]
  :[[-.036,-.003,.054],[-.065,-.008,.03],[-.080,-.035,.002],[-.078,-.055,-.018]];
 return handSurface(angles,fingers,thumb,left,profile,kind==='knife'&&!relaxed);
}
/** Item-specific grips in the same wrist frame as the anatomical hands. */
export function createSuitGrip(material:THREE.Material,angles:number[],left:boolean,kind:Grip,relaxed:boolean,profile:HandProfile){
 const group=new THREE.Group(),geometry=shape(angles,kind,left,profile,false,relaxed),mesh=new THREE.Mesh(geometry,material);
 group.name=profile.female?'wonder-woman-equipment-grip':'ultraman-equipment-grip';
 mesh.castShadow=mesh.receiveShadow=true;group.add(mesh);group.userData.gripKind=kind;
 if(kind==='pin'||!left&&(kind==='grenade'||kind==='bomb')){
  const target=shape(angles,kind==='grenade'?'bomb':kind,left,profile,kind==='bomb');
  geometry.morphAttributes.position=[target.attributes.position];
  geometry.morphAttributes.normal=[target.attributes.normal];
  mesh.updateMorphTargets();
  group.userData[kind==='pin'?'pinchingMesh':kind==='grenade'?'releaseMesh':'typingMesh']=mesh;
 }
 return group;
}
