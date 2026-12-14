import {MathUtils} from 'three';
import type {Gait} from './locomotion';
import type {Stance} from './stance-motion';

const {smoothstep,clamp}=MathUtils;
/** Ease into a stable hold during hand contact and settle after the return. */
export function reloadTilt(t:number){
 const grip=smoothstep(t,0,.22)*(1-smoothstep(t,.78,1));
 const transfer=smoothstep(t,.2,.45)*(1-smoothstep(t,.54,.75));
 return grip*(.82+.18*transfer);
}

/** Secondary motion follows foot contact. It only offsets the rendered rig. */
export function suitCarry(gait:Gait,stance:Stance,reload:number,reduced=false){
 const phase=gait.phase-Math.PI*gait.stance,run=gait.run,weight=reduced?0:gait.weight*(1-stance.air)*(1-.65*stance.crouch)*(1-reloadTilt(reload));
 // One shallow arc per full stride. Let the legs absorb individual footfalls.
 const push=Math.sin(phase-.5)*weight,side=Math.cos(phase-.28)*weight;
 const rise=reduced?0:stance.air*clamp(stance.vy/9.4,-1,1);
 return {
  x:-(.003+.002*run)*side,
  y:(.0016+.002*run)*push-.017*run*weight-.012*rise,
  z:.018*run*weight+.0015*push,
  pitch:-.042*run*weight+.0025*push-.032*rise,
  roll:-.025*run*weight-.005*side
 };
}
