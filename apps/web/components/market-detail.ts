import * as THREE from 'three';
import {MARKET_SHOPS} from '@sirocco/shared';
import type {WorldArt} from './world';
import {terrainDetail} from './terrain-detail';

// One shared spill map for shop windows, service doors and lanterns. Relative
// positions match the static geometry, including the four back-alley exits.
export function marketLighting(art:WorldArt){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=512;
 const c=canvas.getContext('2d')!;
 c.fillStyle='#000';c.fillRect(0,0,512,512);c.translate(256,256);c.scale(7,-7);
 c.globalCompositeOperation='lighter';
 function pool(x:number,z:number,r:number,color:string){
  c.fillStyle=color;
  for(let i=1;i<=22;i++){
   c.globalAlpha=(1-i/23)*.071;
   c.beginPath();c.arc(x,z,i*r/22,0,Math.PI*2);c.fill();
  }
 }
 for(const [i,shop] of MARKET_SHOPS.entries()){
  pool(shop.x,shop.side*10.8,8,i%2?'#53bfe9':'#ff6938');
  pool(shop.x+1.65,shop.side*11.75,3.9,'#ffbd70');
  pool(shop.x-2.5,shop.side*21.25,6,'#ffad60');
 }
 for(const side of [-1,1]){
  for(let i=-8;i<=8;i++)pool(i*3.78,side*8,4.5,'#b13b16');
  for(const x of [-27,-14,0,14,27])pool(x,side*25.6,6,'#4884d3');
  pool(side*2,0,7,'#ff9342');
 }
 const spill=new THREE.CanvasTexture(canvas);art.textures.push(spill);
 const relief=terrainDetail(art);
 return function illuminate(material:THREE.MeshStandardMaterial,street=false){
  material.onBeforeCompile=shader=>{
   shader.uniforms.spill={value:spill};shader.uniforms.relief={value:relief};
   shader.vertexShader='varying vec3 marketPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nmarketPoint=position;');
   shader.fragmentShader='uniform sampler2D spill; uniform sampler2D relief; varying vec3 marketPoint;\n'+shader.fragmentShader
    .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
     vec3 glow=texture2D(spill,marketPoint.xz*(7./512.)+.5).rgb;
     totalEmissiveRadiance+=glow*(diffuseColor.rgb*1.18+.025)*(1.-smoothstep(2.5,7.6,marketPoint.y));
     ${street?`
      vec4 wet=texture2D(relief,marketPoint.xz*.17);
      vec3 v=normalize(cameraPosition-marketPoint);
      vec2 reflected=marketPoint.xz-3.2*v.xz/max(.22,v.y)+wet.rg*.66-.33;
      vec3 reflection=texture2D(spill,reflected*(7./512.)+.5).rgb;
      totalEmissiveRadiance+=reflection*reflection*(.045+.34*smoothstep(.28,.68,wet.b))*(1.-v.y*.86);
     `:''}
    `);
  };
  material.customProgramCacheKey=()=>street?'market-rain':'market-spill';
  return material;
 };
}

// Eight recessed display interiors and upper-storey blinds in one atlas.
// Panes stay opaque, avoiding transparent sorting and extra interior draws.
export function marketWindows(art:WorldArt,root:THREE.Group){
 const canvas=document.createElement('canvas');canvas.width=2048;canvas.height=1024;
 const c=canvas.getContext('2d')!;
 const rect=(x:number,y:number,w:number,h:number,color:string)=>{c.fillStyle=color;c.fillRect(x,y,w,h);};
 for(const [i,shop] of MARKET_SHOPS.entries()){
  c.save();c.translate(i%4*512,Math.floor(i/4)*384);
  const hue=['#d07c45','#b98947','#b3542d','#497c84'][i%4];
  rect(0,0,512,384,'#211f24');rect(8,10,496,357,hue);
  for(let y=0;y<70;y++)rect(8,12+y*5,496,5,`rgba(23,12,16,${Math.abs(y-22)*.017})`);
  for(let shelf=0;shelf<3;shelf++){
   const y=200+shelf*62;
   rect(25,y,460,9,'#342221');
   for(let j=0;j<19;j++){
    const x=32+j*24,h=21+Math.sin(i*51+shelf+j*8)*11;
    const tone=['#f4ca7c','#91352a','#394038','#653426','#222c30'][(i+j+shelf)%5];
    rect(x,y-h,17,h,tone);rect(x+5,y-h-6,7,6,tone);rect(x+1,y-h+4,15,5,'#ffde9a69');
   }
  }
  for(const x of [88,259,424]){
   rect(x-2,0,4,58,'#372428');rect(x-36,56,72,14,'#392924');rect(x-30,70,60,8,'#ffefcb');
  }
  rect(160,94,192,36,'#3c2422');c.textAlign='center';c.fillStyle='#ffe9b4';c.font='bold 21px sans-serif';c.fillText(shop.name,256,120);
  for(const x of [0,120,253,390,502])rect(x,0,10,384,'#152128');
  for(const y of [0,143,343,373])rect(0,y,512,11,'#182126');
  c.restore();
 }
 for(let i=0;i<8;i++){
  const x=i*256;
  rect(x,768,256,256,'#162129');
  for(let j=0;j<4;j++)for(let k=0;k<2;k++){
   const a=x+11+j*60,b=781+k*119;
   rect(a,b,53,111,i%3===0?'#244557':i%3===1?'#da925a':'#92654b');
   for(let y=0;y<110;y+=8)rect(a,b+y,53,3,'#251c2355');
  }
 }
 const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=4;art.textures.push(texture);
 const mat=art.material('#536373',{map:texture,emissiveMap:texture,emissive:'#fff1dd',emissiveIntensity:1.05,roughness:.27});
 mat.name='Market interiors';
 return (x:number,y:number,z:number,rotation:number,index:number,display=false)=>{
  const g=new THREE.PlaneGeometry(display?3.25:1.24,display?2.12:1.46),uv=g.attributes.uv;
  const [u,v,w,h]=display?[index%4*512,Math.floor(index/4)*384,512,384]:[index%8*256,768,256,256];
  for(let j=0;j<uv.count;j++)uv.setXY(j,(u+3+uv.getX(j)*(w-6))/2048,1-(v+3+(1-uv.getY(j))*(h-6))/1024);
  const pane=new THREE.Mesh(g,mat);pane.position.set(x,y,z);pane.rotation.y=rotation;root.add(pane);
 };
}
