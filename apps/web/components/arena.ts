import {reloadTilt,suitCarry} from './suit-motion';
import {IslandSharks} from './island-sharks';
import {MovementCorrection} from './movement-correction';
import {applyMapLighting} from './map-lighting';
import {TeamRadio} from './team-radio';
import {DogModels} from './dog-model';
import {Locomotion,RenderStep,firstPersonGait} from './locomotion';
import {updateWeaponFlower} from './flower-gun';
import {ShotFeedback} from './shot-feedback';
import {ShotFlight} from './shot-flight';
import {HiddenInput} from './hidden-input';
import {TrexModels} from './trex-model';
import {PlayerNames} from './player-names';
import {SpawnMirrors,mirrorAim,mirrorTraceHit} from './spawn-mirrors';
import {animateAvatarMotion,resetAvatarMotion} from './avatar-motion';
import {ImpactMarks} from './impact-marks';
import {DeadBodies} from './dead-bodies';
import {equipAvatarModel} from './avatar-equipment';
import {buildAvatar} from './avatar-models';
import {SprayMarks} from './sprays';
import * as THREE from 'three';
import {Sky} from 'three/examples/jsm/objects/Sky.js';
import type RAPIER from '@dimforge/rapier3d-compat';
import {nearbyLadder,direction,rayPlayer,rayTrex,rayDog,GRENADE_BLAST,grenadeThrowProgress,MAPS,DEFAULT_MAP,DT,WEAPONS,gunRecoil,isSidearm,move,wallDistance,plantSite,canReachBomb,neutralInput,eyeOf,eyePosition,nearestPickup,weaponLabel,isGun,type AvatarId,type Team,type MapId,type Equipment,type Motion,type Input,type Snapshot,type Player,type CombatEvent} from '@sirocco/shared';
import {tourForMap} from './map-tour';
import {solidGeometry} from './map-geometry';
import {setCaveCutaway} from './cave-preview';
import {GroundWeapons} from './ground-weapons';
import {GameAudio} from './audio';
import {FootstepTracker,LandingTracker,surfaceAt} from './combat-audio';
import {ExplosionEffects} from './explosions';
import {WorldArt,disposeGroup} from './world';
import {animateHands,type HeldPose} from './held-equipment';
import {KNIFE_SWING_MS} from './knife-swing';
import {FIRST_PERSON_SHOT_LAYER,heldPointOrigin,heldShotOrigin,weaponMuzzlePosition} from './shot-origin';
import {MUZZLE_Z} from './weapon-models';
import {firstPersonHold} from './first-person-hold';
import {StanceMotion,firstPersonStance} from './stance-motion';
import {SniperScope,BASE_FOV,scopeFov,type ScopeLevel} from './sniper-scope';
import {Spectator,spectatorPose} from './spectator';
import {animateGrenadeFlight,grenadeLeavesHand} from './grenade-flight';
export interface ArenaCallbacks {input:(i:Input)=>void;lock:(locked:boolean)=>void;board:(show:boolean)=>void;pickup:(label:string)=>void;damage:(angle:number)=>void;scope:(level:ScopeLevel)=>void;spectate?:(id:string|null)=>void;}
export class Arena {
  scene=new THREE.Scene();camera=new THREE.PerspectiveCamera(76,1,.06,350);renderer:THREE.WebGLRenderer;
  private sharks?:IslandSharks;private submergedView=false;
  private movementCorrection=new MovementCorrection();
  private viewScene=new THREE.Scene();private viewCamera=new THREE.PerspectiveCamera(65,1,.025,8);
  private scope=new SniperScope();private shownScope:ScopeLevel=0;private cycleUntil=0;
  private spectator=new Spectator();private shownSpectator:string|null=null;
  private equippedAt=0;
  private explosions:ExplosionEffects;private blastShake={start:0,duration:1,strength:0};
  private mirrors:SpawnMirrors;private appearance:AvatarId='ironman';private sprayMarks:SprayMarks;private spray=false;
  private dog=false;private dogModels:DogModels;
  private teamRadio=new TeamRadio(line=>this.audio.radio(line));
  private summon=false;private hiddenInput=new HiddenInput();private trexModels:TrexModels;
  private tourIndex:number|null=null;private impactMarks:ImpactMarks;private deadBodies=new DeadBodies();
  private art:WorldArt;private audio=new GameAudio();private world?:RAPIER.World;private physicsReady=false;private rapier?:typeof RAPIER;private physicsLoad?:Promise<void>;
  private mapId:MapId=DEFAULT_MAP;private roots=new Map<MapId,THREE.Group>();private mapRoot?:THREE.Group;
  private avatars=new Map<string,THREE.Group>();private gunModels=new Map<Equipment,THREE.Group>();private gun=new THREE.Group();private gunKind:Equipment='rifle';
  private playerNames=new PlayerNames(this.scene);
  private groundWeapons:GroundWeapons;private pickups=new Map<string,THREE.Group>();private grenadeMeshes=new Map<number,THREE.Group>();
  private bombMeshes=new Map<Team,THREE.Group>();private lastBombBeeps=new Map<Team,number>();
  private particles:{body:RAPIER.RigidBody;until:number}[]=[];
  private debrisInstances:THREE.InstancedMesh;private debrisTransform=new THREE.Object3D();
  private renderStep=new RenderStep();
  private viewGait=new Locomotion();private gaitViewer='';
  private shotFeedback=new ShotFeedback();private predictedShots:CombatEvent[]=[];
  private traces:{object:THREE.Line;until:number;flight?:ShotFlight;localWeapon?:keyof typeof MUZZLE_Z;worldWeapon?:keyof typeof MUZZLE_Z;shooter:string;mirror?:ReturnType<typeof mirrorTraceHit>}[]=[];
  private snapshots:{state:Snapshot;received:number}[]=[];private pending:Input[]=[];
  private predicted:Motion={x:0,y:0,z:0,vy:0,grounded:true,crouched:false};private keys=new Set<string>();
  private active=false;private destroyed=false;private raf=0;private last=0;private accumulator=0;private seq=0;
  private playDead=false;private yaw=0;private pitch=0;private fire=false;private grenadePress=false;private reload=false;private jump=false;private interact=false;private weapon:Equipment='rifle';
  private id='';private snap?:Snapshot;private flash:THREE.Mesh;private flashUntil=0;private recoil=0;private swingStarted=-Infinity;private reverseSlash=true;private hurtUntil=0;
  private localSteps=new FootstepTracker();private localLanding=new LandingTracker();private remoteLanding=new Map<string,LandingTracker>();private lastBeat=0;private remoteStep=new Map<string,FootstepTracker>();private prompt='';private stanceMotion=new StanceMotion();
  private observer:ResizeObserver;private reduceMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
  constructor(private canvas:HTMLCanvasElement,private callbacks:ArenaCallbacks,initialMap:MapId=DEFAULT_MAP){
    this.renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});this.renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));
    this.renderer.localClippingEnabled=true;this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=THREE.PCFShadowMap;this.renderer.outputColorSpace=THREE.SRGBColorSpace;this.renderer.toneMapping=THREE.ACESFilmicToneMapping;this.renderer.toneMappingExposure=.95;
    this.sprayMarks=new SprayMarks(this.scene);this.impactMarks=new ImpactMarks(this.scene);
    this.explosions=new ExplosionEffects(this.scene,this.reduceMotion);
    this.art=new WorldArt(this.renderer);this.groundWeapons=new GroundWeapons(this.art,this.scene);this.trexModels=new TrexModels(this.art,this.scene);this.dogModels=new DogModels(this.art,this.scene);this.mirrors=new SpawnMirrors(this.art,this.scene);this.scene.fog=new THREE.Fog('#d5cbb4',120,280);
    this.debrisInstances=new THREE.InstancedMesh(new THREE.BoxGeometry(.05,.05,.05),this.art.trim,64);this.debrisInstances.name='combatDebris';this.debrisInstances.count=0;this.debrisInstances.instanceMatrix.setUsage(THREE.DynamicDrawUsage);this.debrisInstances.castShadow=this.debrisInstances.receiveShadow=true;this.debrisInstances.frustumCulled=false;this.scene.add(this.debrisInstances);
    const sky=new Sky();sky.name='arenaSky';sky.scale.setScalar(350);const u=sky.material.uniforms;u.turbidity.value=5;u.rayleigh.value=1.4;u.mieCoefficient.value=.005;u.mieDirectionalG.value=.8;u.sunPosition.value.set(-35,42,28);this.scene.add(sky);
    const ambient=new THREE.HemisphereLight('#d4e3ed','#96846b',.85);ambient.name='arenaAmbient';this.scene.add(ambient);const sun=new THREE.DirectionalLight('#fff0d8',3.1);sun.name='arenaSun';sun.position.set(-60,95,45);sun.castShadow=true;sun.shadow.radius=2;sun.shadow.mapSize.set(4096,4096);Object.assign(sun.shadow.camera,{left:-80,right:80,top:80,bottom:-80,near:1,far:230});sun.shadow.camera.updateProjectionMatrix();sun.shadow.normalBias=.035;sun.shadow.bias=-.0002;this.scene.add(sun);
    const pmrem=new THREE.PMREMGenerator(this.renderer);const environmentScene=new THREE.Scene();const environmentSky=sky.clone();environmentScene.add(environmentSky);const env=pmrem.fromScene(environmentScene,.04);this.scene.environment=env.texture;this.scene.environmentIntensity=.12;this.art.textures.push(env.texture);pmrem.dispose();
    this.camera.rotation.order='YXZ';this.camera.layers.enable(FIRST_PERSON_SHOT_LAYER);this.scene.add(this.camera);this.gun.scale.setScalar(.75);this.gun.position.set(.22,-.23,-.74);this.viewScene.add(this.gun);this.viewScene.add(new THREE.HemisphereLight('#dce8ef','#60513d',1.6));const handLight=new THREE.DirectionalLight('#ffedce',2.5);handLight.name='handFill';handLight.position.set(-2,4,3);this.viewScene.add(handLight);this.viewScene.environment=env.texture;this.viewScene.environmentIntensity=.45;this.gun.visible=false;
    this.flash=new THREE.Mesh(new THREE.ConeGeometry(.08,.24,6),new THREE.MeshBasicMaterial({color:'#fff1aa',transparent:true,opacity:.9}));this.flash.rotation.x=-Math.PI/2;this.flash.position.set(0,.035,-.7);this.flash.visible=false;this.gun.add(this.flash);
    this.setMap(initialMap);
    this.observer=new ResizeObserver(()=>this.resize());this.observer.observe(canvas);this.resize();
    document.addEventListener('keydown',this.keydown);document.addEventListener('keyup',this.keyup);document.addEventListener('mousemove',this.mousemove);document.addEventListener('mousedown',this.mousedown);document.addEventListener('mouseup',this.mouseup);this.canvas.addEventListener('contextmenu',this.contextmenu);document.addEventListener('pointerlockchange',this.lockchange);window.addEventListener('blur',this.blur);
    this.raf=requestAnimationFrame(this.frame);
  }
  preview(index:number|null){this.tourIndex=index;}
  setMap(mapId:MapId){
    if(this.mapRoot&&this.mapId===mapId)return;this.groundWeapons.clear();this.dogModels.clear();this.trexModels.clear();this.playerNames.clear();this.sprayMarks.clear();this.impactMarks.clear();this.deadBodies.clear();this.explosions.clear();for(const mesh of this.grenadeMeshes.values())disposeGroup(mesh);this.grenadeMeshes.clear();for(const mesh of this.bombMeshes.values())mesh.visible=false;this.lastBombBeeps.clear();this.mapId=mapId;this.sharks?.reset();this.submergedView=false;this.audio.underwater=false;if(mapId==='island'&&!this.sharks){this.sharks=new IslandSharks(this.art);this.scene.add(this.sharks.root);}this.renderer.toneMappingExposure=applyMapLighting(this.scene,this.viewScene,mapId);this.mapRoot?.removeFromParent();let root=this.roots.get(mapId);if(!root){root=this.art.build(mapId);this.roots.set(mapId,root);}this.mapRoot=root;if(mapId==='caverns')root.userData.caveCutaway=undefined;this.scene.add(root);this.mirrors.setMap(mapId);
    for(const mesh of this.pickups.values())disposeGroup(mesh);this.pickups.clear();
    for(const p of MAPS[mapId].pickups){const g=new THREE.Group(),gun=this.art.weapon(p.weapon,false);gun.scale.setScalar(.8);gun.rotation.z=Math.PI/2;g.add(gun);const ring=new THREE.Mesh(new THREE.TorusGeometry(.48,.018,6,32),new THREE.MeshBasicMaterial({color:'#e9b065'}));ring.rotation.x=Math.PI/2;ring.position.y=-.35;g.add(ring);g.position.set(p.x,p.y+.8,p.z);g.userData.floor=p.y;this.scene.add(g);this.pickups.set(p.id,g);}
    if(this.physicsReady)this.resetPhysics();
  }
  private loadPhysics(){
    if(!this.physicsLoad)this.physicsLoad=import('@dimforge/rapier3d-compat').then(async module=>{const physics=module.default;await physics.init();if(this.destroyed)return;this.rapier=physics;this.physicsReady=true;this.resetPhysics();}).catch(()=>{this.physicsLoad=undefined;});
    return this.physicsLoad;
  }
  private resetPhysics(){this.particles=[];this.debrisInstances.count=0;this.world?.free();this.world=new this.rapier!.World({x:0,y:-18,z:0});for(const b of MAPS[this.mapId].solids){if(b.style==='water')continue;if(b.polygon||b.ramp){const geometry=solidGeometry(b);const positions=new Float32Array(geometry.attributes.position.array),indices=geometry.index?new Uint32Array(geometry.index.array):Uint32Array.from({length:positions.length/3},(_,i)=>i);this.world.createCollider(this.rapier!.ColliderDesc.trimesh(positions,indices));geometry.dispose();}else this.world.createCollider(this.rapier!.ColliderDesc.cuboid(b.w/2,b.h/2,b.d/2).setTranslation(b.x,b.y,b.z));}this.world.createCollider(this.rapier!.ColliderDesc.cuboid(90,.1,90).setTranslation(0,MAPS[this.mapId].water?(MAPS[this.mapId].water!.bed??-3.5)-.2:-.1,0));this.world.step();}
  private setGun(kind:Equipment){if(this.gunModels.size&&this.gunKind===kind)return;this.gunKind=kind;this.swingStarted=-Infinity;this.reverseSlash=true;this.equippedAt=performance.now();for(const m of this.gunModels.values())m.visible=false;let m=this.gunModels.get(kind);if(!m){m=this.art.weapon(kind,true,false,this.appearance);this.gunModels.set(kind,m);this.gun.add(m);}m.visible=true;const muzzle=isGun(kind)?m.getObjectByName('muzzle'):undefined;if(muzzle){muzzle.add(this.flash);this.flash.position.set(0,0,-.10);}else{this.gun.add(this.flash);this.flash.position.set(0,.035,-.7);}this.resetScope();}
  private resize(){const r=this.canvas.getBoundingClientRect();this.renderer.setSize(r.width,r.height,false);this.camera.aspect=r.width/r.height;this.camera.updateProjectionMatrix();this.viewCamera.aspect=r.width/r.height;this.viewCamera.updateProjectionMatrix();}
  private resetScope(){this.scope.reset();if(this.shownScope){this.shownScope=0;this.callbacks.scope(0);}this.camera.fov=BASE_FOV;this.camera.updateProjectionMatrix();}
  private canAct(){return this.active&&this.snap?.phase==='playing'&&!!this.snap.players.find(p=>p.id===this.id)?.hp&&document.pointerLockElement===this.canvas;}
  private setAppearance(avatar:AvatarId){if(avatar===this.appearance)return;this.appearance=avatar;this.gun.add(this.flash);for(const model of this.gunModels.values())disposeGroup(model);this.gunModels.clear();this.setGun(this.weapon);}
  private syncSpectator(cycle=false){
    const target=this.snap&&(cycle?this.spectator.next(this.snap,this.id):this.spectator.sync(this.snap,this.id)),id=target?.id??null;
    if(id!==this.shownSpectator){
      this.audio.cancelReload(this.shownSpectator??this.id);this.shownSpectator=id;this.resetScope();this.recoil=0;this.flashUntil=this.cycleUntil=this.hurtUntil=0;this.swingStarted=-Infinity;this.flash.visible=false;this.stanceMotion=new StanceMotion();this.keys.clear();this.grenadePress=this.fire=this.jump=this.reload=this.interact=this.spray=this.dog=false;this.summon=false;
      this.callbacks.spectate?.(id);
    }
    return target||undefined;
  }
  private resetLife(weapon:Equipment){
    this.playDead=false;
    this.movementCorrection.reset();this.renderStep.reset();this.gaitViewer='';
    this.shotFeedback.reset();this.predictedShots=[];this.blur();this.weapon=weapon;this.pending=[];this.accumulator=0;this.recoil=0;this.flashUntil=this.cycleUntil=this.hurtUntil=0;this.swingStarted=-Infinity;this.reverseSlash=true;this.flash.visible=false;this.equippedAt=performance.now();this.stanceMotion=new StanceMotion();this.audio.cancelReload(this.id);this.callbacks.board(false);
    const hold=firstPersonHold(weapon);this.gun.position.set(...hold.position);this.gun.rotation.set(hold.pitch,hold.yaw,0);this.localSteps.reset();this.localLanding.reset();
  }
  private scopeContext(){const me=this.snap?.players.find(p=>p.id===this.id);return {weapon:this.weapon,alive:!!me?.hp,locked:document.pointerLockElement===this.canvas,reloading:!!me&&me.reloadUntil>this.snap!.time,sprinting:this.keys.has('ShiftLeft')||this.keys.has('ShiftRight'),playing:this.active&&this.snap?.phase==='playing'&&!this.playDead&&!this.predicted.playingDead};}
  start(id:string){this.teamRadio.pause();this.audio.stopRadio();void this.loadPhysics();this.spectator.reset();this.shownSpectator=null;this.callbacks.spectate?.(null);this.dogModels.clear();this.trexModels.clear();this.playerNames.clear();this.playDead=false;this.dog=false;this.summon=false;this.impactMarks.clear();this.deadBodies.clear();this.resetScope();this.localSteps.reset();this.localLanding.reset();this.remoteStep.clear();this.remoteLanding.clear();this.id=id;this.active=true;this.pending=[];this.seq=0;this.snap=undefined;this.snapshots=[];this.keys.clear();this.prompt='';}
  stop(){this.teamRadio.reset();this.spectator.reset();this.shownSpectator=null;this.callbacks.spectate?.(null);this.dogModels.clear();this.trexModels.clear();this.playerNames.clear();this.playDead=false;this.dog=false;this.summon=false;this.impactMarks.clear();this.deadBodies.clear();this.sprayMarks.clear();this.groundWeapons.clear();this.spray=false;this.grenadePress=false;this.resetScope();this.audio.stopCombat();this.localSteps.reset();this.localLanding.reset();this.remoteStep.clear();this.remoteLanding.clear();this.blastShake.strength=0;this.audio.stopExplosions();this.explosions.clear();for(const mesh of this.bombMeshes.values())mesh.visible=false;this.shotFeedback.reset();this.predictedShots=[];this.active=false;this.snap=undefined;this.gun.visible=false;this.pending=[];document.exitPointerLock();this.callbacks.pickup('');for(const a of this.avatars.values())a.visible=false;for(const g of this.grenadeMeshes.values())disposeGroup(g);this.grenadeMeshes.clear();}
  lock(){if(this.active){void this.canvas.requestPointerLock();this.audio.unlock();this.teamRadio.enter();}}
  setEffects(on:boolean){this.audio.setEnabled(on);}
  update(s:Snapshot){
    const beforeCorrection=this.predicted;
    if(s.moreFun===false)this.playDead=false;
    if(s.mapId!==this.mapId)this.setMap(s.mapId);
    const me=s.players.find(p=>p.id===this.id),old=this.snap?.players.find(p=>p.id===this.id),oldRound=this.snap?.round;
    if(this.snap&&(this.snap.matchId!==s.matchId||this.snap.round!==s.round)){this.snapshots=[];this.pending=[];this.shotFeedback.reset();this.predictedShots=[];this.updateShotTraces(Infinity);this.impactMarks.clear();this.deadBodies.clear();for(const avatar of this.avatars.values())resetAvatarMotion(avatar);this.callbacks.board(false);}
    this.impactMarks.sync(s.impacts??[],s.time);
    if(this.mapRoot)this.sprayMarks.sync(s.sprays??[],this.mapRoot);
    if(s.phase==='finished'&&this.snap?.phase!=='finished')this.audio.stopRadio();
    if(s.phase==='finished'&&this.snap?.phase!=='finished'||me?.hp===0&&old?.hp!==0)this.resetLife('rifle');
    // Infer each remote player's gait from server travel, never packet count.
    this.audio.syncReloads(new Set(s.players.filter(p=>p.hp>0&&p.reloadUntil>s.time&&s.phase==='playing').map(p=>p.id)));
    for(const p of s.players){if(p.id===this.id)continue;const steps=this.remoteStep.get(p.id)??new FootstepTracker();
      const landing=this.remoteLanding.get(p.id)??new LandingTracker();if(oldRound!==s.round){steps.reset();landing.reset();}const impact=landing.update(p,s.time,p.hp>0&&p.connected&&s.phase==='playing');this.remoteLanding.set(p.id,landing);if(impact){const at={x:p.x,y:p.y+.18,z:p.z};this.audio.land(impact.strength,at,surfaceAt(p,MAPS[this.mapId].solids,MAPS[this.mapId].water),this.soundOccluded(at));}
      const gait=steps.update(p,s.time,p.hp>0&&s.phase==='playing');
      if(gait){const at={x:p.x,y:p.y+.18,z:p.z};this.audio.step(gait.crouched,at,surfaceAt(p,MAPS[this.mapId].solids,MAPS[this.mapId].water),gait.sprint,this.soundOccluded(at));}
      this.remoteStep.set(p.id,steps);
    }
    this.snap=s;this.syncSpectator();this.snapshots.push({state:s,received:performance.now()});if(this.snapshots.length>8)this.snapshots.shift();if(!me)return;
    if(me.hp>0)this.setAppearance(me.avatar);
    const fresh=!old||old.hp<=0&&me.hp>0||old.spawnId!==me.spawnId||oldRound!==s.round||Math.hypot(old.x-me.x,old.z-me.z)>10;
    if(oldRound!==undefined&&oldRound!==s.round){this.blastShake.strength=0;this.audio.stopCombat();this.audio.stopExplosions();this.explosions.clear();}
    if(fresh){this.resetLife(me.weapon);this.yaw=me.yaw;this.pitch=me.pitch;}
    if(this.weapon==='bomb'&&!s.bombs.some(b=>b.carrierId===me.id)){this.weapon=me.weapon==='bomb'?me.primary:me.weapon;this.fire=false;}
    if(old&&(old.primary!==me.primary||old.secondary!==me.secondary))this.weapon=me.weapon;
    if(this.weapon==='grenade'&&me.hp>0&&me.grenades===0&&!me.grenadeThrow){this.weapon=me.primary;this.grenadePress=this.fire=false;this.resetScope();}
    this.seq=Math.max(this.seq,me.ack);this.pending=this.pending.filter(i=>i.seq>me.ack);this.predicted={x:me.x,y:me.y,z:me.z,vy:me.vy,grounded:me.grounded,crouched:me.crouched,climbing:me.climbing,playingDead:me.playingDead};
    if(me.hp>0)for(const i of this.pending)this.predicted=move(this.predicted,i,MAPS[this.mapId].solids,MAPS[this.mapId].ladders);
    this.movementCorrection.reconcile(beforeCorrection,this.predicted,fresh||me.hp<=0);
    this.shotFeedback.sync(me,s.time,this.pending);
    if(fresh){this.camera.position.set(me.x,me.y+eyeOf(me),me.z);}
    this.teamRadio.update(s,this.id);
    const availableRacks=new Set(s.pickups.filter(p=>!p.dropped&&p.availableAt<=s.time).map(p=>p.id));
    for(const [id,g] of this.pickups)g.visible=availableRacks.has(id);
    this.groundWeapons.sync(s.pickups);
  }
  private soundOccluded(at:THREE.Vector3|{x:number;y:number;z:number}){
    const dx=at.x-this.camera.position.x,dy=at.y-this.camera.position.y,dz=at.z-this.camera.position.z,d=Math.hypot(dx,dy,dz);
    return d>.2&&wallDistance(this.camera.position,{x:dx/d,y:dy/d,z:dz/d},MAPS[this.mapId].solids)<d-.15;
  }
  combat(e:CombatEvent,predicted=false){
    if(!predicted&&e.type==='grenade')this.teamRadio.combat(e,this.snap,this.id);
    const mine=e.shooter===this.id||e.shooter===this.spectator?.targetId,where=mine?undefined:e.from,occluded=!!where&&this.soundOccluded(where);
    if(e.impact)this.impactMarks.add(e.impact);
    if(e.type==='dogDeploy'||e.type==='dogBite'){this.audio.dog(e.from);return;}
    if(e.type==='dogDeath')return;
    if(e.type==='trexRoar'||e.type==='trexAttack'||e.type==='trexDeath'){this.audio.creature(e.type==='trexRoar'?'trex-roar':e.type==='trexAttack'?'trex-bite':'trex-death',e.from,this.soundOccluded(e.from));return;}
    if(e.type==='damage'&&e.target===this.id){this.hurtUntil=performance.now()+300;this.audio.hurt();const angle=Math.atan2(e.from.x-this.predicted.x,-(e.from.z-this.predicted.z))+this.yaw;this.callbacks.damage(angle);return;}
    if(e.type==='spray'){this.audio.spray(mine?undefined:e.to,!!(!mine&&this.soundOccluded(e.to)));return;}
    if(e.type==='flower'){this.audio.flower(where);return;}
    if(e.type==='reload'){if(isGun(e.weapon))this.audio.reload(e.weapon,e.shooter,where,occluded);return;}
    if(e.type==='bombAction'){this.audio.bombAction(where);return;}
    if(e.type==='bombPlant'){this.audio.bombPlanted(e.from);this.lastBombBeeps.clear();return;}
    if(e.type==='bombDefuse'){this.audio.bombDefused();return;}
    if(e.type==='pickup'){if(mine)this.audio.pickup();return;}
    if(e.type==='melee'){this.audio.knife(where,occluded,e.target?'player':e.impact?'wall':'air');if(mine){this.swingStarted=performance.now();this.reverseSlash=!this.reverseSlash;}return;}
    if(e.type==='grenadePrime'){this.audio.grenade(where);return;}
    if(e.type==='grenade'){this.audio.grenadeThrow(where);return;}
    if(e.type==='explosion'){
      const kind=e.weapon==='bomb'?'bomb':'grenade',dx=e.from.x-this.camera.position.x,dy=e.from.y-this.camera.position.y,dz=e.from.z-this.camera.position.z,distance=Math.hypot(dx,dy,dz),now=performance.now();
      const occluded=distance>.1&&wallDistance(this.camera.position,{x:dx/distance,y:dy/distance,z:dz/distance},MAPS[this.mapId].solids)<distance-.2;
      this.audio.explode(e.from,kind,occluded);this.explosions.spawn(e.from,kind,now,MAPS[this.mapId].solids);
      const strength=(kind==='bomb'?.045:.03)*Math.max(0,1-distance/(kind==='bomb'?35:GRENADE_BLAST.radius*2))*(occluded?.4:1);
      if(strength>0)this.blastShake={start:now,duration:kind==='bomb'?2400:1100,strength};
      this.debris(e.from,{x:0,y:1,z:0},kind==='bomb'?24:14,kind==='bomb'?2:1.1);return;
    }
    if(e.type!=='shot'||!isGun(e.weapon))return;
    const confirmed=!predicted&&e.shooter===this.id&&this.shotFeedback?.confirm(e);
    if(!confirmed){
    const shotWeapon=e.weapon;
    this.audio.shot(e.weapon,where,occluded);if(mine){this.flash.visible=true;this.flashUntil=performance.now()+55;this.recoil=gunRecoil(e.weapon);this.flash.scale.setScalar(e.weapon==='m4a1s'?.4:1);this.cycleUntil=performance.now()+(e.weapon==='marksman'?550:130);}
    const localWeapon=mine&&this.gunKind===e.weapon&&this.gunModels.has(e.weapon)?e.weapon:undefined;
    let mirror=mirrorTraceHit(this.mapId,e.from,e.to);
    if(mirror&&mine&&predicted){
      // Movement smoothing can put the rendered eye behind the simulation.
      // Use the crosshair on this same panel for both cosmetic streaks.
      const screen=mirrorAim(this.mapId,this.camera.position,this.camera.getWorldDirection(new THREE.Vector3()));
      if(screen?.weight===1&&screen.normal.equals(mirror.normal))mirror=screen;
    }
    const target=mirror?.point??new THREE.Vector3().copy(e.to);
    const addTrace=(origin:THREE.Vector3,layer:number,viewWeapon?:keyof typeof MUZZLE_Z)=>{
      const line=new THREE.Line(new THREE.BufferGeometry().setFromPoints([origin,target]),new THREE.LineBasicMaterial({color:e.team==='red'?'#ffc58a':'#d6e8ed',transparent:true,opacity:.65}));
      line.layers.set(layer);this.scene.add(line);this.traces.push({object:line,until:Infinity,localWeapon:viewWeapon,worldWeapon:viewWeapon?undefined:shotWeapon,shooter:e.shooter,mirror});
    };
    if(localWeapon)addTrace(heldShotOrigin(this.gunModels.get(localWeapon)!,localWeapon,this.viewCamera,this.camera),FIRST_PERSON_SHOT_LAYER,localWeapon);
    const worldHeld=this.avatars.get(e.shooter)?.getObjectByName('equippedWeapon');
    addTrace(worldHeld?weaponMuzzlePosition(worldHeld,e.weapon):new THREE.Vector3(e.from.x,e.from.y,e.from.z),mine?1:0);
    }
    if(!predicted&&this.world){const d={x:e.to.x-e.from.x,y:e.to.y-e.from.y,z:e.to.z-e.from.z},len=Math.hypot(d.x,d.y,d.z);if(len<.1)return;d.x/=len;d.y/=len;d.z/=len;const hit=this.world.castRayAndGetNormal(new this.rapier!.Ray(e.from,d),len+.2,true);if(hit)this.debris({x:e.from.x+d.x*hit.timeOfImpact+hit.normal.x*.12,y:e.from.y+d.y*hit.timeOfImpact+hit.normal.y*.12,z:e.from.z+d.z*hit.timeOfImpact+hit.normal.z*.12},hit.normal,3);}
  }
  private updateShotTraces(now:number){
    this.traces=this.traces.filter(trace=>{if(now<trace.until)return true;trace.object.removeFromParent();trace.object.geometry.dispose();(trace.object.material as THREE.Material).dispose();return false;});
    // Capture the muzzle once after this frame's animation. A released bullet
    // must never follow a later turn, step, recoil or weapon switch.
    for(const trace of this.traces){
      const viewed=trace.shooter===(this.spectator?.targetId??this.id);
      if(trace.localWeapon)trace.object.visible=viewed;
      else trace.object.layers.set(viewed?1:0);
      if(!trace.flight){
        let origin:THREE.Vector3;
        if(trace.localWeapon){
          const model=this.gunModels.get(trace.localWeapon);
          origin=model?heldShotOrigin(model,trace.localWeapon,this.viewCamera,this.camera):new THREE.Vector3().fromBufferAttribute(trace.object.geometry.attributes.position,0);
        }else{
          const held=this.avatars.get(trace.shooter)?.getObjectByName('equippedWeapon');
          origin=held?weaponMuzzlePosition(held,trace.worldWeapon!):new THREE.Vector3().fromBufferAttribute(trace.object.geometry.attributes.position,0);
        }
        const target=trace.mirror?.point??new THREE.Vector3().fromBufferAttribute(trace.object.geometry.attributes.position,1);
        if(trace.mirror){
          const {normal}=trace.mirror;
          if(trace.localWeapon){
            // The viewmodel is a separate overlay. Move its projected origin
            // along the same camera ray so it cannot start behind the mirror.
            const eye=this.camera.getWorldPosition(new THREE.Vector3());
            const forward=this.camera.getWorldDirection(new THREE.Vector3());
            const gap=eye.dot(normal)-target.dot(normal);
            const depth=target.dot(forward)-eye.dot(forward);
            origin.sub(eye);
            // At an oblique angle the side of the screen can be farther
            // away than the hit even when both are in front of the glass.
            if(gap>0&&depth>0){
              const fraction=Math.max(-origin.dot(normal)/gap,origin.dot(forward)/depth);
              if(fraction>.9)origin.multiplyScalar(.9/fraction);
            }
            origin.add(eye);
          }else if(origin.dot(normal)<=target.dot(normal)){
            // The reflected socket is inside the wall. There is no visible
            // segment on this side of the glass, even after a camera switch.
            origin.copy(target);trace.object.visible=false;
          }
        }
        trace.flight=new ShotFlight(origin,target,now);trace.until=trace.flight.until;
      }
      trace.flight.write(trace.object.geometry,now);
      (trace.object.material as THREE.LineBasicMaterial).opacity=.65*Math.min(1,(trace.until-now)/20);
    }
  }
  private predictShot(input:Input,me:Player,now:number){
    const weapon=this.shotFeedback.predict(input,now);if(!weapon||!this.snap)return;
    const from={x:this.predicted.x,y:this.predicted.y+eyeOf(this.predicted),z:this.predicted.z},dir=direction(input.yaw,input.pitch);
    let distance=Math.min(150,wallDistance(from,dir,MAPS[this.mapId].solids));
    for(const p of this.snap.players){if(p.id===this.id||p.hp<=0)continue;const hit=rayPlayer(from,dir,p);if(hit)distance=Math.min(distance,hit.distance);}
    for(const t of this.snap.trexes??[]){if(t.hp<=0)continue;const hit=rayTrex(from,dir,t);if(hit)distance=Math.min(distance,hit.distance);}
    for(const dog of this.snap.dogs??[]){if(dog.hp<=0)continue;const hit=rayDog(from,dir,dog);if(hit)distance=Math.min(distance,hit.distance);}
    this.predictedShots.push({id:-input.seq,type:'shot',shooter:this.id,team:me.team,weapon,from,to:{x:from.x+dir.x*distance,y:from.y+dir.y*distance,z:from.z+dir.z*distance},inputSeq:input.seq,spawnId:me.spawnId});
  }

  private debris(point:{x:number;y:number;z:number},normal:{x:number;y:number;z:number},count:number,blast=0){if(!this.world||this.particles.length>54)return;for(let j=0;j<count&&this.particles.length<64;j++){const angle=Math.random()*Math.PI*2,speed=blast?(2+Math.random()*8)*Math.sqrt(blast):0;const body=this.world.createRigidBody(this.rapier!.RigidBodyDesc.dynamic().setTranslation(point.x,point.y,point.z).setLinvel(blast?Math.cos(angle)*speed:normal.x*(1+j)+(Math.random()-.5)*2,blast?2+Math.random()*8:2+j*.3,blast?Math.sin(angle)*speed:normal.z*(1+j)+(Math.random()-.5)*2));this.world.createCollider(this.rapier!.ColliderDesc.cuboid(.025,.025,.025).setRestitution(.2),body);this.particles.push({body,until:performance.now()+(blast?2200+blast*700:1100)});}}
  private avatar(p:Player,weapon:Equipment=p.weapon){
    let g=this.avatars.get(p.id);
    if(g&&g.userData.avatar!==(p.avatar??'ironman')){disposeGroup(g);this.avatars.delete(p.id);g=undefined;}
    if(g){if(g.userData.weapon!==weapon){const old=g.getObjectByName('equippedWeapon');if(old)disposeGroup(old);this.equipAvatar(g,weapon,p.avatar);g.userData.firstPersonHidden=undefined;}return g;}
    g=buildAvatar(this.art,p.avatar??'ironman',p.team);
    this.equipAvatar(g,weapon,p.avatar);g.traverse(o=>{if(o instanceof THREE.Mesh)o.castShadow=true;});this.avatars.set(p.id,g);this.scene.add(g);return g;
  }
  private equipAvatar(group:THREE.Group,weapon:Equipment,avatar:AvatarId='ironman'){equipAvatarModel(this.art,group,weapon,avatar);}
  private frame=(now:number)=>{
    if(this.destroyed)return;const dt=Math.min((now-this.last)/1000||0,.1);this.last=now;
    if(this.active&&this.snap){
      const me=this.snap.players.find(p=>p.id===this.id),locked=document.pointerLockElement===this.canvas,solids=MAPS[this.mapId].solids;
      const spectated=this.snap.players.find(p=>p.id===this.spectator.targetId),viewPlayer=spectated??me,viewWeapon=spectated?.weapon??(me?.grenadeThrow&&!me.grenadeThrow.released?'grenade':this.weapon),viewMotion=spectated??this.predicted;
      const renderTime=now-100;let a=this.snapshots[0],b=this.snapshots.at(-1)!;for(let j=1;j<this.snapshots.length;j++)if(this.snapshots[j].received>=renderTime){a=this.snapshots[j-1];b=this.snapshots[j];break;}const t=a&&b?THREE.MathUtils.clamp((renderTime-a.received)/Math.max(1,b.received-a.received),0,1):1;
      const before=spectated&&(a?.state.players.find(p=>p.id===spectated.id)??spectated),after=spectated&&(b?.state.players.find(p=>p.id===spectated.id)??spectated),viewPose=before&&after?spectatorPose(before,after,t):undefined;
      this.accumulator=Math.min(this.accumulator+dt,DT*3);
      while(this.accumulator>=DT){this.accumulator-=DT;const live=!!locked&&!!me&&me.hp>0&&this.snap.phase==='playing';
        const i:Input={...neutralInput(),seq:++this.seq,spawnId:me?.spawnId,scope:live&&this.scope.level?this.scope.level:undefined,forward:live?Number(this.keys.has('KeyW'))-Number(this.keys.has('KeyS')):0,strafe:live?Number(this.keys.has('KeyD'))-Number(this.keys.has('KeyA')):0,yaw:this.yaw,pitch:this.pitch,jump:live&&this.jump,sprint:live&&(this.keys.has('ShiftLeft')||this.keys.has('ShiftRight')),fire:live&&(this.fire||this.weapon==='grenade'&&this.grenadePress),reload:live&&this.reload,weapon:this.weapon,playDead:this.snap.moreFun!==false&&this.playDead,crouch:live&&(this.keys.has('ControlLeft')||this.keys.has('ControlRight')),summon:live&&this.summon,dog:live&&this.dog,spray:live&&this.spray,interact:live&&(this.interact||this.keys.has('KeyE'))};
        this.grenadePress=this.jump=this.reload=this.interact=this.spray=this.dog=false;this.summon=false;
        const beforeStep=this.predicted;
        if(me?.hp&&this.snap.phase==='playing')this.predicted=move(this.predicted,i,solids,MAPS[this.mapId].ladders);
        this.renderStep.record(beforeStep,this.predicted);
        this.pending.push(i);if(this.pending.length>90)this.pending.shift();if(me&&this.snap.phase==='playing')this.predictShot(i,me,now);this.callbacks.input(i);
        const gait=this.localSteps.update(this.predicted,this.seq*DT*1000,!!me?.hp&&this.snap.phase==='playing');
        const impact=this.localLanding.update(this.predicted,this.seq*DT*1000,!!me?.hp&&this.snap.phase==='playing');if(impact)this.audio.land(impact.strength,undefined,surfaceAt(this.predicted,solids,MAPS[this.mapId].water));
        if(gait)this.audio.step(gait.crouched,undefined,surfaceAt(this.predicted,solids,MAPS[this.mapId].water),gait.sprint);
      }
      const hurt=Math.max(0,(this.hurtUntil-now)/300),shake=this.reduceMotion?0:this.blastShake.strength*Math.max(0,1-(now-this.blastShake.start)/this.blastShake.duration)**2;
      this.movementCorrection.advance(dt);const cameraMotion=this.movementCorrection.position(this.predicted,solids);
      const cameraEye=eyePosition(cameraMotion);
      if(viewPose)this.camera.position.set(viewPose.x,viewPose.y,viewPose.z);
      else this.camera.position.lerp(new THREE.Vector3(cameraEye.x,me?.hp?cameraEye.y:cameraMotion.y+.55,cameraEye.z),Math.min(1,dt*22));
      this.camera.rotation.set((viewPose?.pitch??this.pitch)+(this.reduceMotion?0:this.recoil*.32+hurt*.035)+Math.sin(now*.043)*shake,(viewPose?.yaw??this.yaw)+Math.sin(now*.037)*shake*.55,this.reduceMotion?0:Math.sin(now*.06)*hurt*.012+Math.sin(now*.051)*shake*.5);
      this.audio.listener={x:this.camera.position.x,y:this.camera.position.y,z:this.camera.position.z};this.audio.yaw=viewPose?.yaw??this.yaw;
      const gaitViewer=`${viewPlayer?.id}:${viewPlayer?.spawnId}`;if(this.gaitViewer!==gaitViewer){this.gaitViewer=gaitViewer;this.viewGait=new Locomotion();}
      const localTravel=this.renderStep.sample(cameraMotion,this.accumulator/DT);
      const gait=this.viewGait.update(viewPose??localTravel,viewPose?.yaw??this.yaw,dt,viewMotion.grounded,!!viewMotion.crouched,!!viewMotion.climbing),steps=firstPersonGait(gait,this.reduceMotion);
      if(me&&me.hp>0&&me.hp<=30&&now-this.lastBeat>1150){this.audio.heartbeat();this.lastBeat=now;}
      if(viewPlayer)this.setAppearance(viewPlayer.avatar);this.setGun(viewWeapon);const scopeLevel=spectated?(viewWeapon==='marksman'?spectated.scope??0:0):this.scope.sync(this.scopeContext());if(scopeLevel!==this.shownScope){this.shownScope=scopeLevel;this.callbacks.scope(scopeLevel);}
      const targetFov=scopeFov(scopeLevel);this.camera.fov=this.reduceMotion?targetFov:THREE.MathUtils.lerp(this.camera.fov,targetFov,Math.min(1,dt*22));if(Math.abs(this.camera.fov-targetFov)<.01)this.camera.fov=targetFov;this.camera.updateProjectionMatrix();
      this.gun.visible=!viewMotion.playingDead&&!scopeLevel&&!!viewPlayer?.hp&&this.snap.phase==='playing'&&(!(viewWeapon==='grenade'&&viewPlayer.grenades===0)||!!viewPlayer.grenadeThrow);
      this.recoil=Math.max(0,this.recoil-dt*.38);
      const slashProgress=viewWeapon==='knife'?THREE.MathUtils.clamp((now-this.swingStarted)/KNIFE_SWING_MS,0,1):1;
      const reloadProgress=viewPlayer&&isGun(viewWeapon)&&viewPlayer.reloadUntil>this.snap.time?THREE.MathUtils.clamp(1-(viewPlayer.reloadUntil-this.snap.time)/WEAPONS[viewWeapon].reload,0,1):0;
      const simulationRenderTime=this.snap.time+now-(this.snapshots.at(-1)?.received??now),throwProgress=grenadeThrowProgress(viewPlayer?.grenadeThrow,simulationRenderTime);
      const planting=this.snap.bombs.find(b=>b.action?.kind==='plant'&&b.action.playerId===viewPlayer?.id)?.action;
      const plantProgress=planting?THREE.MathUtils.clamp((this.snap.time-planting.startedAt)/(planting.completeAt-planting.startedAt),0,1):0;
      const draw=this.reduceMotion?0:Math.max(0,1-(now-this.equippedAt)/240);
      const hold=firstPersonHold(viewWeapon),state=this.stanceMotion.update(dt,viewMotion.grounded,!!viewMotion.crouched,viewMotion.vy),stance=firstPersonStance(state,this.reduceMotion);
      const carry=['ironman','ultraman','wonder-woman'].includes(this.appearance)?suitCarry(gait,state,reloadProgress,this.reduceMotion):undefined;
      const tilt=carry?reloadTilt(reloadProgress):Math.sin(Math.PI*reloadProgress);
      this.gun.position.set(hold.position[0]+(carry?.x??steps.x),hold.position[1]+stance.y+(carry?.y??steps.y)-draw*.14-plantProgress*.06,hold.position[2]+stance.z+(carry?.z??steps.z)+this.recoil+draw*.12);
      this.gun.rotation.y=hold.yaw;
      const blend=carry?1-Math.exp(-dt*17):Math.min(1,dt*14);
      this.gun.rotation.x=THREE.MathUtils.lerp(this.gun.rotation.x,hold.pitch+stance.pitch+(carry?.pitch??0)-.3*tilt,blend);
      this.gun.rotation.z=THREE.MathUtils.lerp(this.gun.rotation.z,steps.roll+(carry?.roll??0)-.24*tilt,blend);
      const held=this.gunModels.get(viewWeapon);if(held){updateWeaponFlower(held,isGun(viewWeapon)&&!!viewPlayer?.flowerWeapons?.includes(viewWeapon),now,this.art,this.reduceMotion);animateHands(held,viewWeapon,{reload:reloadProgress,throwProgress,plant:plantProgress,slash:slashProgress,reverseSlash:this.reverseSlash,reduceMotion:this.reduceMotion});const body=held.getObjectByName('equipmentBody'),action=body?.getObjectByName(viewWeapon==='marksman'?'bolt':'slide');if(action){const duration=viewWeapon==='marksman'?550:130,p=THREE.MathUtils.clamp(1-(this.cycleUntil-now)/duration,0,1);action.position.z=p>0&&p<1?Math.sin(p*Math.PI)*.055:0;}}
      this.flash.visible=isGun(viewWeapon)&&now<this.flashUntil;

      const available=me&&me.hp?nearestPickup(me,this.snap.pickups,this.snap.time,solids):undefined;
      const ownBomb=this.snap.bombs.find(b=>b.team===me?.team),enemyBomb=this.snap.bombs.find(b=>b.team!==me?.team);
      let label=available&&!me?.playingDead?`E · PICK UP ${weaponLabel(available.weapon)} · ${isSidearm(available.weapon)?'SIDEARM':'PRIMARY'}`:'';
      if(me?.hp&&!me.playingDead){
        if(ownBomb?.status==='dropped'&&canReachBomb(me,ownBomb,solids))label='E · RECOVER YOUR C4';
        else if(ownBomb?.carrierId===me.id&&plantSite(me,this.mapId,me.team))label=this.weapon==='bomb'?'HOLD LEFT CLICK · PLANT C4':'5 · SELECT C4 TO PLANT';
        if(enemyBomb?.status==='planted'&&canReachBomb(me,enemyBomb,solids))label='HOLD E · DEFUSE ENEMY C4';
      }
      if(me?.hp&&!me.playingDead&&nearbyLadder(this.predicted,MAPS[this.mapId].ladders??[]))label='W / S · CLIMB LADDER · SPACE · LET GO';
      if(me?.playingDead)label='C · GET UP';
      if(label!==this.prompt){this.prompt=label;this.callbacks.pickup(label);}
      for(const bomb of this.snap.bombs){
        let mesh=this.bombMeshes.get(bomb.team);if(!mesh){mesh=this.art.weapon('bomb',false);this.scene.add(mesh);this.bombMeshes.set(bomb.team,mesh);}
        mesh.visible=bomb.status==='dropped'||bomb.status==='planted';mesh.position.set(bomb.x,bomb.y+.12,bomb.z);
        const left=bomb.explodeAt-this.snap.time-(now-(this.snapshots.at(-1)?.received??now)),last=this.lastBombBeeps.get(bomb.team)??0;
        if(bomb.status==='planted'&&left>0&&now-last>Math.max(120,left/40000*1000)){this.audio.bombBeep(bomb);this.lastBombBeeps.set(bomb.team,now);}
        const light=mesh.getObjectByName('bombLight');if(light)light.visible=bomb.status==='planted'&&now-(this.lastBombBeeps.get(bomb.team)??0)<100;
      }
      // Resolve the visual hit before posing the reflected hands this frame.
      for(const shot of this.predictedShots)this.combat(shot,true);
      this.predictedShots=[];
      for(const p of this.snap.players){
       const own=p.id===this.id,viewed=p.id===(spectated?.id??this.id),shownWeapon=viewed?viewWeapon:p.weapon,avatar=this.avatar(p,shownWeapon),hidden=viewed&&p.hp>0;if(avatar.userData.firstPersonHidden!==hidden){avatar.traverse(o=>o.layers.set(hidden?1:0));avatar.userData.firstPersonHidden=hidden;}avatar.visible=p.hp>0||!!p.death;
       const heldWeapon=avatar.getObjectByName('equippedWeapon');if(heldWeapon)updateWeaponFlower(heldWeapon,isGun(shownWeapon)&&!!p.flowerWeapons?.includes(shownWeapon),now,this.art,this.reduceMotion);
       const serverTime=this.snap.time+now-(this.snapshots.at(-1)?.received??now);
       if(p.hp<=0||p.playingDead){if(p.death||p.playingDead)this.deadBodies.pose(avatar,p,serverTime,solids);continue;}
       if(this.deadBodies.remove(p.id)){resetAvatarMotion(avatar);const body=avatar.getObjectByName('equipmentBody');if(body)body.visible=true;}
       const previous=a?.state.players.find(q=>q.id===p.id)??p,next=b?.state.players.find(q=>q.id===p.id)??p;
       avatar.position.set(THREE.MathUtils.lerp(previous.x,next.x,t),THREE.MathUtils.lerp(previous.y,next.y,t),THREE.MathUtils.lerp(previous.z,next.z,t));
       if(own)avatar.position.set(localTravel.x,this.predicted.y,localTravel.z);
       avatar.rotation.set(0,viewed&&viewPose?viewPose.yaw:own?this.yaw:next.yaw,0);
       const remoteReload=isGun(p.weapon)&&p.reloadUntil>this.snap.time?THREE.MathUtils.clamp(1-(p.reloadUntil-this.snap.time)/WEAPONS[p.weapon].reload,0,1):0;
       const action=this.snap.bombs.find(bomb=>bomb.action?.kind==='plant'&&bomb.action.playerId===p.id)?.action;
       const remotePlant=action?THREE.MathUtils.clamp((this.snap.time-action.startedAt)/(action.completeAt-action.startedAt),0,1):0;
       const pitch=viewPose&&viewed?viewPose.pitch:own?this.pitch:next.pitch;
       const pose:HeldPose=viewed?{reload:reloadProgress,throwProgress,plant:plantProgress,slash:slashProgress,reverseSlash:this.reverseSlash,reduceMotion:this.reduceMotion}:{reload:remoteReload,plant:remotePlant,throwProgress:grenadeThrowProgress(p.grenadeThrow,serverTime),slash:1};
       if(this.mapId==='dunes'&&isGun(shownWeapon)){
        const pending=this.traces.find(t=>!t.flight&&t.shooter===p.id&&t.worldWeapon===shownWeapon);
        pose.mirrorAim=pending?.mirror??(viewed
          ?mirrorAim(this.mapId,this.camera.position,this.camera.getWorldDirection(new THREE.Vector3()))
          :mirrorAim(this.mapId,{x:avatar.position.x,y:avatar.position.y+eyeOf(next),z:avatar.position.z},direction(avatar.rotation.y,pitch)));
       }
       animateAvatarMotion(avatar,shownWeapon,pose,dt,own?this.predicted.grounded:next.grounded,pitch,own?this.predicted:next);
       if(shownWeapon==='grenade'&&p.grenades===0&&!p.grenadeThrow){const body=avatar.getObjectByName('equipmentBody');if(body)body.visible=false;}
      }
      this.dogModels.update(this.snap.dogs??[],this.snap.time+now-(this.snapshots.at(-1)?.received??now),dt,this.camera);
      this.playerNames.update(this.snap.players,this.avatars,spectated?.id??this.id,this.camera,solids,dt,now);
      if(me?.hp===0&&!spectated)this.deadBodies.camera(this.camera,me,this.snap.time+now-(this.snapshots.at(-1)?.received??now),solids);
      this.trexModels.update(this.snap.trexes??[],this.snap.time+now-(this.snapshots.at(-1)?.received??now),dt,this.camera,trex=>{if(this.snap?.phase==='playing')this.audio.creature('trex-step',trex,this.soundOccluded(trex));},solids);
      for(const [id,g] of this.avatars)if(!this.snap.players.some(p=>p.id===id)){this.deadBodies.remove(id);disposeGroup(g);this.avatars.delete(id);this.remoteStep.delete(id);this.remoteLanding.delete(id);}
      for(const g of this.snap.grenades){
       let mesh=this.grenadeMeshes.get(g.id);let hand:THREE.Vector3|undefined;
       if(!mesh){
        mesh=this.art.weapon('grenade',false);const owner=this.snap.players.find(p=>p.id===g.owner);mesh.scale.setScalar(.75*(owner?.avatar==='ultraman'?.78:owner?.avatar==='wonder-woman'?.70:1));
        for(const name of ['grenade-pin','grenade-lever']){const part=mesh.getObjectByName(name);if(part)part.visible=false;}
        if(g.owner===viewPlayer?.id&&viewWeapon==='grenade'&&grenadeLeavesHand(g,viewPlayer.grenadeThrow,simulationRenderTime)){const socket=this.gunModels.get('grenade')?.getObjectByName('grenade-release');if(socket)hand=heldPointOrigin(socket.getWorldPosition(new THREE.Vector3()),this.viewCamera,this.camera);}
        this.grenadeMeshes.set(g.id,mesh);this.scene.add(mesh);
       }
       animateGrenadeFlight(mesh,g,dt,now,hand);
      }
      for(const [id,g] of this.grenadeMeshes)if(!this.snap.grenades.some(p=>p.id===id)){disposeGroup(g);this.grenadeMeshes.delete(id);}
    }else if(this.tourIndex!==null){const view=tourForMap(this.mapId)[this.tourIndex];this.camera.position.set(view.eye.x,view.eye.y,view.eye.z);this.camera.lookAt(view.target.x,view.target.y,view.target.z);}else{const a=now*.000012;if(this.mapId==='dunes'){this.camera.position.set(44+Math.sin(a)*4,54,53+Math.cos(a)*3);this.camera.lookAt(0,0,-5);}else if(this.mapId==='caverns'){this.camera.position.set(26+Math.sin(a)*2,65,50+Math.cos(a)*2);this.camera.lookAt(0,-.5,0);}else if(this.mapId==='market'){this.camera.position.set(35+Math.sin(a)*3,39,40+Math.cos(a)*3);this.camera.lookAt(0,0,0);}else if(this.mapId==='island'){this.camera.position.set(63+Math.sin(a)*4,54,64+Math.cos(a)*4);this.camera.lookAt(0,0,0);}else{this.camera.position.set(28+Math.sin(a)*3,29,31+Math.cos(a)*3);this.camera.lookAt(0,0,0);}}
    for(const p of this.pickups.values()){p.rotation.y=now*.0006;p.position.y=(p.userData.floor??0)+.85+Math.sin(now*.002)*.07;}
    if(this.world&&this.particles.length){this.world.timestep=Math.max(1/120,Math.min(dt,1/30));this.world.step();this.particles=this.particles.filter(p=>{if(now<p.until)return true;this.world!.removeRigidBody(p.body);return false;});for(let i=0;i<this.particles.length;i++){const p=this.particles[i],pos=p.body.translation();this.debrisTransform.position.set(pos.x,pos.y,pos.z);this.debrisTransform.quaternion.copy(p.body.rotation());this.debrisTransform.updateMatrix();this.debrisInstances.setMatrixAt(i,this.debrisTransform.matrix);}this.debrisInstances.count=this.particles.length;this.debrisInstances.instanceMatrix.needsUpdate=true;}
    this.updateShotTraces(now);
    this.explosions.update(now);
    if(this.mapRoot&&this.snap)this.impactMarks.update(this.mapRoot,this.snap.time+now-(this.snapshots.at(-1)?.received??now));
    if(this.mapRoot?.userData.jungleTime)this.mapRoot.userData.jungleTime.value=now/1000;
    const caveOverview=this.mapId==='caverns'&&!this.active&&(this.tourIndex===null||this.tourIndex===0);
    if(this.mapRoot&&setCaveCutaway(this.mapRoot,caveOverview))this.renderer.toneMappingExposure=applyMapLighting(this.scene,this.viewScene,this.mapId,caveOverview);
    const water=MAPS[this.mapId].water,underwater=!!water&&this.camera.position.y<water.level;
    if(underwater!==this.submergedView){
      this.submergedView=underwater;this.audio.underwater=underwater;
      if(underwater){this.scene.fog=new THREE.Fog('#14656c',.4,24);this.scene.background=new THREE.Color('#14656c');const sky=this.scene.getObjectByName('arenaSky');if(sky)sky.visible=false;this.renderer.toneMappingExposure=1.12;const fill=this.viewScene.getObjectByName('handFill') as THREE.DirectionalLight|undefined;if(fill){fill.color.set('#8bcad1');fill.intensity=1.2;}}
      else this.renderer.toneMappingExposure=applyMapLighting(this.scene,this.viewScene,this.mapId,caveOverview);
    }
    this.sharks?.update(now,this.camera.position,this.mapId==='island'&&underwater);
    if(!this.active&&this.tourIndex!==null&&this.mapId==='island'&&tourForMap('island')[this.tourIndex]?.name.startsWith('REEF')&&this.sharks?.root.visible){const p=this.sharks.root.position;this.camera.position.set(p.x+4,p.y+.7,p.z+4);this.camera.lookAt(p);}
    this.renderer.autoClear=true;this.renderer.render(this.scene,this.camera);
    if(this.gun.visible){this.renderer.autoClear=false;this.renderer.clearDepth();this.renderer.render(this.viewScene,this.viewCamera);this.renderer.autoClear=true;}
    this.raf=requestAnimationFrame(this.frame);
  };
  private keydown=(e:KeyboardEvent)=>{if(!this.active||e.target instanceof HTMLInputElement)return;if(['Tab','Space','KeyW','KeyA','KeyS','KeyD','ShiftLeft','ControlLeft','ControlRight','KeyC','KeyR','KeyQ','KeyE','KeyT','Digit1','Digit2','Digit3','Digit4','Digit5'].includes(e.code))e.preventDefault();this.keys.add(e.code);if(e.code==='Tab')this.callbacks.board(true);if(e.code==='Space'&&this.snap?.mode==='defusal'&&this.snap.phase==='playing'&&this.snap.players.find(p=>p.id===this.id)?.hp===0){if(!e.repeat)this.syncSpectator(true);return;}if(!this.canAct())return;if(e.code==='KeyC'&&!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.altKey){if(this.snap?.moreFun===false)return;const me=this.snap?.players.find(p=>p.id===this.id);if(this.playDead||this.predicted.grounded&&!this.predicted.climbing&&!me?.grenadeThrow){this.playDead=!this.playDead;this.fire=this.grenadePress=this.reload=this.interact=false;this.resetScope();}return;}if(this.playDead||this.predicted.playingDead)return;if(this.hiddenInput.key(e)){e.preventDefault();this.summon=true;}if(e.code==='Space'&&!e.repeat)this.jump=true;if(e.code==='KeyT'&&!e.repeat)this.spray=true;if(e.code==='KeyF'&&!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!this.snap?.players.find(p=>p.id===this.id)?.dogUsed){e.preventDefault();this.dog=true;}if(e.code==='KeyR'&&!e.repeat){this.reload=true;this.resetScope();}if(e.code==='KeyE'&&!e.repeat)this.interact=true;if(e.code==='Digit1')this.weapon='knife';if(e.code==='Digit2')this.weapon=this.snap?.players.find(p=>p.id===this.id)?.secondary??'pistol';if(e.code==='Digit3')this.weapon=this.snap?.players.find(p=>p.id===this.id)?.primary??'rifle';if(e.code==='KeyQ'&&!e.repeat){const me=this.snap?.players.find(p=>p.id===this.id);this.weapon=this.weapon===(me?.secondary??'pistol')?me?.primary??'rifle':me?.secondary??'pistol';}if(e.code==='Digit4'){const me=this.snap?.players.find(p=>p.id===this.id);this.weapon=me?.grenades||me?.grenadeThrow?'grenade':me?.primary??'rifle';}if(e.code==='Digit5'&&this.snap?.bombs.some(b=>b.carrierId===this.id))this.weapon='bomb';};
  private keyup=(e:KeyboardEvent)=>{this.keys.delete(e.code);if(e.code==='Tab')this.callbacks.board(false);};
  private mousemove=(e:MouseEvent)=>{if(!this.canAct())return;const sensitivity=Math.tan(this.camera.fov*Math.PI/360)/Math.tan(BASE_FOV*Math.PI/360);this.yaw=(this.yaw-e.movementX*.002*sensitivity+Math.PI*3)%(Math.PI*2)-Math.PI;this.pitch=THREE.MathUtils.clamp(this.pitch-e.movementY*.002*sensitivity,-1.5,1.5);};
  private mousedown=(e:MouseEvent)=>{if(!this.canAct()||this.playDead||this.predicted.playingDead)return;if(e.button===0){this.fire=true;if(this.weapon==='grenade')this.grenadePress=true;}if(e.button===2){e.preventDefault();this.scope.cycle(this.scopeContext());}};
  private contextmenu=(e:MouseEvent)=>{if(this.active&&document.pointerLockElement===this.canvas)e.preventDefault();};
  private mouseup=(e:MouseEvent)=>{if(e.button===0)this.fire=false;};private blur=()=>{this.dog=false;this.summon=false;this.resetScope();this.keys.clear();this.grenadePress=this.fire=this.jump=this.reload=this.interact=this.spray=false;};private lockchange=()=>{this.blur();this.callbacks.lock(document.pointerLockElement===this.canvas);};
  destroy(){this.dogModels.clear();this.trexModels.clear();this.playerNames.clear();this.impactMarks.destroy();this.deadBodies.clear();this.mirrors.destroy();this.sprayMarks.destroy();this.groundWeapons.destroy();this.explosions.destroy();this.destroyed=true;cancelAnimationFrame(this.raf);this.observer.disconnect();document.removeEventListener('keydown',this.keydown);document.removeEventListener('keyup',this.keyup);document.removeEventListener('mousemove',this.mousemove);document.removeEventListener('mousedown',this.mousedown);document.removeEventListener('mouseup',this.mouseup);this.canvas.removeEventListener('contextmenu',this.contextmenu);document.removeEventListener('pointerlockchange',this.lockchange);window.removeEventListener('blur',this.blur);this.scene.traverse(o=>{if(o instanceof THREE.Mesh||o instanceof THREE.Line)o.geometry.dispose();});this.viewScene.traverse(o=>{if(o instanceof THREE.Mesh)o.geometry.dispose();});this.art.destroy();this.world?.free();this.debrisInstances.dispose();this.renderer.dispose();this.audio.destroy();}
}
