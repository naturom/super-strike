import type {Water} from './water';
import {movementSolids} from './movement-solids';
export {movementSolids} from './movement-solids';
export {WATER_RULES,inWater,fullySubmerged,type Water} from './water';
import type {AvatarId} from './avatars';
import {validAvatar} from './avatars';
export {AVATARS,validAvatar,type AvatarId} from './avatars';
import {DUST2} from './dust2';
import {DEPOT} from './depot';
import {JUNGLE_ISLAND} from './island';
import {NIGHT_MARKET} from './night-market';
import {CAVERNS} from './caverns';
export {CAVERNS,CAVE_PATCHES,CAVE_EDGES,CAVE_ARCHES,CAVE_ROOTS,CAVE_COLUMNS,CAVE_ROUTES,CAVE_WATER,caveField,caveFloor,caveCeiling} from './caverns';
export {NIGHT_MARKET,MARKET_SHOPS,MARKET_STRINGS} from './night-market';
export {JUNGLE_ISLAND,ISLAND_TREES,ISLAND_PLANTS,ISLAND_ROCKS,ISLAND_LOGS,ISLAND_SEABED,ISLAND_WATER,ISLAND_COAST,ISLAND_SIZE,ISLAND_PATHS,islandRadius,islandCoast,islandPathDistance} from './island';
import {climbLadder,type Ladder} from './ladders';
export {nearbyLadder,type Ladder} from './ladders';
export {DEPOT,DEPOT_CATWALK} from './depot';
export {DUST2,dustPoint,DUST_SCALE} from './dust2';
export {SCOUT_TOWER,scoutTowerRoute} from './scout-tower';
export {FALL_DAMAGE,fallDamage} from './fall-damage';
export {GRENADE_THROW,GRENADE_BLAST,grenadeBlastDamage,grenadeThrowProgress,grenadeReleased,type GrenadeThrow} from './grenade-throw';
export {DOG_RULES,rayDog,type Dog} from './dogs';
export {GUNDAM_NAME,TREX_RULES,TREX_HIT_VOLUMES,rayTrex,type Trex} from './trex';
export type Team = 'red' | 'blue';
export const TEAMS={red:{name:'Team A',avatar:'ironman',character:'Iron Man'},blue:{name:'Team B',avatar:'ultraman',character:'Ultraman'}} as const satisfies Record<Team,{name:string;avatar:AvatarId;character:string}>;
export type TeamAvatars=Readonly<Record<Team,AvatarId>>;
export const DEFAULT_TEAM_AVATARS:TeamAvatars=Object.freeze({red:TEAMS.red.avatar,blue:TEAMS.blue.avatar});
export function validTeamAvatars(value:unknown):value is TeamAvatars {
  if(!value||typeof value!=='object')return false;
  const pair=value as Record<string,unknown>;
  return validAvatar(pair.red)&&validAvatar(pair.blue)&&pair.red!==pair.blue;
}
export type Weapon = 'rifle' | 'pistol' | 'smg' | 'marksman' | 'ak47' | 'm4a1s' | 'p90' | 'scar' | 'm249' | 'deagle';
export type Sidearm = 'pistol'|'deagle';
export type Equipment = Weapon | 'knife' | 'grenade' | 'bomb';
export const KNIFE = {damage:40,range:1.8,interval:500} as const;
export const isGun = (weapon:Equipment):weapon is Weapon => weapon!=='knife'&&weapon!=='grenade'&&weapon!=='bomb';
export const isSidearm=(weapon:Equipment):weapon is Sidearm=>weapon==='pistol'||weapon==='deagle';
export type GameMode='deathmatch'|'defusal';
export const validMode=(value:unknown):value is GameMode=>value==='deathmatch'||value==='defusal';
export const BOMB_RULES={plantMs:3200,fuseMs:40000,defuseMs:10000,range:2.2} as const;
export interface BombSite {id:'A'|'B';x:number;z:number;w:number;d:number;minY:number;maxY:number;marker:Vec3&{size:number};}
export const BOMB_TARGET:Record<Team,'A'|'B'>={red:'A',blue:'B'};
export interface BombState extends Vec3 {team:Team;status:'carried'|'dropped'|'planted'|'defused'|'exploded';carrierId:string|null;planter?:{id:string;name:string};siteId:'A'|'B'|null;explodeAt:number;action:{kind:'plant'|'defuse';playerId:string;startedAt:number;completeAt:number}|null;}
export type MapId = 'dunes' | 'relay' | 'island' | 'market' | 'caverns';
export type Vec3 = { x: number; y: number; z: number };
export const TICK_RATE = 30, DT = 1 / TICK_RATE, SNAPSHOT_RATE = 20;
export const ROUND_MS = 10 * 60 * 1000, WIN_SCORE = 30;
export const NEXT_GAME_COUNTDOWN_MS=5000,BOMB_RESULT_DELAY_MS=3200;
export const RESPAWN_MS=5000;
/** Health remains on a 0–100 scale, with twice the original damage tolerance. */
export const PLAYER_HEALTH={max:100,damageScale:.5} as const;
export const IMPACT_RULES={limit:160,bulletLifetimeMs:5000,knifeLifetimeMs:120000} as const;
export const HEIGHT = 1.8, EYE = 1.6, CROUCH_HEIGHT = 1.1, CROUCH_EYE = .95, RADIUS = .34;
export const WEAPONS = {
  rifle: { damage: 25, interval: 100, magazine: 30, reload: 1800, label: 'AR-30', automatic: true },
  pistol: { damage: 20, interval: 200, magazine: 12, reload: 1200, label: 'P-12', automatic: false },
  smg: { damage: 17, interval: 1000 / 900, magazine: 40, reload: 1500, label: 'V-40 SMG', automatic: true },
  marksman: { damage: 70, interval: 650, magazine: 8, reload: 2400, label: 'AWP-8', automatic: false },
  ak47: { damage: 36, interval: 100, magazine: 30, reload: 2200, label: 'AK-47', automatic: true },
  m4a1s: { damage: 24, interval: 90, magazine: 20, reload: 2200, label: 'M4A1-S', automatic: true },
  p90: { damage: 15, interval: 60, magazine: 50, reload: 2400, label: 'P90', automatic: true },
  scar: { damage: 42, interval: 160, magazine: 20, reload: 2300, label: 'SCAR-H', automatic: true },
  m249: { damage: 23, interval: 85, magazine: 100, reload: 4600, label: 'M249', automatic: true },
  deagle: { damage: 55, interval: 300, magazine: 7, reload: 1800, label: 'DESERT EAGLE', automatic: false },
} as const;
export const GUNS=Object.keys(WEAPONS) as Weapon[];
export type Ammo=Record<'rifle'|'pistol'|'smg'|'marksman',number>&Partial<Record<Weapon,number>>;
export const freshAmmo=():Ammo=>({rifle:30,pistol:12,smg:0,marksman:0});
export const gunRecoil=(weapon:Weapon)=>({rifle:.035,pistol:.028,smg:.025,marksman:.065,ak47:.055,m4a1s:.025,p90:.018,scar:.060,m249:.047,deagle:.080})[weapon];
export const weaponLabel = (weapon: Equipment) => weapon === 'bomb' ? 'C4' : weapon === 'knife' ? 'KNIFE' : weapon === 'grenade' ? 'FRAG' : WEAPONS[weapon].label;
export type Solid = { x: number; y: number; z: number; w: number; h: number; d: number; kind: 'wall' | 'crate' | 'roof' | 'floor'; polygon?: [number,number][]; ramp?: {axis:'x'|'z';from:number;to:number}; topPlane?:{x:number;z:number;offset:number}; bottomPlane?:{x:number;z:number;offset:number}; style?: 'plaster'|'kasbah'|'stone'|'road'|'tile'|'door'|'metal'|'earth'|'sand'|'wood'|'water'; label?:string;vehicle?:{part:'body'|'cabin'|'cargo';height:number;truck:boolean} };
export interface Pickup extends Vec3 { id:string; weapon:Weapon; availableAt:number; base?:Team; dropped?:true;ammo?:number;yaw?:number; }
export interface MapDefinition {id:MapId;name:string;subtitle:string;description:string;solids:Solid[];spawns:Record<Team,Vec3[]>;spawnYaw?:Record<Team,number>;pickups:Pickup[];ladders?:Ladder[];bounds?:{minX:number;maxX:number;minZ:number;maxZ:number};landmarks?:{name:string;x:number;z:number}[];bombSites?:BombSite[];water?:Water;}
export const MAPS:Record<MapId,MapDefinition>={
  dunes:DUST2,
  relay:DEPOT,
  island:JUNGLE_ISLAND,
  market:NIGHT_MARKET,
  caverns:CAVERNS,
};
export const DEFAULT_MAP:MapId='dunes';
export const validMap = (value:unknown):value is MapId => typeof value==='string'&&Object.hasOwn(MAPS,value);
export const SOLIDS=MAPS[DEFAULT_MAP].solids, SPAWNS=MAPS[DEFAULT_MAP].spawns;
export interface Input {seq:number;spawnId?:number;scope?:0|1|2;forward:number;strafe:number;yaw:number;pitch:number;jump:boolean;sprint:boolean;fire:boolean;reload:boolean;weapon:Equipment;crouch:boolean;interact:boolean;spray?:boolean;summon?:boolean;dog?:boolean;playDead?:boolean;}
export const neutralInput=():Input=>({seq:0,forward:0,strafe:0,yaw:0,pitch:0,jump:false,sprint:false,fire:false,reload:false,weapon:'rifle',crouch:false,interact:false});
export interface Motion extends Vec3 {vy:number;grounded:boolean;crouched?:boolean;climbing?:string;playingDead?:{at:number;yaw:number};}
export interface DeathState {at:number;from:Vec3;vy:number;crouched:boolean;}
export interface Player extends Motion {avatar:AvatarId;id:string;name:string;team:Team;yaw:number;pitch:number;scope?:0|1|2;hp:number;kills:number;deaths:number;weapon:Equipment;primary:Weapon;secondary?:Sidearm;ammo:Ammo;grenades:number;grenadeThrow?:import('./grenade-throw').GrenadeThrow;crouched:boolean;reloadUntil:number;respawnAt:number;protectedUntil:number;connected:boolean;ack:number;spawnId:number;death?:DeathState;dogUsed?:true;untestedWeapons?:Weapon[];flowerWeapons?:Weapon[];/** Snapshot: remaining gun cooldown ticks × 2, plus 1 while the trigger is held. */gunState?:number;}
export interface Grenade extends Vec3 {id:number;owner:string;team:Team;vx:number;vy:number;vz:number;explodeAt:number;}
export interface Spray {id:number;owner:string;position:Vec3;normal:Vec3;size?:number;ray?:{origin:Vec3;direction:Vec3};expiresAt:number;}
export type ImpactSurface='stone'|'wood'|'metal'|'sand'|'asphalt';
export interface ImpactMark {id:number;at:number;weapon:Weapon|'knife';position:Vec3;normal:Vec3;surface:ImpactSurface;ray:{origin:Vec3;direction:Vec3};expiresAt:number;}
export interface Snapshot {/** Omitted means the default More fun setting; Classic sends false. */moreFun?:boolean;hostId?:string|null;teamAvatars?:TeamAvatars;trexes:import('./trex').Trex[];dogs?:import('./dogs').Dog[];sprays:Spray[];impacts:ImpactMark[];mode:GameMode;bomb:BombState|null;bombs:BombState[];roundLive:boolean;outcome:string;mapId:MapId;matchId:string;round:number;time:number;endsAt:number;nextRoundAt:number;phase:'playing'|'finished';winner:Team|'draw'|null;scores:Record<Team,number>;players:Player[];pickups:Pickup[];grenades:Grenade[];}
export type HitZone = 'head'|'body';
export interface CombatEvent {type:'dogDeploy'|'dogBite'|'dogDeath'|'flower'|'trexRoar'|'trexAttack'|'trexDeath'|'spray'|'shot'|'melee'|'kill'|'damage'|'reload'|'pickup'|'grenadePrime'|'grenade'|'explosion'|'bombPlant'|'bombDefuse'|'bombAction';id:number;shooter:string;target?:string;name?:string;victim?:string;victimTeam?:Team;team:Team;weapon:Equipment;from:Vec3;to:Vec3;damage?:number;hp?:number;hitZone?:HitZone;cause?:'fall'|'trex'|'dog'|'water';impact?:ImpactMark;inputSeq?:number;spawnId?:number;}
export function validInput(value:unknown):value is Input {
  if(!value||typeof value!=='object')return false;const i=value as Input;
  return (i.scope===undefined||i.scope===0||i.scope===1||i.scope===2)&&(i.spawnId===undefined||Number.isSafeInteger(i.spawnId)&&i.spawnId>0)&&Number.isSafeInteger(i.seq)&&i.seq>=0&&i.seq<2**31&&Number.isFinite(i.forward)&&Math.abs(i.forward)<=1&&Number.isFinite(i.strafe)&&Math.abs(i.strafe)<=1&&Number.isFinite(i.yaw)&&Math.abs(i.yaw)<=Math.PI*2&&Number.isFinite(i.pitch)&&Math.abs(i.pitch)<=1.5&&
    ['jump','sprint','fire','reload'].every(k=>typeof (i as any)[k]==='boolean')&&
    ['crouch','interact','spray','summon','dog','playDead'].every(k=>(i as any)[k]===undefined||typeof (i as any)[k]==='boolean')&&(i.weapon==='knife'||i.weapon==='grenade'||i.weapon==='bomb'||Object.hasOwn(WEAPONS,i.weapon));
}
export const heightOf=(p:{crouched?:boolean;playingDead?:unknown})=>p.playingDead?.75:p.crouched?CROUCH_HEIGHT:HEIGHT;
export const eyeOf=(p:{crouched?:boolean;playingDead?:unknown})=>p.playingDead?.42:p.crouched?CROUCH_EYE:EYE;
export function eyePosition(p:Vec3&{crouched?:boolean;playingDead?:{yaw:number}}):Vec3{const yaw=p.playingDead?.yaw;return {x:p.x+(yaw===undefined?0:Math.sin(yaw)*1.6),y:p.y+eyeOf(p),z:p.z+(yaw===undefined?0:Math.cos(yaw)*1.6)};}
export function direction(yaw:number,pitch:number):Vec3{return{x:-Math.sin(yaw)*Math.cos(pitch),y:Math.sin(pitch),z:-Math.cos(yaw)*Math.cos(pitch)};}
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
export function solidGradient(b:Solid):{x:number;z:number}{
  if(b.topPlane)return b.topPlane;
  const slope=b.ramp?(b.ramp.to-b.ramp.from)/(b.ramp.axis==='x'?b.w:b.d):0;
  return {x:b.ramp?.axis==='x'?slope:0,z:b.ramp?.axis==='z'?slope:0};
}
export function solidBottom(b:Solid,p:{x:number;z:number}){return b.bottomPlane?b.bottomPlane.offset+b.bottomPlane.x*p.x+b.bottomPlane.z*p.z:b.y-b.h/2;}
export function intersects(p:Vec3,b:Solid,height=HEIGHT,radius=RADIUS){return footprint(p,b,radius)&&p.y+height>solidBottom(b,p)+.0001&&p.y<solidTop(b,p)-.0001;}
export function groundAt(p:{x:number;z:number},solids:Solid[]=SOLIDS,ceiling=Infinity){
  let y=-Infinity;for(const b of solids)if(b.kind==='floor'&&footprint(p,b,.001)){const h=solidTop(b,p);if(h<=ceiling)y=Math.max(y,h);}return y===-Infinity?0:y;
}
export function move(p:Motion,i:Input,solids:Solid[]=SOLIDS,ladders:readonly Ladder[]=[]):Motion {
  if(i.playDead&&!p.playingDead&&p.grounded&&!p.climbing){
    // Find room for the entire horizontal body on its current supporting floor.
    const nearby=movementSolids(solids,p.x,p.z,2.2);
    for(let n=0;n<8;n++){const yaw=i.yaw+n*Math.PI/4,clear=[-.12,.25,.65,1.05,1.45,1.72].every(d=>{const q={x:p.x+Math.sin(yaw)*d,y:p.y+.015,z:p.z+Math.cos(yaw)*d};let floor=groundAt(q,nearby,p.y+.1);for(const b of nearby)if(footprint(q,b,0)&&solidTop(b,q)<=p.y+.1)floor=Math.max(floor,solidTop(b,q));return !nearby.some(b=>intersects(q,b,.75,.34))&&Math.abs(floor-p.y)<.22;});if(clear){p={...p,crouched:false,vy:0,playingDead:{at:0,yaw}};break;}}
  }
  if(p.playingDead){
    const nearby=movementSolids(solids,p.x,p.z,RADIUS);
    if(i.playDead!==false||nearby.some(b=>intersects(p,b,i.crouch?CROUCH_HEIGHT:HEIGHT)))return {...p};
    p={...p,playingDead:undefined};
  }
  const climbing=climbLadder(p,i,solids,ladders);if(climbing)return climbing;
  // Cover the whole swept foot circle, including a diagonal sprint this tick.
  solids=movementSolids(solids,p.x,p.z,RADIUS+8*DT+.002);
  const out={...p};if(out.climbing)out.climbing=undefined;out.crouched=!!i.crouch||!!p.crouched&&solids.some(b=>intersects(p,b,HEIGHT));const height=heightOf(out);
  const norm=Math.max(1,Math.hypot(i.forward,i.strafe)),speed=out.crouched?2.5:i.sprint?8:5.5;
  const dx=(-Math.sin(i.yaw)*i.forward+Math.cos(i.yaw)*i.strafe)/norm*speed*DT,dz=(-Math.cos(i.yaw)*i.forward-Math.sin(i.yaw)*i.strafe)/norm*speed*DT;
  const blocked=(point:Vec3)=>solids.some(b=>intersects(point,b,height));
  for(const [axis,delta] of [['x',dx],['z',dz]] as const){
    if(!delta)continue;const before=out[axis],oldY=out.y;out[axis]+=delta;
    // Step climbing is bounded and requires full head clearance. Both prediction
    // and server use the same surface function, including continuous ramps.
    if(p.grounded&&!i.jump){let step=out.y;for(const b of solids)if(footprint(out,b)&&solidTop(b,out)<=oldY+.36)step=Math.max(step,solidTop(b,out));out.y=step;}
    if(blocked(out)){
      out.y=oldY;let lo=0,hi=1;
      for(let n=0;n<10;n++){const t=(lo+hi)/2;out[axis]=before+delta*t;if(blocked(out))hi=t;else lo=t;}
      out[axis]=before+delta*lo;
    }
  }
  if(i.jump&&out.grounded&&!out.crouched){out.vy=9.4;out.grounded=false;}
  const oldY=out.y;out.vy-=24*DT;const dy=out.vy*DT;out.y+=dy;out.grounded=false;
  // Resolve all intersecting surfaces together, independent of declaration order.
  let landing=groundAt(out,solids,oldY+.001),ceiling=Infinity;
  for(const b of solids)if(footprint(out,b)){
    const top=solidTop(b,out),bottom=solidBottom(b,out);
    if(dy<=0&&top<=oldY+.001&&top>=out.y-.001)landing=Math.max(landing,top);
    if(dy>0&&bottom>=oldY+height-.001&&bottom<=out.y+height)ceiling=Math.min(ceiling,bottom-height);
  }
  if(out.y<=landing){out.y=landing;out.vy=0;out.grounded=true;}
  if(out.y>ceiling){out.y=ceiling;out.vy=0;}
  // Use the same foot radius as collision when following descending surfaces.
  // A centre-only floor lookup could pull feet back into a landing/ledge that
  // still overlaps the player's body, causing repeated step-up/snap-down jitter.
  if(p.grounded&&!i.jump&&out.vy<=0){
    let floor=groundAt(out,solids,oldY+.001);for(const b of solids)if(footprint(out,b)){const top=solidTop(b,out);if(top<=oldY+.001)floor=Math.max(floor,top);}
    if(out.y-floor>=0&&out.y-floor<.36){out.y=floor;out.vy=0;out.grounded=true;}
  }
  return out;
}
export function rayBox(origin:Vec3,dir:Vec3,min:Vec3,max:Vec3):number|null {
  let lo=0,hi=150;for(const a of ['x','y','z'] as const){if(Math.abs(dir[a])<1e-8){if(origin[a]<min[a]||origin[a]>max[a])return null;continue;}let t1=(min[a]-origin[a])/dir[a],t2=(max[a]-origin[a])/dir[a];if(t1>t2)[t1,t2]=[t2,t1];lo=Math.max(lo,t1);hi=Math.min(hi,t2);if(lo>hi)return null;}return lo;
}
/** Avatar-independent gun hitboxes, scaled with the same crouch height as the model. */
export function rayPlayer(origin:Vec3,dir:Vec3,p:Motion):{distance:number;zone:HitZone}|null {
  if(p.playingDead){
    const yaw=p.playingDead.yaw,c=Math.cos(yaw),s=Math.sin(yaw),dx=origin.x-p.x,dz=origin.z-p.z;
    const o={x:c*dx-s*dz,y:origin.y-p.y,z:s*dx+c*dz},d={x:c*dir.x-s*dir.z,y:dir.y,z:s*dir.x+c*dir.z};
    const body=rayBox(o,d,{x:-.34,y:.02,z:-.2},{x:.34,y:.72,z:1.47});
    let a=0,b=0,k=-1;for(const axis of ['x','y','z'] as const){const radius=axis==='z'?.17:.15,offset=(o[axis]-(axis==='y'?.42:axis==='z'?1.65:0))/radius,v=d[axis]/radius;a+=v*v;b+=2*offset*v;k+=offset*offset;}
    const disc=b*b-4*a*k,near=a>0&&disc>=0?(-b-Math.sqrt(disc))/(2*a):-1,far=a>0&&disc>=0?(-b+Math.sqrt(disc))/(2*a):-1,head=far>=0?Math.max(0,near):null;
    if(head!==null&&head<=150&&(body===null||head<body))return {distance:head,zone:'head'};
    return body===null?null:{distance:body,zone:'body'};
  }
  const scale=heightOf(p)/HEIGHT;
  const body=rayBox(origin,dir,{x:p.x-RADIUS,y:p.y,z:p.z-RADIUS},{x:p.x+RADIUS,y:p.y+1.5*scale,z:p.z+RADIUS});
  // An ellipsoid avoids awarding headshots in the empty corners beside the head.
  const radii={x:.14,y:.15*scale,z:.14},center={x:p.x,y:p.y+1.65*scale,z:p.z};
  let a=0,b=0,c=-1;
  for(const axis of ['x','y','z'] as const){const o=(origin[axis]-center[axis])/radii[axis],d=dir[axis]/radii[axis];a+=d*d;b+=2*o*d;c+=o*o;}
  const disc=b*b-4*a*c;
  let head:number|null=null;
  if(a>0&&disc>=0){const near=(-b-Math.sqrt(disc))/(2*a),far=(-b+Math.sqrt(disc))/(2*a);if(far>=0)head=Math.max(0,near);}
  if(head!==null&&head<=150&&(body===null||head<body))return {distance:head,zone:'head'};
  return body===null?null:{distance:body,zone:'body'};
}
/** Exact ray intersections for extruded polygons and ramp top planes. */
export function raySolid(origin:Vec3,dir:Vec3,b:Solid):number|null {
  if(b.style==='water')return null;
  const min={x:b.x-b.w/2,y:b.y-b.h/2,z:b.z-b.d/2},max={x:b.x+b.w/2,y:b.y+b.h/2,z:b.z+b.d/2};
  const broad=rayBox(origin,dir,min,max);if(broad===null)return null;if(!b.polygon&&!b.ramp&&!b.topPlane&&!b.bottomPlane)return broad;
  const candidates:number[]=[broad];
  if(Math.abs(dir.y)>1e-8){candidates.push((min.y-origin.y)/dir.y);if(!b.ramp&&!b.topPlane)candidates.push((max.y-origin.y)/dir.y);}
  if(b.ramp){const axis=b.ramp.axis,size=axis==='x'?b.w:b.d,slope=(b.ramp.to-b.ramp.from)/size;
    const denom=dir.y-slope*dir[axis];if(Math.abs(denom)>1e-8)candidates.push((b.ramp.from+slope*(origin[axis]-min[axis])-origin.y)/denom);
  }
  if(b.topPlane){const p=b.topPlane,denom=dir.y-p.x*dir.x-p.z*dir.z;if(Math.abs(denom)>1e-8)candidates.push((p.offset+p.x*origin.x+p.z*origin.z-origin.y)/denom);}
  if(b.bottomPlane){const p=b.bottomPlane,denom=dir.y-p.x*dir.x-p.z*dir.z;if(Math.abs(denom)>1e-8)candidates.push((p.offset+p.x*origin.x+p.z*origin.z-origin.y)/denom);}
  const points=b.polygon??[[min.x,min.z],[max.x,min.z],[max.x,max.z],[min.x,max.z]];
  for(let i=0;i<points.length;i++){const a=points[i],c=points[(i+1)%points.length],ex=c[0]-a[0],ez=c[1]-a[1],cross=dir.x*ez-dir.z*ex;if(Math.abs(cross)<1e-8)continue;
    const ax=a[0]-origin.x,az=a[1]-origin.z,t=(ax*ez-az*ex)/cross,u=(ax*dir.z-az*dir.x)/cross;if(u>=0&&u<=1)candidates.push(t);
  }
  candidates.sort((a,c)=>a-c);
  for(const t of candidates)if(t>=0&&t<=150){const q={x:origin.x+dir.x*(t+1e-5),y:origin.y+dir.y*(t+1e-5),z:origin.z+dir.z*(t+1e-5)};if(footprint(q,b,.00001)&&q.y>=solidBottom(b,q)-.000001&&q.y<=solidTop(b,q)+.000001)return t;}
  return null;
}
/** The fallback ground is only for unmodelled ground; it never floats above a real seabed. */
function baseGroundHit(origin:Vec3,dir:Vec3,solids:Solid[]){
 if(dir.y>=0||origin.y<0)return null;const t=-origin.y/dir.y,p={x:origin.x+dir.x*t,z:origin.z+dir.z*t};
 return solids.some(b=>b.kind==='floor'&&solidTop(b,p)<=.001&&footprint(p,b,.001))?null:t;
}
export function wallDistance(origin:Vec3,dir:Vec3,solids:Solid[]=SOLIDS){let nearest=150;for(const b of solids){const t=raySolid(origin,dir,b);if(t!==null)nearest=Math.min(nearest,t);}const base=baseGroundHit(origin,dir,solids);if(base!==null)nearest=Math.min(nearest,base);return nearest;}
/** Authoritative world contact for impact marks, including doors, ceilings,
 * ramps, vehicle cover and the base ground plane. Air misses have no mark. */
