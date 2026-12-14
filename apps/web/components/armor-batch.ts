import * as THREE from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Merge only fixed details, in their parent's space. Keep rig anchors and
 * individually fitted surfaces available to the animation system. */
export function batchArmor(parent:THREE.Group,keep:string[]=[]){
 const batches=new Map<THREE.Material,THREE.Mesh[]>();
 for(const child of parent.children){
  if(!(child instanceof THREE.Mesh)||keep.includes(child.name)||Array.isArray(child.material))continue;
  const list=batches.get(child.material)??[];
  list.push(child);batches.set(child.material,list);
 }
 for(const [material,meshes] of batches){
  if(meshes.length<2)continue;
  const parts=meshes.map(mesh=>{
   mesh.updateMatrix();
   const geo=mesh.geometry.index?mesh.geometry.toNonIndexed():mesh.geometry.clone();
   return geo.applyMatrix4(mesh.matrix);
  });
  const geometry=mergeGeometries(parts);
  for(const part of parts)part.dispose();
  if(!geometry)continue;
  for(const mesh of meshes){parent.remove(mesh);mesh.geometry.dispose();}
  const batch=new THREE.Mesh(geometry,material);batch.name='armor-details';parent.add(batch);
 }
}
