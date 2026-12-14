import * as THREE from 'three';
import {DEPOT} from '@sirocco/shared';
import type {WorldArt} from './world';
import {terrainDetail} from './terrain-detail';

// Paint, wheel tracks and contact shadows live in the actual floor shader.
// No depth-offset plates, separate meshes or extra passes at the loading bays.
export function depotFloor(art:WorldArt,material:THREE.MeshStandardMaterial){
 const c=document.createElement('canvas');c.width=c.height=1024;
 const ctx=c.getContext('2d')!;
 ctx.fillStyle='#888888';ctx.fillRect(0,0,1024,1024);
 ctx.translate(512,512);ctx.scale(24,-24);
 for(const side of [-1,1]){
  const yellow='#ffbd43';
  ctx.fillStyle=yellow;
  for(const z of [-7,7]){
   for(const offset of [-1.87,1.87])ctx.fillRect(side*5.75,z+offset-.05,side*3.3,.10);
   ctx.save();ctx.translate(side*6,z);ctx.transform(1,.7,0,1,0,0);
   for(let j=-4;j<=4;j++)ctx.fillRect(-.39,j*.38-.09,.78,.18);
   ctx.restore();
  }
  for(const z of [-12,12]){
   for(let i=-4;i<=4;i++){
    ctx.save();ctx.translate(side*14+i*.41,z);ctx.rotate(.55);
    ctx.fillRect(-.103,-.39,.206,.78);ctx.restore();
   }
  }
  ctx.fillRect(-19.9,side*16.88,39.8,.1);
  for(const s of [-1,1]){
   ctx.strokeStyle='rgba(18,16,14,.16)';
   for(let j=-1;j<=1;j++){
    ctx.lineWidth=.055;ctx.beginPath();ctx.moveTo(side*14+s*.65+j*.064,side*16);
    ctx.bezierCurveTo(side*14+s*.65+j*.064,side*6,side*15,side*7+s*.65+j*.064,side*3.1,side*7+s*.65+j*.064);ctx.stroke();
   }
  }
 }
 for(const b of DEPOT.solids){
  if(b.y-b.h/2>.01||b.kind==='floor')continue;
  for(let i=1;i<9;i++){
   ctx.fillStyle='rgba(10,9,8,.095)';const m=i*.064;
   ctx.fillRect(b.x-b.w/2-m,b.z-b.d/2-m,b.w+2*m,b.d+2*m);
  }
 }
 const marks=new THREE.CanvasTexture(c);marks.anisotropy=4;art.textures.push(marks);
 const relief=terrainDetail(art);
 material.name='Loading bay floor';
 material.onBeforeCompile=shader=>{
  shader.uniforms.yardMap={value:marks};shader.uniforms.relief={value:relief};
  shader.vertexShader='varying vec3 yardPosition;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nyardPosition=position;');
  shader.fragmentShader='uniform sampler2D yardMap;uniform sampler2D relief;varying vec3 yardPosition;\n'+shader.fragmentShader
   .replace('#include <color_fragment>',`#include <color_fragment>
    vec2 p=yardPosition.xz;
    vec4 wear=texture2D(relief,p*.24);
    vec3 paint=texture2D(yardMap,p*(24./1024.)+.5).rgb;
    vec3 slab=diffuseColor.rgb;
    float inside=smoothstep(5.65,6.3,abs(p.x))*(1.-smoothstep(11.75,12.25,abs(p.y)));
    vec2 gap=abs(fract(p/3.+.5)-.5);
    float joint=1.-smoothstep(.002,.004+fwidth(p.x)*.3+fwidth(p.y)*.3,min(gap.x,gap.y));
    vec3 concrete=vec3(.158,.147,.136)*(.77+.23*wear.a+.87*slab.r);
    diffuseColor.rgb=mix(slab,concrete*(1.-.29*joint),inside)*min(1.,paint.r*1.875);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.76,.47,.086),smoothstep(.10,.38,paint.r-paint.b)*smoothstep(.18,.46,wear.b));
    diffuseColor.rgb*=.81+wear.b*.40;
   `);
 };
 return material;
}

export function factoryPaint(art:WorldArt,material:THREE.MeshStandardMaterial){
 const relief=terrainDetail(art);
 material.name='Galvanised cladding';
 material.onBeforeCompile=shader=>{
  shader.uniforms.relief={value:relief};
  shader.vertexShader='varying vec3 metalPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nmetalPoint=position;');
  shader.fragmentShader='varying vec3 metalPoint;uniform sampler2D relief;\n'+shader.fragmentShader
   .replace('#include <color_fragment>',`#include <color_fragment>
    vec2 p=vec2(metalPoint.x+metalPoint.z,metalPoint.y);
    float streak=texture2D(relief,p*vec2(.62,.038)).b;
    float patchiness=texture2D(relief,p*.25).a;
    float age=streak*.54+patchiness*.46;
    float grime=1.-smoothstep(.04,.74,metalPoint.y-age*.45);
    diffuseColor.rgb*=.66+age*.70-grime*.39;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.17,.054,.025),.76*smoothstep(.73,.97,age*.75+texture2D(relief,p*1.2).b*.25+grime*.09));
   `);
 };
 return material;
}
