import type {Player,Vec3} from '@sirocco/shared';
import type {TrexNavigation,NavigationSearch} from './trex-navigation';

const distance=(a:Vec3,b:Vec3)=>Math.hypot(a.x-b.x,a.z-b.z,a.y-b.y);

/** Shared pursuit state for a single creature. An unreachable player on a
 * ladder or behind a low door must not pin every hunter to that location. */
export class CreatureRoute {
 private blocked=new Map<string,Vec3&{until:number}>();
 private goalId:string|null=null;
 private destination?:Vec3;
 private search?:NavigationSearch;
 private route:Vec3[]=[];
 private retryAt=0;
 private roam=0;
 stop(nav:TrexNavigation){
  nav.cancel(this.search);this.search=undefined;this.route=[];
  this.goalId=null;this.destination=undefined;this.retryAt=0;
 }
 private avoid(time:number){
  if(this.goalId&&this.destination)this.blocked.set(this.goalId,{...this.destination,until:time+8000});
  this.goalId=null;this.destination=undefined;this.route=[];this.retryAt=0;
 }
 choose(nav:TrexNavigation,time:number,from:Vec3,players:Player[],owner?:string){
  if(this.search?.done){
   const route=this.search.route;
   this.search=undefined;
   if(!route.length)this.avoid(time);
   else{
    // The creature can keep walking while the shared queue plans a new path.
    // Join that path ahead of its current position, not at the old start.
    let index=0;
    for(let i=0;i<route.length;i++)if(distance(from,route[i])<2*nav.cell&&nav.clear(from,route[i]))index=i;
    this.route=route.slice(index);
   }
  }
  for(const [id,p] of this.blocked)if(p.until<=time)this.blocked.delete(id);
  let target:Player|undefined,best=Infinity;
  for(const p of players){
   if(!p.connected||p.hp<=0)continue;
   const blocked=this.blocked.get(p.id);
   if(blocked&&distance(p,blocked)<1.5)continue;
   if(blocked)this.blocked.delete(p.id);
   const cost=p.id===owner?Number.MAX_VALUE:distance(from,p)*(this.goalId===p.id ? .85 : 1);
   if(cost<best){target=p;best=cost;}
  }
  if(this.goalId!==(target?.id??null)){
   this.stop(nav);this.goalId=target?.id??null;
  }
  return target;
 }
 next(nav:TrexNavigation,time:number,from:Vec3,goal:Player|undefined,seed:number){
  while(this.route.length&&distance(from,this.route[0])<.001)this.route.shift();
  if(goal&&this.destination&&!this.search&&!this.route.length&&distance(goal,this.destination)<.25){
   // We got to the nearest grid cell but still cannot interact. Walk the
   // final fraction of a cell if possible, otherwise try another player.
   if(Math.hypot(from.x-goal.x,from.z-goal.z)>.09&&nav.clear(from,goal))this.route=[{x:goal.x,y:goal.y,z:goal.z}];
   else{this.avoid(time);return;}
  }
  const moved=goal&&(!this.destination||distance(goal,this.destination)>.25);
  if(!this.search&&time>=this.retryAt&&(moved||!this.route.length)){
   this.retryAt=time+(goal?850:500);
   let to:Vec3|undefined;
   if(goal)to={x:goal.x,y:goal.y,z:goal.z};
   else{
    const angle=++this.roam*2.399+seed*.7,d=7+this.roam%7;
    to=nav.point(from.x+Math.sin(angle)*d,from.z+Math.cos(angle)*d,from.y);
   }
   if(to){
    this.destination=to;
    if(nav.clear(from,to))this.route=[to];
    else this.search=nav.request(from,to);
   }
  }
  const next=this.route[0];
  if(next&&Math.hypot(next.x-from.x,next.z-from.z)<.001){this.route.shift();return;}
  return next;
 }
 obstructed(time:number){
  this.route=[];this.destination=undefined;this.retryAt=time+180;
 }
}
