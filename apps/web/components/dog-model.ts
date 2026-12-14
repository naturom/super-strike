import {buildDogLegs,poseDogLegs,dogStrideRate} from './dog-legs';
import {grain} from './model-finish';
import * as THREE from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {DOG_RULES,type Dog,type Team} from '@sirocco/shared';
import {WorldArt,disposeGroup} from './world';
type DogPalette=Record<'tan'|'tag'|'dark'|'pupil'|'mouth'|'glint'|'eye'|'pink'|'red'|'blue'|'bar'|'barRed'|'barBlue',THREE.Material>;
const palettes=new WeakMap<WorldArt,DogPalette>();
function palette(art:WorldArt){
 const cached=palettes.get(art);if(cached)return cached;
 const p={
  tan:art.material('#ffffff',{roughness:.95,vertexColors:true,map:grain(art,true)}),
  tag:art.material('#e7a342',{metalness:.5}),dark:art.material('#2b2325',{roughness:.66}),
  pupil:art.material('#110e13',{roughness:.31}),mouth:art.material('#160e11',{roughness:1}),
  glint:art.material('#fffafa',{emissive:'#b5b5b5'}),eye:art.material('#503528',{roughness:.27}),
  pink:art.material('#e96985',{roughness:.65}),red:art.material('#c45f43'),blue:art.material('#568fa9'),
  bar:new THREE.MeshBasicMaterial({color:'#14251c'}),barRed:new THREE.MeshBasicMaterial({color:'#ea9975'}),
  barBlue:new THREE.MeshBasicMaterial({color:'#87d0e8'})
 };
 art.materials.push(p.bar,p.barRed,p.barBlue);palettes.set(art,p);return p;
}
function oval(parent:THREE.Object3D,size:number[],at:number[],material:THREE.Material){const g=new THREE.SphereGeometry(1,Math.max(...size)<.015?8:16,Math.max(...size)<.015?6:10);g.scale(size[0],size[1],size[2]);const mesh=new THREE.Mesh(g,material);mesh.position.fromArray(at);parent.add(mesh);return mesh;}
function batch(root:THREE.Group){
 const groups=new Map<THREE.Material,THREE.BufferGeometry[]>();
 for(const o of [...root.children]){
  if(o instanceof THREE.Group){batch(o);continue;}
  if(!(o instanceof THREE.Mesh))continue;
  o.updateMatrix();
  const g:THREE.BufferGeometry=(o.geometry.index?o.geometry.toNonIndexed():o.geometry).applyMatrix4(o.matrix);
  if(o.material.vertexColors){
   const {position:p}=g.attributes,uv=new Float32Array(p.count*2);
   // Map the coat in joint space so the grain moves with the skin.
   for(let i=0;i<p.count;i++){
    uv[2*i]=(p.getZ(i)+p.getX(i)*.65)*3;uv[2*i+1]=-p.getY(i)*3;
   }
   g.setAttribute('uv',new THREE.BufferAttribute(uv,2));
   if(!g.attributes.color){
    const tint=new THREE.Color(o.userData.tint??'#ce9456'),colors=new Float32Array(p.count*3);
    for(let i=0;i<p.count;i++)tint.toArray(colors,i*3);
    g.setAttribute('color',new THREE.BufferAttribute(colors,3));
   }
  }
  const list=groups.get(o.material)??[];list.push(g);groups.set(o.material,list);
  if(o.geometry!==g)o.geometry.dispose();root.remove(o);
 }
 for(const [m,geometries] of groups){
  const mesh=new THREE.Mesh(mergeGeometries(geometries),m);
  geometries.forEach(g=>g.dispose());mesh.castShadow=mesh.receiveShadow=true;root.add(mesh);
 }
}

