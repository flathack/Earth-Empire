import test from 'node:test'
import assert from 'node:assert/strict'
import {person,pose,detail} from '../web/people.js'
import {releaseRig} from '../web/rig.js'

test('both lids and eyes follow the neck on all six detailed heads only',()=>{
  for(let id=0;id<6;id++){
    const actor=person(false,0x4398cc,id)
    const skin=actor.getObjectByName('figure')
    const {bones}=skin.skeleton
    const neck=bones.findIndex(b=>b.name==='archer-neck')
    for(const distance of [4,35,70,4]){
      detail(actor,distance)
      const {skinIndex:i,skinWeight:w,position:p}=skin.geometry.attributes
      for(const name of ['eyelids','gaze']){
        const bone=bones.findIndex(b=>b.name===name)
        assert.equal(bones[bone].parent,bones[neck])
        const sides=new Set()
        for(let v=0;v<i.count;v++)if(i.getY(v)===bone){
          assert.equal(i.getX(v),neck)
          assert.ok(Math.abs(w.getX(v)+w.getY(v)-1)<1e-6)
          assert.ok(p.getY(v)>1.58&&p.getY(v)<1.61)
          sides.add(Math.sign(p.getX(v)))
        }
        assert.equal(sides.size,distance===4?2:0)
      }
    }
    releaseRig(actor)
  }
})

test('independent eyelids and fixation while aiming on shared geometry',()=>{
  const actors=[0,1].map(()=>person(true,0x4398cc,1,'bow','archer'))
  for(const [id,actor] of actors.entries()){
    detail(actor,4)
    pose(actor,{id},80,false)
  }
  const [a,b]=actors
  assert.equal(a.getObjectByName('figure').geometry,b.getObjectByName('figure').geometry)
  assert.equal(a.getObjectByName('eyelids').position.y,-.0092)
  assert.notEqual(b.getObjectByName('eyelids').position.y,a.getObjectByName('eyelids').position.y)
  pose(a,{id:0},400,false)
  assert.equal(a.getObjectByName('gaze').position.x,.0021)
  pose(a,{id:0,order:{type:'attack',target:2}},400,false)
  assert.equal(a.getObjectByName('gaze').position.x,0)
  actors.forEach(releaseRig)
})
