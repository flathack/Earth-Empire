import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {fishingModel,dockPose} from '../web/fishing.js'

function digest(model){
  model.updateMatrixWorld(true)
  let hash=2166136261,meshes=0,vertices=0
  model.traverse(node=>{
    if(!node.isMesh)return
    meshes++
    const p=node.geometry.attributes.position.array
    vertices+=p.length/3
    for(const value of p)hash=Math.imul(hash^Math.round((value+10)*1e4),16777619)>>>0
  })
  const box=new T.Box3().setFromObject(model)
  return {hash:hash.toString(16),meshes,vertices,minY:+box.min.y.toFixed(2),maxY:+box.max.y.toFixed(2)}
}

test('dock epochs use four distinct finite styles without changing the refit hull',()=>{
  const docks=[3,6,9,12].map(epoch=>fishingModel('dock',0x4398cc,false,0,epoch))
  const signatures=docks.map(digest)
  assert.equal(new Set(signatures.map(row=>row.hash)).size,4)
  assert.ok(signatures.every(row=>row.meshes===5&&row.vertices>35000))
  assert.ok(signatures.every(row=>row.minY>=-1.1&&row.minY<=-1&&row.maxY>=2.6))
  assert.ok(signatures.slice(1).every(row=>row.maxY>signatures[0].maxY))
  for(const model of docks){
    assert.equal(model.children.length,2)
    assert.equal(model.children[0].children.length,2)
    assert.equal(model.children[1].isGroup,true)
    model.traverse(node=>{
      if(!node.isMesh)return
      assert.equal(node.castShadow,true)
      assert.equal(node.receiveShadow,true)
      for(const value of node.geometry.attributes.position.array)assert.ok(Number.isFinite(value))
    })
    dockPose(model,-5.2,1)
    assert.ok(Number.isFinite(model.rotation.y))
    assert.equal(model.children[0].visible,true)
    assert.equal(model.children[1].visible,true)
  }
  assert.deepEqual(digest(fishingModel('dock',0x4398cc,false,0,4)),digest(fishingModel('dock',0x4398cc,false,0,5)))
  assert.deepEqual(digest(fishingModel('dock',0x4398cc,false,0,15)),digest(fishingModel('dock',0x4398cc,false,0,12)))
  assert.deepEqual(digest(fishingModel('dock',0x4398cc,true,4,12)),digest(fishingModel('dock',0x4398cc,true,4,12)))
})

test('dock epochs keep teams visible, caches separate and copies independent',()=>{
  for(const epoch of [3,6,9,12])for(const team of [0x4398cc,0xd85b3f]){
    const model=fishingModel('dock',team,false,0,epoch),copy=fishingModel('dock',team,false,0,epoch)
    assert.notEqual(model,copy)
    assert.notEqual(model.children[0],copy.children[0])
    const color=new T.Color(team)
    let marked=false
    model.traverse(node=>{
      if(!node.isMesh||!node.geometry.attributes.color)return
      const values=node.geometry.attributes.color.array
      for(let i=0;i<values.length;i+=3)
        if(Math.abs(values[i]-color.r)<1e-6&&Math.abs(values[i+1]-color.g)<1e-6&&Math.abs(values[i+2]-color.b)<1e-6)marked=true
    })
    assert.equal(marked,true,'team marker '+epoch)
    copy.children[0].position.y=-1
    assert.equal(model.children[0].position.y,0)
  }
  const red=fishingModel('dock',0xd85b3f,false,0,12),blue=fishingModel('dock',0x4398cc,false,0,12)
  let differing=false
  blue.traverse(node=>{
    if(!node.isMesh)return
    const other=red.children[1].children.find(mesh=>mesh.material===node.material)
    if(other&&other.geometry.attributes.color&&node.geometry.attributes.color.array.some((v,i)=>v!==other.geometry.attributes.color.array[i]))differing=true
  })
  assert.equal(differing,true)
})

test('dock shelter and cranes clear standing adults above the pier deck in all four eras',()=>{
  const ray=new T.Raycaster()
  const deckTop=0.194
  for(const epoch of [3,6,9,12]){
    const dock=fishingModel('dock',0x4398cc,false,0,epoch)
    dock.updateMatrixWorld(true)
    const shelter=dock.children[1]
    // Raycast upward from the open unloading aisle (clear of the left-side creel
    // baskets) and verify >= 2.12 m clear headroom under fascia, crossbeams & roof.
    let minHeadroom=Infinity
    for(const x of [-.15,0,.15,.35]){
      for(const z of [-.25,.31,.95,1.05]){
        ray.set(new T.Vector3(x,deckTop+.02,z),new T.Vector3(0,1,0))
        const hit=ray.intersectObject(shelter,true)[0]
        if(hit)minHeadroom=Math.min(minHeadroom,hit.point.y-deckTop)
      }
    }
    assert.ok(Number.isFinite(minHeadroom)&&minHeadroom>=2.12,`epoch ${epoch} headroom ${minHeadroom.toFixed(3)} m < 2.12 m`)
    // Check direct horizontal entry clearance from the landward steps through
    // the open shelter bay up to 2.12 m above the deck.
    for(const x of [-.2,0,.2,.35]){
      for(const y of [deckTop+.8,deckTop+1.5,deckTop+2.10]){
        ray.set(new T.Vector3(x,y,2.0),new T.Vector3(0,0,-1))
        const hit=ray.intersectObject(shelter,true)[0]
        assert.ok(!hit||hit.distance>1.8,`epoch ${epoch} entry blocked at x=${x}, y=${y.toFixed(2)}`)
      }
    }
  }
})

test('both cranes connect the hook to the boom over the actual pier on either bank',()=>{
  const ray=new T.Raycaster()
  for(const [epoch,x,z,clearance,top] of [[9,.2,-1.35,2.26,4.05],[12,.42,-1.27,2.41,3.55]]){
    const dock=fishingModel('dock',0x4398cc,false,0,epoch)
    for(const bank of [-1,1])for(const offset of [3.8,4.5,5.5]){
      dockPose(dock,bank*offset)
      dock.updateMatrixWorld(true)
      const [deck,shelter]=dock.children
      const origin=new T.Vector3(x*bank,.4,z*bank)
      ray.set(origin,new T.Vector3(0,-1,0))
      const floor=ray.intersectObject(deck,true)[0]?.point.y
      ray.set(origin,new T.Vector3(0,1,0))
      const hook=ray.intersectObject(shelter,true)[0]?.point.y
      assert.ok(floor>.18&&floor<.2,'missing board under hook')
      assert.ok(hook-floor>=clearance&&hook-floor<clearance+.02,'hook clearance '+(hook-floor))
      // Start above the curved hook's opening. Every slice must hit a
      // solid part of the neck, pulley, suspension line or boom on axis.
      for(let y=hook+.16;y<top;y+=.01){
        ray.set(new T.Vector3(origin.x,y,origin.z+.2),new T.Vector3(0,0,-1))
        const hits=ray.intersectObject(shelter,true)
        assert.ok(hits.some(hit=>Math.abs(hit.distance-.2)<.13),'gap in hoist at '+y)
      }
    }
  }
})
