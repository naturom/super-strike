import {grain,shadePanel,panelPaint,panelUV} from './model-finish';
import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {TREX_RULES,footprint,solidTop,solidGradient,type Solid,type Trex} from '@sirocco/shared';
import type {WorldArt} from './world';

type Palette=Record<'white'|'grey'|'frame'|'blue'|'red'|'gold'|'sensor'|'eye'|'beam'|'core'|'trail'|'enamel'|'alloy',THREE.Material>;
const palettes=new WeakMap<WorldArt,Palette>();
function palette(art:WorldArt){let p=palettes.get(art);if(p)return p;
 const roughnessMap=grain(art);
 p={
  trail:new THREE.MeshBasicMaterial({color:'#ff5db2',vertexColors:true,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true}),
  enamel:art.material('#ffffff',{vertexColors:true,map:panelPaint(art),roughnessMap,metalness:.32,roughness:.43}),
  alloy:art.material('#ffffff',{vertexColors:true,roughnessMap,metalness:.7,roughness:.52}),
  white:art.material('#dee4e8',{metalness:.38,roughness:.38}),grey:art.material('#657687',{metalness:.65,roughness:.43}),frame:art.material('#253239',{metalness:.78,roughness:.38}),blue:art.material('#17468b',{metalness:.42,roughness:.35}),red:art.material('#ad1d29',{metalness:.38,roughness:.38}),gold:art.material('#e8b83d',{metalness:.44,roughness:.37}),sensor:art.material('#ff3027'),eye:art.material('#f4c91c',{emissive:'#ffce00',emissiveIntensity:1.45,roughness:.2}),beam:art.material('#fb83cc',{transparent:true,opacity:.3,emissive:'#ff45a8',emissiveIntensity:1.7,depthWrite:false,roughness:.2}),core:art.material('#ffe8fb',{emissive:'#ffbfe9',emissiveIntensity:2.6,roughness:.1})};art.materials.push(p.trail);palettes.set(art,p);return p;
}
function joint(parent:THREE.Object3D,name:string,x:number,y:number,z:number){const g=new THREE.Group();g.name=name;g.position.set(x,y,z);parent.add(g);return g;}
function box(parent:THREE.Object3D,size:number[],at:number[],material:THREE.Material,r=.018){const mesh=new THREE.Mesh(new RoundedBoxGeometry(size[0],size[1],size[2],1,Math.min(r,...size.map(v=>v/4))),material);mesh.position.fromArray(at);parent.add(mesh);return mesh;}
function cylinder(parent:THREE.Object3D,radius:number,length:number,at:number[],material:THREE.Material,axis:'x'|'y'|'z'='y',top=radius){const mesh=new THREE.Mesh(new THREE.CylinderGeometry(top,radius,length,16),material);mesh.position.fromArray(at);if(axis==='x')mesh.rotation.z=Math.PI/2;if(axis==='z')mesh.rotation.x=Math.PI/2;parent.add(mesh);return mesh;}
/** An extruded outline retains the flat, tapered armour silhouette from every view. */
function panel(parent:THREE.Object3D,points:number[][],depth:number,at:number[],material:THREE.Material){const shape=new THREE.Shape();points.forEach(([x,y],i)=>i?shape.lineTo(x,y):shape.moveTo(x,y));shape.closePath();const geometry=new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:true,bevelSize:.003,bevelThickness:.003,bevelSegments:1,steps:1});geometry.translate(0,0,-depth/2);const mesh=new THREE.Mesh(geometry,material);mesh.position.fromArray(at);parent.add(mesh);return mesh;}
/** Preserve each joint, but bake the paint into a single enamel batch per joint. */
function batch(root:THREE.Group,p:Palette){
 const sets=new Map<THREE.Material,THREE.BufferGeometry[]>();
 // Keep the broad painted fins free of the repeat pattern used for body panels.
 const panelSize=root.name==='gundam-head'||root.name==='gundam-v-fin'?Infinity:.13;
 for(const child of [...root.children]){
  if(child instanceof THREE.Group){batch(child,p);continue;}
  if(!(child instanceof THREE.Mesh))continue;
  const source=child.material as THREE.MeshStandardMaterial;
  const metal=source===p.grey||source===p.frame||source===p.gold;
  const finish=metal?p.alloy:source.emissive.getHex()?source:p.enamel;
  if(finish===p.enamel)panelUV(child.geometry,panelSize);
  if(finish!==source)shadePanel(child.geometry,source.color,metal);
  child.updateMatrix();
  const part=child.geometry.index?child.geometry.toNonIndexed():child.geometry;
  const list=sets.get(finish)??[];
  list.push(part.applyMatrix4(child.matrix));sets.set(finish,list);
  if(part!==child.geometry)child.geometry.dispose();
  root.remove(child);
 }
 for(const [material,parts] of sets){
  const geometry=mergeGeometries(parts);parts.forEach(part=>part.dispose());
  const mesh=new THREE.Mesh(geometry,material);mesh.castShadow=mesh.receiveShadow=true;root.add(mesh);
 }
}
/** Faceted metal shells. Each cross section gives height, full width, depth,
 * fore/aft offset and optional lateral offset relative to its existing joint. */
