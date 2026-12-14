import * as THREE from 'three';
import {ISLAND_PLANTS,ISLAND_ROCKS,ISLAND_TREES} from '@sirocco/shared';
import {terrainDetail} from './terrain-detail';
import type {WorldArt} from './world';

function canvasMap(art:WorldArt,size:number){
 const c=document.createElement('canvas');c.width=c.height=size;
 const texture=new THREE.CanvasTexture(c);texture.colorSpace=THREE.SRGBColorSpace;
 texture.anisotropy=4;art.textures.push(texture);
 return {ctx:c.getContext('2d')!,texture};
}

export function forestSoil(art:WorldArt){
 const {ctx,texture}=canvasMap(art,1024);
 // One static contact map covers the whole island, including the beach seam.
 ctx.fillStyle='#ffffff';ctx.fillRect(0,0,1024,1024);
 ctx.translate(512,512);ctx.scale(8,-8);
 function shade(x:number,z:number,w:number,d:number,opacity:number){
  ctx.fillStyle=`rgba(36,29,14,${opacity})`;
  for(const r of [1,.74,.51,.33]){
   ctx.beginPath();ctx.ellipse(x,z,w*r,d*r,0,0,Math.PI*2);ctx.fill();
  }
 }
 for(const tree of ISLAND_TREES)shade(tree.x,tree.z,tree.radius*5,tree.radius*5,.17);
 for(const b of ISLAND_ROCKS)shade(b.x,b.z,b.w*.82,b.d*.82,.20);
 for(const bush of ISLAND_PLANTS)shade(bush.x,bush.z,bush.size*.85,bush.size*.85,.095);
 const field=terrainDetail(art);
 const earth=art.material('#ffffff',{vertexColors:true,map:art.sand.map,normalMap:art.sand.normalMap,normalScale:new THREE.Vector2(.28,.28),roughness:.96,side:THREE.DoubleSide});
 earth.name='Forest litter and tidal sand';
 earth.onBeforeCompile=shader=>{
  shader.uniforms.contactMap={value:texture};shader.uniforms.relief={value:field};
  shader.vertexShader='varying vec3 groundPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ngroundPoint=position;');
  shader.fragmentShader='varying vec3 groundPoint;uniform sampler2D contactMap;uniform sampler2D relief;\n'+shader.fragmentShader
   .replace('#include <map_fragment>',`
    vec2 p=groundPoint.xz;
    vec4 patchTint=texture2D(relief,p*.058);
    float dust=texture2D(relief,p*.48).b;
    #ifdef USE_MAP
     vec3 sand=texture2D(map,p*.44+patchTint.a*.032).rgb;
     diffuseColor.rgb*=mix(vec3(.95),sand*2.08,.74);
    #endif
    diffuseColor.rgb*=texture2D(contactMap,p/128.+.5).rgb;
    diffuseColor.rgb*=(.62+patchTint.b*.48+dust*.29);
    diffuseColor.rgb*=mix(vec3(.54,.64,.69),vec3(1.),smoothstep(-.24,.0,groundPoint.y));
   `);
 };
 return earth;
}

export function jungleBark(art:WorldArt){
 const field=terrainDetail(art);
 const bark=art.material('#795f48',{map:art.timber.map,roughness:.97});
 bark.name='Fissured bark';
 bark.onBeforeCompile=shader=>{
  shader.uniforms.relief={value:field};
  shader.vertexShader='varying vec2 barkUV;varying vec3 trunkPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ntrunkPoint=position;barkUV=uv;');
  shader.fragmentShader='uniform sampler2D relief;varying vec2 barkUV;varying vec3 trunkPoint;\n'+shader.fragmentShader
   .replace('#include <map_fragment>',`
    vec4 grain=texture2D(relief,barkUV*vec2(1.0,2.));
    vec4 bark=texture2D(relief,barkUV*vec2(4.,5.)+grain.b*.39);
    #ifdef USE_MAP
     diffuseColor.rgb*=.66+texture2D(map,barkUV.yx).rgb;
    #endif
    float crack=1.-smoothstep(.01,.064+fwidth(bark.b),abs(bark.b-.52));
    diffuseColor.rgb*=(.02+1.07*bark.b+.64*grain.b)*(1.-crack*.56);
    float moss=1.-smoothstep(.0,1.4,trunkPoint.y+grain.a-.5);
    diffuseColor.rgb*=mix(vec3(1.),vec3(.29,.63,.31),moss);
   `).replace('#include <normal_fragment_maps>',`
    normal=normalize(normal+mat3(viewMatrix)*vec3(bark.r-.5,0.,grain.g-.5)*.54);
   `);
 };
 return bark;
}

