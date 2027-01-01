import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {constructionSites,buildStage} from '../web/globe-sites.js'

test('only active, owned and versioned foundations become globe contacts',()=>{
  const job={kind:'Barracks',ticks_left:72,target_up:[0,1,0],target_forward:[0,0,1]}
  const worker={id:5,kind:'Villager',owner:1,order:{FoundBuilding:job},construction:{total:90}}
  const frame={player:{seat:1},entities:[worker,{...worker,id:6,owner:0},{...worker,id:7,construction:null}]}
  const [site]=constructionSites(frame)
  assert.deepEqual(constructionSites(frame),[{id:'site-5',builder:5,kind:'Barracks',owner:1,
    up:job.target_up,forward:job.target_forward,progress:.2}])
  assert.equal(frame.entities.length,3)
  assert.notEqual(site.id,worker.id)
  worker.order='Idle'
  assert.deepEqual(constructionSites(frame),[])
})

test('construction planes turn with the planet, clip hits and leave shared materials intact',()=>{
  const original=new T.MeshStandardMaterial(),geometry=new T.BoxGeometry(4,8,4)
  const rotation=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),Math.PI/2)
  for(const type of ['town','barracks','launchpad']){
    const root=new T.Group(),node=new T.Group()
    const block=new T.Mesh(geometry,original)
    block.position.y=4
    node.add(block)
    root.add(node)
    root.scale.setScalar(1/2048)
    const stage=buildStage(root,node,type)
    const hit=height=>stage.accepts({object:block,point:new T.Vector3(0,0,1+height/2048)})
    stage.update([0,1,0],rotation,2048,0)
    assert.equal(hit(0),false)
    assert.equal(root.children[1].children[1].visible,false)
    stage.update([0,1,0],rotation,2048,.5)
    assert.equal(hit(3.9),true)
    assert.equal(hit(4.1),false)
    assert.ok(root.children[1].children[1].visible)
    assert.equal(original.clippingPlanes,null)
    assert.notEqual(block.material,original)
    let disposed=0
    block.material.addEventListener('dispose',()=>disposed++)
    stage.dispose()
    assert.equal(disposed,1)
    assert.deepEqual(root.children,[node])
  }
})
