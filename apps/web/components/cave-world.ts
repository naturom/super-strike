import * as THREE from 'three';
import {mergeVertices} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {CAVERNS,CAVE_PATCHES,CAVE_EDGES,CAVE_ARCHES,CAVE_ROOTS,CAVE_COLUMNS,CAVE_WATER,caveFloor,caveCeiling,type Vec3} from '@sirocco/shared';
import {weatherRock,rippledWater} from './terrain-detail';
import {islandSiteSign} from './island-site-sign';
import type {WorldArt} from './world';

function geometry(triangles:Vec3[][],tint:string,smooth=true){
 const positions:number[]=[],uvs:number[]=[],colors:number[]=[],color=new THREE.Color(tint);
 for(const triangle of triangles)for(const p of triangle){positions.push(p.x,p.y,p.z);uvs.push(p.x/4,(p.z+p.y)/4);colors.push(color.r,color.g,color.b);}
 let g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
 if(smooth){const welded=mergeVertices(g,.00001);g.dispose();g=welded;}g.computeVertexNormals();return g;
}
/** The complete shell is drawn once per surface; shared edges are never covered by duplicate decals. */
export function buildCaverns(art:WorldArt){
 const root=new THREE.Group();root.name='Sunken Caverns';const time={value:0};root.userData.jungleTime=time;
 const rock=weatherRock(art,art.material('#ffffff',{vertexColors:true,map:art.stone.map,roughness:.87,side:THREE.DoubleSide}),true);
 rock.userData.caveSection=true;
 const roof=rock.clone();roof.onBeforeCompile=rock.onBeforeCompile;roof.customProgramCacheKey=rock.customProgramCacheKey;roof.userData.caveRoof=true;art.materials.push(roof);
 const floor:Vec3[][]=[],ceiling:Vec3[][]=[],walls:Vec3[][]=[],waterFaces:Vec3[][]=[];
 for(const patch of CAVE_PATCHES){
  const bed=patch.points.map(([x,z],i)=>({x,y:patch.floor[i],z})),roof=patch.points.map(([x,z],i)=>({x,y:patch.ceiling[i],z}));floor.push([bed[0],bed[2],bed[1]]);ceiling.push(roof);
  const wet:Vec3[]=[];
  for(let i=0;i<3;i++){const a=bed[i],b=bed[(i+1)%3],da=CAVE_WATER.level-a.y,db=CAVE_WATER.level-b.y;if(da>0)wet.push({...a,y:CAVE_WATER.level});if((da>0)!==(db>0)){const t=da/(da-db);wet.push({x:a.x+(b.x-a.x)*t,y:CAVE_WATER.level,z:a.z+(b.z-a.z)*t});}}
  for(let i=1;i<wet.length-1;i++)waterFaces.push([wet[0],wet[i+1],wet[i]]);
 }
 for(const {a,b} of CAVE_EDGES){const a0={x:a[0],y:caveFloor(...a),z:a[1]},b0={x:b[0],y:caveFloor(...b),z:b[1]},a1={...a0,y:caveCeiling(...a)},b1={...b0,y:caveCeiling(...b)};walls.push([a0,b0,a1],[b0,b1,a1]);}
 function mesh(g:THREE.BufferGeometry,m:THREE.Material,name:string,shadow=true){const o=new THREE.Mesh(g,m);o.name=name;o.castShadow=shadow;o.receiveShadow=true;root.add(o);return o;}
 for(const patch of CAVE_ROOTS)floor.push(patch.points.map(([x,z],i)=>({x,y:patch.floor[i],z})));
 for(const arch of CAVE_ARCHES)ceiling.push(arch.points.map(([x,z],i)=>({x,y:arch.floor[i],z})));
 mesh(geometry(floor,'#a5a79f'),rock,'Cave floor',false);mesh(geometry(ceiling,'#9c9e98'),roof,'Cave roof');mesh(geometry(walls,'#aaada7'),rock,'Continuous cave walls');
 // Long calcite flutes merge into the shared flowstone roots and vaults.
 // Subdivide each collision edge, limiting the surface relief to 6 cm.
 for(const column of CAVE_COLUMNS){
  const rim=column.polygon!,shell:Vec3[][]=[],rings:Vec3[][]=[];
  for(const t of [0,.12,.28,.47,.66,.82,1]){
   const ring:Vec3[]=[];
   for(const [i,a] of rim.entries()){
    const b=rim[(i+1)%rim.length];
    for(let j=0;j<4;j++){
     const x=a[0]+(b[0]-a[0])*j/4,z=a[1]+(b[1]-a[1])*j/4;
     const r=Math.hypot(x-column.x,z-column.z);
     const ridge=(.037*Math.sin(21*i+4*j+t*2)+.022*Math.sin(3*j+t*16))*Math.sin(t*Math.PI);
     ring.push({x:x+(x-column.x)*ridge/r,z:z+(z-column.z)*ridge/r,y:column.y+column.h*(t-.5)});
    }
   }
   rings.push(ring);
  }
  for(let k=1;k<rings.length;k++){
   const a=rings[k-1],b=rings[k];
   for(let i=0;i<a.length;i++){
    const j=(i+1)%a.length;
    shell.push([a[i],b[i],a[j]],[b[i],b[j],a[j]]);
   }
  }
  mesh(geometry(shell,'#b8b8ab'),rock,'Limestone column');
 }
 const water=rippledWater(art,art.material('#0d5960',{roughness:.21,metalness:.18,transparent:true,opacity:.73,depthWrite:false,side:THREE.DoubleSide}),time,false);
 water.forceSinglePass=true;
 mesh(geometry(waterFaces,'#ffffff'),water,'Flooded passage water',false);
 const mineral=weatherRock(art,art.material('#c5c3b8',{map:art.stone.map,roughness:.78}),true);
 const warm=art.material('#fff1bc',{emissive:'#ffc16c',emissiveIntensity:2}),cool=art.material('#b3e4df',{emissive:'#63c5ca',emissiveIntensity:1.5});
 mineral.userData.caveRoof=true;
 // Anchor each cluster to the actual underside of an arch. Old cones on the
 // outer edge of the ceiling were almost entirely hidden inside the vault.
 for(const [i,arch] of CAVE_ARCHES.entries()){
  if(i%5!==0)continue;
  const [a,b,c]=arch.points;
  if(Math.hypot(a[0]-b[0],a[1]-b[1])<.55)continue;
  for(let k=0;k<3;k++){
   const u=.18+.19*k,v=.16+.07*Math.sin(i+k),w=1-u-v;
   const x=a[0]*u+b[0]*v+c[0]*w,z=a[1]*u+b[1]*v+c[1]*w;
   const top=arch.floor[0]*u+arch.floor[1]*v+arch.floor[2]*w;
   const h=Math.min(top-caveFloor(x,z)-2.85,(.48+.34*Math.cos(i*13+k*4))*(k===1?1.8:1));
   if(h<.24)continue;
   const r=.09+.13*h;
   const profile=[[0,0],[.36,.58],[1,1.03],[1.24,1.2]].map(([radius,y])=>new THREE.Vector2(radius*r,h*y));
   const stalactite=mesh(new THREE.LatheGeometry(profile,5),mineral,'Dripstone',false);
   stalactite.position.set(x,top-h,z);stalactite.rotation.y=i+k;
  }
 }
 // Expedition lamps guide the route. Six shadowless lights also illuminate moving players.
 const lamps=[[-38,-4,1],[-22,-15,0],[8,-17,1],[38,4,0],[-20,17,1],[20,16,0],[0,-6,1],[0,10,0]];
 for(const [i,[x,z,tone]] of lamps.entries()){
  const y=caveFloor(x,z),glow=tone?warm:cool;
  art.cylinder(root,.18,.23,.10,art.metal,x,y+.05,z);art.cylinder(root,.075,.075,.42,glow,x,y+.31,z);art.cylinder(root,.15,.15,.06,art.metal,x,y+.55,z);
  for(let j=0;j<4;j++){
   const angle=j*Math.PI/2+.45;
   art.cylinder(root,.009,.009,.43,art.metal,x+.112*Math.cos(angle),y+.31,z+.112*Math.sin(angle));
  }
  if(i<6){const light=new THREE.PointLight(tone?'#ffce91':'#78dfe6',71,24,2);light.position.set(x,y+1.5,z);root.add(light);}
 }
 // Small mineral seams are embedded in walls rather than floating in walking space.
 const crystal=art.material('#4d918c',{emissive:'#276b6b',emissiveIntensity:.45,metalness:.15,roughness:.45});
 for(let i=1;i<CAVE_EDGES.length;i+=11){const {a,b}=CAVE_EDGES[i],x=(a[0]+b[0])/2,z=(a[1]+b[1])/2,base=caveFloor(x,z);for(let j=0;j<3;j++){const c=mesh(new THREE.ConeGeometry(.12,.45+j*.13,5),crystal,'Mineral vein',false);c.position.set(x+(j-1)*.13,base+.8+j*.16,z);c.rotation.z=(j-1)*.3;}}
 const marker=art.material('#edc889',{emissive:'#80613a',emissiveIntensity:.3,roughness:.9});
 for(const site of CAVERNS.bombSites!){const ring=mesh(new THREE.RingGeometry(2.65,2.72,64),marker,`Site ${site.id}`,false);ring.rotation.x=-Math.PI/2;ring.position.set(site.x,.012,site.z);
  const sign=islandSiteSign(art,site);sign.position.set(site.x,0,site.z-4.2);sign.rotation.y=site.id==='A'?Math.PI/4:-Math.PI/4;root.add(sign);
 }
 root.userData.caveStats={patches:CAVE_PATCHES.length,edges:CAVE_EDGES.length,liveLights:6};return root;
}
