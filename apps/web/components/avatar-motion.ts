import {reloadTilt,suitCarry} from './suit-motion';
import * as THREE from 'three';
import {poseWonderWomanSkirt} from './wonder-woman-skirt';
import {isGun,isSidearm,type Equipment} from '@sirocco/shared';
import {animateHands,type HeldPose} from './held-equipment';
import {poseAvatarBody} from './avatar-body-pose';
import {Locomotion} from './locomotion';
import {StanceMotion} from './stance-motion';

type MotionState={gait:Locomotion;stance:StanceMotion;helmet?:THREE.Object3D;hair?:THREE.Object3D};
const motions=new WeakMap<THREE.Group,MotionState>();
export function resetAvatarMotion(model:THREE.Group){motions.delete(model);}
/** Animate the actual world body before any camera (including a mirror) renders it. */
export function animateAvatarMotion(model:THREE.Group,kind:Equipment,pose:HeldPose,dt:number,grounded:boolean,pitch=0,movement:{crouched?:boolean;vy?:number;climbing?:string}={}){
 let motion=motions.get(model);if(!motion){motion={gait:new Locomotion(),stance:new StanceMotion(),helmet:model.getObjectByName('helmetPivot'),hair:model.getObjectByName('hairSwing')};motions.set(model,motion);}
 const gait=motion.gait.update(model.position,model.rotation.y,dt,grounded,!!movement.crouched,!!movement.climbing);
 const stance=motion.stance.update(dt,grounded,!!movement.crouched,movement.vy??0),{lean,roll,twist}=poseAvatarBody(model,stance,gait.phase,gait.weight,gait);
 if(motion.helmet){
  // Keep the gaze on the aim line while the torso rolls under it. A short
  // glance follows the supporting hand during the equipment transfer.
  const glance=pose.reduceMotion?0:reloadTilt(pose.reload);
  const nod=THREE.MathUtils.clamp(pitch*.68-lean*.85,-.47,.52)-glance*.17;
  motion.helmet.rotation.set(motion.hair?THREE.MathUtils.clamp(nod,-.31,.38):nod,-twist*.88-glance*.07,-roll*.8+.03*glance);
  if(motion.hair){
   const weight=pose.reduceMotion?0:gait.weight;
   const trail=weight*(.045+.06*gait.run)+(pose.reduceMotion?0:stance.air*.05);
   motion.hair.rotation.set(-trail,twist*.25,Math.sin(gait.phase-.55)*.042*weight);
  }
 }
 poseWonderWomanSkirt(model);
 const held=model.getObjectByName('equippedWeapon') as THREE.Group|undefined;if(!held)return;
 const rest=held.userData.restPosition as THREE.Vector3,rotation=held.userData.restQuaternion as THREE.Quaternion;
 if(rest&&rotation){
  const sway=pose.reduceMotion?0:gait.weight,offset=held.userData.motionOffset??=new THREE.Vector3(),turn=held.userData.motionRotation??=new THREE.Quaternion();
  // The torso already follows the feet. Add only the slower carry motion.
  // A shouldered carry already sits high. The full crouch lift would raise
  // the support elbow above the shoulder as the torso tips forward.
  const shouldered=model.userData.avatar==='wonder-woman'&&isGun(kind)&&!isSidearm(kind);
  offset.set(0,(shouldered?.045:.16)*stance.crouch+.025*stance.landing,-.015*stance.crouch);
  const carry=motion.helmet?suitCarry(gait,stance,pose.reload,pose.reduceMotion):undefined;
  if(carry){offset.x+=carry.x;offset.y+=carry.y;offset.z+=carry.z;}
  if(model.userData.avatar==='wonder-woman'&&kind==='bomb')offset.z=Math.min(0,offset.z);
  turn.setFromEuler(new THREE.Euler(THREE.MathUtils.clamp(pitch,-.8,.8)*.55-lean+(carry?.pitch??0),-twist*.8,-roll*.75+(carry?.roll??Math.sin(gait.phase)*.006*sway)));
 }
 animateHands(held,kind,pose);
 // Reflector renders from onBeforeRender, so no stale arm matrices reach its camera.
 model.updateWorldMatrix(true,true);
}
