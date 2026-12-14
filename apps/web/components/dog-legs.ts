import * as THREE from 'three';

// Rest profile from shoulder/hip to paw. Each row is height, fore/aft centre,
// half width, half depth, and coat colour. Negative Z faces forward.
type Section=[number,number,number,number,number];
const front:Section[]=[
 [.547,-.203,0,0,0xd5a97d],[.49,-.211,.055,.076,0xe8bf94],
 [.426,-.214,.071,.093,0xf1cda4],[.36,-.206,.073,.089,0xf6d7ae],
 [.314,-.186,.064,.076,0xf2d3ad],[.265,-.167,.052,.061,0xf4d6b1],
 [.225,-.181,.044,.049,0xf1cfaa],[.166,-.201,.036,.041,0xf5dbb8],
 [.119,-.219,.033,.036,0xf2d1a5],[.094,-.221,.031,.034,0xf0c998],
 [.074,-.23,.034,.037,0xe8be90]
];
const rear:Section[]=[
 [.537,.213,0,0,0xc8996c],[.492,.236,.055,.084,0xd5a779],
 [.424,.226,.084,.106,0xdeb282],[.368,.21,.085,.119,0xe3b687],
 [.318,.18,.078,.114,0xe7bb8a],[.267,.158,.069,.104,0xe7bd91],
 [.234,.17,.057,.085,0xe9c39a],[.203,.213,.046,.064,0xe6bb8c],
 [.176,.263,.04,.051,0xe4b988],[.146,.274,.036,.043,0xe8bf91],
 [.101,.268,.032,.037,0xeac191],[.074,.259,.033,.037,0xe6bd8c]
];
type Joint=[number,number];
const foreJoints:Joint[]=[[.426,-.214],[.265,-.167],[.119,-.219],[.052,-.238]];
const hindJoints:Joint[]=[[.424,.226],[.255,.148],[.155,.274],[.052,.255]];
const sides=20;
const strideLength=1.16,contact=.32;
export const dogStrideRate=2*Math.PI/strideLength;

function chain(root:THREE.Group,front:boolean,side:number,bones:THREE.Bone[]){
 const joints=front?foreJoints:hindJoints;
 const x=side*(front?.12:.117);
 const segments=joints.map(([y,z],i)=>{
  const bone=new THREE.Bone();
  bone.name='dog-'+(front?'front':'rear')+'-'+(side<0?'left':'right')+['','-bend','-ankle','-paw'][i];
  if(i===0){bone.position.set(x,y,z);root.add(bone);}
  else{bone.position.set(0,y-joints[i-1][0],z-joints[i-1][1]);bones.at(-1)!.add(bone);}
  bones.push(bone);
  return bone;
 });
 const [upper,lower,ankle,paw]=segments;
 const angle=(bone:THREE.Bone)=>Math.atan2(-bone.position.z,-bone.position.y);
 return {front,x,joints,upper,lower,ankle,paw,a:lower.position.length(),b:ankle.position.length(),
  c:paw.position.length(),upperRest:angle(lower),lowerRest:angle(ankle),ankleRest:angle(paw)};
}
type Limb=ReturnType<typeof chain>;