type Section=[number,number,number,number?,number?];
function shell(parent:THREE.Object3D,material:THREE.Material,sections:Section[],cut=.22){
 const points:number[]=[],faces:number[]=[];
 const c=1-cut;
 for(const [y,w,d,z=0,x=0] of sections){
  const row=points.length/3;
  for(const [u,v] of [[-c,-1],[c,-1],[1,-c],[1,c],[c,1],[-c,1],[-1,c],[-1,-c]])
   points.push(x+u*w/2,y,z+v*d/2);
  if(row)for(let i=0;i<8;i++){
   const a=row+i,b=row+(i+1)%8;
   faces.push(a-8,a,b-8,b-8,a,b);
  }
 }
 const end=points.length/3-8;
 for(let i=1;i<7;i++)faces.push(0,i,i+1,end,end+i+1,end+i);
 const source=new THREE.BufferGeometry();
 source.setAttribute('position',new THREE.Float32BufferAttribute(points,3));source.setIndex(faces);
 const geometry=source.toNonIndexed();source.dispose();geometry.computeVertexNormals();
 geometry.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(faces.length*2),2));
 const mesh=new THREE.Mesh(geometry,material);parent.add(mesh);return mesh;
}

function torso(body:THREE.Group,p:Palette){
 shell(body,p.frame,[[2.16,.53,.36],[2.33,.66,.425],[2.79,.87,.44],[2.93,.78,.4]]);
 shell(body,p.blue,[[2.28,.58,.398],[2.38,.74,.48],[2.55,.88,.548],[2.8,.96,.565],[2.91,.82,.43],[2.94,.71,.38]]);
 shell(body,p.red,[[2.19,.264,.156,-.17],[2.37,.294,.195,-.23],[2.60,.34,.164,-.267],[2.65,.31,.105,-.248]]);
 shell(body,p.frame,[[2.923,.74,.414],[2.969,.7,.389]]);
 shell(body,p.white,[[2.959,.691,.39],[3.01,.62,.35]]);
 for(const side of [-1,1]){
  const vent=joint(body,'chest-inset',side*.275,2.692,-.277);
  vent.rotation.y=-side*.11;vent.rotation.x=.07;
  box(vent,[.248,.278,.066],[0,0,0],p.frame,.01);
  box(vent,[.234,.26,.029],[0,0,-.038],p.gold,.009);
  box(vent,[.208,.218,.012],[0,0,-.052],p.frame,.004);
  for(let i=0;i<4;i++)
   box(vent,[.202,.024,.04],[0,-.079+i*.052,-.068],p.gold,.003).rotation.x=-.4;
  shell(body,p.blue,[[2.83,.285,.11,-.257,side*.285],[2.89,.32,.135,-.243,side*.27],[2.97,.28,.13,-.155,side*.26]]);
  box(body,[.21,.062,.08],[side*.28,2.337,-.199],p.frame,.006).rotation.z=side*.19;
  for(let i=0;i<3;i++)box(body,[.025,.04,.016],[side*(.224+i*.048),2.33+i*.009,-.242],p.grey,.003);
  shell(body,p.gold,[[2.99,.115,.29,-.018,side*.205],[3.045,.09,.24,-.018,side*.205]]);
 }
 cylinder(body,.118,.13,[0,3.065,0],p.frame);
 cylinder(body,.125,.026,[0,3.063,0],p.grey);
}

