import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {createGame} from '../src/sim.js'
import {MESA,VOLCANO,landmarks,refine} from '../web/landmarks.js'
import {landPoint,landSegment,terrainHeight,terrainPath,worldSize} from '../web/terrain-rules.js'
import {surfaceHit} from '../web/map-view.js'
import {treeCrown} from '../web/crown.js'
import {treeWood} from '../web/tree-model.js'
import {deer} from '../web/deer.js'
import {kernel} from '../web/kernel.js'

const settings=(seed,terrainKind=3,more={})=>({mapType:'generated',terrainKind,mapSize:8,mapPlayers:2,seed,terrainVersion:7,...more})

test('landmarks describe mountains, volcanoes, mesas and waterfalls, older revisions have none',()=>{
  const shapes=new Set(),climates=new Set()
  let falls=0
  for(let seed=40;seed<52;seed++){
    const s=settings(seed),list=landmarks(s)
    climates.add(kernel.terrain_climate())
    assert.ok(list.length>4)
    for(const f of list){
      shapes.add(f.shape)
      if(f.shape===MESA)assert.ok(Math.abs(terrainHeight(s,f.x,f.z)-f.top)<1.6)
      else assert.ok(!landPoint(s,f.x,f.z),'peaks are closed')
      if(!f.fall)continue
      falls++
      assert.ok(landPoint(s,f.fall.x,f.fall.z),'the pool is shallow')
      assert.ok(f.top-terrainHeight(s,f.fall.x,f.fall.z)>8)
      assert.ok(Math.abs(Math.hypot(f.fall.x-f.x,f.fall.z-f.z)-f.fall.edge-12)<.01)
    }
    assert.deepEqual(landmarks({...s,terrainVersion:6}),[])
  }
  assert.deepEqual([...shapes].sort(),[0,1,2])
  assert.deepEqual([...climates].sort(),[0,1,2,3])
  assert.ok(falls>5)
})

test('a citizen reaches the top of a table mountain over its ramp',()=>{
  const s=settings(42),mesa=landmarks(s).find(f=>f.shape===MESA),[a]=mesa.ramps,d=mesa.radius*1.2+mesa.rise/.3+8
  const from={x:mesa.x+d*Math.cos(a),z:mesa.z+d*Math.sin(a)}
  const path=terrainPath(s,from,{x:mesa.x,z:mesa.z})
  assert.ok(path,'there is a route')
  const route=[from,...path,{x:mesa.x,z:mesa.z}]
  for(let i=1;i<route.length;i++)assert.ok(landSegment(s,route[i-1],route[i]))
})

test('fine patches close exactly at the coarse grid and follow the terrain inside',()=>{
  const s=settings(42),width=worldSize(s),list=landmarks(s).filter(f=>f.shape!==VOLCANO).slice(0,3)
  const n=544,cell=width/(n-32),bed=new T.PlaneGeometry(1,1,n,n).rotateX(-Math.PI/2),p=bed.attributes.position
  const axis=i=>{const outside=Math.abs(i)-256;return outside<=0?i*cell:Math.sign(i)*(width/2+outside**2*16)}
  const height=(x,z)=>terrainHeight(s,x,z)
  for(let i=0;i<p.count;i++){
    const x=axis(i%(n+1)-n/2),z=axis(Math.floor(i/(n+1))-n/2)
    p.setXYZ(i,x,height(x,z),z)
  }
  bed.deleteAttribute('uv')
  const before=bed.index.count,{patches,groundAt}=refine(bed,n,cell,list,false,height,()=>{})
  assert.equal(patches.length,list.length)
  const area=g=>{
    const q=g.attributes.position,i=g.index
    let sum=0
    for(let k=0;k<i.count;k+=3){
      const [a,b,c]=[0,1,2].map(j=>i.getX(k+j))
      sum+=((q.getX(b)-q.getX(a))*(q.getZ(c)-q.getZ(a))-(q.getX(c)-q.getX(a))*(q.getZ(b)-q.getZ(a)))/-2
    }
    return sum
  }
  const removed=(before-bed.index.count)/6*cell*cell
  const filled=patches.reduce((sum,{geometry})=>sum+area(geometry),0)
  assert.ok(Math.abs(removed-filled)<1,removed+' '+filled)
  for(const {feature:f} of patches)for(let i=0;i<60;i++){
    const r=f.reach*.9*Math.sqrt(i/60),x=f.x+r*Math.cos(i*2.4),z=f.z+r*Math.sin(i*2.4)
    assert.ok(Math.abs(groundAt(x,z)-height(x,z))<4.5)
  }
  assert.equal(groundAt(list[0].x+list[0].reach*3,list[0].z+900),null)
})

test('a click finds high peaks in front of the plain behind them',()=>{
  const s=settings(42),f=landmarks(s).find(f=>f.shape!==MESA),height=(x,z)=>terrainHeight(s,x,z)
  const top=new T.Vector3(f.x,height(f.x,f.z)+.01,f.z-f.radius*.2)
  top.y=height(top.x,top.z)
  const origin=top.clone().add(new T.Vector3(0,90,40))
  const hit=surfaceHit(new T.Ray(origin,top.clone().sub(origin).normalize()),new T.Vector3(),1024,height,130)
  assert.ok(hit&&Math.abs(hit.y-height(hit.x,hit.z))<.01)
  assert.ok(hit.distanceTo(origin)<=top.distanceTo(origin)+.01)
})

test('the jungle mixes palms with broad crowns and herds wear the coat of their climate',()=>{
  const palms=[0,1,2,3,4,5,6].filter(id=>!treeCrown(id,3).tips.length)
  assert.deepEqual(palms,[1,3,5])
  for(const id of palms){
    const wood=treeWood(id,[],3)
    wood.geometry.computeBoundingBox()
    assert.ok(wood.geometry.boundingBox.max.y>5&&wood.geometry.boundingBox.max.y<9)
  }
  const coats=[0,1,2,3].map(climate=>deer(false,climate).getObjectByName('body').material)
  assert.equal(new Set(coats).size,4)
  assert.equal(deer(false,2).getObjectByName('body').material,coats[2])
})

test('wild herds graze in groups outside the settlements',()=>{
  const game=createGame(2,settings(42)),herd=game.entities.filter(e=>e.type==='deer'),towns=game.entities.filter(e=>e.type==='town')
  const wild=herd.filter(d=>towns.every(t=>Math.hypot(d.x-t.x,d.z-t.z)>60))
  assert.ok(wild.length>40)
  assert.ok(wild.every(d=>wild.some(o=>o!==d&&Math.hypot(o.x-d.x,o.z-d.z)<18)))
})
