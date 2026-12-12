import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {footprint,solidTop,solidGradient,type Solid,type Trex} from '@sirocco/shared';
import type {WorldArt} from './world';

type Palette=Record<'white'|'grey'|'frame'|'blue'|'red'|'gold'|'eye'|'beam'|'core',THREE.Material>;
const palettes=new WeakMap<WorldArt,Palette>();
function palette(art:WorldArt){let p=palettes.get(art);if(p)return p;
 p={white:art.material('#e6e8e3',{metalness:.38,roughness:.38}),grey:art.material('#9ca9ad',{metalness:.65,roughness:.43}),frame:art.material('#253239',{metalness:.78,roughness:.38}),blue:art.material('#174889',{metalness:.42,roughness:.35}),red:art.material('#bc2930',{metalness:.38,roughness:.38}),gold:art.material('#e8b83d',{metalness:.44,roughness:.37}),eye:art.material('#85ffc5',{emissive:'#39ff95',emissiveIntensity:1.5,roughness:.2}),beam:art.material('#fb83cc',{transparent:true,opacity:.3,emissive:'#ff45a8',emissiveIntensity:1.7,depthWrite:false,roughness:.2}),core:art.material('#ffe8fb',{emissive:'#ffbfe9',emissiveIntensity:2.6,roughness:.1})};palettes.set(art,p);return p;
}
function joint(parent:THREE.Object3D,name:string,x:number,y:number,z:number){const g=new THREE.Group();g.name=name;g.position.set(x,y,z);parent.add(g);return g;}
function box(parent:THREE.Object3D,size:number[],at:number[],material:THREE.Material,r=.018){const mesh=new THREE.Mesh(new RoundedBoxGeometry(size[0],size[1],size[2],1,Math.min(r,...size.map(v=>v/4))),material);mesh.position.fromArray(at);parent.add(mesh);return mesh;}
function cylinder(parent:THREE.Object3D,radius:number,length:number,at:number[],material:THREE.Material,axis:'x'|'y'|'z'='y',top=radius){const mesh=new THREE.Mesh(new THREE.CylinderGeometry(top,radius,length,16),material);mesh.position.fromArray(at);if(axis==='x')mesh.rotation.z=Math.PI/2;if(axis==='z')mesh.rotation.x=Math.PI/2;parent.add(mesh);return mesh;}
/** An extruded outline retains the flat, tapered armour silhouette from every view. */
function panel(parent:THREE.Object3D,points:number[][],depth:number,at:number[],material:THREE.Material){const shape=new THREE.Shape();points.forEach(([x,y],i)=>i?shape.lineTo(x,y):shape.moveTo(x,y));shape.closePath();const geometry=new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:false,steps:1});geometry.translate(0,0,-depth/2);const mesh=new THREE.Mesh(geometry,material);mesh.position.fromArray(at);parent.add(mesh);return mesh;}
/** Rigid armour is batched per material at each joint; moving joints stay separate. */
function batch(root:THREE.Group){for(const child of [...root.children])if(child instanceof THREE.Group)batch(child);const sets=new Map<THREE.Material,THREE.BufferGeometry[]>();for(const child of [...root.children])if(child instanceof THREE.Mesh&&!Array.isArray(child.material)){child.updateMatrix();const geometry=child.geometry.clone().applyMatrix4(child.matrix);const list=sets.get(child.material)??[];list.push(geometry);sets.set(child.material,list);root.remove(child);child.geometry.dispose();}
 for(const [material,geometries] of sets){const plain=geometries.map(g=>g.index?g.toNonIndexed():g.clone()),merged=mergeGeometries(plain);for(const g of [...geometries,...plain])g.dispose();if(!merged)continue;const mesh=new THREE.Mesh(merged,material);mesh.castShadow=mesh.receiveShadow=true;root.add(mesh);}
}
export function buildGundam(art:WorldArt){
 const p=palette(art),root=new THREE.Group(),body=joint(root,'gundam-body',0,0,0);root.name='rx-78-2';
 // Pelvis and individually hinged skirt armour surround the exposed waist frame.
 box(body,[.63,.27,.39],[0,1.89,0],p.frame);box(body,[.55,.28,.35],[0,2.12,0],p.red);box(body,[.24,.18,.045],[0,2.05,-.225],p.gold);box(body,[.15,.13,.065],[0,1.85,-.22],p.red);
 const skirts:THREE.Group[]=[];
 for(const side of [-1,1]){
  const front=joint(body,`gundam-front-skirt-${side}`,side*.205,2.02,-.19);skirts.push(front);panel(front,[[-.155,0],[.155,0],[.20,-.43],[-.17,-.43]],.095,[0,0,-.045],p.white);box(front,[.21,.022,.014],[.01,-.30,-.102],p.grey);
  const sideSkirt=joint(body,`gundam-side-skirt-${side}`,side*.43,2.01,0);sideSkirt.rotation.z=side*.13;box(sideSkirt,[.13,.36,.43],[0,-.17,0],p.white);box(sideSkirt,[.018,.08,.25],[side*.076,-.17,0],p.grey);
  box(body,[.32,.32,.10],[side*.2,1.82,.24],p.white);
 }
 // Blue chest, split white collar, yellow louvres and red Core Fighter cockpit.
 box(body,[.87,.65,.48],[0,2.61,0],p.blue,.055);box(body,[.58,.14,.43],[0,2.96,0],p.grey);box(body,[.62,.10,.24],[0,2.97,-.15],p.white);
 panel(body,[[-.18,.17],[.18,.17],[.13,-.22],[-.13,-.22]],.10,[0,2.44,-.28],p.red);
 for(const side of [-1,1]){box(body,[.25,.29,.065],[side*.275,2.68,-.28],p.gold);box(body,[.20,.22,.018],[side*.275,2.68,-.321],p.frame);for(let i=0;i<4;i++){const slat=box(body,[.205,.029,.032],[side*.275,2.595+i*.055,-.341],p.gold,.003);slat.rotation.x=-.22;}box(body,[.29,.08,.055],[side*.28,2.89,-.28],p.white);}
 cylinder(body,.105,.12,[0,3.07,0],p.frame);
 // Helmet: angular face mask, twin camera eyes, cheek ducts, red chin and V-fin.
 const head=joint(body,'gundam-head',0,3.28,-.015);box(head,[.37,.33,.31],[0,.035,.015],p.white,.065);box(head,[.20,.12,.32],[0,.18,.015],p.white);box(head,[.11,.065,.045],[0,.215,-.157],p.red);box(head,[.072,.035,.014],[0,.22,-.187],p.eye);
 box(head,[.29,.075,.045],[0,.045,-.168],p.frame,.006);const fins=joint(head,'gundam-v-fin',0,.145,-.19);
 for(const side of [-1,1]){
  const eye=panel(head,[[-.05,.014],[.047,.014],[.038,-.016],[-.045,-.010]],.012,[side*.072,.044,-.196],p.eye);eye.rotation.z=-side*.09;
  cylinder(head,.083,.055,[side*.207,.025,.008],p.grey,'x');cylinder(head,.052,.062,[side*.209,.025,.008],p.white,'x');
  panel(head,[[-.065,.09],[.065,.07],[.045,-.12],[-.065,-.08]],.11,[side*.155,-.07,-.135],p.white);
  for(let i=0;i<3;i++)box(head,[.014,.071,.016],[side*(.119+i*.025),-.062,-.202],p.frame,.002);
  panel(fins,[[0,0],[side*.065,.025],[side*.335,.27],[side*.275,.235]],.025,[0,0,0],p.gold);
  cylinder(head,.028,.035,[side*.147,.145,-.16],p.grey,'z');cylinder(head,.017,.04,[side*.147,.145,-.168],p.frame,'z');
 }
 panel(head,[[-.07,.075],[.07,.075],[.09,-.04],[0,-.105],[-.09,-.04]],.05,[0,-.055,-.216],p.white);box(head,[.075,.013,.008],[0,-.075,-.247],p.frame,.001);box(head,[.069,.012,.008],[0,-.105,-.247],p.frame,.001);panel(head,[[-.045,.04],[.045,.04],[.035,-.055],[-.035,-.055]],.065,[0,-.17,-.205],p.red);
 // Backpack with recessed engine bells and the two stored saber handles.
 const pack=joint(body,'gundam-backpack',0,2.65,.32);box(pack,[.63,.53,.27],[0,0,0],p.frame);box(pack,[.47,.30,.03],[0,.04,.15],p.grey);
 for(const side of [-1,1]){cylinder(pack,.12,.13,[side*.18,-.10,.20],p.grey,'z',.09);cylinder(pack,.078,.145,[side*.18,-.10,.213],p.frame,'z',.052);const handle=joint(pack,`gundam-stored-saber-${side}`,side*.24,.32,.015);handle.rotation.z=-side*.10;cylinder(handle,.035,.40,[0,.14,0],p.white);for(let i=0;i<3;i++)cylinder(handle,.039,.018,[0,.05+i*.06,0],p.grey);}
 const arms:THREE.Group[]=[],elbows:THREE.Group[]=[],hands:THREE.Group[]=[];
 for(const side of [-1,1]){
  const shoulder=joint(body,side<0?'gundam-left-arm':'gundam-right-arm',side*.57,2.85,0);arms.push(shoulder);cylinder(shoulder,.14,.22,[0,-.03,0],p.frame,'x');
  panel(shoulder,[[-.22,.13],[.22,.13],[.235,-.20],[-.20,-.20]],.40,[side*.08,.03,0],p.white);box(shoulder,[.29,.025,.025],[side*.08,-.105,-.218],p.grey);box(shoulder,[.025,.16,.11],[side*.30,.015,0],p.grey);
  box(shoulder,[.23,.40,.26],[side*.055,-.37,0],p.white);const elbow=joint(shoulder,`gundam-elbow-${side}`,side*.055,-.59,0);elbows.push(elbow);cylinder(elbow,.12,.25,[0,0,0],p.frame,'x');cylinder(elbow,.073,.27,[0,0,0],p.grey,'x');
  box(elbow,[.29,.43,.31],[0,-.26,-.012],p.white);box(elbow,[.16,.16,.025],[0,-.23,-.179],p.grey);box(elbow,[.10,.07,.015],[0,-.29,-.195],p.frame);
  const hand=joint(elbow,`gundam-hand-${side}`,0,-.54,-.01);hands.push(hand);cylinder(hand,.065,.10,[0,.015,0],p.frame);box(hand,[.16,.15,.16],[0,-.07,0],p.frame);for(let i=0;i<4;i++)box(hand,[.031,.11,.045],[-.058+i*.039,-.08,-.102],p.grey,.005);
 }
 // The left forearm carries the distinctive red/white shield and yellow cross.
 const shield=joint(elbows[0],'gundam-shield',-.24,-.23,-.22);shield.rotation.y=-.16;
 const outline=[[-.31,.73],[.31,.73],[.36,.54],[.31,-.53],[0,-.82],[-.31,-.53],[-.36,.54]];
 panel(shield,outline,.10,[0,0,0],p.white);panel(shield,outline.map(([x,y])=>[x*.82,y*.88]),.035,[0,0,-.071],p.red);box(shield,[.35,.10,.025],[0,.17,-.10],p.gold);box(shield,[.095,.52,.025],[0,.08,-.104],p.gold);box(shield,[.17,.07,.018],[0,.51,-.10],p.frame);box(shield,[.25,.53,.07],[0,-.02,.085],p.frame);
 // Beam rifle for patrol; a lit saber replaces it when the unit closes to attack.
 const rifle=joint(hands[1],'gundam-beam-rifle',0,-.07,-.055);box(rifle,[.14,.18,.46],[0,.015,-.19],p.frame);box(rifle,[.09,.21,.12],[0,-.13,-.08],p.frame);cylinder(rifle,.039,.55,[0,.04,-.63],p.frame,'z');cylinder(rifle,.057,.08,[0,.04,-.94],p.grey,'z');box(rifle,[.10,.12,.14],[0,.15,-.24],p.grey);cylinder(rifle,.044,.055,[0,.15,-.33],p.gold,'z');box(rifle,[.07,.04,.28],[0,.20,-.19],p.frame);box(rifle,[.07,.15,.22],[.105,.015,-.22],p.frame);
 const saber=joint(hands[1],'gundam-beam-saber',0,-.08,-.02);cylinder(saber,.035,.22,[0,0,-.08],p.white,'z');cylinder(saber,.052,.035,[0,0,-.19],p.grey,'z');const blade=joint(saber,'gundam-saber-blade',0,0,-.20);cylinder(blade,.032,1.48,[0,0,-.74],p.core,'z');cylinder(blade,.073,1.49,[0,0,-.745],p.beam,'z');
 const legs:THREE.Group[]=[],knees:THREE.Group[]=[],feet:THREE.Group[]=[];
 for(const side of [-1,1]){
  const hip=joint(body,side<0?'gundam-left-leg':'gundam-right-leg',side*.255,1.70,0);legs.push(hip);cylinder(hip,.105,.20,[0,-.03,0],p.frame,'x');box(hip,[.31,.53,.34],[0,-.32,0],p.white);box(hip,[.22,.23,.024],[0,-.31,-.186],p.grey);
  const knee=joint(hip,`gundam-knee-${side}`,0,-.67,0);knees.push(knee);cylinder(knee,.12,.30,[0,0,0],p.frame,'x');panel(knee,[[-.16,.13],[.16,.13],[.13,-.16],[-.13,-.16]],.12,[0,-.02,-.17],p.white);
  panel(knee,[[-.14,-.10],[.14,-.10],[.19,-.65],[.14,-.75],[-.14,-.75],[-.19,-.65]],.37,[0,0,.015],p.white);box(knee,[.08,.46,.035],[0,-.40,-.19],p.grey);box(knee,[.13,.22,.055],[side*.16,-.44,.055],p.grey);for(let i=0;i<3;i++)box(knee,[.018,.02,.15],[side*.195,-.38-i*.045,.055],p.frame,.001);
  const foot=joint(knee,`gundam-foot-${side}`,0,-.79,-.015);feet.push(foot);cylinder(foot,.085,.23,[0,.01,0],p.frame,'x');box(foot,[.37,.21,.63],[0,-.125,-.14],p.red,.033);box(foot,[.38,.045,.65],[0,-.233,-.14],p.frame,.008);box(foot,[.28,.11,.30],[0,-.035,-.24],p.red);box(foot,[.29,.025,.020],[0,-.10,-.465],p.grey);box(foot,[.22,.14,.19],[0,.005,.025],p.white);
 }
 batch(body);root.userData.gundamRig={body,head,arms,elbows,hands,legs,knees,feet,skirts,rifle,saber,blade,phase:0,previous:new THREE.Vector3(),initialized:false};return root;
}

