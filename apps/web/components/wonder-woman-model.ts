import * as THREE from 'three';
import {mergeGeometries,mergeVertices} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {addFittedShoulders} from './character-shoulders';
import {wonderWomanSkirtGeometry,wonderWomanSkirtPoint,wonderWomanSkirtProfile} from './wonder-woman-skirt';
import {WONDER_WOMAN_SHOULDER_CUT} from './wonder-woman-proportions';
import {fittedArmorGeometry} from './fitted-armor';
import type {WorldArt} from './world';

/** A bevelled strip around a curved surface. The outer edge rolls back into
 * the underlying costume so there's no gap at the temples or waistband. */
function band(parent:THREE.Object3D,name:string,material:THREE.Material,sample:(u:number,t:number)=>THREE.Vector3){
 const points:number[]=[],uv:number[]=[],index:number[]=[],rows=[0,.13,.87,1];
 for(let i=0;i<=48;i++)for(let j=0;j<4;j++){
  const u=i/48,t=rows[j],p=sample(u,t);p.z+=j===0||j===3?.002:0;
  points.push(...p.toArray());uv.push(u,t);
  if(i&&j){const a=i*4+j;index.push(a-5,a-4,a-1,a-1,a-4,a);}
 }
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(points,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(index);g.computeVertexNormals();
 const mesh=new THREE.Mesh(g,material);mesh.name=name;parent.add(mesh);
}

/** Blend the neck into the original torso. The lower locks have their own
 * joint, so looking down does not lever the entire hair mesh through the back. */
function headRig(root:THREE.Group,body:THREE.Mesh){
 const base=new THREE.Bone(),neck=new THREE.Bone(),locks=new THREE.Bone(),head=new THREE.Group();
 neck.name='helmetPivot';locks.name='hairSwing';
 root.add(base);base.add(neck,locks);neck.position.y=1.507;locks.position.y=1.53;
 neck.add(head);head.position.y=-neck.position.y;
 base.updateMatrixWorld(true);
 const skeleton=new THREE.Skeleton([base,neck,locks]);
 for(const part of [...root.children]){
  if(!(part instanceof THREE.Mesh))continue;
  const hair=part.name==='texturedHair';
  if(part!==body&&!hair){if(part.name.startsWith('anatomy-'))head.add(part);continue;}
  const g=mergeVertices(part.geometry,1e-5),p=g.attributes.position;
  const weights=new Float32Array(p.count*4),joints=new Uint16Array(p.count*4);
  for(let i=0;i<p.count;i++){
   // The shoulder seam shares vertices with the fixed arm anchors. Keep
   // head rotation off the outer clavicles when looking down at the hands.
   const y=p.getY(i),outer=THREE.MathUtils.smoothstep(Math.abs(p.getX(i)),.075,.13);
   const w=hair?THREE.MathUtils.smoothstep(y,1.39,1.575):THREE.MathUtils.smoothstep(y,1.46+.05*outer,1.55);
   joints[4*i]=hair?2:0;joints[4*i+1]=1;weights[4*i]=1-w;weights[4*i+1]=w;
  }
  g.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(joints,4));g.setAttribute('skinWeight',new THREE.Float32BufferAttribute(weights,4));
  const mesh=new THREE.SkinnedMesh(g,part.material);mesh.name=part.name;mesh.bind(skeleton,new THREE.Matrix4());
  if(part===body)g.addEventListener('dispose',()=>skeleton.dispose());
  root.remove(part);part.geometry.dispose();root.add(mesh);
 }
 return head;
}

