import {isSidearm,type AvatarId,type Weapon} from '@sirocco/shared';
type Point=readonly [number,number,number];
export type GunGrip={support:Point;worldSupport:Point;reload:'box'|'top'|'belt';magazineContact:Point};
/** Palm contacts are authored against each actual gun, rather than treating a
 * bullpup top magazine or a belt box as a rifle's downward magazine. */
const boxCorner:Point=[-.231,-.128,-.300];
const grips:Record<Weapon,GunGrip>={
 rifle:{support:[-.025,-.09,-.34],worldSupport:[-.055,-.09,-.20],reload:'box',magazineContact:[-.065,-.02,.015]},
 pistol:{support:[-.072,-.143,.052],worldSupport:[-.072,-.143,.052],reload:'box',magazineContact:[-.054,-.018,.015]},
 smg:{support:[-.025,-.10,-.255],worldSupport:[-.045,-.10,-.18],reload:'box',magazineContact:[-.065,-.03,.015]},
 marksman:{support:[-.025,-.105,-.37],worldSupport:[-.055,-.09,-.20],reload:'box',magazineContact:[-.065,-.015,.015]},
 ak47:{support:[-.025,-.09,-.35],worldSupport:[-.055,-.09,-.21],reload:'box',magazineContact:[-.062,-.025,.035]},
 m4a1s:{support:[-.025,-.09,-.34],worldSupport:[-.055,-.09,-.20],reload:'box',magazineContact:[-.065,-.02,.015]},
 p90:{support:[-.025,-.135,-.23],worldSupport:[-.045,-.135,-.16],reload:'top',magazineContact:[-.070,.004,.11]},
 scar:{support:[-.025,-.10,-.35],worldSupport:[-.055,-.10,-.21],reload:'box',magazineContact:[-.065,-.015,.015]},
 m249:{support:boxCorner,worldSupport:boxCorner,reload:'belt',magazineContact:[-.205,.01,-.018]},
 deagle:{support:[-.079,-.150,.064],worldSupport:[-.079,-.150,.064],reload:'box',magazineContact:[-.058,-.02,.015]},
};
export const gunGrip=(weapon:Weapon)=>grips[weapon];
export function worldGunHold(weapon:Weapon,avatar:AvatarId):Point{
 if(weapon==='m249'){
  // Keep the front corner within reach without extending the upper arm.
  if(avatar==='wonder-woman')return [.107,1.431,-.343];
  return avatar==='ultraman'?[.155,1.396,-.29]:[.165,1.408,-.30];
 }
 if(isSidearm(weapon))return [0,avatar==='ironman'?1.43:avatar==='wonder-woman'?1.37:1.41,-.56];
 return avatar==='ironman'?[.18,1.355,-.30]:avatar==='wonder-woman'?[.094,1.414,-.390]:[.21,1.30,-.29];
}

/** Firing hand stays on the backstrap; the other hand wraps its fingers below the trigger. */
export function sidearmGrip(weapon:Weapon,fitted=false){
 return {right:(weapon==='deagle'?[.066,-.130,.077]:[.058,-.118,.066]) as Point,rightRotation:(fitted?[.17,.48,-1.52]:[.15,.15,-1.52]) as Point,supportRotation:[.10,fitted?-.45:-.12,1.50] as Point};
}