function armPlates(shoulder:THREE.Group,elbow:THREE.Group,side:number,p:Palette){
 const x=side*.081;
 shell(shoulder,p.frame,[[-.239,.358,.30,0,x],[-.129,.45,.375,0,x],[.08,.34,.322,0,x]]);
 shell(shoulder,p.white,[[-.172,.46,.428,0,x],[-.138,.49,.455,0,x],[.105,.452,.411,0,x],[.173,.328,.299,0,x-.045*side]]);
 shell(shoulder,p.grey,[[-.193,.425,.407,0,x],[-.175,.438,.413,0,x]]);
 box(shoulder,[.243,.052,.017],[x,-.093,-.224],p.frame,.004);
 for(let j=0;j<3;j++)box(shoulder,[.057,.027,.014],[x+(j-1)*.073,-.094,-.235],p.grey,.002);
 cylinder(shoulder,.105,.048,[side*.314,-.035,0],p.grey,'x');
 cylinder(shoulder,.071,.05,[side*.324,-.035,0],p.frame,'x');
 cylinder(shoulder,.04,.051,[side*.332,-.035,0],p.grey,'x');
 shell(shoulder,p.white,[[-.537,.18,.198,0,.055*side],[-.488,.239,.26,0,.055*side],[-.26,.257,.28,0,.055*side],[-.225,.223,.255,0,.055*side]]);
 shell(elbow,p.frame,[[-.53,.177,.176],[-.454,.221,.24],[-.072,.201,.21]]);
 shell(elbow,p.white,[[-.457,.231,.224],[-.415,.272,.28],[-.19,.317,.342,-.018],[-.091,.28,.308,-.012]]);
 shell(elbow,p.grey,[[-.495,.204,.202],[-.465,.222,.211]]);
 shell(elbow,p.white,[[-.372,.16,.066,-.122],[-.232,.218,.094,-.164],[-.119,.19,.063,-.154]]);
 box(elbow,[.114,.028,.018],[0,-.243,-.207],p.frame,.003);
}

function legPlates(hip:THREE.Group,knee:THREE.Group,foot:THREE.Group,side:number,p:Palette){
 shell(hip,p.frame,[[-.641,.216,.242],[-.49,.265,.28],[-.08,.219,.205]]);
 shell(hip,p.white,[[-.549,.26,.286],[-.49,.302,.334],[-.305,.333,.363],[-.113,.293,.31]]);
 shell(hip,p.grey,[[-.58,.251,.252],[-.558,.274,.272]]);
 for(const s of [-1,1]){
  cylinder(knee,.102,.034,[s*.148,0,0],p.grey,'x');
  cylinder(knee,.067,.042,[s*.153,0,0],p.frame,'x');
  cylinder(knee,.041,.044,[s*.16,0,0],p.grey,'x');
 }
 shell(knee,p.frame,[[-.758,.209,.217],[-.39,.221,.261],[-.104,.274,.31]]);
 // The knee cap, shin ridge and calf are separate overlapping plates.
 shell(knee,p.white,[[-.664,.252,.302,.034],[-.56,.34,.409,.046],[-.326,.395,.468,.065],[-.177,.321,.373,.04],[-.12,.276,.302,.018]]);
 shell(knee,p.white,[[-.62,.158,.135,-.096],[-.36,.196,.157,-.148],[-.135,.145,.172,-.135]]);
 shell(knee,p.frame,[[-.205,.174,.097,-.173],[.064,.265,.17,-.134],[.134,.188,.102,-.119]]);
 shell(knee,p.white,[[-.198,.125,.101,-.193],[-.044,.242,.179,-.184],[.086,.237,.171,-.162],[.144,.144,.097,-.123]]);
 for(const s of [-1,1]){
  const badge=box(hip,[.071,.028,.012],[s*.065,-.391,-.174],p.grey,.002);
  badge.rotation.x=.08;
 }
 box(knee,[.11,.027,.018],[0,.02,-.267],p.grey,.002);
 box(knee,[.028,.177,.17],[side*.187,-.369,.086],p.grey,.006);
 for(let i=0;i<3;i++)box(knee,[.02,.026,.129],[side*.199,-.323-i*.047,.086],p.frame,.002);
 shell(knee,p.grey,[[-.702,.238,.27,.02],[-.669,.252,.281,.021]]);
 shell(foot,p.frame,[[-.255,.358,.632,-.142],[-.226,.392,.672,-.142],[-.196,.384,.66,-.142]]);
 shell(foot,p.red,[[-.197,.384,.66,-.142],[-.144,.388,.661,-.14],[-.09,.356,.61,-.122],[-.021,.302,.335,-.029]]);
 shell(foot,p.white,[[-.08,.358,.365,-.016],[-.041,.369,.374,-.016],[.076,.317,.285,.001],[.09,.276,.233,.001]]);
 box(foot,[.265,.033,.039],[0,-.106,-.424],p.grey,.006).rotation.x=-.64;
}

/** Helmet plates use millimetres from the bridge of the visor, with positive
 * depth towards the viewer. A raised centre gives the crest its folded facets. */
