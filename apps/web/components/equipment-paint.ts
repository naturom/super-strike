import * as THREE from 'three';
import type {WorldArt} from './world';
import {grain} from './model-finish';

type Design='shell'|'blade'|'display'|'keys'|'webbing';
const cache=new WeakMap<WorldArt,Map<Design,THREE.MeshStandardMaterial>>();

/** Original livery, drawn once and shared by all instances and camera views. */
export function paint(art:WorldArt,design:Design){
 const designs=cache.get(art)??new Map<Design,THREE.MeshStandardMaterial>();
 cache.set(art,designs);
 const existing=designs.get(design);if(existing)return existing;
 const canvas=document.createElement('canvas');
 canvas.width=design==='shell'?512:256;
 canvas.height=design==='display'?96:design==='blade'?512:256;
 const c=canvas.getContext('2d')!,w=canvas.width,h=canvas.height;
 const rect=(color:string,x:number,y:number,a:number,b:number)=>{c.fillStyle=color;c.fillRect(x,y,a,b);};
 const text=(s:string,color:string,size:number,x:number,y:number)=>{
  c.fillStyle=color;c.textAlign='center';c.textBaseline='middle';c.font='bold '+size+'px monospace';c.fillText(s,x,y);
 };
 const silver='#d0d4c8',gold='#edac43',ink='#182325';
 if(design==='shell'){
  rect('#55604b',0,0,w,h);
  for(let x=0;x<w;x+=32){
   rect('#384536',x,0,2,256);rect('#79806a',x+2,0,1,256);
   rect(gold,x,68,24,6);rect(ink,x,179,30,4);
  }
  rect('#394638',0,90,w,36);
  rect(gold,0,130,w,4);rect(ink,0,136,w,3);
  for(const x of [64,192,320,448]){
   text('SS  /  07',silver,17,x,108);
   for(let i=-4;i<5;i++)rect(silver,x+i*7,147,2,i%4?5:10);
  }
 }else if(design==='blade'){
  for(let x=0;x<w;x++){
   const l=x<42?208-x*.84:x<77?96+x*.52:x>212?201+(x-212)*1.15:72+x*.37;
   rect('rgb('+[l*.88,l*.96,l].map(Math.round).join(',')+')',x,0,1,h);
  }
  for(let y=0;y<h;y++)rect('rgba(235,249,255,'+(.035+.031*Math.sin(y*71))+')',0,y,w,1);
  for(let i=0;i<3;i++){
   c.beginPath();c.moveTo(99,413+i*12);c.lineTo(136,426+i*12);c.lineTo(173,413+i*12);
   c.lineWidth=6;c.strokeStyle=gold;c.stroke();
  }
 }else if(design==='webbing'){
  rect('#253335',0,0,w,h);
  for(let y=0;y<h;y+=4)for(let x=0;x<w;x+=8)rect('#445255',x+y%8,y,4,2);
  for(const y of [18,234])for(let x=0;x<w;x+=16)rect('#c6ae75',x,y,10,3);
  for(let i=0;i<6;i++)for(let y=0;y<100;y++)rect(gold,42+i*27+y*.44,78+y,12,1);
 }else if(design==='display'){
  rect('#0d2327',0,0,w,h);
  for(let y=0;y<h;y+=5)rect('#153237',0,y,w,1);
  text('SUPER STRIKE',silver,13,85,16);
  text('C4','#83e4cd',44,50,58);
  for(let i=0;i<10;i++)rect(i<7?'#78decf':'#33575a',99+i*14,44,9,28);
  rect(gold,189,12,46,6);
 }else{
  rect(ink,0,0,w,h);
  for(let row=0;row<4;row++)for(let col=0;col<3;col++){
   const x=col*85+5,y=row*64+4,last=row===3&&col===2;
   rect('#10191c',x,y+2,74,56);rect(last?gold:'#475557',x,y,74,53);
   rect(last?'#ffda97':'#7c8986',x,y,74,3);
   text('123456789*0#'[row*3+col],last?ink:'#f5f5e3',34,x+37,y+27);
  }
 }
 const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;
 map.anisotropy=4;art.textures.push(map);
 const lit=design==='display',steel=design==='blade';
 const material=art.material('#ffffff',{map,metalness:steel?.68:lit?.12:.23,
  roughness:steel?.34:lit?.28:.84,roughnessMap:grain(art),
  ...(lit?{emissive:'#acfff4',emissiveMap:map,emissiveIntensity:.64}:{}),
 });
 designs.set(design,material);return material;
}
