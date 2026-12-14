import * as THREE from 'three';
import {wonderWomanSkirtProfile} from './wonder-woman-skirt';

export const WONDER_WOMAN_ARM_LIFT=.045;
export const WONDER_WOMAN_SHOULDER_CUT=1.335;

/** Apply a smooth sculpt to the imported surface without breaking its UV seams. */
function sculpt(geometry:THREE.BufferGeometry,reshape:(p:THREE.Vector3)=>THREE.Vector3){
 const position=geometry.attributes.position,normal=geometry.attributes.normal;
 for(let i=0;i<position.count;i++){
  const original=new THREE.Vector3().fromBufferAttribute(position,i),shaped=reshape(original);if(original.distanceToSquared(shaped)<1e-14)continue;
  position.setXYZ(i,shaped.x,shaped.y,shaped.z);
  const e=.0001,derivative=(axis:THREE.Vector3)=>reshape(original.clone().addScaledVector(axis,e)).sub(reshape(original.clone().addScaledVector(axis,-e))).divideScalar(2*e),x=derivative(new THREE.Vector3(1,0,0)),y=derivative(new THREE.Vector3(0,1,0)),z=derivative(new THREE.Vector3(0,0,1)),jacobian=new THREE.Matrix3().set(x.x,y.x,z.x,x.y,y.y,z.y,x.z,y.z,z.z),n=new THREE.Vector3().fromBufferAttribute(normal,i).applyMatrix3(jacobian.invert().transpose()).normalize();
  normal.setXYZ(i,n.x,n.y,n.z);
 }
 position.needsUpdate=true;normal.needsUpdate=true;
}
/** A broad, rounded bodice volume replaces the narrow additive peaks. */
export function fitWonderWomanTorso(geometry:THREE.BufferGeometry){
 sculpt(geometry,p=>{
  const across=Math.sqrt(p.x*p.x+.0001)-.01,q=((across-.083)/.108)**2+((p.y-1.285)/.100)**2;
  if(q>=1)return p;
  const edge=THREE.MathUtils.smoothstep(.20-Math.abs(p.x),0,.045),front=THREE.MathUtils.smoothstep(-p.z,.04,.115),blend=THREE.MathUtils.smoothstep(1-q,0,.45)*edge*front;
  const roundFront=-.132-.116*Math.sqrt(1-q);
  return new THREE.Vector3(p.x+Math.sign(p.x)*.006*blend,p.y,THREE.MathUtils.lerp(p.z,roundFront,blend*.92));
 });
}
/** Confine the correction to the crease under the lower lip, preserving its edge. */
function lowerLipShadow(x:number,y:number,z:number){
 return Math.exp(-((x/.032)**2)-((y-1.598)/.007)**2)*THREE.MathUtils.smoothstep(-z,.12,.145)*(1-THREE.MathUtils.smoothstep(y,1.602,1.606));
}
/** Subtle adult facial proportions; the same field also moves eyes, lashes and brows. */
export function fitWonderWomanFace(geometry:THREE.BufferGeometry){
 sculpt(geometry,p=>{
  const front=THREE.MathUtils.smoothstep(-p.z,.025,.105),jaw=Math.exp(-(((p.y-1.592)/.034)**2))*front,nose=Math.exp(-(((p.y-1.647)/.026)**2)-(p.x/.023)**2)*front,cheek=Math.exp(-(((p.y-1.647)/.022)**2)-((Math.abs(p.x)-.058)/.032)**2)*front;
  const smile=Math.exp(-(((Math.abs(p.x)-.028)/.013)**2)-((p.y-1.603)/.014)**2)*front;
  // Compress the lower lip towards the mouth seam before lifting the corners.
  const lower=THREE.MathUtils.smoothstep(-p.z,.135,.15)*(1-THREE.MathUtils.smoothstep(Math.abs(p.x),.012,.033))
   *THREE.MathUtils.smoothstep(p.y,1.58,1.598)*(1-THREE.MathUtils.smoothstep(p.y,1.606,1.612));
  const lift=.34*Math.min(.014,1.612-p.y)*lower;
  const inset=.00085*THREE.MathUtils.smoothstep(p.y,1.595,1.603)*lower;
  return new THREE.Vector3(p.x*(1-.083*jaw-.09*nose)+Math.sign(p.x)*(.001*cheek+.0025*smile),
   p.y+.008*smile+.002*cheek+lift,p.z+.0045*nose-.002*cheek+.002*smile+inset);
 });
 // Relax the downward-facing crease normals rather than adding light to the whole face.
 const position=geometry.attributes.position,normal=geometry.attributes.normal;
 for(let i=0;i<position.count;i++){
  const weight=lowerLipShadow(position.getX(i),position.getY(i),position.getZ(i))*.80;if(weight<.001)continue;
  const n=new THREE.Vector3().fromBufferAttribute(normal,i).lerp(new THREE.Vector3(0,0,-1),weight).normalize();normal.setXYZ(i,n.x,n.y,n.z);
 }
 normal.needsUpdate=true;
}
/** Restrained lip and cheek colour, blended into the existing skin texture. */
export function wonderWomanComplexion(geometry:THREE.BufferGeometry){
 const p=geometry.attributes.position,colors:number[]=[],base=new THREE.Color('#ffffff'),lip=new THREE.Color('#be4254'),blush=new THREE.Color('#ed9589');
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i),front=THREE.MathUtils.smoothstep(-z,.115,.143),lipHeight=1.6065+.006*Math.exp(-(((Math.abs(x)-.028)/.013)**2)),mouth=(x/.035)**2+((y-lipHeight)/.0085)**2,cheek=((Math.abs(x)-.058)/.030)**2+((y-1.639)/.022)**2;
  const color=base.clone().lerp(blush,.28*Math.exp(-cheek)*front).lerp(lip,.72*THREE.MathUtils.smoothstep(1-mouth,0,.5)*front);
  // Lift the crease's skin tone without washing out the lip edge.
  color.multiplyScalar(1+.28*lowerLipShadow(x,y,z));colors.push(color.r,color.g,color.b);
 }
 geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
}

