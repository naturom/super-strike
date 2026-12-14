import * as THREE from 'three';

const {smoothstep}=THREE.MathUtils;
const scale=.75; // Arm coordinates to metres, as in equipAvatarModel.
const contourSteps=[.50,.48,.43,.36,.31,-.29];
const foldSteps=[.46,.46,.46,.46];

type Point={
 indices:number[];
 neighbours:Point[];
 at:THREE.Vector3;
 next:THREE.Vector3;
 weight:number;
 shoulderWeight:number;
};

/** Bind once in the rest pose. UV splits and material cuts share a position
 * during smoothing. The pinned shoulder and the wrist keep their own seams. */
export function bindElbowContour(geometry:THREE.BufferGeometry,pin:Float32Array,elbow:THREE.Vector3,foreAxis:THREE.Vector3){
 const {position,normal}=geometry.attributes,index=geometry.index!;
 const unique=new Map<string,Point>(),vertices:Point[]=[];
 const local=new THREE.Vector3();
 for(let i=0;i<position.count;i++){
  local.fromBufferAttribute(position,i);
  if(local.clone().sub(elbow).dot(foreAxis)>.15)continue;
  const key=local.toArray().map(v=>Math.round(v*1e5)).join('/');
  let point=unique.get(key);
  if(!point){
   point={indices:[],neighbours:[],at:new THREE.Vector3(),next:new THREE.Vector3(),weight:0,shoulderWeight:smoothstep(local.y,1.28,1.37)};
   unique.set(key,point);
  }
  point.indices.push(i);
  vertices[i]=point;
 }
 for(let i=0;i<index.count;i+=3)for(let j=0;j<3;j++){
  const a=vertices[index.getX(i+j)],b=vertices[index.getX(i+(j+1)%3)];
  if(!a||!b||a===b)continue;
  if(!a.neighbours.includes(b))a.neighbours.push(b);
  if(!b.neighbours.includes(a))b.neighbours.push(a);
 }

 const points=[...unique.values()],active:Point[]=[],splits:Point[]=[];
 const upper=new THREE.Vector3(),fore=new THREE.Vector3(),radial=new THREE.Vector3();
 const fold=new THREE.Vector3(),axis=new THREE.Vector3(),side=new THREE.Vector3();
 function relax(steps:number[]){
  for(const step of steps){
   for(const p of active){
    p.next.set(0,0,0);
    for(const neighbour of p.neighbours)p.next.add(neighbour.at);
    p.next.divideScalar(p.neighbours.length).lerp(p.at,1-step*p.weight);
   }
   for(const p of active)p.at.copy(p.next);
  }
 }

 function pose(shoulder:THREE.Vector3,joint:THREE.Vector3,wrist:THREE.Vector3){
  upper.subVectors(joint,shoulder).normalize();
  fore.subVectors(wrist,joint).normalize();
  active.length=splits.length=0;
  for(const p of points){
   const i=p.indices[0],fixed=pin[i];
   p.at.fromBufferAttribute(position,i);
   if(fixed===1||!p.neighbours.length)continue;
   local.subVectors(p.at,shoulder);
   const along=local.dot(upper)*scale;
   const dist=radial.subVectors(p.at,joint).dot(fore)*scale;
   if(along>=0&&along<.26&&dist<.004){
    radial.copy(local).addScaledVector(upper,-along/scale);
    const length=radial.length()*scale;
    // Taper the original upper arm into the elbow without a bulge.
    const weight=.87*smoothstep(along,.006,.068)*(1-smoothstep(along,.182,.26))*(1-smoothstep(dist,-.07,.004))*(1-fixed);
    const radius=.038+.024*(1-smoothstep(along,.02,.17))+.007*Math.exp(-(((along-.146)/.058)**2));
    if(length>.005)p.at.addScaledVector(radial,weight*(radius/length-1));
   }
   // Include the outer deltoid even when the arm swings forward and the
   // shoulder falls behind the upper-arm axis. Keep the torso edge pinned.
   p.weight=Math.max((1-fixed**3)*p.shoulderWeight,(1-fixed)*(1-smoothstep(dist,.058,.108))*smoothstep(along,-.004,.072));
   if(p.weight>0){
    active.push(p);
    if(p.indices.length>1)splits.push(p);
   }
  }
  relax(contourSteps);

  // Round only the inside of the bend. The bisector follows flexion while
  // the side axis preserves the outside elbow and the width of the arm.
  fold.subVectors(fore,upper).normalize();
  axis.addVectors(fore,upper).normalize();
  side.crossVectors(upper,fore).normalize();
  const half=upper.angleTo(fore)*.5,cos=Math.cos(half),tan=Math.tan(half);
  active.length=0;
  for(const p of points){
   if(pin[p.indices[0]]===1||!p.neighbours.length)continue;
   local.subVectors(p.at,joint).multiplyScalar(scale);
   const height=local.dot(fold),across=local.dot(axis),lateral=local.dot(side);
   if(height<=.002||height>=.099||Math.abs(across)>=.052||Math.abs(lateral)>=.044)continue;
   const front=smoothstep(height,.002,.031)*(1-smoothstep(height,.063,.099));
   p.weight=front*(1-smoothstep(Math.abs(across),.014,.052))*(1-smoothstep(Math.abs(lateral),.024,.044));
   const radius=Math.sqrt(Math.max(.0001,.039**2-lateral**2));
   const rise=Math.sqrt(across**2+.015**2)-.009;
   const lift=THREE.MathUtils.clamp(radius/cos+rise*tan-height,0,.030);
   p.at.addScaledVector(fold,lift*p.weight/scale).addScaledVector(side,lateral*p.weight*.055/scale);
   active.push(p);
  }
  relax(foldSteps);
  for(const p of points)for(const i of p.indices)position.setXYZ(i,p.at.x,p.at.y,p.at.z);
 }

 function blendNormals(){
  for(const p of splits){
   local.set(0,0,0);
   for(const i of p.indices)local.add(radial.fromBufferAttribute(normal,i));
   local.normalize();
   for(const i of p.indices)normal.setXYZ(i,local.x,local.y,local.z);
  }
 }
 return {pose,blendNormals};
}
