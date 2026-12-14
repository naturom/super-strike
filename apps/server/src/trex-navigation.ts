import {movementSolids,solidBottom,intersects,footprint,solidTop,wallDistance,TREX_RULES,type Solid,type Vec3,type MapDefinition} from '@sirocco/shared';
type Node=Vec3&{key:string;ix:number;iz:number};
export type NavigationSearch={from:Vec3;start?:Node;goal?:Node;open:Queue;cost:Map<string,number>;came:Map<string,Node>;closed:Set<string>;iterations:number;done:boolean;route:Vec3[]};
class Queue {
 private items:{node:Node;score:number}[]=[];
 push(node:Node,score:number){const entry={node,score};this.items.push(entry);let i=this.items.length-1;while(i){const parent=(i-1)>>1;if(this.items[parent].score<=score)break;this.items[i]=this.items[parent];i=parent;}this.items[i]=entry;}
 pop(){if(!this.items.length)return;const result=this.items[0],last=this.items.pop()!;if(this.items.length){let i=0;while(i*2+1<this.items.length){let child=i*2+1;if(child+1<this.items.length&&this.items[child+1].score<this.items[child].score)child++;if(this.items[child].score>=last.score)break;this.items[i]=this.items[child];i=child;}this.items[i]=last;}return result.node;}
}
/** Lazily cached multilevel navigation. No map-specific waypoints or player data
 * are baked into the graph, so creatures use the same cover and floor geometry. */