/** Let the long locks fall over the back of the bodice and waistband. */
export function fitWonderWomanHair(geometry:THREE.BufferGeometry){
 sculpt(geometry,p=>{
  const wave=THREE.MathUtils.smoothstep(1.72-p.y,0,.29),fall=THREE.MathUtils.smoothstep(1.30-p.y,0,.23);
  if(!wave&&p.y<1.73)return p;
  const skirt=wonderWomanSkirtProfile(p.y),width=skirt.width+.014,depth=skirt.depth+.014,back=skirt.center+depth*Math.sqrt(Math.max(0,1-(p.x/width)**2));
  const locks=Math.sin(25*p.y+19*p.x),volume=wave*(.058+.042*locks);
  const clearShoulder=.025*wave*(1-fall)*THREE.MathUtils.smoothstep(Math.abs(p.x),.075,.12);
  const crown=THREE.MathUtils.smoothstep(p.y,1.73,1.805);
  // Keep the front strands behind the shoulder as the head tilts. Strands
  // crossing the skin read as thin, broken black lines along the clavicle.
  const tuck=THREE.MathUtils.smoothstep(p.y,1.38,1.47)*(1-THREE.MathUtils.smoothstep(p.y,1.51,1.61));
  const z=p.z+.046*fall+wave*(.009+.008*locks)+clearShoulder+.035*tuck*(1-THREE.MathUtils.smoothstep(p.z,.04,.12)),clearance=THREE.MathUtils.smoothstep(1.16-p.y,0,.09);
  return new THREE.Vector3(p.x*(1+volume),p.y+.013*fall*Math.sin(p.x*72)+crown*(.005+.004*Math.sin(45*p.x)),z+Math.max(0,back-z)*clearance+.006*clearance);
 });
}

/** Match the existing iris discs to their own UVs instead of sampling the
 * pale sclera on the shared eye atlas. The limbal ring follows the geometry. */
export function fitIris(geometry:THREE.BufferGeometry){
 const p=geometry.attributes.position,uv=geometry.attributes.uv;
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),dx=x-Math.sign(x)*.0322,dy=y-1.6821;
  uv.setXY(i,.5+dx/.0132,.5+dy/.0127);
  p.setXYZ(i,x+dx*.06,y+dy*.06,p.getZ(i)-.00022);
 }
}

export function irisTexture(){
 const size=128,pixels=new Uint8Array(size*size*4);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const dx=(x+.5)/64-1,dy=(y+.5)/64-1,r=Math.hypot(dx,dy),a=Math.atan2(dy,dx);
  const fibres=.91+.12*Math.sin(71*a+4*r)+.11*Math.sin(121*a-6*r)+.08*Math.cos(44*a-3*r);
  const iris=THREE.MathUtils.smoothstep(r,.36,.43)*(1-THREE.MathUtils.smoothstep(r,.76,.96))*fibres*(1-.39*dy);
  const light=1-THREE.MathUtils.smoothstep(Math.hypot(dx-.27,dy-.36),.105,.18);
  const shine=light+.52*(1-THREE.MathUtils.smoothstep(Math.hypot(dx+.28,dy+.28),.02,.085));
  const base=11+10*THREE.MathUtils.smoothstep(r,.34,.48);
  const value=(c:number)=>Math.min(255,base+iris*c+shine*235);
  pixels.set([value(92),value(48),value(19),255],(y*size+x)*4);
 }
 const texture=new THREE.DataTexture(pixels,size,size);
 texture.colorSpace=THREE.SRGBColorSpace;texture.generateMipmaps=true;
 texture.magFilter=THREE.LinearFilter;texture.minFilter=THREE.LinearMipmapLinearFilter;texture.needsUpdate=true;
 return texture;
}
