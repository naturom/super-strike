import * as THREE from 'three';
import type {WorldArt} from './world';

// Bake a seamless height field once. RG stores its slopes, B the relief and A
// the broad colour variation. Sharing mipmaps keeps distant detail stable.
const fields=new WeakMap<WorldArt,THREE.DataTexture>();
export function terrainDetail(art:WorldArt){
 const cached=fields.get(art);
 if(cached)return cached;
 const size=256,values=new Float32Array(size*size),rgba=new Uint8ClampedArray(size*size*4);
 let seed=834;
 for(let cells=4;cells<=128;cells*=2){
  const grid=new Float32Array(cells*cells);
  for(let i=0;i<grid.length;i++){
   seed=(Math.imul(1664525,seed)+1013904223)>>>0;
   grid[i]=seed/4294967296-.5;
  }
  const amplitude=.68*Math.pow(4/cells,.72);
  for(let y=0;y<size;y++){
   const v=y*cells/size,j=Math.floor(v),t=v-j,fy=t*t*(3-2*t),a=j*cells,b=(j+1)%cells*cells;
   for(let x=0;x<size;x++){
    const u=x*cells/size,i=Math.floor(u),k=(i+1)%cells,s=u-i,fx=s*s*(3-2*s);
    const n=grid[a+i]*(1-fx)+grid[a+k]*fx,m=grid[b+i]*(1-fx)+grid[b+k]*fx;
    const index=x+y*size;
    values[index]+=(n*(1-fy)+m*fy)*amplitude;
    if(cells===16)rgba[index*4+3]=128+values[index]*300;
   }
  }
 }
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const i=y*size+x;
  rgba[4*i]=128+1650*(values[y*size+(x+size-1)%size]-values[y*size+(x+1)%size]);
  rgba[4*i+1]=128+1650*(values[(i+values.length-size)%values.length]-values[(i+size)%values.length]);
  rgba[4*i+2]=128+values[i]*245;
 }
 const texture=new THREE.DataTexture(new Uint8Array(rgba.buffer),size,size);
 texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
 texture.generateMipmaps=true;texture.minFilter=THREE.LinearMipMapLinearFilter;texture.magFilter=THREE.LinearFilter;
 texture.needsUpdate=true;art.textures.push(texture);fields.set(art,texture);
 return texture;
}

// Project the same seams across floors, vertical faces and sloping vaults.
// Normals use the baked gradients instead of evaluating noise per fragment.
export function weatherRock(art:WorldArt,material:THREE.MeshStandardMaterial,cave:boolean){
 const detail=terrainDetail(art);
 material.name=cave?'Layered limestone':'Mossy granite';
 material.onBeforeCompile=shader=>{
  shader.uniforms.relief={value:detail};
  shader.vertexShader='varying vec3 stonePoint; varying vec3 stoneAxis;\n'+shader.vertexShader
   .replace('#include <begin_vertex>','#include <begin_vertex>\nstonePoint=position; stoneAxis=normal;');
  shader.fragmentShader='varying vec3 stonePoint; varying vec3 stoneAxis; uniform sampler2D relief;\n'+shader.fragmentShader
   .replace('#include <map_fragment>',/* glsl */`
    vec3 axis = normalize(stoneAxis);
    vec3 w = axis*axis; w *= w; w /= max(.001,w.x+w.y+w.z);
    vec3 p = stonePoint*.21;
    float drift=texture2D(relief,(stonePoint.xz+stonePoint.y*vec2(.24,.61))*.054).a;
    p+=drift*.13;
    vec4 yz = texture2D(relief,p.yz), xz = texture2D(relief,p.xz), xy = texture2D(relief,p.xy);
    vec4 field = yz*w.x+xz*w.y+xy*w.z;
    vec3 slope = vec3(0.,yz.rg-.502)*w.x+vec3(xz.r-.502,0.,xz.g-.502)*w.y+vec3(xy.rg-.502,0.)*w.z;
    vec3 q = p*2.7 + field.b*.11;
    #ifdef USE_MAP
     vec3 grain = texture2D(map,q.yz).rgb*w.x+texture2D(map,q.xz).rgb*w.y+texture2D(map,q.xy).rgb*w.z;
     diffuseColor.rgb *= mix(vec3(1.),grain*2.3,.65);
    #endif
    float layer = stonePoint.y*1.23 + drift*1.65 + field.b*1.35 + dot(stonePoint.xz,vec2(.16,.10));
    float seam = 1.-smoothstep(.0,.07+fwidth(layer),abs(fract(layer)-.5));
    float vein = 1.-smoothstep(.0,.025+fwidth(field.b),abs(field.b-.46));
    float rockFace=1.-w.y;
    float wet = ${cave?'(1.-smoothstep(-.55,.18,stonePoint.y+field.b*.23))*smoothstep(7.,13.,stonePoint.z)':'1.-smoothstep(.0,.4,stonePoint.y)'};
    diffuseColor.rgb *= (.73+field.b*.56)*(1.-seam*.28*rockFace*smoothstep(.28,.74,drift));
    diffuseColor.rgb *= mix(vec3(1.),vec3(.34,.65,.67),wet);
    ${cave?`
     diffuseColor.rgb *= mix(vec3(.60,.73,.84),vec3(1.20,1.04,.84),smoothstep(.12,.95,field.a*.48+drift*.52));
     diffuseColor.rgb += vec3(.077,.071,.06)*vein*rockFace;
     float base=stonePoint.y+3.35*smoothstep(7.,18.,stonePoint.z)*(1.-smoothstep(17.,32.,abs(stonePoint.x)));
     float edge=smoothstep(.0,1.22,base)* (1.-smoothstep(2.6,5.6,base));
     diffuseColor.rgb *= mix(.48,.29,smoothstep(3.,5.,base))*(1.-rockFace*.53*(1.-edge));
     diffuseColor.rgb *= mix(.79,1.06,drift);
     // Bounce from the two central lanterns without extra point lights.
     vec3 amber=stonePoint-vec3(0.,1.,-6.);
     vec3 cyan=stonePoint-vec3(0.,.25,10.);
     diffuseColor.rgb*=1.+vec3(4.,1.55,.34)/(1.+dot(amber,amber)*.24)
                        +vec3(.04,2.26,3.55)/(1.+dot(cyan,cyan)*.19);
    `:`
     float moss=smoothstep(.52,.72,field.b+axis.y*.17);
     diffuseColor.rgb *= mix(vec3(.94,.98,1.07),vec3(.43,.66,.17),moss);
    `}
   `)
   .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.29,wet);')
   .replace('#include <normal_fragment_maps>',`
    vec3 tangentSlope=slope-axis*dot(axis,slope);
    normal=normalize(normal+mat3(viewMatrix)*tangentSlope*(.78+.48*rockFace));
   `);
 };
 material.customProgramCacheKey=()=>cave?'limestone-relief':'granite-relief';
 return material;
}

