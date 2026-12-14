import * as THREE from 'three';
import {DUST2,groundAt,type Solid} from '@sirocco/shared';
import {naturalSand} from './sand-material';
import type {WorldArt} from './world';

// All exterior finishes share one draw batch. Keep the wall's local height
// through batching so weathering follows each street, even on raised terraces.
export function dressWall(geometry:THREE.BufferGeometry,b:Solid,floors:Solid[]){
 const {position:p,normal:n}=geometry.attributes,roof=b.y+b.h/2;
 const colors=new Float32Array(p.count*3),profile=new Float32Array(p.count*3);
 let seed=0;
 for(const c of b.label??'')seed=(seed*31+c.charCodeAt(0))>>>0;
 const clay=b.style==='kasbah';
 const lime=['#fff7e6','#f6ecda','#ebd1b3','#fffdf1'];
 const earth=['#d99b75','#e8bc87','#e3ae79','#eec69d'];
 const tint=new THREE.Color((clay?earth:lime)[(seed+Math.floor(Math.abs(b.x+b.z)))%4]);
 tint.multiplyScalar(.90+(seed%11)*.018);
 for(let i=0;i<p.count;i++){
  const y=p.getY(i),side=Math.abs(n.getY(i))<.5;
  const base=side?groundAt({x:p.getX(i)+n.getX(i)*.12,z:p.getZ(i)+n.getZ(i)*.12},floors,roof-.1):0;
  const skirt=side&&b.h>3&&b.y-b.h/2<=base+.1;
  colors.set([tint.r,tint.g,tint.b],3*i);
  profile.set([skirt?y-base:10,side?roof-y:10,clay?1:0],3*i);
 }
 geometry.setAttribute('color',new THREE.BufferAttribute(colors,3));
 geometry.setAttribute('wallProfile',new THREE.BufferAttribute(profile,3));
}

export function dustMasonry(art:WorldArt){
 const wall=art.material('#ffffff',{map:art.plaster.map,normalMap:art.plaster.normalMap,
  normalScale:new THREE.Vector2(.72,.72),vertexColors:true,roughness:.94});
 wall.name='Dust III limewash';
 wall.onBeforeCompile=shader=>{
  shader.uniforms.foundation={value:art.stone.map};
  shader.vertexShader='attribute vec3 wallProfile; varying vec3 vProfile;\n'+shader.vertexShader
   .replace('#include <begin_vertex>','#include <begin_vertex>\nvProfile = wallProfile;');
  shader.fragmentShader='uniform sampler2D foundation; varying vec3 vProfile;\n'+shader.fragmentShader
   .replace('#include <map_fragment>',/* glsl */`
    #ifdef USE_MAP
     vec3 plaster = texture2D(map, vMapUv).rgb;
     float wash = texture2D(map, vMapUv * vec2(.37,.29) + .2).r - .405;
     float grain = plaster.r - .405;
     float height = vProfile.x;
     float age = clamp(wash * 3.0 + grain * 1.55,-.53,.48);
     float line = height + grain * .18;
     float skirt = 1.0 - smoothstep(.99,1.01,line);
     vec3 pigment = mix(vec3(.22,.52,.59), vec3(.69,.50,.40),vProfile.z);
     float bare = smoothstep(.12,.35,age);
     vec3 finish = plaster * (1.06 + age) * mix(vec3(1.),pigment,skirt*(1.-bare*.85));
     // Uneven chips expose stone at the foot. Reuse the existing stone image.
     vec3 stone = texture2D(foundation, vMapUv*1.55).rgb;
     finish = mix(finish,stone*vec3(.59,.70,.83),1.-smoothstep(.18,.27,height+age*.46));
     float shade = .62 + .38*smoothstep(.0,1.25,height+age*.25);
     shade *= .65 + .35*smoothstep(.0,.52,vProfile.y+age*.28);
     diffuseColor.rgb *= finish*shade;
    #endif
   `);
 };
 wall.customProgramCacheKey=()=>'dust-limewash-v1';
 return wall;
}

