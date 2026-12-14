import type {Solid,Vec3} from './index';
import {floorHeightAt,footprint} from './solid-geometry';

/** Mount a plaque on the nearest complete wall edge, keeping both ends supported. */
export function wallSignMount(walls:Solid[],near:{x:number;z:number},width:number){
 let best:{x:number;z:number;rotation:number;wall:Solid;distance:number}|undefined;
 for(const wall of walls){
  const pts=wall.polygon??[[wall.x-wall.w/2,wall.z-wall.d/2],[wall.x+wall.w/2,wall.z-wall.d/2],[wall.x+wall.w/2,wall.z+wall.d/2],[wall.x-wall.w/2,wall.z+wall.d/2]];
  const area=pts.reduce((sum,p,i)=>sum+p[0]*pts[(i+1)%pts.length][1]-pts[(i+1)%pts.length][0]*p[1],0);
  for(let i=0;i<pts.length;i++){
   const a=pts[i],b=pts[(i+1)%pts.length],dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz),margin=width/2+.12;
   if(length<margin*2)continue;
   const along=Math.max(margin,Math.min(length-margin,((near.x-a[0])*dx+(near.z-a[1])*dz)/length)),nx=dz/length*Math.sign(area),nz=-dx/length*Math.sign(area);
   const x=a[0]+along*dx/length,z=a[1]+along*dz/length,distance=Math.hypot(near.x-x,near.z-z);
   if(!best||distance<best.distance)best={x:x+nx*.045,z:z+nz*.045,rotation:Math.atan2(nx,nz),wall,distance};
  }
 }
 if(!best)throw new Error('No wall edge wide enough for sign');return best;
}
export const DUST_CABLES=[
 {a:'T spawn island',b:'Long door shop',from:[594,720],to:[735,720]},
 {a:'Catwalk east block',b:'Perimeter',from:[845,300],to:[963,300]},
 {a:'Western central block',b:'Mid bazaar',from:[421,610],to:[529,610]},
 {a:'Perimeter',b:'B east wall north',from:[74,183],to:[250,183]},
] as const;

// The facade origin sits 45 mm outside the wall. Leave a small overlap
// behind the slab so angled walls and platforms meet without a seam.
export const DUST_BALCONY={width:2.64,depth:1.36,back:-.064,drop:.84,thickness:.13} as const;
type Bay={x:number;y:number;seed:number;balcony:boolean};
type Facade={i:number;cx:number;cz:number;nx:number;nz:number;length:number;roof:number;base:number;seed:number;bays:Bay[]};

function balconySlab(cx:number,cz:number,nx:number,nz:number,y:number):Solid{
  const {width,depth,back,drop,thickness}=DUST_BALCONY;
  const x=cx+nx*(back+depth/2),z=cz+nz*(back+depth/2);
  const w=Math.abs(nz)*width+Math.abs(nx)*depth,d=Math.abs(nx)*width+Math.abs(nz)*depth;
  const slab:Solid={kind:'roof',style:'stone',label:'Balcony',x,y:y-drop,z,w,d,h:thickness};
  if(nx&&nz)slab.polygon=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>
    [x+(nz*u*width+nx*v*depth)/2,z+(-nx*u*width+nz*v*depth)/2]);
  return slab;
}

/** Choose window bays once, before adding any platforms to the map.
 * Rendering and both movement simulations use the same placements. */