export function rippledWater(art:WorldArt,material:THREE.MeshStandardMaterial,time:{value:number},sea:boolean){
 const detail=terrainDetail(art);
 material.name=sea?'Lagoon':'Underground pool';
 material.userData.noRaycast=true;
 material.onBeforeCompile=shader=>{
  shader.uniforms.relief={value:detail};shader.uniforms.waterTime=time;
  shader.vertexShader='varying vec2 waterPoint;\n'+shader.vertexShader
   .replace('#include <begin_vertex>','#include <begin_vertex>\nwaterPoint=position.xz;');
  shader.fragmentShader='varying vec2 waterPoint; uniform sampler2D relief; uniform float waterTime;\n'+shader.fragmentShader
   .replace('#include <color_fragment>',/* glsl */`#include <color_fragment>
    vec4 swell=texture2D(relief,waterPoint*.053+vec2(waterTime*.011,0.));
    vec4 ripples=texture2D(relief,waterPoint.yx*vec2(.29,.13)+vec2(.019,-.027)*waterTime);
    vec2 wave=(swell.rg+ripples.gr-1.004);
    ${sea?`
     vec2 radial=waterPoint/vec2(54.,44.);
     float a=atan(radial.y,radial.x);
     float radius=length(radial)/(1.+.035*sin(a*3.+.6)+.028*sin(a*7.-1.1));
     float shelf=1.-smoothstep(1.05,1.48,radius+swell.a*.095);
     float edge=radius-1.041+(swell.b-.5)*.038+.007*sin(a*19.+waterTime*1.4);
     float foam=(1.-smoothstep(.001,.038,abs(edge)))*smoothstep(.32,.70,ripples.b);
     diffuseColor.rgb=mix(vec3(.012,.088,.165),vec3(.075,.51,.42),shelf)*(.75+swell.b*.45);
     diffuseColor.rgb+=vec3(.64,.79,.72)*foam;
    `:`
     diffuseColor.rgb*=.6+swell.b;
    `}
   `)
   .replace('#include <normal_fragment_maps>',`
    normal=normalize(normal+mat3(viewMatrix)*vec3(wave.x,0.,wave.y)*${sea?'.28':'.14'});
   `)
   .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
    float grazing=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
    totalEmissiveRadiance+=${sea?'vec3(.18,.32,.47)*grazing':'vec3(.005,.075,.087)*(.26+grazing+ripples.b*.18)'};
   `);
 };
 material.customProgramCacheKey=()=>sea?'lagoon-ripples':'pool-ripples';
 return material;
}
