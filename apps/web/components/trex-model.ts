import * as THREE from 'three';
import {GUNDAM_NAME,TREX_RULES,type Solid,type Trex} from '@sirocco/shared';
import {WorldArt,disposeGroup} from './world';
import {buildGundam as buildTrex,poseGundam as poseTrex} from './gundam-model';
// Keep the existing multiplayer event/API names compatible with open clients.
export {buildTrex,poseTrex};

export class TrexModels {
 private models=new Map<string,{root:THREE.Group;bar:THREE.Sprite;canvas:HTMLCanvasElement;texture:THREE.CanvasTexture;hp:number;steps:number;previous:THREE.Vector3;lastStep:number}>();
 constructor(private art:WorldArt,private scene:THREE.Scene){}
 update(creatures:Trex[],time:number,dt:number,camera:THREE.Camera,step:(point:Trex)=>void,solids:Solid[]=[]){
  for(const trex of creatures){let entry=this.models.get(trex.id);if(!entry){const root=buildTrex(this.art),canvas=document.createElement('canvas');canvas.width=256;canvas.height=64;const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;const bar=new THREE.Sprite(new THREE.SpriteMaterial({map:texture,transparent:true,depthWrite:false}));bar.scale.set(2,.5,1);bar.position.y=4.3;root.add(bar);this.scene.add(root);entry={root,bar,canvas,texture,hp:-1,steps:0,previous:new THREE.Vector3(trex.x,trex.y,trex.z),lastStep:0};this.models.set(trex.id,entry);}
   const {root}=entry;root.position.lerp(new THREE.Vector3(trex.x,trex.y,trex.z),Math.min(1,dt*22));if(entry.hp===-1||trex.hp<=0){root.position.set(trex.x,trex.y,trex.z);root.rotation.y=trex.yaw;}else root.rotation.y+=Math.atan2(Math.sin(trex.yaw-root.rotation.y),Math.cos(trex.yaw-root.rotation.y))*Math.min(1,dt*16);
   const distance=root.position.distanceTo(entry.previous);entry.previous.copy(root.position);if(trex.hp>0&&distance<2){entry.steps+=distance;if(entry.steps>1.4&&time-entry.lastStep>200){entry.steps%=1.4;entry.lastStep=time;step(trex);}}
   if(entry.hp!==trex.hp){entry.hp=trex.hp;const c=entry.canvas.getContext('2d')!;c.clearRect(0,0,256,64);c.fillStyle='rgba(18,24,18,.8)';c.fillRect(0,0,256,64);c.fillStyle='#eee6ce';c.font='bold 24px sans-serif';c.textAlign='center';c.fillText(`${GUNDAM_NAME} · ${trex.hp} / ${TREX_RULES.hp}`,128,28);c.fillStyle='#652f22';c.fillRect(8,42,240,13);c.fillStyle='#df9256';c.fillRect(8,42,240*trex.hp/TREX_RULES.hp,13);entry.texture.needsUpdate=true;}
   entry.bar.visible=trex.hp>0&&trex.hp<TREX_RULES.hp&&root.position.distanceTo(camera.position)<35;poseTrex(root,trex,time,dt,solids);
  }
  for(const [id,entry] of this.models)if(!creatures.some(t=>t.id===id)){disposeGroup(entry.root);entry.texture.dispose();entry.bar.material.dispose();this.models.delete(id);}
 }
 clear(){for(const entry of this.models.values()){disposeGroup(entry.root);entry.texture.dispose();entry.bar.material.dispose();}this.models.clear();}
}