export function buildDustFacades(solids:Solid[],dustPoint:(u:number,v:number)=>Vec3){
  const facades=new Map<Solid,Facade[]>(),platforms:Solid[]=[];
  const buildings=solids.filter(b=>b.kind==='wall'||b.kind==='roof');
  const floors=solids.filter(b=>b.kind==='floor');
  // Reserve unobstructed masonry at cable brackets; no window may sit behind one.
  const cableAnchors=DUST_CABLES.flatMap(c=>{
    const a=wallSignMount(solids.filter(b=>b.label===c.a),dustPoint(c.from[0],c.from[1]),.20),b=wallSignMount(solids.filter(b=>b.label===c.b),dustPoint(c.to[0],c.to[1]),.20),y=Math.min(a.wall.y+a.wall.h/2,b.wall.y+b.wall.h/2)-.55;
    return [{...a,y},{...b,y}];
  });
  for(const b of buildings){
    if(b.label?.startsWith('Scout tower'))continue;
    const perimeter=b.label==='Perimeter',screen=b.label==='T spawn mid screen';
    if(b.kind!=='wall'||(b.h<6&&!screen)||b.label?.includes('stairwell'))continue;
    const pts=b.polygon??[[b.x-b.w/2,b.z-b.d/2],[b.x+b.w/2,b.z-b.d/2],[b.x+b.w/2,b.z+b.d/2],[b.x-b.w/2,b.z+b.d/2]];
    const area=pts.reduce((sum,p,i)=>sum+p[0]*pts[(i+1)%pts.length][1]-pts[(i+1)%pts.length][0]*p[1],0);
    const faces:Facade[]=[];
    facades.set(b,faces);
    for(let i=0;i<pts.length;i++){
      // Only dress the street side of the perimeter and spawn divider.
      if((perimeter&&i!==0)||(screen&&i!==2))continue;
      const p=pts[i],q=pts[(i+1)%pts.length],dx=q[0]-p[0],dz=q[1]-p[1],length=Math.hypot(dx,dz);if(length<2.4)continue;
      const outward=area>0?1:-1,nx=dz/length*outward,nz=-dx/length*outward;
      const cx=(p[0]+q[0])/2+nx*.045,cz=(p[1]+q[1])/2+nz*.045;
      const roof=b.y+b.h/2,base=Math.max(b.y-b.h/2,floorHeightAt({x:(p[0]+q[0])/2+nx*.25,z:(p[1]+q[1])/2+nz*.25},floors,roof));
      const clay=b.style==='kasbah',height=roof-base;
      const seed=[...(b.label??'wall')].reduce((n,c)=>(n*31+c.charCodeAt(0))>>>0,17)+i*13+Math.round(Math.abs(b.x+b.z));
      const bays:Bay[]=[];
      faces.push({i,cx,cz,nx,nz,length,roof,base,seed,bays});
      if(screen||height<5.1)continue;
      const overlaps=(x:number,y:number,halfHeight:number)=>{
        const point={x:cx+nz*x+nx*.24,z:cz-nx*x+nz*.24};
        return buildings.some(other=>other!==b&&other.y+other.h/2>y-halfHeight&&other.y-other.h/2<y+halfHeight&&footprint(point,other,.1));
      };
      // Avoid the undersides of bridges, roof openings and recessed corners.
      const clear=(x:number,y:number,margin:number)=>{
        const wx=cx+nz*x,wz=cz-nx*x;
        if(cableAnchors.some(a=>Math.hypot(a.x-wx,a.z-wz)<margin&&Math.abs(a.y-y)<1.6))return false;
        return ![x-.9,x,x+.9].some(u=>overlaps(u,y,1.4))&&floorHeightAt({x:wx+nx*.4,z:wz+nz*.4},floors,roof)<y-2.7;
      };
      const count=length<3.8?0:Math.min(8,Math.floor((length+.4)/(clay?3.8:4.15)));
      const width=Math.min(length-3.8,(count-1)*4.15);
      for(let bay=0;bay<count;bay++){
        const x=count===1?0:-width/2+bay*width/(count-1),y=roof-(clay?2.25:1.99);
        if(!clear(x,y,1.7))continue;
        const balcony=!perimeter&&height>6.7&&(bay+seed)%3===0&&!overlaps(x,y,1.62);
        bays.push({x,y,seed:seed+bay,balcony});
        if(balcony)platforms.push(balconySlab(cx+nz*x,cz-nx*x,nx,nz,y));
      }
    }
  }
  solids.push(...platforms);
  return facades;
}
