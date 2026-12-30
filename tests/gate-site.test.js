import test from 'node:test'
import assert from 'node:assert/strict'
import {gateSite,gateStatus} from '../web/construction.js'
import {openGate} from '../src/forts.js'

function span(forts=4){
  const entities=[-2,-1,0,1,2].map((k,id)=>({
    id:id+1,type:'wall',owner:0,x:12.125+k*1.35,z:9.75+k*.9,
    hp:450,maxHp:450,buildTotal:35,buildLeft:0
  }))
  return {forts,entities,settings:{profile:'EE'}}
}

test('wall selection reports the reason for a disabled gate without changing coordinates',()=>{
  for(const revision of [3,4]){
    const game=span(revision),wall=game.entities[2]
    const before=structuredClone(game)
    assert.equal(gateStatus(game,wall),'ready')
    for(const end of [0,1,3,4])assert.equal(gateStatus(game,game.entities[end]),'line')
    assert.deepEqual(game,before)
    const obstacle={id:6,x:wall.x,z:wall.z+1.55,hp:1,owner:0}
    game.entities.push(obstacle)
    for(const owner of [0,1]){
      obstacle.owner=owner
      for(const type of ['soldier','priest','prophet','villager']){
        obstacle.type=type
        assert.equal(gateStatus(game,wall),'unit')
      }
      obstacle.type='house'
      assert.equal(gateStatus(game,wall),'occupied')
      obstacle.planned=true
      assert.equal(gateSite(game,wall),owner!==0)
      obstacle.planned=false
    }
    obstacle.hp=0
    assert.equal(gateSite(game,wall),true)
    for(const e of game.entities)e.z-=6
    assert.equal(gateStatus(game,wall),'terrain')
    game.settings.mapType='plains'
    assert.equal(gateStatus(game,wall),'ready')
  }
})

test('a contact missing from the preview still blocks conversion on the server',()=>{
  const game=span(),wall=game.entities[2]
  const preview={...game,entities:game.entities.slice()}
  game.entities.push({type:'soldier',owner:1,id:6,x:wall.x,z:wall.z,hp:10})
  const before=structuredClone(game)
  assert.equal(gateSite(preview,wall),true)
  assert.equal(openGate(game,wall),'site')
  assert.deepEqual(game,before)
  assert.equal(gateSite(preview,wall),true)
})

test('revisions before gate conversion and invalid centres stay disabled',()=>{
  for(const revision of [1,2,5,3.5,2**32+3]){
    const game=span(revision)
    assert.equal(gateSite(game,game.entities[2]),false)
  }
  const game=span()
  for(const change of [{planned:true},{hp:0},{buildLeft:1},{type:'tower'}]){
    assert.equal(gateStatus(game,{...game.entities[2],...change}),'invalid')
  }
})