export class TrexNavigation {
 private cache=new Map<string,Node[]>();private edges=new Map<string,Node[]>();readonly cell:number;private radius:number;private height:number;private maxStep:number;
 // Exhausting a search proves that no node visited can reach a node
 // outside this set. Keep just the last such region for repeated pursuits.
 private exhausted?:Set<string>;
 private pending:NavigationSearch[]=[];private workedAt=-Infinity;
 readonly bounds:{minX:number;maxX:number;minZ:number;maxZ:number};
 constructor(readonly solids:Solid[],readonly map:MapDefinition,profile:{radius?:number;height?:number;cell?:number;maxStep?:number}={}){this.cell=profile.cell??1.1;this.radius=profile.radius??TREX_RULES.radius;this.height=profile.height??TREX_RULES.height;this.maxStep=profile.maxStep??.65;this.bounds=map.bounds??{minX:-29,maxX:29,minZ:-23,maxZ:23};}
 // Each column can contain several walkable surfaces (e.g. the yard and
 // the catwalk above it). Resolve support with the same footprint as collision.
 private surfaces(x:number,z:number){
  const b=this.bounds,r=this.radius;
  if(x<b.minX+r||x>b.maxX-r||z<b.minZ+r||z>b.maxZ-r)return [];
  const nearby=movementSolids(this.solids,x,z,r),at={x,z};
  const heights:number[]=[];
  let base=false;
  for(const s of nearby){
   if(s.kind!=='floor'||!footprint(at,s,r))continue;
   const top=solidTop(s,at);
   if(solidBottom(s,at)<=0&&footprint(at,s,.001))base=true;
   if(!heights.includes(top))heights.push(top);
  }
  if(!base&&!heights.includes(0))heights.push(0);
  const points:Vec3[]=[];
  for(const y of heights){
   if(this.map.water&&y+this.height<=this.map.water.level+.02)continue;
   const feet={x,z,y:y+.012};
   if(!nearby.some(s=>intersects(feet,s,this.height,r)))points.push({x,y,z});
  }
  return points;
 }
 point(x:number,z:number,level=0):Vec3|undefined{
  let best:Vec3|undefined;
  for(const p of this.surfaces(x,z))if(!best||Math.abs(p.y-level)<Math.abs(best.y-level))best=p;
  return best;
 }
 stepFrom(from:Vec3,x:number,z:number){
  const p=this.point(x,z,from.y);
  return p&&Math.abs(p.y-from.y)<=this.maxStep+.0001?p:undefined;
 }
 private column(ix:number,iz:number){
  const key=ix+','+iz;
  let column=this.cache.get(key);
  if(!column){
   column=this.surfaces(this.bounds.minX+ix*this.cell,this.bounds.minZ+iz*this.cell)
    .map(p=>({...p,key:key+':'+p.y,ix,iz}));
   this.cache.set(key,column);
  }
  return column;
 }
 nearest(p:Vec3,rings=3,fromStart=false){
  const ix=Math.round((p.x-this.bounds.minX)/this.cell),iz=Math.round((p.z-this.bounds.minZ)/this.cell);
  let best:Node|undefined,score=Infinity;
  for(let r=0;r<=rings;r++){
   for(let x=-r;x<=r;x++)for(let z=-r;z<=r;z++){
    if(r&&Math.abs(x)!==r&&Math.abs(z)!==r)continue;
    for(const n of this.column(ix+x,iz+z)){
     const d=Math.hypot(n.x-p.x,n.z-p.z,n.y-p.y);
     if(d>=score||d>this.cell*2||fromStart&&!this.clear(p,n))continue;
     best=n;score=d;
    }
   }
   if(best&&score<(r+.5)*this.cell)break;
  }
  return best;
 }
 clear(a:Vec3,b:Vec3){
  // A grid edge can span several stair treads. Apply the rise limit per
  // physical step, never to the combined rise of the whole edge.
  const steps=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/.09));
  let last=a;
  for(let i=1;i<=steps;i++){
   const t=i/steps,p=this.stepFrom(last,a.x+(b.x-a.x)*t,a.z+(b.z-a.z)*t);
   if(!p)return false;
   last=p;
  }
  return Math.abs(last.y-b.y)<=this.maxStep+.0001;
 }
 private neighbors(node:Node){
  let result=this.edges.get(node.key);if(result)return result;
  result=[];
  for(let x=-1;x<=1;x++)for(let z=-1;z<=1;z++){
   if(!x&&!z)continue;
   for(const next of this.column(node.ix+x,node.iz+z))if(this.clear(node,next))result.push(next);
  }
  this.edges.set(node.key,result);return result;
 }
 private search(from:Vec3,to:Vec3):NavigationSearch{
  const start=this.nearest(from,3,true),goal=this.nearest(to);
  const open=new Queue(),cost=new Map<string,number>();
  const done=!start||!goal||!!(this.exhausted?.has(start.key)&&!this.exhausted.has(goal.key));
  if(start&&!done){open.push(start,0);cost.set(start.key,0);}
  return {from:{x:from.x,y:from.y,z:from.z},start,goal,open,cost,came:new Map(),closed:new Set(),iterations:0,done,route:[]};
 }
 private expand(job:NavigationSearch){
  if(job.done)return;let node=job.open.pop();job.iterations++;if(!node){this.exhausted=job.closed;job.done=true;return;}if(job.closed.has(node.key))return;
  if(node.key===job.goal!.key){const route:Vec3[]=[node];while(node.key!==job.start!.key){node=job.came.get(node.key)!;route.push(node);}route.reverse();job.route=route.length&&this.clear(job.from,route[0])?route:[];job.done=true;return;}
  job.closed.add(node.key);for(const next of this.neighbors(node)){const score=job.cost.get(node.key)!+Math.hypot(next.x-node.x,next.z-node.z)+Math.abs(next.y-node.y)*.6;if(score>=(job.cost.get(next.key)??Infinity))continue;job.cost.set(next.key,score);job.came.set(next.key,node);job.open.push(next,score+1.25*Math.hypot(job.goal!.x-next.x,job.goal!.z-next.z,job.goal!.y-next.y));}
 }
 /** Synchronous helper for offline checks; live creatures use the shared work queue. */
 path(from:Vec3,to:Vec3){const job=this.search(from,to);while(!job.done)this.expand(job);return job.route;}
 request(from:Vec3,to:Vec3){const job=this.search(from,to);if(!job.done)this.pending.push(job);return job;}
 cancel(job?:NavigationSearch){if(!job)return;job.done=true;job.route=[];this.pending=this.pending.filter(p=>p!==job);}
 clearWork(){for(const job of this.pending){job.done=true;job.route=[];}this.pending=[];this.workedAt=-Infinity;}
 /** Share a small, fair budget across every creature, rather than blocking the
  * entire room until one cold path search has explored thousands of nodes. */
 work(time:number,budgetMs=2,maxExpansions=192){
  if(this.workedAt===time)return 0;this.workedAt=time;const start=performance.now();let count=0;
  while(this.pending.length&&count<maxExpansions&&performance.now()-start<budgetMs){const job=this.pending.shift()!;if(job.done)continue;this.expand(job);count++;if(!job.done)this.pending.push(job);}
  return count;
 }
 spawn(p:Vec3,yaw:number,occupied:Vec3[]){
  for(const distance of [8,10,12,6,14,4,3.5])for(const angle of [0,.18,-.18,.36,-.36,.52,-.52]){
   const aim=yaw+angle,point=this.point(p.x-Math.sin(aim)*distance,p.z-Math.cos(aim)*distance,p.y);if(!point||point.y>p.y+.6||occupied.some(o=>Math.hypot(o.x-point.x,o.z-point.z)<2.1))continue;
   const origin={x:p.x,y:p.y+1.6,z:p.z},d={x:point.x-origin.x,y:point.y+.7-origin.y,z:point.z-origin.z},length=Math.hypot(d.x,d.y,d.z);if(wallDistance(origin,{x:d.x/length,y:d.y/length,z:d.z/length},this.solids)<length-.2)continue;
   const nearest=this.nearest(point,1,true);if(nearest&&Math.abs(nearest.y-point.y)<.4&&this.clear(point,nearest))return point;
  }
 }
}
