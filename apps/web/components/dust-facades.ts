import {DUST_BALCONY} from '@sirocco/shared';
import * as THREE from 'three';
import type {WorldArt} from './world';

// A small strip of glazed ceramic inlay shared by cornices, doors and the tower.
export function dustPalette(art:WorldArt,iron:THREE.Material,teal:THREE.Material,glass:THREE.Material){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=128;
 const c=canvas.getContext('2d')!;
 c.fillStyle='#173f49';c.fillRect(0,0,128,128);
 c.fillStyle='#dfb670';c.fillRect(0,4,128,5);c.fillRect(0,119,128,5);
 c.translate(64,64);c.strokeStyle='#f6e6bd';c.lineWidth=5;
 for(let i=0;i<8;i++){
  c.rotate(Math.PI/4);c.fillStyle=i%2?'#187177':'#44928e';
  c.beginPath();c.moveTo(0,-52);c.lineTo(20,-20);c.lineTo(0,0);c.lineTo(-20,-20);c.closePath();c.fill();c.stroke();
 }
 c.fillStyle='#ce8432';c.fillRect(-11,-11,22,22);
 const map=new THREE.CanvasTexture(canvas);map.wrapS=THREE.RepeatWrapping;map.colorSpace=THREE.SRGBColorSpace;art.textures.push(map);
 const tile=art.material('#fff',{map,roughness:.55});
 const painted=art.material('#ffffff',{vertexColors:true});
 const pots=art.material('#ac5636');
 const shade=new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false});
 shade.userData.noRaycast=true;art.materials.push(shade);
 return {iron,teal,glass,tile,painted,pots,shade,trim:art.trim,wood:art.timber};
}
type Palette=ReturnType<typeof dustPalette>;

export function tileBand(parent:THREE.Group,mat:THREE.Material,w:number,h:number,x:number,y:number,z:number){
 const geo=new THREE.PlaneGeometry(w,h),uv=geo.attributes.uv;
 for(let i=0;i<uv.count;i++)uv.setX(i,uv.getX(i)*Math.round(w/h));
 const mesh=new THREE.Mesh(geo,mat);mesh.position.set(x,y,z);mesh.receiveShadow=true;parent.add(mesh);
}

function planter(art:WorldArt,parent:THREE.Group,m:Palette,x:number,y:number,z:number,seed:number){
 art.box(parent,.85,.18,.22,m.pots,x,y+.09,z);
 art.box(parent,.9,.05,.25,m.pots,x,y+.18,z);
 // Individually shaded clusters of foliage, with a few trails over the lip.
 const positions:number[]=[],colors:number[]=[];
 const palette=['#344e31','#526d36','#849242','#b73552','#e75a71'].map(c=>new THREE.Color(c));
 const random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
 for(let i=0;i<55;i++){
  const t=i/55,flower=random()<.24;
  const cx=x+(random()-.5)*.92,cy=y+.2+random()*.18-(t>.72?(t-.72)*1.5:0);
  const cz=z+(t>.72?.17:random()*.21-.06);
  const r=(flower?.047:.084)*(.65+random()*.6),color=palette[(flower?3:0)+Math.floor(random()*(flower?2:3))];
  for(let k=0;k<4;k++){
   const a=k*Math.PI/2+i*2.4,b=a+Math.PI/2;
   positions.push(cx+r*Math.cos(a),cy+r*Math.sin(a),cz,cx+r*Math.cos(b),cy+r*Math.sin(b),cz,cx,cy,cz+r);
   for(let j=0;j<3;j++)colors.push(color.r,color.g,color.b);
  }
 }
 const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
 geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geo.setAttribute('uv',new THREE.Float32BufferAttribute(new Float32Array(positions.length/3*2),2));geo.computeVertexNormals();
 const foliage=new THREE.Mesh(geo,m.painted);foliage.receiveShadow=true;parent.add(foliage);
}

// Feather contact shade into the plaster under each sill. All recesses batch
// together, with no lights, depth writes or additional texture samples.
function recess(g:THREE.Group,m:Palette,x:number,y:number,w:number,h:number){
 const geo=new THREE.PlaneGeometry(w+.56,h+.72,3,3),p=geo.attributes.position;
 const rgba=new Float32Array(p.count*4);
 for(let j=0;j<4;j++)for(let i=0;i<4;i++){
  const idx=j*4+i;
  p.setXY(idx,[-w/2-.28,-w/2,w/2,w/2+.28][i],[h/2+.19,h/2,-h/2,-h/2-.53][j]);
  rgba[idx*4+3]=i===0||i===3||j===0||j===3?0:j===1?.18:.34;
 }
 geo.setAttribute('color',new THREE.BufferAttribute(rgba,4));
 const mesh=new THREE.Mesh(geo,m.shade);mesh.position.set(x,y,-.029);g.add(mesh);
}

