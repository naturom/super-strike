import * as THREE from 'three';

const {smoothstep,lerp}=THREE.MathUtils;
const turn=2*Math.PI;
const palmSides=36;

// The camera sees the support hand nearly edge-on. Match its wrist to
// the fuller first-person bracer and keep the world model's proportions.
export function suitHandProfile(female:boolean,firstPerson:boolean){
 const wrist:readonly [number,number]=!female?[.034,.027]:firstPerson?[.035,.027]:[.028,.021];
 return {female,wrist,firstPerson};
}
export type HandProfile=ReturnType<typeof suitHandProfile>;

// The skin texture is a full character atlas. Keep the whole hand on
// the unmarked wrist patch, sharing coordinates with the last arm rings.
export function handUV(left:boolean,x:number,y:number,z:number){
 return [(left?.615:.505)+.26*(left?-x:x),.854-.15*z+.10*y];
}

/** Indexed from wrist to tips. Neighbouring digits share web vertices and
 * the thumb grows out of the side of the palm. Only the wrist is open. */
export function handSurface(angles:number[],fingers:number[][][],thumb:number[][],left:boolean,profile:HandProfile,knife:boolean){
 const {female,wrist:[radiusX,radiusY],firstPerson}=profile;
 const positions:number[]=[],indices:number[]=[],uv:number[]=[];
 const point=(x:number,y:number,z:number)=>{
  const id=positions.length/3;
  if(knife){
   const angle=(Math.PI/2-.85)*(1-smoothstep(z,.022,.115)),c=Math.cos(angle),s=Math.sin(angle);
   [x,z]=[x*c+(z+.034)*s,(z+.034)*c-x*s-.034];
  }
  if(female){
   const cuff=smoothstep(z,.065,.115);
   // Spread the added volume over the heel of the hand, leaving the
   // finger positions and wrist anchor fixed.
   const heel=firstPerson?smoothstep(z,.008,.108):cuff;
   x*=lerp(.84,radiusX/.034,heel);y*=lerp(.84,radiusY/.027,heel);z*=lerp(.90,1,cuff);
  }
  if(left)x=-x;
  positions.push(x,y,z);
  uv.push(...handUV(left,x,y,z));
  return id;
 };
 function connect(a:number[],b:number[],skipStart=-1,skipEnd=-1){
  for(let j=0;j<a.length;j++){
   if(j>=skipStart&&j<skipEnd)continue;
   const k=(j+1)%a.length;
   indices.push(a[j],b[j],a[k],a[k],b[j],b[k]);
  }
 }
 // Flatten toward the knuckles. The thumb side fills out lower on the
 // palm, while the little finger side rolls away a little sooner.
 const seam=angles.map(a=>THREE.MathUtils.euclideanModulo(left?Math.PI-a:a,turn)).sort((a,b)=>a-b);
 const rows=[
  [.120,.034,.027],[.108,.034,.027],[.094,.035,.026],
  [.075,.038,.026],[.055,.042,.026],[.035,.045,.024],
  [.015,.047,.021],[.002,.047,.019]
 ].map(([z,width,height],row)=>{
  if(row===0)return seam.map(a=>point(width*Math.cos(a),height*Math.sin(a),z));
  const ring:number[]=[];
  for(let j=0;j<palmSides;j++){
   if(row>3&&row<6&&j>15&&j<21)continue; // thumb socket
   const a=j*turn/palmSides,c=Math.cos(a),s=Math.sin(a),flat=1-smoothstep(z,0,.10);
   const x=c*width*(1+.22*s*s*flat);
   const pad=Math.max(0,-c)*Math.sin(Math.PI*smoothstep(z,0,.105));
   ring[j]=point(x-.004*pad,height*s*(1+.45*c*c*flat)-.005*pad,z);
  }
  return ring;
 });
 // Walk the two rings in angular order. Each triangle advances once
 // along either the exported arm contour or the regular palm contour.
 const wrist=rows[0],palm=rows[1];
 let a=0,b=0;
 while(a<wrist.length||b<palm.length){
  const w=wrist[a%wrist.length],p=palm[b%palm.length];
  const next=seam[a+1]??seam[0]+turn;
  if(b===palm.length||a<wrist.length&&next<(b+1)*turn/palm.length){
   a++;indices.push(w,p,wrist[a%wrist.length]);
  }else{b++;indices.push(w,p,palm[b%palm.length]);}
 }
 for(let i=2;i<rows.length;i++){
  if(i>=4&&i<=6)connect(rows[i-1],rows[i],15,21);
  else connect(rows[i-1],rows[i]);
 }
 const socket=[...rows[3].slice(15,21),rows[3][21],rows[4][21],rows[5][21],
  ...rows[6].slice(16,22).reverse(),rows[6][15],rows[5][15],rows[4][15]];
 const web:number[][]=[];
 for(let i=0;i<4;i++){
  const x=(i-1.5)*.023,z=[-.016,-.019,-.016,-.010][i],ring:number[]=[];
  for(let j=0;j<12;j++){
   if(i>0&&j>=5&&j<=7){ring.push(web[i-1][(18-j)%12]);continue;}
   const a=j*turn/12,edge=j%6===0||j%6===1||j%6===5;
   const dx=edge?Math.sign(Math.cos(a))*.0115:.013*Math.cos(a);
   ring.push(point(x+dx,.016*Math.sin(a)-.001,z+(edge?.002:0)));
  }
  web.push(ring);
 }
 const knuckles=[web[3][0],...web.slice().reverse().flatMap(r=>r.slice(1,5)),web[0][5],web[0][6],
  ...web.flatMap(r=>r.slice(7,11)),web[3][11]];
 connect(rows[rows.length-1],knuckles);

 function digit(base:number[],points:number[][],radius:number,isThumb=false){
  const path=new THREE.CatmullRomCurve3(points.map(([x,y,z])=>new THREE.Vector3(x,y,z)));
  let previous=base;
  // Transport the cross-section along the bend. A fixed ring count lets
  // the same vertices open, pinch and tap without switching neighbours.
  let direction=isThumb?new THREE.Vector3(-1,0,0):new THREE.Vector3(0,0,-1);
  const across=isThumb?new THREE.Vector3(0,1,1).normalize():new THREE.Vector3(1,0,0);
  const down=new THREE.Vector3(),rotation=new THREE.Quaternion();
  const ring=(t:number,r:number,advance=0)=>{
   const next=path.getTangent(t),center=path.getPoint(t).addScaledVector(next,advance*radius);
   across.applyQuaternion(rotation.setFromUnitVectors(direction,next));direction=next;
   down.crossVectors(across,direction);
   const section=base.map((_,j)=>{
    const a=j*turn/base.length,u=Math.cos(a)*radius*r,v=Math.sin(a)*radius*r*.92;
    return point(center.x+u*across.x+v*down.x,center.y+u*across.y+v*down.y,center.z+u*across.z+v*down.z);
   });
   connect(previous,section);previous=section;
  };
  for(const [t,r] of [[.13,1.04],[.19,1],[.23,1.02],[.27,1],[.32,.94],[.39,.91],[.45,.93],[.5,.97],[.55,.94],[.60,.87],[.68,.83],[.74,.86],[.8,.83],[.9,.79],[1,.77]]){
   ring(t,isThumb?r+.19*(1-smoothstep(t,.12,.45)):r);
  }
  for(const a of [.4,.8,1.2])ring(1,.77*Math.cos(a),.82*Math.sin(a));
  const tip=path.getPoint(1).addScaledVector(direction,.82*radius),id=point(tip.x,tip.y,tip.z);
  previous.forEach((v,i)=>indices.push(v,id,previous[(i+1)%previous.length]));
 }
 fingers.forEach((points,i)=>digit(web[i],points,[.011,.0113,.0107,.0095][i]));
 digit(socket,thumb,.015,true);
 if(left)for(let i=0;i<indices.length;i+=3)[indices[i],indices[i+1]]=[indices[i+1],indices[i]];
 const geometry=new THREE.BufferGeometry();
 geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
 geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
 if(female)geometry.setAttribute('color',new THREE.Float32BufferAttribute(new Float32Array(positions.length).fill(1),3));
 geometry.setIndex(indices);geometry.computeVertexNormals();
 const normals=geometry.attributes.normal;
 for(let j=0;j<seam.length;j++){
  const a=seam[j],n=new THREE.Vector3((left?-1:1)*Math.cos(a)/radiusX,Math.sin(a)/radiusY,0).normalize();
  normals.setXYZ(j,n.x,n.y,0);
 }
 return geometry;
}
