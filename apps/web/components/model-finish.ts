import * as THREE from 'three';
import type {WorldArt} from './world';

const brushed=new WeakMap<WorldArt,THREE.DataTexture>();

/** Repeatable grain with wrapped strokes. Mipmaps keep distant detail stable. */
export function grain(art:WorldArt,fur=false){
 if(!fur&&brushed.has(art))return brushed.get(art)!;
 const size=128,data=new Uint8ClampedArray(size*size*4);
 let seed=739;
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 for(let i=0;i<data.length;i+=4){
  data[i]=data[i+1]=data[i+2]=(fur?210:195)+38*random();
  data[i+3]=255;
 }
 for(let i=0;i<(fur?3800:700);i++){
  const x=random()*size,y=random()*size,len=2+random()*(fur?8:16);
  const slope=fur ? .38+.6*random() : .07*(random()-.5);
  const contrast=(random()-.52)*(fur?93:74);
  for(let j=0;j<len;j++){
   const k=4*((Math.floor(y+j*slope)%size)*size+Math.floor(x+j)%size);
   data[k]=data[k+1]=data[k+2]=data[k]+contrast*(1-j/len);
  }
 }
 const texture=new THREE.DataTexture(new Uint8Array(data.buffer),size,size);
 texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
 texture.magFilter=THREE.LinearFilter;texture.minFilter=THREE.LinearMipmapLinearFilter;
 texture.generateMipmaps=true;texture.needsUpdate=true;
 art.textures.push(texture);if(!fur)brushed.set(art,texture);
 return texture;
}

/** Bake subtle cavity shade and exposed bevel highlights before rigid parts merge. */
export function shadePanel(g:THREE.BufferGeometry,tint:THREE.Color,metal:boolean){
 const {normal:n,position:p}=g.attributes,colors=new Float32Array(3*p.count);
 g.computeBoundingBox();
 const {min,max}=g.boundingBox!,height=Math.max(.0001,max.y-min.y);
 const bevelled=g.type==='RoundedBoxGeometry'||g.type==='ExtrudeGeometry';
 for(let i=0;i<p.count;i++){
  const y=(p.getY(i)-min.y)/height;
  const edge=bevelled?1-Math.max(Math.abs(n.getX(i)),Math.abs(n.getY(i)),Math.abs(n.getZ(i))):0;
  const tone=.78+.26*y+.12*n.getY(i)+edge*(metal?1.85:.76);
  const glint=edge*(metal?.09:.018);
  colors[i*3]=tint.r*tone+glint;colors[i*3+1]=tint.g*tone+glint;colors[i*3+2]=tint.b*tone+glint;
 }
 g.setAttribute('color',new THREE.BufferAttribute(colors,3));
}

/** A recessed border, scored corners and sparse inspection marks on broad panels. */
export function panelPaint(art:WorldArt){
 const size=128,data=new Uint8Array(size*size*4);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const dx=Math.min(x,size-1-x),dy=Math.min(y,size-1-y);
  const d=Math.min(dx,dy,(dx+dy-6)*.707);
  let value=238+Math.round(9*Math.cos(x*73+y*57)+5*Math.sin(x*.07+y*.12));
  // Pale centre, dust in the corners, and a hairline with small paint chips.
  value-=Math.round(Math.max(0,1-d/17)*22);
  if((x*13+y*57)%113===0)value-=d<11?61:22;
  if(d<3)value=165;
  else if(d<4.5)value=62;
  else if(d<5.5)value=255;
  if((dx-9)**2+(dy-9)**2<3)value=123;
  if(x>=15&&x<38&&y>=10&&y<=12)value=160;
  if(x>=99&&x<112&&y>=111&&y<118&&(x+y)%5<3)value=124;
  const offset=(y*size+x)*4;
  data[offset]=data[offset+1]=data[offset+2]=value;data[offset+3]=255;
 }
 const map=new THREE.DataTexture(data,size,size);
 map.generateMipmaps=true;map.magFilter=THREE.LinearFilter;
 map.minFilter=THREE.LinearMipmapLinearFilter;map.needsUpdate=true;
 art.textures.push(map);return map;
}

/** Project flat faces in local space. Small parts and side bevels sample plain paint. */
export function panelUV(g:THREE.BufferGeometry,threshold:number){
 const {normal:n,position:p,uv}=g.attributes;
 g.computeBoundingBox();
 const {min,max}=g.boundingBox!,span=max.clone().sub(min);
 for(let i=0;i<p.count;i++){
  const axis=Math.abs(n.getX(i))>.91?0:Math.abs(n.getY(i))>.91?1:Math.abs(n.getZ(i))>.91?2:-1;
  const u=(axis+1)%3,v=(axis+2)%3;
  if(axis<0||Math.min(span.getComponent(u),span.getComponent(v))<threshold){uv.setXY(i,.5,.5);continue;}
  uv.setXY(i,(p.getComponent(i,u)-min.getComponent(u))/span.getComponent(u),(p.getComponent(i,v)-min.getComponent(v))/span.getComponent(v));
 }
}