// Build leaf ribbons directly into two static buffers. This avoids allocating
// thousands of individual Three.js meshes and copying each during batching.
export function jungleLeaves(art:WorldArt,root:THREE.Group,time:{value:number},canopy:boolean){
 const {ctx,texture}=canvasMap(art,256);
 ctx.fillStyle='#d5dfb8';ctx.fillRect(0,0,256,256);
 ctx.fillStyle='#f4f3be';ctx.fillRect(126,0,4,256);
 for(let i=0;i<32;i++)for(const side of [-1,1]){
  const y=i*8+Math.sin(i*38+side)*2;
  ctx.beginPath();ctx.moveTo(128,y+28);ctx.lineTo(128+side*129,y-16);
  ctx.strokeStyle=i%2?'#b5c490':'#edf1cb';ctx.lineWidth=2.6;ctx.stroke();
  if(i%3===0&&i>2){
   ctx.globalCompositeOperation='destination-out';ctx.beginPath();
   ctx.moveTo(128+side*(30+42*(1+Math.cos(i*41+side))),y+14);ctx.lineTo(128+side*130,y-22);ctx.lineTo(128+side*130,y-10);ctx.fill();
   ctx.globalCompositeOperation='source-over';
  }
 }
 const mat=art.material('#ffffff',{map:texture,alphaTest:.48,vertexColors:true,side:THREE.DoubleSide,roughness:.86});
 mat.name=canopy?'Jungle canopy':'Understory';mat.userData.noRaycast=true;
 mat.onBeforeCompile=shader=>{
  shader.uniforms.jungleTime=time;
  shader.vertexShader='uniform float jungleTime;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
   float sway=smoothstep(.2,8.,position.y)*uv.y;
   transformed.x+=sin(jungleTime*1.05+position.z*.35+position.x*.13)*.11*sway;
   transformed.z+=cos(jungleTime*.8+position.x*.27)*.07*sway;
  `);
 };
 const p:number[]=[],uv:number[]=[],colors:number[]=[],indices:number[]=[];
 const v=new THREE.Vector3(),orientation=new THREE.Quaternion(),euler=new THREE.Euler();
 function blade(origin:THREE.Vector3,length:number,width:number,bend:number,color:THREE.Color,angle:number,tilt:number){
  const rows=length>3?6:3,start=p.length/3;
  orientation.setFromEuler(euler.set(tilt,angle,Math.sin(angle*31)*.23,'YXZ'));
  for(let i=0;i<=rows;i++){
   const t=i/rows,arc=Math.sin(Math.PI*t),w=arc**.78*width;
   for(let side=-1;side<=1;side++){
    v.set(side*w*.5,arc*length*.17-bend*t*t-Math.abs(side)*w*.13,length*t).applyQuaternion(orientation).add(origin);
    p.push(v.x,v.y,v.z);uv.push((side+1)/2,t);
    const light=(.54+t*.82)*(side===0?1.12:1);
    colors.push(color.r*light,color.g*light,color.b*light);
   }
   if(i===rows)continue;
   for(let side=0;side<2;side++){
    const a=start+i*3+side,b=a+3;
    if(i>0)indices.push(a,b,a+1);
    if(i<rows-1)indices.push(b,b+1,a+1);
   }
  }
 }
 function finish(){
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.setIndex(indices);g.computeVertexNormals();
  const mesh=new THREE.Mesh(g,mat);mesh.castShadow=canopy;mesh.receiveShadow=true;root.add(mesh);
 }
 return {blade,finish};
}