type HelmetPoint=[number,number,number];
function plate(parent:THREE.Group,material:THREE.Material,outline:HelmetPoint[],depth:number,peak?:HelmetPoint){
 // Keep the same diagonals on both sides of non-planar armour.
 const mirrored=outline.every(([x])=>x<=0);
 const contour=outline.map(([x,y])=>new THREE.Vector2(mirrored?-x:x,y));
 const n=outline.length,vertices:number[]=[],indices:number[]=[];
 const vertex=([x,y,z]:HelmetPoint)=>vertices.push(x*.001,y*.001,-z*.001);
 for(const point of outline)vertex(point);
 // A slight taper avoids edge-on slivers from the buried sides of the plates.
 const center=contour.reduce((sum,p)=>sum.add(p),new THREE.Vector2()).divideScalar(n);
 if(mirrored)center.x*=-1;
 for(const [x,y,z] of outline)vertex([x+.02*(center.x-x),y+.02*(center.y-y),z-depth]);
 if(peak)vertex(peak);
 for(const [a,j,b] of THREE.ShapeUtils.triangulateShape(contour,[])){
  const i=mirrored?b:a,k=mirrored?a:b;
  if(!peak)indices.push(k,j,i);
  indices.push(i+n,j+n,k+n);
 }
 const clockwise=THREE.ShapeUtils.isClockWise(contour)!==mirrored;
 for(let i=0;i<n;i++){
  const j=(i+1)%n,a=clockwise?i:j,b=clockwise?j:i;
  if(peak)indices.push(a,b,2*n);
  indices.push(a,b+n,b,a,a+n,b+n);
 }
 const source=new THREE.BufferGeometry();
 source.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));source.setIndex(indices);
 const g=source.toNonIndexed();source.dispose();g.computeVertexNormals();
 g.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(indices.length*2),2));
 parent.add(new THREE.Mesh(g,material));
}

function helmet(body:THREE.Group,p:Palette){
 const head=joint(body,'gundam-head',0,3.28,-.015);
 const fins=joint(head,'gundam-v-fin',0,0,0);
 // Taper the back of the helmet into the neck and keep the visor in shadow.
 shell(head,p.frame,[[-.174,.205,.24],[-.1,.25,.302],[-.015,.26,.296],[.096,.258,.25]]);
 shell(head,p.white,[[-.156,.324,.25,.05],[-.083,.366,.306,.04],[.074,.361,.34,.025],[.145,.308,.316,.019],[.197,.229,.259,.016],[.221,.15,.213,.014],[.229,.069,.183,.016]],.39);
 shell(head,p.white,[[.15,.116,.332],[.22,.109,.315],[.278,.097,.23,-.026],[.294,.076,.206,-.027]]);
 plate(head,p.grey,[[-43,184,180],[-38,272,167],[-29,283,165],[29,283,165],[38,272,167],[43,184,180]],52);
 plate(head,p.sensor,[[-34,186,188],[-29,264,176],[-21,272,175],[21,272,175],[29,264,176],[34,186,188]],15);
 // The folded red keystone overlaps both roots of the swept V-fin.
 plate(fins,p.red,[[0,3,263],[69,72,249],[34,199,225],[-34,199,225],[-69,72,249]],59,[0,94,271]);
 box(head,[.009,.029,.006],[0,.182,-.234],p.frame,.001).rotation.x=.41;
 for(const side of [-1,1]){
  const reflect=([x,y,z]:HelmetPoint):HelmetPoint=>[side*x,y,z];
  const cheek=(material:THREE.Material,outline:HelmetPoint[],depth:number,peak?:HelmetPoint)=>
   plate(head,material,outline.map(reflect),depth,peak&&reflect(peak));
  const wing:HelmetPoint[]=[[22,65,218],[88,104,214],[368,391,121],[41,177,189]];
  plate(fins,p.white,wing.map(reflect),17,reflect([95,168,232]));
  // Paired gold bezels beside the crown.
  cylinder(head,.031,.099,[side*.142,.133,-.086],p.white,'z');
  cylinder(head,.027,.024,[side*.142,.133,-.146],p.gold,'z');
  cylinder(head,.018,.008,[side*.142,.133,-.158],p.frame,'z');
  // Recessed eye, red lower rim, and overhanging brow.
  cheek(p.frame,[[0,54,219],[121,64,158],[124,-18,154],[94,-77,161],[0,-64,219]],81);
  cheek(p.eye,[[27,-3,218],[104,17,188],[102,6,189],[79,-14,199],[32,-7,216]],11);
  cheek(p.red,[[0,-7,233],[79,-25,202],[118,-1,173],[95,-47,188],[0,-52,230]],34);
  cheek(p.frame,[[33,-14,223],[38,-15,222],[43,-50,222],[38,-48,223]],7);
  cheek(p.white,[[0,-4,243],[97,16,197],[152,38,164],[138,92,154],[88,116,177],[0,90,233]],78,[103,56,204]);
  // The mask folds along its centreline. Two chevrons follow the same ridge.
  cheek(p.white,[[0,-35,255],[40,-47,236],[94,-47,201],[85,-116,200],[41,-178,216],[0,-188,246]],79,[40,-117,241]);
  for(const y of [-63,-86]){
   cheek(p.frame,[[0,y,258],[28,y-10,248],[28,y-18,248],[0,y-8,258]],15);
  }
  // Boxed side intakes narrow towards the jaw. The five dark openings face
  // slightly outwards, behind the forward edge of each cheek rail.
  const intake:HelmetPoint[]=[[133,98,135],[183,53,92],[203,22,74],[202,-46,73],[181,-145,90],[132,-164,132]];
  cheek(p.white,intake,197);
  for(let row=0;row<5;row++){
   const y=39-39*row,x=155-row*2,outer=[188,195,193,185,176][row];
   const vent=(u:number,v:number):HelmetPoint=>[u,v,262-.89*u];
   cheek(p.frame,[vent(x,y),vent(outer,y-6),vent(outer-3,y-31),vent(x-2,y-29)],16);
  }
  cheek(p.white,[[116,99,159],[156,85,141],[155,-53,144],[134,-177,144],[94,-180,177],[103,-63,185],[122,-13,177]],123);
  cheek(p.grey,[[104,-60,187],[137,-61,160],[127,-172,160],[93,-178,186]],18);
  for(const y of [-73,-166]){
   const x=y===-73?118:108;
   cheek(p.frame,[[x-10,y+10,188],[x+10,y+10,173],[x+9,y-10,174],[x-11,y-10,189]],15);
   cheek(p.white,[[x-5,y+5,186],[x+5,y+5,179],[x+4,y-5,180],[x-6,y-5,187]],6);
  }
  // Break up the solid side shell with a stepped circular ear cover.
  cylinder(head,.072,.022,[side*.193,.002,.006],p.grey,'x');
  cylinder(head,.056,.025,[side*.195,.002,.006],p.white,'x');
 }
 shell(head,p.red,[[-.226,.062,.072,-.247],[-.184,.064,.075,-.245],[-.143,.053,.077,-.23],[-.134,.041,.066,-.222]],.26);
 return head;
}

