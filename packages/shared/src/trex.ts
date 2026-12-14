import type {Vec3,HitZone} from './index';

export const GUNDAM_NAME='RX-78-2';
// Legacy entity identifiers remain on the wire; this slot now renders the Gundam.
export const TREX_RULES={hp:1000,limit:3,radius:.65,height:3.7,walkSpeed:2.1,huntSpeed:4.8,biteRange:3.1,biteDamage:65,biteInterval:1300,windup:360,attackMs:720,corpseMs:6000} as const;
export interface Trex extends Vec3 {id:string;hp:number;yaw:number;state:'roam'|'hunt'|'attack'|'dead';targetId:string|null;attackAt:number;deadAt:number;}
// Oriented volumes follow the humanoid armour, helmet, limbs and carried shield.
export const TREX_HIT_VOLUMES=[
 {center:[0,2.60,0],radii:[.51,.43,.32],zone:'body'},
 {center:[0,2.05,0],radii:[.43,.29,.32],zone:'body'},
 {center:[0,3.29,-.04],radii:[.25,.25,.25],zone:'head'},
 {center:[-.255,.95,0],radii:[.23,.82,.29],zone:'body'},
 {center:[.255,.95,0],radii:[.23,.82,.29],zone:'body'},
 {center:[-.64,2.25,-.08],radii:[.25,.63,.30],zone:'body'},
 {center:[.64,2.25,-.08],radii:[.25,.63,.30],zone:'body'},
 {center:[-.92,1.98,-.35],radii:[.36,.78,.16],zone:'body'},
] as const;
export function rayTrex(origin:Vec3,direction:Vec3,trex:Trex):{distance:number;zone:HitZone}|null{
 const c=Math.cos(trex.yaw),s=Math.sin(trex.yaw),dx=origin.x-trex.x,dz=origin.z-trex.z,o=[c*dx-s*dz,origin.y-trex.y,s*dx+c*dz],d=[c*direction.x-s*direction.z,direction.y,s*direction.x+c*direction.z];let best:{distance:number;zone:HitZone}|null=null;
 for(const volume of TREX_HIT_VOLUMES){let a=0,b=0,k=-1;for(let i=0;i<3;i++){const p=(o[i]-volume.center[i])/volume.radii[i],v=d[i]/volume.radii[i];a+=v*v;b+=2*p*v;k+=p*p;}const disc=b*b-4*a*k;if(a<=0||disc<0)continue;const near=(-b-Math.sqrt(disc))/(2*a),far=(-b+Math.sqrt(disc))/(2*a);if(far<0)continue;const distance=Math.max(0,near);if(!best||distance<best.distance)best={distance,zone:volume.zone};}
 return best;
}