// Shape and colour the same surface, so the fur pattern follows the folds.
type FurPoint=(x:number,y:number,z:number,color:THREE.Color)=>[number,number,number];
function sculpt(parent:THREE.Group,fur:THREE.Material,segments:number,profile:FurPoint){
 const g=new THREE.SphereGeometry(1,segments,segments/2);
 const p=g.attributes.position,colors=fur.vertexColors?new Float32Array(3*p.count):undefined,color=new THREE.Color();
 for(let i=0;i<p.count;i++){
  p.setXYZ(i,...profile(p.getX(i),p.getY(i),p.getZ(i),color));
  if(colors)color.toArray(colors,3*i);
 }
 if(colors)g.setAttribute('color',new THREE.BufferAttribute(colors,3));
 g.computeVertexNormals();
 parent.add(new THREE.Mesh(g,fur));
}
const {smoothstep}=THREE.MathUtils;
const bell=(t:number)=>Math.exp(-t*t);
const biscuit=new THREE.Color('#dcae81'),cream=new THREE.Color('#fff1ce'),soot=new THREE.Color('#322728'),fawn=new THREE.Color('#efca9c');


function pugBody(body:THREE.Group,p:DogPalette,team:Team){
 sculpt(body,p.tan,32,(x,y,z,c)=>{
  const flank=1-.11*bell((z-.42)*4);
  c.copy(biscuit).lerp(cream,smoothstep(.29-y-.42*z,0,1)).multiplyScalar(1-.055*bell(x*4)*smoothstep(y,.2,.7));
  return [.204*x*flank,.417+y*.225*flank-.022*z,.012+.388*z];
 });
 sculpt(body,p.tan,32,(x,y,z,c)=>{
  const r=1+.042*Math.cos(y*12)*bell(y*1.9);
  c.copy(fawn).lerp(cream,smoothstep(-z,.05,.88)).multiplyScalar(r);
  return [x*.192*r,.475+y*.255,-.225+z*.184*r-.085*y];
 });
 const collar=new THREE.Mesh(new THREE.TorusGeometry(.181,.015,8,36),team==='red'?p.red:p.blue);
 collar.position.set(0,.506,-.235);collar.rotation.x=1.24;collar.scale.x=1.105;body.add(collar);
 oval(body,[.025,.03,.009],[0,.419,-.407],p.tag);
 const tail=new THREE.Group();tail.name='dog-tail';tail.position.set(.014,.539,.275);body.add(tail);
 // A tapered spiral sitting over one hip, with the tip tucked into the curl.
 const curve=new THREE.CatmullRomCurve3([
  [0,0,0],[.018,.057,.084],[.053,.139,.067],[.083,.168,-.022],
  [.087,.121,-.082],[.072,.066,-.049],[.059,.091,.009],[.061,.119,-.015]
 ].map(v=>new THREE.Vector3().fromArray(v)));
 const g=new THREE.TubeGeometry(curve,36,.043,12,false),points=g.attributes.position;
 for(let i=0;i<points.count;i++){
  const u=Math.floor(i/13)/36,center=curve.getPointAt(u),r=(1-.43*u)*(1-smoothstep(u,.91,1));
  points.setXYZ(i,center.x+(points.getX(i)-center.x)*r,center.y+(points.getY(i)-center.y)*r,center.z+(points.getZ(i)-center.z)*r);
 }
 g.computeVertexNormals();
 const curl=new THREE.Mesh(g,p.tan);curl.userData.tint='#eac094';tail.add(curl);
 return tail;
}

