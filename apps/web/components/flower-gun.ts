import * as THREE from 'three';
import type {WorldArt} from './world';

const flowerMaterials=new WeakMap<WorldArt,THREE.MeshStandardMaterial>();
const crown=new THREE.Vector3(-.04,.165,-.235);
const stemPath=new THREE.CubicBezierCurve3(
 new THREE.Vector3(),new THREE.Vector3(0,0,-.16),new THREE.Vector3(-.021,.016,-.195),crown,
);

function meshData(points:number[],colors:number[],indices:number[]){
 const g=new THREE.BufferGeometry();
 g.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
 g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
 g.setIndex(indices);g.computeVertexNormals();
 return g;
}

// A pair of folded leaves grows from the curve below the flower head.
function stemGeometry(){
 const tube=new THREE.TubeGeometry(stemPath,16,.007,8,false);
 const points=Array.from(tube.attributes.position.array),indices=Array.from(tube.index!.array),colors:number[]=[];
 const shade=new THREE.Color('#135a32'),light=new THREE.Color('#9bde4d'),color=new THREE.Color();
 for(let i=0;i<points.length/3;i++)color.copy(shade).lerp(light,.25+.22*Math.sin(i/9)).toArray(colors,3*i);
 tube.dispose();
 for(const side of [-1,1]){
  const start=stemPath.getPoint(side===1?.48:.595);
  for(let i=0;i<=10;i++){
   const t=i/10,arc=Math.sin(t*Math.PI),width=.026*arc;
   for(let j=-2;j<=2;j++){
    const u=j/2,k=points.length/3;
    points.push(start.x+side*(.133*t-.014*arc*u),start.y+.059*t+width*u+.019*arc,
     start.z-.012*t+.019*arc+width*(.25*u-.55*Math.abs(u)));
    color.copy(shade).lerp(light,.12+.46*t+(j===0?.35:0)).toArray(colors,k*3);
    if(i&&j>-2)indices.push(k-6,k-1,k,k-6,k,k-5);
   }
  }
 }
 return meshData(points,colors,indices);
}

// Each whorl is one mesh. The closed shape folds the tips forward around
// the pollen dome, then the curved petals fan out from their own bases.
function petals(inner:boolean){
 const points:number[]=[],colors:number[]=[],indices:number[]=[],closed:number[]=[];
 const count=inner?11:14,rows=10,columns=8;
 const base=new THREE.Color(inner?'#b51032':'#9a0a41');
 const mid=new THREE.Color(inner?'#ff5868':'#f62663');
 const rim=new THREE.Color(inner?'#ffbe90':'#ff97b6'),color=new THREE.Color();
 // Shorter petals border the disk on both sides of the same bloom.
 for(const side of inner?[1,-1]:[1])for(let n=0;n<count;n++){
  const angle=(n+(inner?.48:0))*2*Math.PI/count+.034*Math.sin(n*7);
  const c=Math.cos(angle),s=Math.sin(angle);
  const length=(inner?.091:.126)*(1+.045*Math.sin(n*3.81));
  for(let i=0;i<=rows;i++){
   const t=i/rows,arch=Math.sin(Math.PI*t);
   const width=(inner?.030:.034)*(.16+.84*Math.sin(1.76*t));
   for(let j=0;j<=columns;j++){
    const u=2*j/columns-1,k=points.length/3;
    const r=.018+length*t-(.026*u*u+.002*Math.cos(5*u))*t**3;
    const a=width*u+.006*t*t*Math.sin(n*4.32);
    const fold=.008*u*u*arch+.006*u*t+.0015*Math.cos(u*3*Math.PI)*arch;
    const z=side*((inner?.013:0)+fold-.004*arch+.002*Math.sin(n*2.6)*t);
    points.push(c*r-s*a,s*r+c*a,z);
    const bud=.014+.018*arch+.003*t+side*.004;
    closed.push(c*bud-s*a*.32,s*bud+c*a*.32,-length*t*.86+fold*.3);
    color.copy(base).lerp(mid,THREE.MathUtils.smoothstep(t,0,.63))
     .lerp(rim,THREE.MathUtils.smoothstep(t,.58,1)*.87)
     .multiplyScalar(.93+.10*Math.cos(n*3)+.09*Math.cos(3*Math.PI*u)-.32*u**4)
     .toArray(colors,k*3);
    if(i&&j)indices.push(k-columns-2,k-1,k,k-columns-2,k,k-columns-1);
   }
  }
 }
 const g=meshData(points,colors,indices);
 g.morphAttributes.position=[new THREE.Float32BufferAttribute(closed,3)];
 return g;
}