// Shallow framed recesses. The solid backing stays in place for impacts and sprays.
export function windowBay(art:WorldArt,g:THREE.Group,m:Palette,x:number,y:number,clay:boolean,seed:number,balcony:boolean){
 const box=(w:number,h:number,d:number,mat:THREE.Material,u:number,v:number,z:number)=>art.box(g,w,h,d,mat,x+u,y+v,z);
 const shutter=clay?m.wood:m.teal;
 recess(g,m,x,y,1.22,1.68);
 box(1.18,1.62,.13,m.trim,0,0,.016);
 box(1.01,1.48,.045,m.glass,0,0,.09);
 box(.045,1.45,.06,shutter,0,0,.13);
 box(1,.045,.043,shutter,0,.17,.13);
 if(clay){
  for(let i=-3;i<=3;i++)box(.022,1.42,.04,m.iron,i*.13,0,.147);
  for(const v of [-.44,.45])box(1,.03,.045,m.iron,0,v,.161);
  // Radial stone voussoirs set over a recessed, grilled fanlight.
  const inset=new THREE.Mesh(new THREE.CircleGeometry(.51,16,0,Math.PI),m.glass);
  inset.position.set(x,y+.76,.093);inset.receiveShadow=true;g.add(inset);
  for(let i=0;i<11;i++){
   const a=(i+.5)*Math.PI/11;
   // Each stone covers its own arc, leaving a narrow mortar joint.
   const stone=new THREE.Mesh(new THREE.RingGeometry(.49,.66,3,1,i*Math.PI/11+.007,Math.PI/11-.014),m.trim);
   stone.position.set(x,y+.76,.122);stone.receiveShadow=true;g.add(stone);
   if(i%2)box(.025,.447,.025,m.iron,.283*Math.cos(a),.76+.283*Math.sin(a),.119).rotation.z=a-Math.PI/2;
  }
 }else{
  const open=balcony||seed%3!==0;
  for(const s of [-1,1]){
   const u=s*(open?.83:.252);
   box(.5,1.505,.065,shutter,u,0,.139);
   for(let j=0;j<10;j++)box(.414,.092,.055,shutter,u,-.56+j*.124,.18).rotation.x=.38;
   for(const v of [-.55,.55])box(.119,.032,.024,m.iron,u-s*.19,v,.211);
  }
  box(1.46,.12,.28,m.trim,0,.84,.061);
  tileBand(g,m.tile,1.29,.16,x,y+1,.03);
 }
 if(!balcony){
  box(1.42,.13,.36,m.trim,0,-.84,.116);
  if(seed%4===0)planter(art,g,m,x,y-.775,.15,seed);
  return;
 }
 // The stone slab is rendered by the map shell from its collision volume.
 const {depth,width,back}=DUST_BALCONY,front=back+depth-.041;
 for(const v of [-.64,.08])box(width,.047,.05,m.iron,0,v,front);
 for(let i=-7;i<=7;i++)box(.025,.87,.026,m.iron,i*.18,-.35,front+.003);
 for(const s of [-1,1]){
  box(.05,.05,front+.03,m.iron,s*1.29,.08,(front-.07)/2);
  for(let i=0;i<5;i++)box(.026,.85,.026,m.iron,s*1.29,-.35,.16+i*.23);
  box(.11,.11,1.46,m.wood,s*.96,-1.32,.53).rotation.x=-.68;
 }
 planter(art,g,m,x+(seed%2?.56:-.56),y+.105,front-.005,seed);
}

export function streetDoor(art:WorldArt,g:THREE.Group,m:Palette,x:number,base:number,clay:boolean){
 const wood=clay?m.wood:m.teal;
 recess(g,m,x,base+1.36,1.54,2.66);
 const box=(w:number,h:number,d:number,mat:THREE.Material,u:number,v:number,z:number)=>art.box(g,w,h,d,mat,x+u,base+v,z);
 box(1.56,2.68,.125,m.trim,0,1.34,.006);
 box(1.29,2.47,.04,m.glass,0,1.265,.084);
 for(const s of [-1,1]){
  box(.608,2.29,.052,wood,s*.316,1.155,.113);
  for(const v of [.23,1.1,2.1]){
   box(.6,.088,.044,wood,s*.316,v,.151);
   for(const u of [.123,.50])box(.04,.04,.034,m.iron,s*u,v,.186);
  }
  for(const u of [.07,.56])box(.055,2.26,.039,wood,s*u,1.15,.148);
  const handle=new THREE.Mesh(new THREE.TorusGeometry(.061,.012,5,12),m.iron);
  handle.position.set(x+s*.147,base+1.02,.19);g.add(handle);
 }
 for(let i=-4;i<=4;i++)box(.022,.19,.03,m.iron,i*.134,2.395,.113);
 tileBand(g,m.tile,1.53,.16,x,base+2.59,.08);
 box(1.79,.115,.32,m.trim,0,2.73,.08);
}