function pugHead(body:THREE.Group,p:DogPalette){
 const head=new THREE.Group();head.name='dog-head';head.position.set(0,.642,-.388);body.add(head);
 sculpt(head,p.tan,80,(x,y,z,c)=>{
  const u=Math.abs(x),front=smoothstep(-z,.12,.55);
  const eye=bell(Math.hypot((u-.47)/.35,(y-.09)/.41));
  const muzzle=bell(Math.hypot(x/.87,(y+.31)/.58));
  // Mirrored brow arches, two crown folds and the crease between the eyes.
  const brow=.34+.15*bell((u-.36)*5);
  const wrinkles=front*(bell((y-brow)*22)*bell((u-.36)*3.2)
   +bell((y-.63+.48*u*u-.05*Math.cos(12*u))*25)*bell(u*2.2)
   +bell((y-.79+.38*u*u)*26)*bell(u*2.5)+bell(x*35)*bell((y-.37)*6));
  const mask=front*Math.max(smoothstep(eye,.11,.61),smoothstep(muzzle,.14,.46));
  c.copy(fawn).lerp(cream,smoothstep(-y,.38,.85)).lerp(soot,mask).multiplyScalar(Math.max(.17,1-.84*wrinkles));
  return [.196*x*(1-.085*y),.183*y,.175*z+.017*wrinkles+.013*eye*front-.015*mask];
 });
 for(const side of [-1,1]){
  // Fold the ears forward at the crown and taper down to soft, dark tips.
  sculpt(head,p.tan,24,(x,y,z,c)=>{
   const t=(1-y)/2,w=.056*(1.43-t);
   c.copy(soot).lerp(biscuit,.16*smoothstep(y,.1,1)).multiplyScalar(.82+.18*x*side);
   return [side*(.10+.109*t+.036*Math.sin(Math.PI*t))+x*w,.085+.072*y-.009*x*side,
    -.02-.076*t-.034*Math.sin(Math.PI*t)+z*.034+x*w*side*.84+.013*bell((x*side+.18)*4)];
  });
  oval(head,[.045,.044,.037],[side*.093,.014,-.133],p.dark);
  oval(head,[.036,.036,.029],[side*.095,.015,-.146],p.eye);
  oval(head,[.026,.027,.019],[side*.094,.016,-.159],p.pupil);
  oval(head,[.0048,.0055,.004],[side*.094-.009,.027,-.176],p.glint);
  oval(head,[.003,.003,.002],[side*.094+.01,.008,-.177],p.glint);
 }
 const jaw=new THREE.Group();jaw.name='dog-jaw';jaw.position.set(0,-.064,-.103);head.add(jaw);
 oval(jaw,[.119,.052,.077],[0,-.026,-.021],p.mouth);
 oval(jaw,[.1,.036,.077],[0,-.051,-.031],p.dark);
 // Twin jowls lift at the sides, leaving a smiling mouth below the nose.
 for(const side of [-1,1]){
  sculpt(head,p.tan,26,(x,y,z,c)=>{
   const u=x*side,fold=bell((y+.69*u+.04)*7)*smoothstep(-z,.28,.73);
   c.copy(soot).multiplyScalar(1.25+.2*y-.67*fold);
   return [side*.053+.084*x,-.04+.056*y+.015*u*u-.019*u,-.157+.061*z+.025*u+.009*fold];
  });
 }
 // Pad the bridge around the nose so it blends into both cheeks.
 sculpt(head,p.tan,26,(x,y,z,c)=>{
  const crease=bell((y-.48)*8);
  c.copy(soot).multiplyScalar(1.6-.9*crease);
  return [.073*x,.012+.036*y-.039*x*x,-.17+.041*z+.005*crease];
 });
 sculpt(head,p.dark,20,(x,y,z)=>{
  return [.046*x*(1+.26*y),.004+.027*y,-.207+.029*z+.003*bell(x*11)];
 });
 for(const side of [-1,1])oval(head,[.009,.011,.005],[side*.02,.007,-.229],p.pupil).rotation.z=side*.42;
 sculpt(jaw,p.pink,24,(x,y,z)=>{
  return [.052*x,-.014+.017*y-.014*z*z-.004*bell(x*12),-.093+.057*z+.01*bell(x*7)];
 });
 return {head,jaw};
}
export function buildDog(art:WorldArt,team:Team){
 const p=palette(art),root=new THREE.Group();root.name='dog-companion';root.userData.breed='pug';
 const body=new THREE.Group();body.name='dog-body';root.add(body);
 const tail=pugBody(body,p,team),{head,jaw}=pugHead(body,p);
 batch(root);
 const gait=buildDogLegs(root,p.tan),legs=gait.limbs.map(l=>l.upper);
 const health=new THREE.Group();health.name='dog-health';health.position.y=.95;root.add(health);
 const background=new THREE.Mesh(new THREE.PlaneGeometry(.46,.065),p.bar),fill=new THREE.Mesh(new THREE.PlaneGeometry(.42,.033),team==='red'?p.barRed:p.barBlue);fill.position.z=.002;health.add(background,fill);
 root.userData.parts={body,head,jaw,legs,gait,tail,health,healthFill:fill};return root;
}
export function poseDog(model:THREE.Group,dog:Dog,time:number,phase:number,speed:number){
 const {body,head,jaw,gait,tail}=model.userData.parts,alive=dog.hp>0,weight=alive?Math.min(1,speed/2):0,bite=dog.state==='attack'?Math.max(0,Math.sin(Math.min(1,(time-dog.attackAt)/600)*Math.PI)):0;
 body.position.y=Math.cos(phase*2)*.011*weight;body.rotation.set(-.025*weight,0,0);head.rotation.x=-.16*bite+.022*Math.cos(phase*2)*weight;
 head.rotation.z=alive?.024*Math.sin(phase)*weight:0;
 jaw.rotation.x=alive?-.105-.12*weight-.39*bite-.028*Math.sin(time*.011):0;
 poseDogLegs(gait,phase,weight,body.position.y,alive);
 tail.rotation.y=alive?Math.sin(time*.012)*.23:0;model.rotation.set(0,dog.yaw,alive?0:Math.min(1,(time-dog.deadAt)/450)*Math.PI*.48);
}
export class DogModels{
 private models=new Map<string,{model:THREE.Group;phase:number}>();
 constructor(private art:WorldArt,private scene:THREE.Scene){}
 clear(){for(const {model} of this.models.values())disposeGroup(model);this.models.clear();}
 update(dogs:Dog[],time:number,dt:number,camera?:THREE.Camera){
  for(const dog of dogs){let state=this.models.get(dog.id);if(!state){const model=buildDog(this.art,dog.team);model.position.set(dog.x,dog.y,dog.z);state={model,phase:0};this.models.set(dog.id,state);this.scene.add(model);}
   const {model}=state,{x,z}=model.position;
   model.position.lerp(new THREE.Vector3(dog.x,dog.y,dog.z),1-Math.exp(-dt*20));
   const distance=Math.hypot(model.position.x-x,model.position.z-z),speed=dt>0?distance/dt:0;
   // Shorter steps at low speed still cover the distance travelled.
   const strideScale=Math.min(1,speed/2);
   if(strideScale>0)state.phase=(state.phase+distance*dogStrideRate/strideScale)%(2*Math.PI);
   poseDog(model,dog,time,state.phase,speed);
   const {health,healthFill}=model.userData.parts;health.visible=dog.hp>0;health.scale.setScalar(dog.hp>0?1:0);const ratio=THREE.MathUtils.clamp(dog.hp/DOG_RULES.hp,0,1);healthFill.scale.x=ratio;healthFill.position.x=-.21*(1-ratio);health.quaternion.copy(model.quaternion).invert();if(camera)health.quaternion.multiply(camera.getWorldQuaternion(new THREE.Quaternion()));
   if(dog.hp<=0){model.position.y=0;model.updateMatrixWorld(true);model.userData.parts.gait.mesh.computeBoundingBox();const floor=new THREE.Box3().setFromObject(model).min.y;model.position.y=dog.y-floor+.008;}
  }
  const ids=new Set(dogs.map(d=>d.id));for(const [id,{model}] of this.models)if(!ids.has(id)){disposeGroup(model);this.models.delete(id);}
 }
}
