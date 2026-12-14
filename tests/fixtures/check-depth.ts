import assert from 'node:assert/strict';
import * as THREE from 'three';

// Project coplanar triangles along the dominant normal and use separating
// axes to distinguish shared edges from faces that compete for the same pixels.
export function checkDepth(root:THREE.Group){
 type Face={points:THREE.Vector2[];lo:number;hi:number;bottom:number;top:number;name:string};
 const planes=new Map<string,Face[]>(),normal=new THREE.Vector3(),edge=new THREE.Vector3();
 const tolerance=.0001;
 function separated(a:Face,b:Face){
  return a.points.some((p,i)=>{
   const q=a.points[(i+1)%3],dx=q.x-p.x,dy=q.y-p.y;
   const dot=(v:THREE.Vector2)=>dy*v.x-dx*v.y;
   const u=a.points.map(dot),v=b.points.map(dot);
   return Math.min(Math.max(...u),Math.max(...v))-Math.max(Math.min(...u),Math.min(...v))<=tolerance*Math.hypot(dx,dy);
  });
 }
 root.traverse(o=>{
  if(!(o instanceof THREE.Mesh)||o.material.transparent)return;
  const p=o.geometry.attributes.position,index=o.geometry.index;
  const vertex=(i:number)=>new THREE.Vector3().fromBufferAttribute(p,index?index.getX(i):i).applyMatrix4(o.matrixWorld);
  for(let i=0;i<(index?.count??p.count);i+=3){
   const a=vertex(i),b=vertex(i+1),c=vertex(i+2);
   normal.subVectors(b,a).cross(edge.subVectors(c,a));
   if(normal.lengthSq()<1e-10)continue;
   normal.normalize();
   const key=[normal.x,normal.y,normal.z,normal.dot(a)].map(n=>Math.round(n/tolerance)).join('/');
   const axis=normal.toArray().findIndex(v=>Math.abs(v)>.55);
   const points=[a,b,c].map(v=>new THREE.Vector2(v.getComponent((axis+1)%3),v.getComponent((axis+2)%3)));
   const xs=points.map(p=>p.x),ys=points.map(p=>p.y);
   const group=planes.get(key)??[];
   group.push({points,lo:Math.min(...xs),hi:Math.max(...xs),bottom:Math.min(...ys),top:Math.max(...ys),name:o.material.name||o.material.color.getHexString()});
   planes.set(key,group);
  }
 });
 for(const [plane,group] of planes){
  group.sort((a,b)=>a.lo-b.lo);
  for(let i=0;i<group.length;i++){
   const a=group[i];
   for(let j=i+1;j<group.length&&group[j].lo<a.hi-tolerance;j++){
    const b=group[j];
    if(b.bottom>=a.top-tolerance||a.bottom>=b.top-tolerance)continue;
    assert.ok(separated(a,b)||separated(b,a),`Overlapping ${a.name} / ${b.name} at ${plane}, ${a.lo}, ${a.bottom}`);
   }
  }
 }
}