// A top-down mask of static footprints gives soft contact shade and dust
// collecting at lane edges. Bake once at map creation, no screen-space pass.
export function dustGround(art:WorldArt){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=1024;
 const ctx=canvas.getContext('2d')!;
 ctx.fillStyle='white';ctx.fillRect(0,0,1024,1024);
 ctx.translate(512,512);ctx.scale(8,8);ctx.lineJoin='round';
 ctx.beginPath();
 for(const b of DUST2.solids){
  if((b.kind!=='wall'&&b.kind!=='crate')||b.vehicle||b.style==='door'||b.y-b.h/2>4||b.label?.includes('lintel'))continue;
  if(b.polygon){
   b.polygon.forEach(([x,z],i)=>i?ctx.lineTo(x,z):ctx.moveTo(x,z));ctx.closePath();
  }else ctx.rect(b.x-b.w/2,b.z-b.d/2,b.w,b.d);
 }
 ctx.strokeStyle='#271d17';
 for(const [width,alpha] of [[3,.04],[2,.07],[1.2,.10],[.68,.14],[.36,.21],[.15,.25]]){
  ctx.globalAlpha=alpha;ctx.lineWidth=width;ctx.stroke();
 }
 const contacts=new THREE.CanvasTexture(canvas);contacts.flipY=false;art.textures.push(contacts);
 function finish(source:THREE.MeshStandardMaterial,sand=false){
  const material=source.clone();art.materials.push(material);
  if(sand)naturalSand(material);
  const compile=material.onBeforeCompile;
  material.onBeforeCompile=(shader,renderer)=>{
   compile.call(material,shader,renderer);
   shader.uniforms.contacts={value:contacts};
   shader.vertexShader='varying vec2 vStreet;\n'+shader.vertexShader
    .replace('#include <begin_vertex>','#include <begin_vertex>\nvStreet = (modelMatrix * vec4(position,1.)).xz / 128. + .5;');
   shader.fragmentShader='varying vec2 vStreet; uniform sampler2D contacts;\n'+shader.fragmentShader
    .replace('#include <color_fragment>',`#include <color_fragment>
     float shade = texture2D(contacts,vStreet).r;
     ${sand?'':'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.32,.21,.12), (1.-shade)*.68);'}
     diffuseColor.rgb *= shade;`);
  };
  material.customProgramCacheKey=()=>sand?'dust-sand-v1':'dust-street-v1';
  return material;
 }
 return {sand:finish(art.sand,true),road:finish(art.asphalt),paving:finish(art.paving)};
}

// A single low-cost horizon replaces the square sand slab visible from the
// lobby and the lookout. Its inner disk stays below the entire playable map.
export function desertHorizon(art:WorldArt){
 const positions:number[]=[0,-.305,0],colors:number[]=[1,1,1],uv:number[]=[0,0],indices:number[]=[];
 const steps=320;
 const rings=[82,92,100,108,116,123,130,136,143,152,161,168,174,182,189,197,205,211,219,228,242,255,310,430];
 const peak=(v:number)=>Math.exp(-v*v);
 for(let row=0;row<rings.length;row++){
  const r=rings[row];
  for(let i=0;i<steps;i++){
   const angle=i/steps*Math.PI*2,x=r*Math.cos(angle),z=r*Math.sin(angle);
   const wave=Math.sin(angle*7+r*.025)+.55*Math.cos(angle*11-r*.07);
   const rough=Math.sin(x*.18+Math.cos(z*.25))*Math.cos(z*.22)+.6*Math.sin(47*angle);
   const dune=peak((r-112-11*wave)/20)*(4+wave*1.3);
   const ridge=peak((r-168+9*wave)/25)*(16+wave*6+1.6*rough+1.8*Math.sin(23*angle));
   const height=row===0?0:dune+ridge+peak((r-213-7*wave)/22)*(25+6*wave+2.1*rough);
   positions.push(x,height-.305,z);uv.push(x/14+wave*.26,z/15+wave*.17);
   const rock=Math.min(1,height/16);
   colors.push(.91-rock*.58,.78-rock*.52,.63-rock*.39);
   const a=1+row*steps+i,b=1+row*steps+(i+1)%steps;
   if(row===0)indices.push(0,b,a);
   else indices.push(a-steps,b-steps,a,b-steps,b,a);
  }
 }
 const geo=new THREE.BufferGeometry();geo.setIndex(indices);
 geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
 geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
 geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geo.computeVertexNormals();
 const sand=new THREE.MeshLambertMaterial({map:art.plaster.map,vertexColors:true});
 sand.userData.noRaycast=true;art.materials.push(sand);
 return new THREE.Mesh(geo,sand);
}
