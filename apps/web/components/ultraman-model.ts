import * as THREE from 'three';
import {addFittedShoulders} from './character-shoulders';
import {batchArmor} from './armor-batch';
import type {WorldArt} from './world';

const {smoothstep}=THREE.MathUtils;
const center=1.662;
const width=(y:number)=>.121*(1-.22*(1-smoothstep(y,1.514,1.648)));
const height=(y:number)=>(y-center)/.174;
// The crest continues as a narrow fold in the faceplate. Its shoulders
// spread toward the jaw and terminate at the edge above the recessed mouth.
function bridge(x:number,y:number){
 const upper=smoothstep(y,1.58,1.68);
 const halfWidth=.047-.028*upper;
 const taper=smoothstep(y,1.572,1.579)*(1-smoothstep(y,1.71,1.78));
 return (.007+.0035*upper)*taper*Math.max(0,1-Math.abs(x)/halfWidth)**2;
}
function front(x:number,y:number){
 const shell=Math.sqrt(Math.max(0,1-height(y)**2-(x/width(y))**2));
 const cheek=.011*Math.exp(-(((y-1.59)/.055)**2));
 return -shell*.129-(cheek+bridge(x,y))*smoothstep(shell,0,.48);
}

// Horizontal sections from the cheekbones to the underside of the chin.
// Height, half-width, face depth, back depth and central setback in metres.
const jawRows=[
 [1.615,.115,.131,.126,0], [1.594,.108,.131,.121,0],
 [1.579,.101,.129,.113,0], [1.571,.097,.127,.108,.012],
 [1.565,.095,.124,.103,.010], [1.557,.092,.121,.098,.008],
 [1.551,.09,.116,.093,.012], [1.544,.087,.111,.087,.013],
 [1.532,.081,.106,.078,.009], [1.519,.072,.102,.066,.006],
 [1.511,.06,.096,.049,.003], [1.505,.047,.082,.032,0],
 [1.501,.035,.069,.016,0], [1.498,.023,.054,0,0],
 [1.496,.012,.04,-.012,0], [1.495,0,.026,-.026,0],
] as const;

/** The mouth is part of the cutaway under the faceplate. Its edges share
 * the shell's vertices, with the lower jaw tucked behind the upper edge. */