export function impactTarget(origin:Vec3,dir:Vec3,solids:Solid[],range=150):Omit<ImpactMark,'id'|'at'|'weapon'|'expiresAt'>|undefined{
 let distance=range,solid:Solid|undefined,ground=false;
 for(const b of solids){const t=raySolid(origin,dir,b);if(t!==null&&t>1e-5&&t<=distance){distance=t;solid=b;}}
 const fallback=baseGroundHit(origin,dir,solids);if(fallback!==null&&fallback>1e-5&&fallback<distance-1e-5){distance=fallback;solid=undefined;ground=true;}
 if(!solid&&!ground)return;
 const position={x:origin.x+dir.x*distance,y:origin.y+dir.y*distance,z:origin.z+dir.z*distance},normals:Vec3[]=[];
 if(ground&&solids.some(s=>s.style==='water'&&footprint(position,s,0)))return;
 if(ground)normals.push({x:0,y:1,z:0});
 if(solid){
  if(Math.abs(position.y-solidTop(solid,position))<.001){const slope=solidGradient(solid);normals.push({x:-slope.x,y:1,z:-slope.z});}
  if(Math.abs(position.y-solidBottom(solid,position))<.001)normals.push({x:solid.bottomPlane?.x??0,y:-1,z:solid.bottomPlane?.z??0});
  const points=solid.polygon??[[solid.x-solid.w/2,solid.z-solid.d/2],[solid.x+solid.w/2,solid.z-solid.d/2],[solid.x+solid.w/2,solid.z+solid.d/2],[solid.x-solid.w/2,solid.z+solid.d/2]];
  for(let i=0;i<points.length;i++){const a=points[i],b=points[(i+1)%points.length],dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);if(length&&Math.abs((position.x-a[0])*dz-(position.z-a[1])*dx)/length<.001)normals.push({x:dz/length,y:0,z:-dx/length});}
 }
 const normal=normals.sort((a,b)=>Math.abs(b.x*dir.x+b.y*dir.y+b.z*dir.z)-Math.abs(a.x*dir.x+a.y*dir.y+a.z*dir.z))[0];if(!normal)return;
 const length=Math.hypot(normal.x,normal.y,normal.z),sign=normal.x*dir.x+normal.y*dir.y+normal.z*dir.z>0?-1:1;
 return {position,normal:{x:normal.x/length*sign,y:normal.y/length*sign,z:normal.z/length*sign},surface:solid?.vehicle||solid?.style==='metal'?'metal':solid?.kind==='crate'||solid?.style==='door'||solid?.style==='wood'?'wood':solid?.style==='road'?'asphalt':!solid||solid.kind==='floor'&&!['stone','tile'].includes(solid.style??'')?'sand':'stone',ray:{origin:{...origin},direction:{...dir}}};
}
export function nearestPickup(p:Vec3,pickups:Pickup[],time:number,solids:Solid[]):Pickup|undefined {
  return pickups.filter(g=>g.availableAt<=time&&Math.hypot(g.x-p.x,g.z-p.z)<1.8&&Math.abs(g.y-p.y)<1).sort((a,b)=>Math.hypot(a.x-p.x,a.z-p.z)-Math.hypot(b.x-p.x,b.z-p.z)).find(g=>{const d={x:g.x-p.x,y:0,z:g.z-p.z},len=Math.hypot(d.x,d.z);return len<.01||wallDistance({x:p.x,y:p.y+.6,z:p.z},{x:d.x/len,y:0,z:d.z/len},solids)>=len-.05;});
}

