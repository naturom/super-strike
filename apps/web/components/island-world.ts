import * as THREE from 'three';
import {JUNGLE_ISLAND,ISLAND_TREES,ISLAND_PLANTS,ISLAND_ROCKS,ISLAND_LOGS,ISLAND_WATER,ISLAND_SIZE,islandCoast,islandPathDistance} from '@sirocco/shared';
import type {WorldArt} from './world';
import {rippledWater,weatherRock} from './terrain-detail';
import {forestSoil,jungleLeaves,jungleBark} from './jungle-detail';
import {islandLog} from './island-log';
import {islandSeabedGeometry} from './island-seabed';
import {islandSiteSign} from './island-site-sign';

/** Every solid trunk, boulder and log uses the same coordinates as server collision. */
export function buildIsland(art:WorldArt){
 const root=new THREE.Group();root.name='Jungle Island';const time={value:0};root.userData.jungleTime=time;
 let seed=70513;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 const earth=forestSoil(art);
 const rock=weatherRock(art,art.material('#ffffff',{vertexColors:true,map:art.stone.map,roughness:.94}),false);
 const bark=jungleBark(art),cutWood=art.material('#b59669',{roughness:.98});
 const leaf=jungleLeaves(art,root,time,true),underleaf=jungleLeaves(art,root,time,false);
 const surface=new THREE.BufferGeometry(),positions:number[]=[],colors:number[]=[],uv:number[]=[],indices:number[]=[],segments=64,rings=36;
 const sandColor=new THREE.Color('#cbb990'),soilColor=new THREE.Color('#66623c'),trailColor=new THREE.Color('#ad8e64');
 function groundVertex(x:number,z:number,r:number){positions.push(x,0,z);uv.push(x/2.27,z/2.27);const beach=THREE.MathUtils.smoothstep(r,.76,.94),trail=1-THREE.MathUtils.smoothstep(islandPathDistance({x,z}),1.5,3.4),grain=.92+.08*Math.sin(x*.23)*Math.cos(z*.19);const color=soilColor.clone().lerp(trailColor,trail*.75).lerp(sandColor,beach).multiplyScalar(grain);colors.push(color.r,color.g,color.b);}
 groundVertex(0,0,0);
 for(let ring=1;ring<=rings;ring++)for(let i=0;i<segments;i++){const angle=i*Math.PI*2/segments,r=ring/rings*islandCoast(angle);groundVertex(Math.cos(angle)*ISLAND_SIZE.x*r,Math.sin(angle)*ISLAND_SIZE.z*r,ring/rings);}
 for(let i=0;i<segments;i++)indices.push(0,1+(i+1)%segments,1+i);
 for(let ring=1;ring<rings;ring++)for(let i=0;i<segments;i++){const a=1+(ring-1)*segments+i,b=1+(ring-1)*segments+(i+1)%segments,c=a+segments,d=b+segments;indices.push(a,b,c,b,d,c);}
 surface.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));surface.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));surface.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));surface.setIndex(indices);surface.computeVertexNormals();const land=new THREE.Mesh(surface,earth);land.receiveShadow=true;root.add(land);
 // The ocean is a single opaque draw, with small waves and a shallow-water foam band.
 const ocean=rippledWater(art,art.material('#368c91',{roughness:.24,metalness:.24,side:THREE.DoubleSide}),time,true);
 const sea=new THREE.Mesh(new THREE.PlaneGeometry(2400,2400),ocean);sea.rotation.x=-Math.PI/2;sea.position.y=ISLAND_WATER.level;root.add(sea);
 const bed=new THREE.Mesh(islandSeabedGeometry(),earth);bed.receiveShadow=true;bed.name='Island seabed';root.add(bed);
 function mesh(geometry:THREE.BufferGeometry,material:THREE.Material,parent:THREE.Object3D=root,shadow=true){const object=new THREE.Mesh(geometry,material);object.castShadow=shadow;object.receiveShadow=true;parent.add(object);return object;}
 function branch(parent:THREE.Object3D,a:THREE.Vector3,b:THREE.Vector3,r0:number,r1:number,material=bark){const geometry=new THREE.CylinderGeometry(r1,r0,a.distanceTo(b),8);geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),b.clone().sub(a).normalize()));geometry.translate(...a.clone().add(b).multiplyScalar(.5).toArray());return mesh(geometry,material,parent);}
 const tones=['#48834c','#619642','#88af47','#277249','#aeae53'].map(color=>new THREE.Color(color));
 for(const tree of ISLAND_TREES){
  const group=new THREE.Group();group.position.set(tree.x,0,tree.z);root.add(group);const height=tree.height;
  // The lower trunk stays centred on collision. The upper trunk and its
  // attached crowns bend together into the prevailing coastal wind.
  const leanDistance=tree.kind==='palm'?1.55:tree.radius*1.7;
  const lean=new THREE.Vector3(Math.cos(tree.angle)*leanDistance,0,Math.sin(tree.angle)*leanDistance);
  const top=height*(tree.kind==='palm'?1:tree.kind==='sapling'?.85:.96);
  const trunk=new THREE.CylinderGeometry(tree.radius*.60,tree.radius,1,10,4,false);
  const vertices=trunk.attributes.position;
  for(let i=0;i<vertices.count;i++){
   const t=vertices.getY(i)+.5,offset=t*t*t;
   const swell=1+.13*Math.pow(1-t,6)+.035*Math.sin(Math.atan2(vertices.getX(i),vertices.getZ(i))*4);
   vertices.setXYZ(i,vertices.getX(i)*swell+lean.x*offset,top*t,vertices.getZ(i)*swell+lean.z*offset);
  }
  trunk.computeVertexNormals();mesh(trunk,bark,group);
  if(tree.kind==='canopy')for(let i=0;i<4;i++){const angle=tree.angle+i*Math.PI/2;branch(group,new THREE.Vector3(Math.cos(angle)*tree.radius*2.3,-.08,Math.sin(angle)*tree.radius*2.3),new THREE.Vector3(0,1.25,0),tree.radius*.17,tree.radius*.59);}
  const crowns=tree.kind==='palm'?1:tree.kind==='sapling'?3:7;
  for(let k=0;k<crowns;k++){
   const angle=tree.angle+k*2.4,reach=tree.kind==='palm'||k===crowns-1?0:tree.kind==='sapling'?1.05:2.1,crown=new THREE.Vector3(Math.cos(angle)*reach,height*(tree.kind==='palm'?1:tree.kind==='sapling'?.76+k*.045:.72+k*.04),Math.sin(angle)*reach);
   crown.addScaledVector(lean,(crown.y/top)**3);
   if(reach)branch(group,new THREE.Vector3(0,height*.65,0).addScaledVector(lean,(height*.65/top)**3),crown,tree.radius*.42,.055);
   crown.add(group.position);
   const count=tree.kind==='palm'?12:tree.kind==='sapling'?10:16;
   for(let i=0;i<count;i++){const length=tree.kind==='palm'?3.8+random()*1.2:tree.kind==='sapling'?1.1+random()*.7:1.14+random()*1.06;leaf.blade(crown,length,tree.kind==='palm'?.81:.63+random()*.49,tree.kind==='palm'?1.7:random()*.5,tones[Math.floor(random()*tones.length)],i*Math.PI*2/count+angle,(random()-.52)*.88);}
  }
 }
 leaf.finish();
 const origin=new THREE.Vector3();
 for(const plant of ISLAND_PLANTS){
  const bush=plant.kind==='bush',grass=plant.kind==='grass';
  const count=bush?28:grass?7:11;
  for(let i=0;i<count;i++){
   const color=tones[Math.floor(random()*tones.length)],a=plant.angle+i*2.4;
   origin.set(plant.x,0,plant.z);
   const length=plant.size*(grass?.64+random()*.38:bush?.66+random()*.64:1.12+random()*.42);
   const tilt=bush?-.48-random()*.93:grass?-1.16+random()*.43:-.22-random()*.45;
   underleaf.blade(origin,length,grass?.082:bush?.37:.26,grass?.10:bush?.19:.36,color,a,tilt);
  }
 }
 // Small fallen leaves cluster around trunks.
 const litter=['#91602e','#b9984a','#755237'].map(t=>new THREE.Color(t));
 for(const tree of ISLAND_TREES)for(let i=0;i<10;i++){
  const a=i*2.4+tree.angle,r=tree.radius+.18+random()*1.35;
  origin.set(tree.x+r*Math.cos(a),.019,tree.z+r*Math.sin(a));
  underleaf.blade(origin,.16+random()*.28,.105,.011,litter[i%3],a*3,0);
 }
 underleaf.finish();
 for(const solid of ISLAND_ROCKS){
  const geometry=new THREE.BufferGeometry(),points:number[]=[],uvs:number[]=[],tints:number[]=[],indices:number[]=[],outline=solid.polygon!,count=outline.length;
  const stoneColor=new THREE.Color('#737b70'),mossColor=new THREE.Color('#596b47'),levels=[[0,1],[.20,1.02],[.76,.93],[1,.72]];
  for(let ring=0;ring<levels.length;ring++)for(let i=0;i<count;i++){const [height,scale]=levels[ring],p=outline[i];points.push(solid.x+(p[0]-solid.x)*scale,solid.h*(height+(ring===1||ring===2?.12*Math.sin(i*53+solid.x):0)),solid.z+(p[1]-solid.z)*scale);uvs.push(p[0]/3,p[1]/3+height);const color=stoneColor.clone().lerp(mossColor,ring===3?.7:ring===2?.3:0).multiplyScalar(.88+random()*.24);tints.push(color.r,color.g,color.b);}
  for(let ring=0;ring<3;ring++)for(let i=0;i<count;i++){const a=ring*count+i,b=ring*count+(i+1)%count,c=a+count,d=b+count;indices.push(a,c,b,b,c,d);}
  points.push(solid.x,solid.h,solid.z);uvs.push(solid.x/3,solid.z/3);tints.push(mossColor.r,mossColor.g,mossColor.b);const centre=points.length/3-1;
  for(let i=0;i<count;i++)indices.push(centre,3*count+(i+1)%count,3*count+i);
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(points,3));geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));geometry.setAttribute('color',new THREE.Float32BufferAttribute(tints,3));geometry.setIndex(indices);geometry.computeVertexNormals();mesh(geometry,rock);
 }
 for(const log of ISLAND_LOGS)root.add(islandLog(log,bark,cutWood));
 // Small shore stones and driftwood break up the beach without blocking traversal.
 for(let i=0;i<90;i++){const a=random()*Math.PI*2,r=.86+random()*.11,x=Math.cos(a)*ISLAND_SIZE.x*islandCoast(a)*r,z=Math.sin(a)*ISLAND_SIZE.z*islandCoast(a)*r;if(islandPathDistance({x,z})<2||JUNGLE_ISLAND.pickups.some(p=>Math.hypot(p.x-x,p.z-z)<2))continue;const stone=mesh(new THREE.IcosahedronGeometry(.1+random()*.22,0),rock,root,false);stone.position.set(x,.07,z);stone.scale.set(1.3,.6,1);stone.rotation.set(random(),random()*Math.PI,random());}
 for(const site of JUNGLE_ISLAND.bombSites!){const ring=mesh(new THREE.RingGeometry(site.marker.size*.46,site.marker.size*.48,48),art.material('#d6b77d',{roughness:1}),root,false);ring.rotation.x=-Math.PI/2;ring.position.set(site.x,.012,site.z);
  root.add(islandSiteSign(art,site));
 }
 root.userData.islandStats={trees:ISLAND_TREES.length,plants:ISLAND_PLANTS.length,rocks:ISLAND_ROCKS.length};return root;
}