export function addWonderWoman(root:THREE.Group,art:WorldArt,gold:THREE.Material,red:THREE.Material,navy:THREE.Material){
 const group=new THREE.Group();group.name='wonderWomanCostume';root.add(group);
 const body=root.children.find(o=>o.name==='anatomy-Skin') as THREE.Mesh,materials=body.material as THREE.Material[];
 addFittedShoulders(root,group,materials[3],'wonder-woman-shoulder',false,WONDER_WOMAN_SHOULDER_CUT);
 const bronze=art.material('#825129',{metalness:.62,roughness:.42});
 // Fit each wing directly to the original triangles. Convex sections avoid
 // bridging across the centre or projecting onto the back of the costume.
 const wings:THREE.BufferGeometry[]=[],detail:THREE.BufferGeometry[]=[];
 for(const side of [-1,1]){
  const panel=(points:number[][],offset:number)=>fittedArmorGeometry(body.geometry,points.map(([x,y])=>[side*x,y]),offset,.002);
  wings.push(panel([[0,1.349],[.052,1.322],[.052,1.302],[0,1.327]],.006));
  wings.push(panel([[.052,1.322],[.146,1.358],[.136,1.335],[.052,1.302]],.006));
  wings.push(panel([[0,1.321],[.052,1.296],[.052,1.287],[0,1.311]],.005));
  wings.push(panel([[.052,1.296],[.135,1.329],[.127,1.317],[.052,1.287]],.005));
  detail.push(panel([[.12,1.219],[.135,1.228],[.075,1.05],[.069,1.05]],.004));
  detail.push(panel([[.052,1.187],[.058,1.185],[.022,1.048],[.014,1.048]],.004));
 }
 for(const [name,parts,mat] of [['wonder-woman-eagle-trim',wings,gold],['bodice-inlay',detail,bronze]] as const){
  const mesh=new THREE.Mesh(mergeGeometries(parts),mat);mesh.name=name;group.add(mesh);parts.forEach(g=>g.dispose());
 }
 const head=headRig(root,body);
 const forehead=(u:number,t:number)=>{
  const angle=(u-.5)*2.78,x=.083*Math.sin(angle),a=Math.abs(x);
  const y=1.720+.002*Math.cos(angle*2)-.018*Math.max(0,1-a/.029)+t*(.015+.006*Math.max(0,1-a/.034));
  return new THREE.Vector3(x,y,-.017-(.144-(y-1.72)*.29)*Math.cos(angle));
 };
 band(head,'wonder-woman-tiara',gold,forehead);
 const gem=new THREE.Mesh(new THREE.OctahedronGeometry(.009),red);gem.name='wonder-woman-tiara-inset';gem.position.set(0,1.716,-.163);gem.scale.set(.83,1.17,.56);head.add(gem);
 const skirt=new THREE.Mesh(wonderWomanSkirtGeometry(),navy);skirt.name='wonder-woman-fitted-skirt';group.add(skirt);
 band(group,'wonder-woman-waist-crest',gold,(u,t)=>{
  const a=(u-.5)*Math.PI,y=1.026+.028*t-.033*(1-Math.min(1,Math.abs(a)*1.15)),p=wonderWomanSkirtProfile(y);
  return new THREE.Vector3((p.width+.005)*Math.sin(a),y,p.center-(p.depth+.007)*Math.cos(a));
 });
 const seams:THREE.BufferGeometry[]=[];
 for(let i=0;i<12;i++){
  const angle=i*Math.PI/6,points=Array.from({length:17},(_,row)=>wonderWomanSkirtPoint(THREE.MathUtils.lerp(1.035,.806,row/16),angle,-.001));
  seams.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),16,.0009,4,false));
 }
 const seam=new THREE.Mesh(mergeGeometries(seams),bronze);seam.name='wonder-woman-skirt-seam';group.add(seam);seams.forEach(g=>g.dispose());
 // Wrap each coil around the actual hip profile. The clasp and coils use
 // the very same thigh weights as the fabric underneath.
 const coils:THREE.BufferGeometry[]=[];
 for(let i=0;i<4;i++){
  const curve=Array.from({length:32},(_,j)=>{
   const t=j*Math.PI/16,r=.055+i*.0045;
   return wonderWomanSkirtPoint(.946+r*1.22*Math.sin(t),-.57+5*r*Math.cos(t),-.009);
  });
  coils.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(curve,true),40,.002,5,true));
 }
 const loop=wonderWomanSkirtPoint(1.017,-.57,-.012);
 const clasp=new THREE.BoxGeometry(.019,.032,.012);clasp.rotateY(-.98);clasp.translate(loop.x,loop.y,loop.z);coils.push(clasp);
 const lasso=new THREE.Mesh(mergeGeometries(coils),gold);lasso.name='wonder-woman-lasso';group.add(lasso);coils.forEach(g=>g.dispose());
}