/** All four limbs share one draw, with smoothly blended joints and level soles. */
export function buildDogLegs(root:THREE.Group,material:THREE.Material){
 const bones:THREE.Bone[]=[],limbs:Limb[]=[];
 const positions:number[]=[],colors:number[]=[],uv:number[]=[],weights:number[]=[],skin:number[]=[],indices:number[]=[];
 for(const isFront of [true,false])for(const side of [-1,1]){
  const base=bones.length,limb=chain(root,isFront,side,bones);
  limbs.push(limb);
  const z=limb.joints[3][1];
  const sections:Section[]=[...(isFront?front:rear),
   [.057,z-.005,.038,.046,0xdeb389],[.042,z-.022,.044,.063,0xe8c69f],
   [.026,z-.028,.045,.07,0xddb78e],[.013,z-.029,.043,.068,0xb98f69],
   [.004,z-.025,.038,.06,0x544234],[.004,z-.025,0,0,0x40342a]];
  for(const [row,[y,center,w,d,color]] of sections.entries()){
   const tint=new THREE.Color(color);
   const [bend,hock,foot]=[1,2,3].map((j)=>{
    const radius=[0,.074,.039,.023][j],joint=limb.joints[j][0];
    return 1-THREE.MathUtils.smoothstep(y,joint-radius,joint+radius);
   });
   for(let i=0;i<sides;i++){
    const a=i*2*Math.PI/sides,u=Math.cos(a),v=Math.sin(a);
    const toes=y<.057&&v<-.5?Math.pow(Math.cos(2.5*a+Math.PI*.25),2):0;
    const x=limb.x+u*w,depth=center+v*d*(1-.105*toes);
    const shade=(.91+.09*side*u)*(1-.27*toes);
    const idx=positions.length/3;
    positions.push(x,y,depth);colors.push(tint.r*shade,tint.g*shade,tint.b*shade);
    uv.push((depth+x*.65)*3,-y*3);
    skin.push(base,base+1,base+2,base+3);
    weights.push(1-bend,bend-hock,hock-foot,foot);
    if(row){
     const next=idx+(i===sides-1?1-sides:1);
     if(row>1)indices.push(idx-sides,next-sides,idx);
     if(row<sections.length-1)indices.push(idx,next-sides,next);
    }
   }
  }
 }
 const geometry=new THREE.BufferGeometry();
 geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
 geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
 geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
 geometry.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(skin,4));
 geometry.setAttribute('skinWeight',new THREE.Float32BufferAttribute(weights,4));
 geometry.setIndex(indices);geometry.computeVertexNormals();
 const mesh=new THREE.SkinnedMesh(geometry,material);
 mesh.name='dog-legs';mesh.castShadow=mesh.receiveShadow=true;
 root.add(mesh);root.updateMatrixWorld(true);
 mesh.bind(new THREE.Skeleton(bones));
 mesh.boundingSphere=new THREE.Sphere(new THREE.Vector3(0,.3,0),.85);
 geometry.addEventListener('dispose',()=>mesh.skeleton.dispose());
 return {limbs,mesh};
}

/** Place each foot first, then solve the upper and lower leg in the sagittal plane. */
export function poseDogLegs(rig:ReturnType<typeof buildDogLegs>,phase:number,weight:number,bob:number,alive:boolean){
 for(let i=0;i<4;i++){
  const l=rig.limbs[i],{upper,lower,ankle,paw,joints,front,a,b,c}=l;
  const cycle=(phase/(Math.PI*2)+(i===0||i===3?0:.5))%1;
  const swing=Math.max(0,(cycle-contact)/(1-contact));
  const lift=Math.sin(Math.PI*swing)**2*weight;
  // Travel backwards at ground speed during stance. Diagonal pairs alternate.
  // Carry ground velocity through toe-off and touchdown. Reversing as soon
  // as the pad lifts makes it appear to slide for the first part of a swing.
  const half=contact*.5;
  let travel=cycle-half;
  if(swing){
   const t=Math.min(swing,1-swing);
   const straight=half+(1-contact)*t;
   const arc=half*Math.cos(Math.PI*t);
   travel=(swing<.5?1:-1)*THREE.MathUtils.lerp(straight,arc,THREE.MathUtils.smoothstep(t,.022,.147));
  }
  const reach=travel*strideLength*weight;
  const footZ=joints[3][1]+reach,footY=joints[3][0]+lift*(front?.099:.09);
  const tilt=l.ankleRest-1.05*reach-(front?.85:.48)*lift;
  const ankleY=footY+c*Math.cos(tilt),ankleZ=footZ+c*Math.sin(tilt);
  const dz=joints[0][1]+reach*(front?.38:.16)-ankleZ;
  const dy=Math.min(joints[0][0]+bob-ankleY,Math.sqrt(Math.max(0,(a+b-.003)**2-dz*dz)));
  upper.position.set(l.x,ankleY+dy,ankleZ+dz);
  const bend=(front?1:-1)*Math.acos(THREE.MathUtils.clamp((dy*dy+dz*dz-a*a-b*b)/(2*a*b),-1,1));
  const angle=Math.atan2(dz,dy)-Math.atan2(b*Math.sin(bend),a+b*Math.cos(bend));
  upper.rotation.x=angle-l.upperRest;
  lower.rotation.x=bend+l.upperRest-l.lowerRest;
  ankle.rotation.x=tilt-l.ankleRest-upper.rotation.x-lower.rotation.x;
  paw.rotation.x=-tilt+l.ankleRest-.45*lift;
  if(!alive)upper.rotation.x+=.58;
 }
}
