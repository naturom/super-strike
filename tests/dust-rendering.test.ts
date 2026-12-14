import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {Sky} from 'three/examples/jsm/objects/Sky.js';
import {DUST2,dustPoint} from '@sirocco/shared';
import {WorldArt,disposeGroup} from '../apps/web/components/world';
import {DUST_ROUTE_SIGNS,wallSignMount} from '../apps/web/components/environment-details';
import {applyMapLighting} from '../apps/web/components/map-lighting';

test('Dust III batches detailed architecture within budget and keeps route signs in front of the facade',()=>{
 const previous=globalThis.document;
 const context=new Proxy({},{get:(_,key)=>key==='createLinearGradient'||key==='createRadialGradient'?()=>({addColorStop(){}}):()=>{}});
 globalThis.document={createElement:()=>({getContext:()=>context})} as unknown as Document;
 let art:WorldArt|undefined,root:THREE.Group|undefined;
 try{
  art=new WorldArt({} as THREE.WebGLRenderer,{terrain:false});
  root=art.build('dunes');root.updateMatrixWorld(true);
  let meshes=0,triangles=0,shadow=0,lights=0,walls=0;
  root.traverse(o=>{
   if(o instanceof THREE.Light){lights++;assert.equal(o.castShadow,false);}
   if(!(o instanceof THREE.Mesh))return;
   const g=o.geometry,faces=(g.index?.count??g.attributes.position.count)/3;
   meshes++;triangles+=faces;if(o.castShadow)shadow+=faces;
   if(o.material.name==='Dust III limewash'){
    walls++;
    assert.equal(g.attributes.wallProfile.count,g.attributes.position.count);
    assert.ok(g.attributes.wallProfile.array.every(Number.isFinite));
   }
  });
  assert.equal(walls,1);assert.equal(lights,3);
  // Original map had 95 mesh batches, 579k triangles and 498k shadow triangles.
  assert.ok(meshes<=75&&triangles<285000&&shadow<210000,JSON.stringify({meshes,triangles,shadow}));
  checkDepth(root);
  const ray=new THREE.Raycaster();ray.far=.6;
  for(const b of DUST2.solids.filter(b=>b.label==='Balcony')){
   const top=b.y+b.h/2;
   ray.set(new THREE.Vector3(b.x,top+.5,b.z),new THREE.Vector3(0,-1,0));
   const hit=ray.intersectObject(root,true)[0];
   assert.ok(hit&&Math.abs(hit.point.y-top)<.0001,`Missing balcony surface at ${b.x}, ${b.z}`);
  }
  // Probe the curved underside 1 cm inside each wall from both faces.
  // A short or offset arch would expose the much higher flat lintel here.
  for(const [left,right,near,far,spring] of [
   [682,738,550,557,4.8],[682,738,665,672,4.8],[428,501,354,363,2.7],
   [98,138,327,330,5.9],[98,138,411,414,5.9],
  ]){
   for(const side of [-1,1])for(const face of [-1,1]){
    const p=dustPoint(side<0?left:right,face<0?near:far,spring);
    ray.set(new THREE.Vector3(p.x-side*.01,p.y-.05,p.z-face*.09),new THREE.Vector3(0,1,0));
    const hits=ray.intersectObject(root,true);
    assert.ok(hits.some(hit=>hit.distance<.14&&hit.face!.normal.y<0),`Arch detached at ${p.x}, ${p.z}`);
   }
  }
  function checkSign(p:THREE.Vector3,rotation:number,text:string){
   const outward=new THREE.Vector3(Math.sin(rotation),0,Math.cos(rotation));
   for(const x of [-.74,0,.74])for(const y of [-.29,0,.29]){
    ray.set(p.clone().add(new THREE.Vector3(x*Math.cos(rotation),y,-x*Math.sin(rotation))).addScaledVector(outward,.5),outward.clone().negate());
    const hit=ray.intersectObject(root!,true)[0];
    assert.ok(hit&&Math.abs(hit.distance-.5)<.001,text+' is obstructed at '+[x,y]+' by '+hit?.distance);
   }
  }
  for(const s of DUST_ROUTE_SIGNS){
   const mount=wallSignMount(DUST2.solids.filter(b=>b.label===s.wall),dustPoint(s.u,s.v),1.8);
   checkSign(new THREE.Vector3(mount.x+.035*Math.sin(mount.rotation),s.y,mount.z+.035*Math.cos(mount.rotation)),mount.rotation,s.text);
  }
  const entry=dustPoint(532,549);
  checkSign(new THREE.Vector3(entry.x-.139,5.24,entry.z),-Math.PI/2,'Tower');
 }finally{if(root)disposeGroup(root);art?.destroy();globalThis.document=previous;}
});

test('Dust III daylight and haze stay local to the map',()=>{
 const scene=new THREE.Scene(),view=new THREE.Scene(),sky=new Sky(),sun=new THREE.DirectionalLight(),ambient=new THREE.HemisphereLight();
 sky.name='arenaSky';sun.name='arenaSun';ambient.name='arenaAmbient';scene.add(sky,sun,ambient);
 const settings=()=>[sun.position.y,sun.color.getHex(),ambient.color.getHex(),ambient.intensity,sky.material.uniforms.rayleigh.value,...sky.material.uniforms.sunPosition.value.toArray(),scene.fog?.color.getHex()];
 applyMapLighting(scene,view,'island');const island=settings();
 applyMapLighting(scene,view,'dunes');assert.notDeepEqual(settings(),island);
 applyMapLighting(scene,view,'island');assert.deepEqual(settings(),island);
 sky.geometry.dispose();sky.material.dispose();
});

// Project coplanar triangles along the dominant normal and use separating
// axes to distinguish shared edges from faces that compete for the same pixels.
function checkDepth(root:THREE.Group){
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