function supportingPlane(unit:Trex,solids:Solid[]){let floor:Solid|undefined,height=-Infinity;for(const solid of solids)if(solid.kind==='floor'&&footprint(unit,solid,0)){const top=solidTop(solid,unit);if(top<=unit.y+.08&&top>height){floor=solid;height=top;}}const normal=new THREE.Vector3(0,1,0);if(floor){const slope=solidGradient(floor);normal.set(-slope.x,1,-slope.z).normalize();}return {point:new THREE.Vector3(unit.x,floor?height:unit.y,unit.z),normal};}
function clearance(body:THREE.Group,point:THREE.Vector3,normal:THREE.Vector3){body.updateWorldMatrix(true,true);let min=Infinity;const vertex=new THREE.Vector3();body.traverseVisible(part=>{if(!(part instanceof THREE.Mesh))return;const p=part.geometry.attributes.position;for(let i=0;i<p.count;i++){vertex.fromBufferAttribute(p,i).applyMatrix4(part.matrixWorld).sub(point);min=Math.min(min,vertex.dot(normal));}});return min;}
export function poseGundam(root:THREE.Group,unit:Trex,time:number,dt:number,solids:Solid[]=[]){
 const rig=root.userData.gundamRig;if(!rig||unit.hp<=0&&rig.settledAt===unit.deadAt)return;
 const {body,head,arms,elbows,legs,knees,feet,skirts,rifle,saber,blade}=rig as {body:THREE.Group;head:THREE.Group;arms:THREE.Group[];elbows:THREE.Group[];legs:THREE.Group[];knees:THREE.Group[];feet:THREE.Group[];skirts:THREE.Group[];rifle:THREE.Group;saber:THREE.Group;blade:THREE.Group};
 const distance=rig.initialized?Math.hypot(root.position.x-rig.previous.x,root.position.z-rig.previous.z):0;rig.previous.copy(root.position);rig.initialized=true;if(distance<2&&unit.hp>0)rig.phase+=distance*3.2;
 const moving=unit.hp>0?Math.min(1,dt>0?distance/dt/2:0):0,phase=rig.phase,attack=unit.state==='attack'?THREE.MathUtils.clamp((time-unit.attackAt)/720,0,1):0,wind=attack?Math.sin(attack*Math.PI):0,strike=attack?Math.sin(THREE.MathUtils.smoothstep(attack,.18,.82)*Math.PI):0;
 body.position.set(0,Math.abs(Math.sin(phase))*.028*moving,0);body.rotation.set(moving*.035,wind*.18,Math.sin(phase)*.018*moving);head.rotation.set(-wind*.08,Math.sin(time*.0007)*.06*(1-moving),0);
 saber.rotation.x=0;const stored=body.getObjectByName('gundam-stored-saber-1');if(stored)stored.visible=unit.state!=='hunt'&&unit.state!=='attack';
 rifle.visible=unit.hp>0&&unit.state!=='hunt'&&unit.state!=='attack';saber.visible=unit.hp>0&&(unit.state==='hunt'||unit.state==='attack');blade.scale.setScalar(1+.012*Math.sin(time*.035));
 for(let i=0;i<2;i++){const side=i===0?-1:1,stride=Math.sin(phase+i*Math.PI)*moving;
  legs[i].rotation.set(stride*.33,0,side*.025);knees[i].rotation.x=Math.max(0,-stride)*.55;feet[i].rotation.x=-legs[i].rotation.x-knees[i].rotation.x;
  const lift=Math.max(0,-stride)*.07;legs[i].position.y=.255+.67*Math.cos(legs[i].rotation.x)+.79*Math.cos(legs[i].rotation.x+knees[i].rotation.x)+lift-body.position.y;skirts[i].rotation.x=Math.max(0,stride)*.20;
  arms[i].rotation.set(-stride*.15+(i===1?.25:.12),i===1?-.12:.06,side*-.06);elbows[i].rotation.x=i===1?.38:.28;
 }
 if(saber.visible){arms[1].rotation.set(.45+wind*.55,-.20+strike*.70,-.10-strike*.30);elbows[1].rotation.x=.30;saber.rotation.x=-strike*1.65;arms[0].rotation.x=.3+wind*.25;}
 if(unit.hp<=0){
  if(rig.groundAt!==unit.deadAt){rig.groundAt=unit.deadAt;rig.ground=supportingPlane(unit,solids);}const {point,normal}=rig.ground as ReturnType<typeof supportingPlane>,fall=THREE.MathUtils.smoothstep((time-unit.deadAt)/1000,0,1.2),pivot=new THREE.Vector3(0,1.65,0);
  head.rotation.set(fall*.15,0,fall*.12);for(let i=0;i<2;i++){legs[i].position.y=1.70;legs[i].rotation.set(-fall*.25,0,(i===0?-1:1)*fall*.035);knees[i].rotation.x=fall*.02;feet[i].rotation.x=-fall*(Math.PI/2-.23);arms[i].rotation.set(fall*.2,0,(i===0?1:-1)*fall*.12);elbows[i].rotation.x=fall*.4;}
  const localNormal=normal.clone().applyQuaternion(root.getWorldQuaternion(new THREE.Quaternion()).invert()),tilt=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),localNormal);body.quaternion.identity().slerp(tilt,fall).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),fall*Math.PI/2));body.position.copy(pivot).sub(pivot.clone().applyQuaternion(body.quaternion));body.position.y+=(.008-clearance(body,point,normal))/normal.y;if(fall===1)rig.settledAt=unit.deadAt;
 }else{rig.settledAt=undefined;rig.groundAt=undefined;}
 root.updateWorldMatrix(true,true);
}
