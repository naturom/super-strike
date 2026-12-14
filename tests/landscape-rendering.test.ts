import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {WorldArt,disposeGroup} from '../apps/web/components/world';
import {terrainDetail} from '../apps/web/components/terrain-detail';
import {checkDepth} from './fixtures/check-depth';

test('static scenery avoids competing faces and reuses detail maps across map changes',()=>{
 const previous=globalThis.document;
 const context=new Proxy({},{get:()=>()=>{}});
 globalThis.document={createElement:()=>({getContext:()=>context})} as unknown as Document;
 let art:WorldArt|undefined;
 try{
  art=new WorldArt({} as THREE.WebGLRenderer,{terrain:false});
  const detail=terrainDetail(art);
  for(const [id,budget] of [['relay',35],['market',30],['island',14],['caverns',14]] as const){
   const root=art.build(id);
   try{
    root.updateMatrixWorld(true);
    let draws=0;
    root.traverse(o=>{
     if(!(o instanceof THREE.Mesh))return;
     draws++;
     for(const attr of Object.values(o.geometry.attributes) as THREE.BufferAttribute[]){
      assert.ok(attr.array.every(Number.isFinite),id+' invalid vertex data');
     }
    });
    assert.ok(draws<=budget,id+' exceeded its static mesh budget');
    assert.equal(terrainDetail(art),detail);
    checkDepth(root);
   }finally{disposeGroup(root);}
  }
  assert.equal(art.textures.filter(t=>t instanceof THREE.DataTexture).length,1);
 }finally{art?.destroy();globalThis.document=previous;}
});
