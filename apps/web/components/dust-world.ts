import {dustGround,dustMasonry,dressWall,desertHorizon} from './dust-surfaces';
import {dustPalette,tileBand,windowBay,streetDoor} from './dust-facades';
import {buildVehicle} from './vehicle-model';
import {buildLadders} from './ladder-model';
import {crateBandGeometry} from './crate-bands';
import * as THREE from 'three';
import {DUST2,DUST_FACADES,dustPoint,DUST_SCALE,SCOUT_TOWER} from '@sirocco/shared';
import {footprint,groundAt,type Solid} from '@sirocco/shared';
import type {WorldArt} from './world';
import {visibleSolidGeometry} from './map-geometry';
import {buildDoor,portalTrim,streetLamp,wallWear,rooftopDetails,groundContact,wallSignMount,DUST_ROUTE_SIGNS,roadPaintGeometry,tunnelRoofFrame,facadeCable,DUST_CABLES} from './environment-details';

export function buildDust(art:WorldArt){
  const root=new THREE.Group();root.name='Dust III';
  const finish=(color:string,normal=.5)=>art.material(color,{map:art.plaster.map,normalMap:art.plaster.normalMap,roughnessMap:art.plaster.roughnessMap,normalScale:new THREE.Vector2(normal,normal),vertexColors:true});
  const plaster=finish('#e8deca'),chalk=finish('#faf6e9'),ochre=finish('#ddc39b',.6);
  const {road,paving,sand}=dustGround(art),masonry=dustMasonry(art);
  const gateWood=art.material('#f4d8b1',{map:art.timber.map,normalMap:art.timber.normalMap}),crateWood=art.material('#efd7b0',{map:art.timber.map,normalMap:art.timber.normalMap,roughnessMap:art.timber.roughnessMap,normalScale:new THREE.Vector2(.3,.3)});
  const blue=art.material('#40677a',{roughness:.76,metalness:.32}),teal=art.material('#497c76'),iron=art.material('#39413f',{metalness:.55,roughness:.56});
  const glass=art.material('#344b51',{roughness:.3,metalness:.25}),rubber=art.material('#282d2b'),tarp=art.material('#858c6b');
  const palette=dustPalette(art,iron,teal,glass);
  const bands=new THREE.Mesh(crateBandGeometry(DUST2.solids.filter(b=>b.kind==='crate'&&b.style!=='metal')),iron);bands.name='Crate metal bands';bands.castShadow=bands.receiveShadow=true;root.add(bands);
  const box=(w:number,h:number,d:number,m:THREE.Material,x:number,y:number,z:number)=>art.box(root,w,h,d,m,x,y,z);
  const material=(b:Solid)=>b.style==='door'?gateWood:b.kind==='floor'&&(b.label?.startsWith('Scout tower')||b.label?.startsWith('Tunnel stair')||b.label?.startsWith('Lower tunnel'))?art.stone:b.style==='road'?road:b.style==='tile'||b.label==='B plant platform'?paving:b.style==='metal'?blue:b.kind==='crate'?crateWood:b.kind==='floor'?sand:b.kind==='wall'?masonry:b.style==='kasbah'?ochre:b.style==='plaster'?plaster:art.stone;
  root.add(desertHorizon(art));
  const routeSigns=DUST_ROUTE_SIGNS.map(sign=>({...sign,...wallSignMount(DUST2.solids.filter(b=>b.label===sign.wall),dustPoint(sign.u,sign.v),1.8)}));
  const buildings=DUST2.solids.filter(b=>b.kind==='wall'||b.kind==='roof');
  const floors=DUST2.solids.filter(b=>b.kind==='floor');
  // One ownership order for the whole building shell. Shared faces used to
  // survive at wall/floor and roof/wall boundaries outside the tower.
  const shell=DUST2.solids.filter(b=>!b.vehicle&&b.style!=='door');
  // Give cornices the same face ownership as masonry, including at angled corners.
  const courses:Solid[]=[],finishes:THREE.Material[]=[];
  function course(group:THREE.Group,length:number,h:number,d:number,m:THREE.Material,y:number,offset=0){
    const nx=Math.sin(group.rotation.y),nz=Math.cos(group.rotation.y);
    const x=group.position.x+nx*offset,z=group.position.z+nz*offset;
    const polygon:[number,number][]=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>
      [x+(nz*u*length+nx*v*d)/2,z+(-nx*u*length+nz*v*d)/2]);
    courses.push({kind:'wall',x,y,z,w:Math.abs(nz)*length+Math.abs(nx)*d,d:Math.abs(nx)*length+Math.abs(nz)*d,h,polygon});
    finishes.push(m);
  }
  for(const b of DUST2.solids){
    // Vehicles have individually modelled bodies matching these collision bounds.
    if(b.vehicle)continue;
    if(b.style==='door'){root.add(buildDoor(art,b,gateWood,iron));continue;}
    // Walls merely seated on the foundation need no holes cut under them.
    const geometry=visibleSolidGeometry(b,b.label==='Foundation'?floors:shell);
    if(!geometry.attributes.position.count){geometry.dispose();continue;}
    if(b.style==='road'){const uv=geometry.attributes.uv;for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*.5,uv.getY(i)*.5);}
    const surface=b.label==='Balcony'?art.trim:material(b);
    if(surface===masonry)dressWall(geometry,b,floors);
    const mesh=new THREE.Mesh(geometry,surface);mesh.castShadow=b.kind!=='floor';mesh.receiveShadow=true;root.add(mesh);
    if(b.label?.startsWith('Tunnel stair tread'))box(b.w-.04,.025,.055,art.trim,b.x,b.y+b.h/2+.012,b.z-b.d/2+.028);
    if(b.kind==='crate')groundContact(art,root,b.x,b.y-b.h/2,b.z,b.w,b.d);
    if(b.kind==='crate'&&b.style!=='metal'){
      if(b.label?.includes('default'))box(b.w+.07,.035,b.d+.07,tarp,b.x,b.y+b.h/2+.015,b.z);
    }
    if(b.label==='Blue container'){
      for(let x=-b.w/2+.2;x<b.w/2;x+=.36)box(.065,b.h-.12,b.d+.06,blue,b.x+x,b.y,b.z);
      box(b.w+.15,.12,b.d+.15,iron,b.x,b.y+b.h/2,b.z);
      for(const side of [-1,1]){
        // Ribbed cargo doors, locking bars and hinges on both ends.
        const end=b.x+side*b.w/2;
        for(const leaf of [-1,1]){
          const z=b.z+leaf*b.d/4;
          box(.063,b.h-.23,b.d/2-.05,blue,end,b.y,z);
          for(const dz of [-.37,.37]){
            box(.055,b.h-.16,.05,art.metal,end+side*.056,b.y,z+dz);
            box(.045,.056,.27,art.trim,end+side*.092,b.y-.36,z+dz-.08);
          }
          for(const dy of [-.86,0,.86])box(.065,.097,.24,iron,end+side*.043,b.y+dy,z+leaf*.55);
        }
      }
      for(const x of [-b.w/2+.3,b.w/2-.3])box(.2,.25,b.d*.75,rubber,b.x+x,b.y-b.h/2,b.z);
    }
    if(b.kind==='roof'&&b.label?.includes('gate lintel'))portalTrim(art,root,b,ochre,groundAt({x:b.x,z:b.z},floors));
    if(b.label==='Mid gate lintel'||b.label?.startsWith('Long gate lintel')){
      const left=b.x-b.w/2;
      // The east post at Mid sits partly underneath the lintel.
      const post=b.label==='Mid gate lintel'?buildings.find(s=>s.label==='Mid gate east jamb'):undefined;
      const right=post?post.x-post.w/2:b.x+b.w/2;
      arch(b,left,right,b.z,b.d-.05,b.label==='Mid gate lintel'?.55:1);
    }
    if(b.label==='B tunnel roof'){
      // Seat both ends inside the tunnel, before the walls turn into the courtyard.
      const depth=.32;
      for(const side of [-1,1])arch(b,b.x-b.w/2,b.x+b.w/2,b.z+side*((b.d-depth)/2-.025),depth,.7);
    }
    const perimeter=b.label==='Perimeter',screen=b.label==='T spawn mid screen',clay=b.style==='kasbah';
    for(const {i,cx,cz,nx,nz,length,roof,base,seed,bays} of DUST_FACADES.get(b)??[]){
      const group=new THREE.Group();group.position.set(cx,0,cz);group.rotation.y=Math.atan2(nx,nz);root.add(group);
      const height=roof-base;
      course(group,length,screen?.08:.16,.24,art.trim,roof-(screen?.045:.085));
      if(screen)continue; // keep the mirror and both approaches clear
      if(height<3)continue;
      const overlaps=(x:number,y:number,halfHeight:number)=>{
        const point={x:group.position.x+nz*x+nx*.24,z:group.position.z-nx*x+nz*.24};
        return buildings.some(other=>other!==b&&other.y+other.h/2>y-halfHeight&&other.y-other.h/2<y+halfHeight&&footprint(point,other,.1));
      };
      if(length>4){
        course(group,length-.04,.085,.18,clay?gateWood:art.trim,roof-.48,.01);
        if(clay||seed%3===0)tileBand(group,palette.tile,length-.08,.205,0,roof-.295,.015);
      }
      for(const bay of bays)windowBay(art,group,palette,bay.x,bay.y,clay,bay.seed,bay.balcony);
      const shop=b.label==='Long door shop'&&(i===3||i===4);
      if(!perimeter&&!shop&&length>7&&height>6.3&&seed%3!==0&&!b.label?.includes('tunnel')&&b.label!=='Northern kasbah'){
        const x=length*.21;
        const floorAt=(u:number)=>groundAt({x:group.position.x+nz*u+nx*.24,z:group.position.z-nx*u+nz*.24},floors,roof);
        const sill=floorAt(x),wx=group.position.x+nz*x,wz=group.position.z-nx*x;
        const blocked=routeSigns.some(sign=>Math.hypot(sign.x-wx,sign.z-wz)<2)||[x-1,x,x+1].some(u=>overlaps(u,sill+1.4,1.38));
        if(!blocked&&Math.abs(floorAt(x-1)-sill)<.05&&Math.abs(floorAt(x+1)-sill)<.05&&sill+6.3<roof)streetDoor(art,group,palette,x,sill,clay);
      }
      if(!perimeter&&length>8&&i===0&&Math.min(b.w,b.d)>3)rooftopDetails(art,group,roof,chalk,iron);
      if(!perimeter&&height>4.2)wallWear(art,group,length,base,seed);
      if(length>5&&height>4.2&&!perimeter&&!overlaps(-length/2+.65,base+3.4,.4))streetLamp(art,group,-length/2+.65,base,roof,iron);
    }
  }
  courses.forEach((strip,i)=>{
    const geometry=visibleSolidGeometry(strip,courses,buildings);
    if(!geometry.attributes.position.count){geometry.dispose();return;}
    const mesh=new THREE.Mesh(geometry,finishes[i]);mesh.castShadow=mesh.receiveShadow=true;root.add(mesh);
  });
  // Purpose-built tower details stay attached to the shared masonry and ladder hatch.
  const towerBox=(u:number,v:number,y:number,w:number,h:number,d:number,m:THREE.Material)=>{const p=dustPoint(u,v,y);return box(w,h,d,m,p.x,p.y,p.z);};
  const {deck,levels}=SCOUT_TOWER;
  const glow=art.material('#efd5a4',{emissive:'#ffd39b',emissiveIntensity:.65});
  for(let level=0;level<levels;level++){
    const y=1.7+level*3.36;
    // Shallow stone belt courses make the tall shaft read as load-bearing masonry.
    if(level>0)towerBox(531.8,525,y+.16,.08,.20,90*DUST_SCALE-.04,art.trim);
    for(const v of [479.6,570.4])towerBox(567,v,y+.16,70*DUST_SCALE-.04,.20,.08,art.trim);
    const at=dustPoint(585,484.3,y+2.8);
    box(.48,.20,.10,iron,at.x,at.y,at.z);box(.36,.11,.025,glow,at.x,at.y,at.z+.06);
  }
  for(const [u,v,w,d] of [[567,587,106*DUST_SCALE+.04,.26],[567,463,106*DUST_SCALE+.04,.26],[515,525,.26,124*DUST_SCALE-.26],[619,525,.26,124*DUST_SCALE-.26]])towerBox(u,v,deck+.805,w,.10,d,art.trim);
  // Beams terminate on the four canopy piers rather than floating beyond the roof.
  for(const v of [465,585])towerBox(567,v,deck+3.08,100*DUST_SCALE,.16,.22,art.timber);
  for(const u of [517,617])towerBox(u,525,deck+3.08,.22,.16,120*DUST_SCALE-.22,art.timber);
  const entrance=new THREE.Group(),entry=dustPoint(532,549);
  entrance.position.set(entry.x,0,entry.z);entrance.rotation.y=-Math.PI/2;root.add(entrance);
  for(const side of [-1,1]){
    art.box(entrance,.17,2.82,.17,art.trim,side*1.1,3.11,.055);
    art.box(entrance,.22,.24,.2,gateWood,side*1.13,4.38,.068);
  }
  art.box(entrance,2.48,.18,.23,gateWood,0,4.61,.08);
  art.box(entrance,2.18,.96,.14,iron,0,5.24,.058);
  art.sign(entrance,'SCOUT TOWER ↑',0,5.24,.139,0,'#305451',2.12);
  for(const y of [7.14,10.5])for(const x of [-5.2,-2.8,-.4])windowBay(art,entrance,palette,x,y,true,31,false);
  for(const [u,v,w,angle] of [[567,480,70,Math.PI],[567,570,70,0],[532,525,90,-Math.PI/2],[602,525,90,Math.PI/2]]){
    const g=new THREE.Group(),p=dustPoint(u,v);g.position.set(p.x,0,p.z);g.rotation.y=angle;root.add(g);
    tileBand(g,palette.tile,w*DUST_SCALE,.32,0,deck-1.67,.02);
    art.box(g,w*DUST_SCALE+(w===70?.54:-.12),.15,.33,art.trim,0,deck-1.43,.105);
    for(let i=-3;i<=3;i++){
      const x=i*w*DUST_SCALE/8;
      art.box(g,.18,.21,2.08,gateWood,x,deck-.33,.94);
      art.box(g,.16,.16,1.72,gateWood,x,deck-.92,.64).rotation.x=-.59;
    }
  }
  const lamp=art.material('#e8d5a7',{emissive:'#f5cf89',emissiveIntensity:.9});
  for(const [u,v,y] of [[306,480,5.9],[306,444,5.9],[367,411,3.12]]){
    const p=dustPoint(u,v);
    box(.42,.07,.20,iron,p.x,y+.04,p.z);box(.32,.025,.13,lamp,p.x,y,p.z);
    const light=new THREE.PointLight('#ffe1ad',7,8,2);light.position.set(p.x,y-.1,p.z);root.add(light);
  }
  // A framed roof light: short joists seat on headers at the actual slab edges.
  tunnelRoofFrame(art,root,DUST2.solids,gateWood,art.stone);
  for(let v=343;v<414;v+=20){const p=dustPoint(118,v);box(4.5,.18,.14,art.wood,p.x,6.55,p.z);}
  // Street-front shutters, awnings and signs along Long.
  for(const [u,v,text,color] of [[811,690,'SALON DE COIFFURE','#36685f'],[846,740,'TÉLÉBOUTIQUE','#365870']] as const){
    const shop=new THREE.Group(),mount=wallSignMount(DUST2.solids.filter(b=>b.label==='Long door shop'),dustPoint(u,v),4);
    const base=groundAt(mount,floors);
    shop.position.set(mount.x,base,mount.z);shop.rotation.y=mount.rotation;root.add(shop);
    art.box(shop,2.8,2.7,.08,iron,0,1.35,0);
    for(let k=0;k<18;k++)art.box(shop,2.75,.03,.04,art.metal,0,.12+k*.145,.055);
    art.sign(shop,text,0,3.48,.034,0,color,3.6);
    for(let k=-6;k<=6;k++){
      const cloth=k%2===0?teal:art.trim;
      art.box(shop,.285,.04,1.26,cloth,k*.285,2.836,.55).rotation.x=.21;
      art.box(shop,.28,.16,.04,cloth,k*.285,2.64,1.15);
    }
    for(const side of [-1,1])art.box(shop,.04,.04,1.28,iron,side*1.65,2.5,.54).rotation.x=-.29;
  }
  for(const b of DUST2.solids.filter(b=>b.vehicle?.part==='body'))vehicle(b);
  buildLadders(art,root,DUST2.ladders??[]);
  // Site markings follow the shared planting bounds on each defender's floor.
  for(const site of DUST2.bombSites??[]){
    const p=site.marker;groundMark(p.x,p.y,p.z,site.id,p.size);
  }
  for(const sign of routeSigns){
    const plaque=new THREE.Group();plaque.position.set(sign.x,sign.y,sign.z);plaque.rotation.y=sign.rotation;root.add(plaque);
    art.box(plaque,1.84,.94,.078,iron,0,0,-.012);
    art.sign(plaque,sign.text,0,0,.035,0,sign.text.startsWith('A')?'#a83d26':'#315567',1.8);
    for(const x of [-.81,.81])for(const y of [-.36,.36])art.box(plaque,.035,.035,.022,iron,x,y,.043);
  }
  // Painted lane edge conforms to the road, including the ramp/landing join.
  const laneWhite=art.material('#d8d3c5',{roughness:1,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}),laneRed=art.material('#aa5847',{roughness:1,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  for(let v=155;v<500;v+=12){const p=dustPoint(920,v),paint=new THREE.Mesh(roadPaintGeometry(floors,p.x,p.z,.22,1.25),(v/12|0)%2?laneWhite:laneRed);paint.receiveShadow=true;root.add(paint);}
  for(const cable of DUST_CABLES)facadeCable(art,root,DUST2.solids.filter(b=>b.label===cable.a),DUST2.solids.filter(b=>b.label===cable.b),dustPoint(cable.from[0],cable.from[1]),dustPoint(cable.to[0],cable.to[1]),iron);
  for(const pickup of DUST2.pickups){
    const {x,y,z}=pickup;
    box(1.2,.18,.7,art.dark,x,y+.09,z);box(1.25,.04,.75,iron,x,y+.2,z);
    for(const s of [-1,1]){
      box(.16,.064,.72,art.metal,x+s*.44,y+.087,z);
      box(.24,.052,.032,art.trim,x,y+.09,z+s*.35);
    }
    groundContact(art,root,x,y,z,1.2,.7);
  }
  return root;

  function arch(roof:Solid,left:number,right:number,z:number,depth:number,drop:number){
    // Bury the ends and top just inside the masonry. Keep both exposed faces
    // recessed from the lintel to avoid coplanar surfaces at the joint.
    const radius=(right-left)/2,seat=radius+.02,top=drop+.02;
    const shape=new THREE.Shape();
    shape.moveTo(-seat,top);shape.lineTo(seat,top);shape.lineTo(seat,0);
    shape.absellipse(0,0,radius,Math.min(.6,drop-.08),0,Math.PI,false,0);
    shape.lineTo(-seat,0);shape.closePath();
    const mesh=new THREE.Mesh(new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:false}),ochre);
    mesh.position.set((left+right)/2,roof.y-roof.h/2-drop,z-depth/2);
    mesh.castShadow=mesh.receiveShadow=true;root.add(mesh);
  }
  function groundMark(x:number,y:number,z:number,label:string,size:number){
    const c=document.createElement('canvas');c.width=c.height=384;
    const ctx=c.getContext('2d')!;
    ctx.strokeStyle=ctx.fillStyle='#d55729';ctx.lineWidth=11;ctx.strokeRect(16,16,352,352);
    ctx.font='900 228px sans-serif';ctx.textAlign='center';ctx.fillText(label,192,272);
    ctx.strokeStyle='#f2d59d';ctx.lineWidth=5;
    for(let i=0;i<4;i++){
      ctx.beginPath();ctx.moveTo(92,31);ctx.lineTo(31,31);ctx.lineTo(31,92);ctx.stroke();
      ctx.translate(384,0);ctx.rotate(Math.PI/2);
    }
    // Small worn patches break up the stencil so the sand still reads through it.
    ctx.globalCompositeOperation='destination-out';ctx.globalAlpha=.46;
    for(let i=0;i<1800;i++)ctx.fillRect(i*137%383,(i*197+i*i)%383,1+i%5,1+i%3);
    const texture=new THREE.CanvasTexture(c);texture.colorSpace=THREE.SRGBColorSpace;art.textures.push(texture);
    const material=art.material('#fff',{map:texture,transparent:true,opacity:.88,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
    const mesh=new THREE.Mesh(new THREE.PlaneGeometry(size,size),material);mesh.rotation.x=-Math.PI/2;
    mesh.position.set(x,y+.008,z);mesh.receiveShadow=true;root.add(mesh);
  }
  function vehicle(b:Solid){
    groundContact(art,root,b.x,b.y-b.h/2,b.z,b.w,b.d);
    root.add(buildVehicle(art,b));
  }

}