// Both faces have a raised honey-coloured disk with spiral clusters of pollen.
function pollenGeometry(){
 const disk=new THREE.SphereGeometry(.037,24,14).scale(1,1,.78);
 const points=Array.from(disk.attributes.position.array),indices=Array.from(disk.index!.array),colors:number[]=[];
 const amber=new THREE.Color('#cd5315'),gold=new THREE.Color('#ffbe19'),cream=new THREE.Color('#fff394'),color=new THREE.Color();
 for(let i=0;i<points.length;i+=3)color.copy(amber).lerp(gold,Math.abs(points[i+2])/.029).toArray(colors,i);
 disk.dispose();
 const spokes=6;
 for(const side of [-1,1])for(let i=0;i<76;i++){
  const r=.033*Math.sqrt(i/76),a=i*2.39996;
  const x=r*Math.cos(a),y=r*Math.sin(a),z=side*.028*Math.sqrt(1-(r/.037)**2);
  const size=.0032+.0008*Math.sin(i*3.1);
  color.copy(gold).lerp(cream,.52+.43*Math.cos(i*4.2));
  const tip=points.length/3;
  points.push(x,y,z+side*size);
  color.toArray(colors,tip*3);
  for(let n=0;n<spokes;n++){
   const angle=side*2*Math.PI*n/spokes;
   const px=x+size*Math.cos(angle),py=y+size*Math.sin(angle);
   points.push(px,py,side*.028*Math.sqrt(1-(px*px+py*py)/(.037**2)));
   gold.toArray(colors,(tip+n+1)*3);
   indices.push(tip,tip+n+1,tip+1+(n+1)%spokes);
  }
 }
 return meshData(points,colors,indices);
}

// Build the geometry once, then clone each buffer so disposing an avatar
// cannot invalidate the flower on a different player's model.
function flowerShapes(){
 return {stem:stemGeometry(),outer:petals(false),inner:petals(true),center:pollenGeometry()};
}
let shapes:ReturnType<typeof flowerShapes>|undefined;

function makeFlower(muzzle:THREE.Object3D,art:WorldArt){
 let material=flowerMaterials.get(art);
 if(!material){
  material=art.material('#ffffff',{vertexColors:true,side:THREE.DoubleSide,roughness:.73});
  flowerMaterials.set(art,material);
 }
 const flower=new THREE.Group();flower.name='muzzle-flower';
 shapes??=flowerShapes();
 const stem=new THREE.Mesh(shapes.stem.clone(),material);stem.name='flower-stem';flower.add(stem);
 const outer=new THREE.Mesh(shapes.outer.clone(),material),inner=new THREE.Mesh(shapes.inner.clone(),material);
 const center=new THREE.Mesh(shapes.center.clone(),material);center.name='flower-center';
 outer.name=inner.name='flower-petal';
 for(const part of [outer,inner,center]){part.position.copy(crown);flower.add(part);}
 flower.traverse(o=>{o.layers.mask=muzzle.layers.mask;o.receiveShadow=true;});
 muzzle.add(flower);
 return {flower,outer,inner,center,started:0,settled:false};
}

const flowers=new WeakMap<THREE.Object3D,ReturnType<typeof makeFlower>>();
export function updateWeaponFlower(model:THREE.Object3D,shown:boolean,now:number,art:WorldArt,reduceMotion=false){
 let rig=flowers.get(model);
 if(!shown){if(rig)rig.flower.visible=false;return;}
 if(!rig){
  const muzzle=model.getObjectByName('muzzle');if(!muzzle)return;
  rig=makeFlower(muzzle,art);flowers.set(model,rig);
  rig.flower.visible=false;
 }
 const {flower,outer,inner,center}=rig;
 if(!flower.visible){flower.visible=true;rig.started=now;rig.settled=false;}
 if(rig.settled)return;
 const ms=reduceMotion?480:Math.max(0,now-rig.started);
 const smooth=THREE.MathUtils.smoothstep,pop=smooth(ms,0,220),settle=1-smooth(ms,190,480);
 const bounce=Math.sin((ms-135)*.027)*settle;
 flower.scale.setScalar(.001+.999*pop+.105*pop*bounce);
 flower.rotation.z=.15*bounce;
 const spread=smooth(ms,90,335),open=smooth(ms,155,410);
 outer.morphTargetInfluences![0]=1-spread;
 inner.morphTargetInfluences![0]=1-open;
 outer.rotation.z=(1-spread)*.26;inner.rotation.z=-(1-open)*.24;
 center.scale.setScalar(.52+.48*open);
 rig.settled=ms>=480;
}
