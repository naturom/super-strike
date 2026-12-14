import * as THREE from 'three';
import type {WorldArt} from './world';
import {batchArmor} from './armor-batch';

export function ironHelmet(root:THREE.Group,art:WorldArt,red:THREE.Material,gold:THREE.Material,dark:THREE.Material){
 const pivot=new THREE.Group(),group=new THREE.Group();
 pivot.name='helmetPivot';pivot.position.y=1.49;root.add(pivot);
 group.name='ironManHelmet';group.position.y=-1.49;pivot.add(group);
 pivot.scale.set(.96,.96,.93);
 const profile=[[1.49,.06],[1.52,.083],[1.56,.098],[1.622,.118],[1.69,.125],[1.733,.12],[1.766,.104],[1.795,.079],[1.812,.048],[1.819,0]];
 const helmet=new THREE.Mesh(new THREE.LatheGeometry(profile.map(([y,r])=>new THREE.Vector2(r,y)),40),red);helmet.scale.z=1.17;group.add(helmet);
 const black=art.material('#10171b',{metalness:.5,roughness:.43}),glow=art.material('#b1eaff',{emissive:'#75cfff',emissiveIntensity:1.2,toneMapped:false});
 // The faceplate, recesses and trim share a common curved surface. Subdivide
 // across the centre so the ends of an inset never bridge through the shell.
 const rows=[[1.521,.035,-.125],[1.547,.053,-.147],[1.575,.066,-.156],[1.624,.079,-.169],[1.654,.096,-.167],[1.69,.101,-.159],[1.716,.098,-.162],[1.76,.083,-.138],[1.787,.06,-.109]];
 const sample=(y:number,col:number)=>{
  const j=Math.max(1,rows.findIndex(row=>row[0]>=y)),a=rows[j-1],b=rows[j];
  return THREE.MathUtils.lerp(a[col],b[col],(y-a[0])/(b[0]-a[0]));
 };
 const depth=(x:number,y:number)=>{
  const t=Math.abs(x)/sample(y,1);
  return sample(y,2)+(.016*t+.015*t*t+.023*Math.max(0,t-.63))*(.68+.32*THREE.MathUtils.smoothstep(y,1.54,1.62));
 };
 function strip(name:string,material:THREE.Material,lines:number[][],offset:number,segments=12){
  const xyz:number[]=[],uv:number[]=[],indices:number[]=[];
  for(const [j,[y,left,right,slope=0]] of lines.entries())for(let i=0;i<=segments;i++){
   const u=i/segments,x=THREE.MathUtils.lerp(left,right,u),h=y+u*slope;
   xyz.push(x,h,depth(x,h)-offset);uv.push(x*4,h*4);
   if(j&&i){const b=xyz.length/3-1,a=b-segments-1;
    indices.push(a-1,b-1,a,a,b-1,b);
   }
  }
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));geo.setIndex(indices);geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geo.computeVertexNormals();
  const mesh=new THREE.Mesh(geo,material);mesh.name=name;group.add(mesh);
 }
 strip('face-gasket',dark,rows.map(([y,r])=>[y,-r-.003,r+.003]),.001);
 strip('sculpted-faceplate',gold,rows.map(([y,r])=>[y,-r,r]),.003);
 strip('crown-inset',red,[[1.723,-.028,.028],[1.762,-.04,.04],[1.787,-.046,.046]],.0055);
 for(const side of [-1,1]){
  const half=(name:string,m:THREE.Material,pts:number[][],offset:number)=>{
   strip(name,m,side>0?pts:pts.map(([y,a,b,s=0])=>[y+s,-b,-a,-s]),offset,6);
  };
  half('recessed-eye-socket',black,[[1.667,.029,.079,.008],[1.683,.013,.092,.012],[1.691,.012,.093,.012]],.007);
  half('repulsor-eye',glow,[[1.673,.028,.078,.008],[1.682,.019,.085,.011]],.009);
  half('brow',gold,[[1.69,.01,.094,.012],[1.701,.021,.094,.011],[1.71,.044,.079,.007]],.009);
  half('angular-cheek',red,[[1.522,.03,.041,.006],[1.547,.039,.063,.005],[1.567,.05,.074,.01],[1.614,.065,.087,.006],[1.64,.078,.096,.014],[1.676,.095,.104,.009]],.007);
  half('jaw-channel',black,[[1.532,.028,.032],[1.547,.035,.039],[1.563,.043,.047],[1.579,.057,.061]],.009);
  half('temple-seam',dark,[[1.622,.059,.068,.007],[1.627,.062,.072,.007],[1.658,.093,.096,.004]],.006);
  for(const [r,d,x,m] of [[.041,.018,.118,red],[.031,.015,.122,dark],[.026,.014,.124,gold],[.021,.015,.125,red]] as [number,number,number,THREE.Material][]){
   const temple=new THREE.Mesh(new THREE.CylinderGeometry(r,r,d,24),m);temple.rotation.z=Math.PI/2;temple.position.set(side*x,1.654,.007);group.add(temple);
  }
 }
 strip('mouth-vent',black,[[1.559,-.045,.045],[1.565,-.042,.042]],.006);
 strip('chin-lock',red,[[1.522,-.036,.036],[1.537,-.03,.03],[1.548,-.027,.027]],.007);
 batchArmor(group,['sculpted-faceplate','repulsor-eye']);
}
export function spiderLenses(root:THREE.Group,black:THREE.Material,white:THREE.Material){
 for(const side of [-1,1])for(const [scale,material,z]of [[1.12,black,-.166],[1,white,-.170]] as [number,THREE.Material,number][]){
  const shape=new THREE.Shape();shape.moveTo(.015,1.688);shape.quadraticCurveTo(.050,1.704,.100,1.718);shape.quadraticCurveTo(.091,1.664,.055,1.655);shape.quadraticCurveTo(.029,1.655,.015,1.688);
  const g=new THREE.ShapeGeometry(shape,16),p=g.attributes.position;for(let i=0;i<p.count;i++){const x=(p.getX(i)-.056)*scale+.056,y=(p.getY(i)-1.685)*scale+1.685;p.setXYZ(i,side*x,y,z+Math.pow(x/.115,2)*.045);}if(side<0){const idx=g.index!;for(let i=0;i<idx.count;i+=3){const a=idx.getX(i);idx.setX(i,idx.getX(i+2));idx.setX(i+2,a);}}g.computeVertexNormals();const mesh=new THREE.Mesh(g,material);mesh.material.side=THREE.DoubleSide;root.add(mesh);
 }
}