// A short ribbon follows the blade's actual endpoints. Keep samples local
// to the model, so network position corrections cannot smear the trail.
function saberTrail(root:THREE.Group,blade:THREE.Group,material:THREE.Material){
 const count=8,age=new Float64Array(count),geometry=new THREE.PlaneGeometry(1,1,1,count-1);
 const pos=geometry.attributes.position as THREE.BufferAttribute;
 const colors=new THREE.BufferAttribute(new Float32Array(count*8),4);
 pos.setUsage(THREE.DynamicDrawUsage);colors.setUsage(THREE.DynamicDrawUsage);
 geometry.setAttribute('color',colors);
 for(let i=0;i<pos.count;i++)pos.setXYZ(i,0,1,0);
 const mesh=new THREE.Mesh(geometry,material);
 mesh.name='gundam-saber-trail';mesh.visible=false;mesh.frustumCulled=false;root.add(mesh);
 const local=new THREE.Matrix4(),point=new THREE.Vector3();
 let samples=0;
 return (elapsed:number)=>{
  mesh.visible=false;
  const t=elapsed-TREX_RULES.windup;
  if(t< -120||t>115){samples=0;return;}
  if(samples&&(t<age[0]||t-age[0]>65))samples=0;
  if(!samples||t>age[0]){
   samples=Math.min(count,samples+1);
   age.copyWithin(1,0);pos.array.copyWithin(6,0);
  }
  age[0]=t;
  local.copy(root.matrixWorld).invert().multiply(blade.matrixWorld);
  for(let i=0;i<2;i++){
   point.set(0,0,i?-1.48:-.04).applyMatrix4(local);
   pos.setXYZ(i,point.x,point.y,point.z);
  }
  if(samples<2)return;
  const intensity=THREE.MathUtils.smoothstep(t,-120,-50)*(1-THREE.MathUtils.smoothstep(t,25,115));
  for(let i=0;i<samples;i++){
   const fade=intensity*(1-THREE.MathUtils.smoothstep(t-age[i],0,48));
   colors.setXYZW(2*i,1,1,1,.08*fade);
   colors.setXYZW(2*i+1,1,1,1,.48*fade);
  }
  geometry.setDrawRange(0,6*(samples-1));pos.needsUpdate=colors.needsUpdate=true;mesh.visible=true;
 };
}