export function plantSite(p:Vec3,mapId:MapId,team?:Team){return MAPS[mapId].bombSites?.find(s=>(!team||s.id===BOMB_TARGET[team])&&Math.abs(p.x-s.x)<=s.w/2&&Math.abs(p.z-s.z)<=s.d/2&&p.y>=s.minY&&p.y<=s.maxY);}
export function canReachBomb(p:Vec3,bomb:Vec3,solids:Solid[]){
  const from={x:p.x,y:p.y+.9,z:p.z},to={x:bomb.x,y:bomb.y+.15,z:bomb.z},dx=to.x-from.x,dy=to.y-from.y,dz=to.z-from.z,d=Math.hypot(dx,dy,dz);
  return d<=BOMB_RULES.range&&(d<.01||wallDistance(from,{x:dx/d,y:dy/d,z:dz/d},solids)>=d-.03);
}

/** Authoritative spray ray: nearby walls, floors, boxes and vehicle surfaces. */
export function sprayTarget(origin:Vec3,dir:Vec3,solids:Solid[]):{position:Vec3;normal:Vec3;size:number;ray:{origin:Vec3;direction:Vec3}}|undefined{
 let distance=4,solid:Solid|undefined;
 for(const b of solids){const hit=raySolid(origin,dir,b);if(hit!==null&&hit>0&&hit<distance){distance=hit;solid=b;}}
 if(!solid||!['wall','floor','crate'].includes(solid.kind)||solid.style==='door')return;
 const position={x:origin.x+dir.x*distance,y:origin.y+dir.y*distance,z:origin.z+dir.z*distance},b=solid;
 const normals:Vec3[]=[];
 if(Math.abs(position.y-solidTop(b,position))<.001){const slope=solidGradient(b);normals.push({x:-slope.x,y:1,z:-slope.z});}
 const points=b.polygon??[[b.x-b.w/2,b.z-b.d/2],[b.x+b.w/2,b.z-b.d/2],[b.x+b.w/2,b.z+b.d/2],[b.x-b.w/2,b.z+b.d/2]];
 for(let i=0;i<points.length;i++){const a=points[i],c=points[(i+1)%points.length],dx=c[0]-a[0],dz=c[1]-a[1],length=Math.hypot(dx,dz);if(Math.abs((position.x-a[0])*dz-(position.z-a[1])*dx)/length<.001)normals.push({x:dz/length,y:0,z:-dx/length});}
 let normal=normals.sort((a,b)=>Math.abs(b.x*dir.x+b.y*dir.y+b.z*dir.z)-Math.abs(a.x*dir.x+a.y*dir.y+a.z*dir.z))[0];if(!normal)return;
 const length=Math.hypot(normal.x,normal.y,normal.z);normal={x:normal.x/length,y:normal.y/length,z:normal.z/length};
 if(normal.x*dir.x+normal.y*dir.y+normal.z*dir.z>0)normal={x:-normal.x,y:-normal.y,z:-normal.z};
 if(normal.y<-.1)return;
 return {position,normal,size:b.vehicle ? 0.55 : b.kind==='crate' ? Math.min(1.15,b.h*.8,b.w*.8,b.d*.8) : 1.15,ray:{origin:{...origin},direction:{...dir}}};
}
export {SurfaceCursor,SurfaceCache,type SurfaceUpdate,type SnapshotUpdate} from './surface-updates';