function addMask(head:THREE.Group,silver:THREE.Material,dark:THREE.Material,red:THREE.Material){
 // Put two extra meridians either side of the fold. Retain the original
 // angular spacing everywhere else, including the cheek and hood seams.
 const base=48,sector=2*Math.PI/base,extra=[.016,.059];
 const columns=base+2*extra.length,firstJawRow=21,rows=firstJawRow+jawRows.length-1,stride=columns+1;
 const shell=new THREE.SphereGeometry(1,columns,rows),p=shell.attributes.position;
 const middle=base*3/4+extra.length,lipRow=firstJawRow+3,span=3+extra.length;
 for(let i=0;i<p.count;i++){
  const row=Math.floor(i/stride),column=i%stride;
  const delta=column-middle,step=Math.abs(delta);
  const offset=step===0?0:Math.sign(delta)*(extra[step-1]??(step-extra.length)*sector);
  const angle=Math.PI*1.5+offset,cross=Math.sin(angle);
  const radius=Math.sqrt(Math.max(0,1-p.getY(i)**2)),unitX=-Math.cos(angle)*radius,unitZ=cross*radius;
  const jaw=jawRows[row-firstJawRow];
  let y=jaw?jaw[0]:center+p.getY(i)*.174;
  let x=jaw?-Math.cos(angle)*jaw[1]:unitX*width(y);
  if((row===lipRow||row===lipRow+1)&&step<=span){
   const t=offset/(3*sector),top=row===lipRow;
   x=-t*(top?.037:.035);
   y=1.568-.0004*t*t+(top?1:-1)*(.0035-.003*t*t);
  }
  // The boundary of the silver mask curves back towards the crest.
  const seam=.046*smoothstep(y,1.52,1.81)-.026*(1-smoothstep(y,1.51,1.574));
  let z:number;
  if(jaw){
   const [,,face,back,setback]=jaw;
   const recess=1-smoothstep(Math.abs(x),.004,.068);
   z=cross<0?cross*(face-recess*setback)-bridge(x,y):cross*back;
   // Fold the lower rim toward the mouth corners and keep the chin inset.
   if(cross<0){
    if(row===lipRow-1)y-=.004*smoothstep(Math.abs(x),0,.04)*(1-smoothstep(Math.abs(x),.04,.07));
    const chin=smoothstep(y,1.501,1.52)*(1-smoothstep(y,1.553,1.564));
    z+=.005*chin*Math.exp(-(((Math.abs(x)-.028)/.008)**2));
   }
   z+=seam*(1-Math.abs(cross));
  }else{
   z=cross<0?front(x,y):unitZ*.13;
   const crown=.035*smoothstep(y,1.666,1.836);
   z+=crown*smoothstep(unitZ,-.47,0)+(seam-crown)*Math.pow(unitX,6);
  }
  p.setXYZ(i,x,y,z);
 }
 shell.computeVertexNormals();
 const start=lipRow*stride+middle-span,end=start+2*span;
 const index=shell.index!,surface:number[]=[],hood:number[]=[];
 for(let i=0;i<index.count;i+=3){
  const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2);
  const first=Math.min(a,b,c);
  if(first<start||first>=end)(first%stride<base/2?hood:surface).push(a,b,c);
 }
 shell.setIndex([...surface,...hood]);shell.addGroup(0,surface.length,0);shell.addGroup(surface.length,hood.length,1);
 const mask=new THREE.Mesh(shell,[silver,red]);mask.name='ultraman-mask';head.add(mask);
 const points:number[]=[],triangles:number[]=[];
 for(let i=start;i<=end;i++){
  const top=new THREE.Vector3().fromBufferAttribute(p,i),bottom=new THREE.Vector3().fromBufferAttribute(p,i+stride);
  const mid=top.clone().lerp(bottom,.5);
  mid.z+=.0016*(1-(top.x/.037)**2);
  points.push(...top.toArray(),...mid.toArray(),...bottom.toArray());
  if(i>start)for(let j=0;j<2;j++){
   const k=(i-start)*3+j;
   triangles.push(k-3,k-2,k,k-2,k+1,k);
  }
 }
 const groove=new THREE.BufferGeometry();
 groove.setAttribute('position',new THREE.Float32BufferAttribute(points,3));groove.setIndex(triangles);groove.computeVertexNormals();
 const mouth=new THREE.Mesh(groove,dark);mouth.name='ultraman-mouth';head.add(mouth);
}

/** Conform the existing lenses to the helmet, including their outer edges. */
function lens(side:number){
 const p:number[]=[],uv:number[]=[],tri:number[]=[],colors:number[]=[];
 const segments=32;
 const rows=[[0,.018],[.42,.016],[.8,.011],[.94,.007],[1,.003],[1.075,.0015]];
 for(const [j,[radius,depth]] of rows.entries()){
  for(let i=0;i<=segments;i++){
   const a=i/segments*Math.PI*2,u=Math.cos(a)*radius,v=Math.sin(a)*radius;
   const x=side*(.052+u*.041-v*.007),y=1.686+v*.026+u*.015;
   p.push(x,y,front(x,y)-depth);uv.push(.5+u*.5,.5+v*.5);
   const light=1-.36*radius**3+.13*v;
   colors.push(light,light,light);
   if(i&&j){
    const b=p.length/3-1,a=b-segments-1;
    if(side>0)tri.push(a-1,a,b-1,a,b,b-1);else tri.push(a-1,b-1,a,a,b-1,b);
   }
  }
 }
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(tri);
 g.addGroup(0,segments*24,0);g.addGroup(segments*24,segments*6,1);g.computeVertexNormals();return g;
}