export function buildGundam(art:WorldArt){
 const p=palette(art),root=new THREE.Group(),body=joint(root,'gundam-body',0,0,0);root.name='rx-78-2';
 // Pelvis and individually hinged skirt armour surround the exposed waist frame.
 box(body,[.63,.27,.39],[0,1.89,0],p.frame);shell(body,p.red,[[1.975,.527,.387],[2.035,.61,.405],[2.148,.575,.398],[2.31,.542,.353]]);box(body,[.251,.203,.094],[0,1.887,-.23],p.frame);box(body,[.196,.157,.05],[0,1.891,-.266],p.red);
 const skirts:THREE.Group[]=[];
 for(const side of [-1,1]){
  const front=joint(body,`gundam-front-skirt-${side}`,side*.238,2.02,-.19);skirts.push(front);front.rotation.y=-side*.12;panel(front,[[-.155,0],[.155,0],[.20,-.43],[-.17,-.43]],.095,[0,0,-.045],p.white);box(front,[.185,.16,.037],[0,-.139,-.105],p.frame,.009);box(front,[.161,.134,.037],[0,-.139,-.127],p.gold,.009);box(front,[.21,.018,.014],[0,-.34,-.098],p.grey);
  const sideSkirt=joint(body,`gundam-side-skirt-${side}`,side*.43,2.01,0);sideSkirt.rotation.z=side*.13;box(sideSkirt,[.13,.36,.43],[0,-.17,0],p.white);box(sideSkirt,[.018,.08,.25],[side*.076,-.17,0],p.grey);
  box(body,[.32,.32,.10],[side*.2,1.82,.24],p.white);
 }
 // Pivot the chest independently so a turn never drags the planted feet.
 const waist=joint(body,'gundam-waist',0,2.22,0);
 const chest=joint(waist,'gundam-upper-body',0,-waist.position.y,0);
 torso(chest,p);
 const head=helmet(chest,p);
 // Backpack with recessed engine bells and the two stored saber handles.
 const pack=joint(chest,'gundam-backpack',0,2.65,.32);box(pack,[.63,.53,.27],[0,0,0],p.frame);box(pack,[.47,.30,.03],[0,.04,.15],p.grey);
 for(const side of [-1,1]){cylinder(pack,.12,.13,[side*.18,-.10,.20],p.grey,'z',.09);cylinder(pack,.078,.145,[side*.18,-.10,.213],p.frame,'z',.052);const handle=joint(pack,`gundam-stored-saber-${side}`,side*.24,.32,.015);handle.rotation.z=-side*.10;cylinder(handle,.035,.40,[0,.14,0],p.white);for(let i=0;i<3;i++)cylinder(handle,.039,.018,[0,.05+i*.06,0],p.grey);}
 const arms:THREE.Group[]=[],elbows:THREE.Group[]=[],hands:THREE.Group[]=[];
 for(const side of [-1,1]){
  const shoulder=joint(chest,side<0?'gundam-left-arm':'gundam-right-arm',side*.584,2.85,0);arms.push(shoulder);cylinder(shoulder,.14,.22,[0,-.03,0],p.frame,'x');
  const elbow=joint(shoulder,`gundam-elbow-${side}`,side*.055,-.59,0);elbows.push(elbow);cylinder(elbow,.12,.25,[0,0,0],p.frame,'x');cylinder(elbow,.073,.27,[0,0,0],p.grey,'x');
  armPlates(shoulder,elbow,side,p);
  const hand=joint(elbow,`gundam-hand-${side}`,0,-.54,-.01);hands.push(hand);cylinder(hand,.065,.10,[0,.015,0],p.frame);box(hand,[.16,.15,.16],[0,-.07,0],p.frame);box(hand,[.038,.097,.136],[side*.083,-.054,0],p.grey);for(let i=0;i<4;i++)box(hand,[.031,.11,.045],[-.058+i*.039,-.08,-.102],p.grey,.005);
 }
 // Counter the forearm's bend so the top rim stays ahead of the shoulder.
 // Turn the face outwards, keeping the inside edge clear of the elbow.
 const shield=joint(elbows[0],'gundam-shield',-.275,-.288,-.285);
 shield.rotation.set(-.27,.39,0,'YXZ');
 const outline=[[-.31,.73],[.31,.73],[.36,.54],[.31,-.53],[0,-.82],[-.31,-.53],[-.36,.54]];
 panel(shield,outline,.10,[0,0,0],p.white);panel(shield,outline.map(([x,y])=>[x*.82,y*.88]),.035,[0,0,-.071],p.red);box(shield,[.35,.10,.025],[0,.17,-.10],p.gold);box(shield,[.095,.52,.025],[0,.08,-.104],p.gold);box(shield,[.17,.07,.018],[0,.51,-.10],p.frame);
 // The raised hub is the only contact with the forearm shell.
 box(shield,[.25,.46,.07],[.095,0,.085],p.frame);
 cylinder(shield,.105,.047,[.126,0,.137],p.grey,'z');
 cylinder(shield,.078,.056,[.126,0,.18],p.frame,'z');
 // Beam rifle for patrol; a lit saber replaces it when the unit closes to attack.
 const rifle=joint(hands[1],'gundam-beam-rifle',0,-.07,-.055);box(rifle,[.14,.18,.46],[0,.015,-.19],p.frame);box(rifle,[.09,.21,.12],[0,-.13,-.08],p.frame);cylinder(rifle,.039,.55,[0,.04,-.63],p.frame,'z');cylinder(rifle,.057,.08,[0,.04,-.94],p.grey,'z');box(rifle,[.10,.12,.14],[0,.15,-.24],p.grey);cylinder(rifle,.044,.055,[0,.15,-.33],p.gold,'z');box(rifle,[.07,.04,.28],[0,.20,-.19],p.frame);box(rifle,[.07,.15,.22],[.105,.015,-.22],p.frame);
 const saber=joint(hands[1],'gundam-beam-saber',0,-.08,-.02);cylinder(saber,.035,.22,[0,0,-.08],p.white,'z');cylinder(saber,.052,.035,[0,0,-.19],p.grey,'z');const blade=joint(saber,'gundam-saber-blade',0,0,-.20);cylinder(blade,.032,1.48,[0,0,-.74],p.core,'z');cylinder(blade,.073,1.49,[0,0,-.745],p.beam,'z');
 const legs:THREE.Group[]=[],knees:THREE.Group[]=[],feet:THREE.Group[]=[];
 for(const side of [-1,1]){
  const hip=joint(body,side<0?'gundam-left-leg':'gundam-right-leg',side*.228,1.70,0);legs.push(hip);cylinder(hip,.105,.20,[0,-.03,0],p.frame,'x');
  const knee=joint(hip,`gundam-knee-${side}`,0,-.67,0);knees.push(knee);cylinder(knee,.12,.30,[0,0,0],p.frame,'x');
  const foot=joint(knee,`gundam-foot-${side}`,0,-.79,-.015);feet.push(foot);cylinder(foot,.085,.23,[0,.01,0],p.frame,'x');
  legPlates(hip,knee,foot,side,p);
 }
 batch(body,p);root.userData.gundamRig={trail:saberTrail(root,blade,p.trail),body,waist,head,arms,elbows,hands,legs,knees,feet,skirts,rifle,saber,blade,phase:0,previous:new THREE.Vector3(),initialized:false};return root;
}

