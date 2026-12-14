import * as THREE from 'three';
import {batchArmor} from './armor-batch';

// Cross sections run heel to toe in the ankle's local frame.
type Profile=[height:number,halfWidth:number,front:number,back:number];
function shell(parent:THREE.Group,material:THREE.Material,rows:Profile[]){
 const xyz:number[]=[],uv:number[]=[],indices:number[]=[];
 for(const [j,[h,w,front,back]] of rows.entries()){
  const start=xyz.length/3;
  for(const [x,t] of [[-.64,0],[.64,0],[1,.11],[.95,.50],[.84,.9],[.59,1],[-.59,1],[-.84,.9],[-.95,.5],[-1,.11]]){
   xyz.push(x*w,h-.1,THREE.MathUtils.lerp(front,back,t));uv.push(x*.2,h*3+t*.1);
  }
  if(j)for(let i=0;i<10;i++){
   const a=start+i,b=start+(i+1)%10;
   indices.push(a-10,a,b-10,b-10,a,b);
  }
 }
 const end=xyz.length/3-10;
 for(let i=1;i<9;i++)indices.push(0,i,i+1,end,end+i+1,end+i);
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(indices);
 const flat=g.toNonIndexed();g.dispose();flat.computeVertexNormals();parent.add(new THREE.Mesh(flat,material));
}
export function ironBoot(leg:THREE.Object3D,x:number,red:THREE.Material,gold:THREE.Material,dark:THREE.Material){
 const boot=new THREE.Group();boot.name='rigid-boot';boot.position.set(x,-.81,0);leg.add(boot);
 shell(boot,dark,[[.002,.062,-.178,.064],[.019,.069,-.193,.069],[.032,.067,-.19,.068]]);
 shell(boot,red,[[.028,.068,-.191,.068],[.054,.069,-.193,.064],[.076,.065,-.172,.063],[.092,.061,-.103,.061],[.132,.056,-.058,.053]]);
 shell(boot,dark,[[.075,.065,-.145,-.096],[.084,.062,-.134,-.095]]);
 shell(boot,gold,[[.085,.062,-.123,-.059],[.094,.06,-.105,-.058]]);
 shell(boot,dark,[[.09,.054,-.065,.047],[.164,.05,-.054,.042]]);
 batchArmor(boot);
 // A separate greave follows the shin and overlaps the pivoting ankle.
 const cuff=new THREE.Group();shell(cuff,red,[[.125,.064,-.072,.061],[.154,.065,-.066,.058],[.21,.051,-.055,.046],[.238,.047,-.047,.041]]);
 const greave=cuff.children[0];greave.position.set(x,-.81,0);greave.name='ankle-guard';leg.add(greave);
}
