import type {Solid} from './index';

export const RADIUS=.34;
/** Circle/footprint test supports the hand-authored concave building outlines. */
export function footprint(p:{x:number;z:number},b:Solid,r=RADIUS):boolean {
  // A connected terrain surface supports the foot centre. Testing a neighbouring
  // patch's extended plane at the foot-circle edge would recreate small ledges.
  if(b.topPlane&&b.kind==='floor')r=Math.min(r,.001);
  if(p.x+r<=b.x-b.w/2||p.x-r>=b.x+b.w/2||p.z+r<=b.z-b.d/2||p.z-r>=b.z+b.d/2)return false;
  if(!b.polygon)return true;
  let inside=false;const pts=b.polygon;
  for(let i=0,j=pts.length-1;i<pts.length;j=i++){
    const [ax,az]=pts[j],[bx,bz]=pts[i];
    if((az>p.z)!==(bz>p.z)&&p.x<(bx-ax)*(p.z-az)/(bz-az)+ax)inside=!inside;
    const dx=bx-ax,dz=bz-az,t=Math.max(0,Math.min(1,((p.x-ax)*dx+(p.z-az)*dz)/(dx*dx+dz*dz)));
    if(r>0&&(p.x-ax-t*dx)**2+(p.z-az-t*dz)**2<r*r)return true;
  }
  return inside;
}
export function solidTop(b:Solid,p:{x:number;z:number}){
  if(b.topPlane)return b.topPlane.offset+b.topPlane.x*p.x+b.topPlane.z*p.z;
  if(!b.ramp)return b.y+b.h/2;
  const size=b.ramp.axis==='x'?b.w:b.d;
  const t=Math.max(0,Math.min(1,(p[b.ramp.axis]-b[b.ramp.axis]+size/2)/size));
  return b.ramp.from+(b.ramp.to-b.ramp.from)*t;
}
export function floorHeightAt(p:{x:number;z:number},solids:Solid[],ceiling=Infinity){
  let y=-Infinity;for(const b of solids)if(b.kind==='floor'&&footprint(p,b,.001)){const h=solidTop(b,p);if(h<=ceiling)y=Math.max(y,h);}return y===-Infinity?0:y;
}