function supportingPlane(unit:Trex,solids:Solid[]){let floor:Solid|undefined,height=-Infinity;for(const solid of solids)if(solid.kind==='floor'&&footprint(unit,solid,0)){const top=solidTop(solid,unit);if(top<=unit.y+.08&&top>height){floor=solid;height=top;}}const normal=new THREE.Vector3(0,1,0);if(floor){const slope=solidGradient(floor);normal.set(-slope.x,1,-slope.z).normalize();}return {point:new THREE.Vector3(unit.x,floor?height:unit.y,unit.z),normal};}
function clearance(body:THREE.Group,point:THREE.Vector3,normal:THREE.Vector3){body.updateWorldMatrix(true,true);let min=Infinity;const vertex=new THREE.Vector3();body.traverseVisible(part=>{if(!(part instanceof THREE.Mesh))return;const p=part.geometry.attributes.position;for(let i=0;i<p.count;i++){vertex.fromBufferAttribute(p,i).applyMatrix4(part.matrixWorld).sub(point);min=Math.min(min,vertex.dot(normal));}});return min;}
export function poseGundam(root:THREE.Group,unit:Trex,time:number,dt:number,solids:Solid[]=[]){
 const rig=root.userData.gundamRig;if(!rig||unit.hp<=0&&rig.settledAt===unit.deadAt)return;
 const {body,waist,head,arms,elbows,hands,legs,knees,feet,skirts,rifle,saber,blade}=rig as {body:THREE.Group;waist:THREE.Group;hands:THREE.Group[];head:THREE.Group;arms:THREE.Group[];elbows:THREE.Group[];legs:THREE.Group[];knees:THREE.Group[];feet:THREE.Group[];skirts:THREE.Group[];rifle:THREE.Group;saber:THREE.Group;blade:THREE.Group};
 const distance=rig.initialized?Math.hypot(root.position.x-rig.previous.x,root.position.z-rig.previous.z):0;rig.previous.copy(root.position);rig.initialized=true;if(distance<2&&unit.hp>0)rig.phase+=distance*3.2;
 const moving=unit.hp>0?Math.min(1,dt>0?distance/dt/2:0):0,phase=rig.phase;
 body.position.set(0,Math.abs(Math.sin(phase))*.028*moving,0);body.rotation.set(moving*.035,0,Math.sin(phase)*.018*moving);
 head.rotation.set(0,Math.sin(time*.0007)*.06*(1-moving),0);
 waist.rotation.set(0,0,0);hands[1].rotation.x=0;
 const stored=body.getObjectByName('gundam-stored-saber-1');if(stored)stored.visible=unit.state!=='hunt'&&unit.state!=='attack';
 rifle.visible=unit.hp>0&&unit.state!=='hunt'&&unit.state!=='attack';saber.visible=unit.hp>0&&(unit.state==='hunt'||unit.state==='attack');blade.scale.setScalar(1+.012*Math.sin(time*.035));
 for(let i=0;i<2;i++){const side=i===0?-1:1,stride=Math.sin(phase+i*Math.PI)*moving;
  legs[i].rotation.set(stride*.33,0,side*.047);knees[i].rotation.x=Math.max(0,-stride)*.55;feet[i].rotation.x=-legs[i].rotation.x-knees[i].rotation.x;
  const lift=Math.max(0,-stride)*.07;legs[i].position.y=.255+.67*Math.cos(legs[i].rotation.x)+.79*Math.cos(legs[i].rotation.x+knees[i].rotation.x)+lift-body.position.y;skirts[i].rotation.x=.12+Math.max(0,stride)*.20;
  arms[i].rotation.set(-stride*.15+(i===1?.25:.12),i===1?-.12:.06,side*-.06,'XYZ');elbows[i].rotation.x=i===1?.38:.28;
 }
 if(saber.visible){
  // The waist leads the shoulder. The hand finishes last, carrying the
  // blade past contact before the slower return to the hunting pose.
  const t=unit.state==='attack'?time-unit.attackAt:0;
  const smooth=THREE.MathUtils.smoothstep,impact=TREX_RULES.windup;
  const load=smooth(t,0,impact-120),recover=smooth(t,impact+110,TREX_RULES.attackMs);
  const turn=smooth(t,impact-155,impact+65),cut=smooth(t,impact-120,impact+90);
  const weight=load*(1-recover);
  const pose=(idle:number,raised:number,finish:number,progress=cut)=>
   idle+weight*(THREE.MathUtils.lerp(raised,finish,progress)-idle);
  waist.rotation.set(pose(0,.07,-.26,turn),pose(0,-.52,.58,turn),pose(0,.10,-.12,turn),'YXZ');
  head.rotation.x=-waist.rotation.x*.72;
  head.rotation.y=head.rotation.y*(1-weight)-waist.rotation.y*.85;
  const snap=Math.sin(Math.PI*cut)*weight;
  arms[1].rotation.set(pose(.68,1.77,.92)-.17*snap,pose(-.16,-.65,.32),pose(.08,.28,-.10),'YXZ');
  elbows[1].rotation.x=pose(.70,.68,.14,turn);
  hands[1].rotation.x=pose(-.12,-.20,-.80)-.12*snap;
  saber.rotation.x=-.96;
  arms[0].rotation.x=pose(.30,.59,-.28,turn);
  arms[0].rotation.z-=weight*.18;
  // Match the shin bend to the thigh so the ankle stays under the hip.
  const thigh=pose(0,.17,.36,turn),shin=Math.asin(.67*Math.sin(thigh)/.79);
  body.position.y-=.67*(1-Math.cos(thigh))+.79*(1-Math.cos(shin));
  for(let i=0;i<2;i++){
   legs[i].rotation.x+=thigh;knees[i].rotation.x-=thigh+shin;
   feet[i].rotation.x+=shin;skirts[i].rotation.x+=thigh*.65;
  }
 }
 if(unit.hp<=0){
  if(rig.groundAt!==unit.deadAt){rig.groundAt=unit.deadAt;rig.ground=supportingPlane(unit,solids);}const {point,normal}=rig.ground as ReturnType<typeof supportingPlane>,fall=THREE.MathUtils.smoothstep((time-unit.deadAt)/1000,0,1.2),pivot=new THREE.Vector3(0,1.65,0);
  head.rotation.set(fall*.15,0,fall*.12);for(let i=0;i<2;i++){legs[i].position.y=1.70;legs[i].rotation.set(-fall*.25,0,(i===0?-1:1)*fall*.035);knees[i].rotation.x=fall*.02;feet[i].rotation.x=-fall*(Math.PI/2-.23);arms[i].rotation.set(fall*.2,0,(i===0?1:-1)*fall*.12);elbows[i].rotation.x=fall*.4;}
  const localNormal=normal.clone().applyQuaternion(root.getWorldQuaternion(new THREE.Quaternion()).invert()),tilt=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),localNormal);body.quaternion.identity().slerp(tilt,fall).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),fall*Math.PI/2));body.position.copy(pivot).sub(pivot.clone().applyQuaternion(body.quaternion));body.position.y+=(.008-clearance(body,point,normal))/normal.y;if(fall===1)rig.settledAt=unit.deadAt;
 }else{rig.settledAt=undefined;rig.groundAt=undefined;}
 root.updateWorldMatrix(true,true);
 rig.trail(unit.state==='attack'&&unit.hp>0?time-unit.attackAt:0);
}