export function addClassicUltraman(root:THREE.Group,art:WorldArt,silver:THREE.Material,red:THREE.Material){
 const group=new THREE.Group();group.name='classicUltraman';root.add(group);addFittedShoulders(root,group,silver,'ultraman-shoulder-bridge');
 const pivot=new THREE.Group(),head=new THREE.Group();
 pivot.name='helmetPivot';pivot.position.y=1.505;group.add(pivot);head.position.y=-pivot.position.y;pivot.add(head);
 const dark=art.material('#394049',{metalness:.55,roughness:.41}),eyes=art.material('#fff2bf',{emissive:'#ffdb80',emissiveIntensity:.59,roughness:.25,vertexColors:true}),blue=art.material('#30b9fc',{emissive:'#0777c3',emissiveIntensity:.73,metalness:.28,roughness:.18});
 addMask(head,silver,dark,red);
 // The two colours meet at the swept tip of the crest.
 const shape=new THREE.Shape();shape.moveTo(-.114,1.641);
 shape.quadraticCurveTo(-.181,1.805,.029,1.882);
 shape.lineTo(.043,1.824);shape.quadraticCurveTo(-.082,1.806,-.114,1.641);shape.closePath();
 const crest=new THREE.Mesh(new THREE.ExtrudeGeometry(shape,{depth:.012,bevelEnabled:true,bevelSize:.002,bevelThickness:.002,bevelSegments:2}),silver);
 const fin=crest.geometry.attributes.position;
 for(let i=0;i<fin.count;i++){
  const taper=smoothstep(fin.getY(i),1.696,1.784);
  fin.setZ(i,.006+(fin.getZ(i)-.006)*(.11+.89*taper));
 }
 crest.geometry.computeVertexNormals();
 crest.name='ultraman-head-fin';crest.rotation.y=-Math.PI/2;crest.position.x=.006;head.add(crest);
 const rear=new THREE.Shape();rear.moveTo(.029,1.882);rear.quadraticCurveTo(.133,1.794,.126,1.65);
 rear.lineTo(.018,1.69);rear.lineTo(.043,1.824);rear.closePath();
 const finBack=new THREE.Mesh(new THREE.ExtrudeGeometry(rear,{depth:.012,bevelEnabled:false}),red);
 finBack.rotation.y=-Math.PI/2;finBack.position.x=.006;head.add(finBack);
 for(const side of [-1,1]){
  const eye=new THREE.Mesh(lens(side),[eyes,dark]);eye.name='ultraman-luminous-eye';head.add(eye);
  // Recessed trapezoidal ear panel, swept to match the edge of the hood.
  for(const [scale,depth,x,mat] of [[1,.025,.099,silver],[.76,.01,.116,dark],[.57,.006,.122,silver]] as const){
   const panel=new THREE.Shape();
   panel.moveTo(side*.029,.022);panel.lineTo(-side*.029,.042);panel.lineTo(-side*.02,-.039);panel.lineTo(side*.017,-.047);panel.closePath();
   const ear=new THREE.Mesh(new THREE.ExtrudeGeometry(panel,{depth,bevelEnabled:true,bevelSize:.002,bevelThickness:.001,bevelSegments:2}),mat);
   ear.rotation.y=side*Math.PI/2;ear.scale.set(scale,scale,1);ear.position.set(side*x,1.652,-.012);head.add(ear);
  }
 }
 batchArmor(head,['ultraman-mask','ultraman-head-fin','ultraman-mouth']);
 const housing=art.cylinder(group,.037,.032,.03,dark,0,1.323,-.14);housing.rotation.x=Math.PI/2;
 const bezel=new THREE.Mesh(new THREE.TorusGeometry(.0325,.005,8,32),silver);bezel.name='ultraman-timer-bezel';bezel.position.set(0,1.323,-.156);group.add(bezel);
 const timer=new THREE.Mesh(new THREE.SphereGeometry(.0285,24,16),blue);timer.scale.z=.54;timer.position.set(0,1.323,-.156);timer.name='ultraman-color-timer';group.add(timer);
 const neck=art.cylinder(group,.077,.075,.131,red,0,1.493,.006);
 neck.rotation.x=.13;neck.name='ultraman-red-collar';
}
