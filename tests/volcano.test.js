import test from 'node:test'
import assert from 'node:assert/strict'
import {Scene,Vector3} from 'three'
import {volcanoes} from '../web/volcano.js'
import {patterns,volcanoImpact} from '../web/faith.js'

test('volcanic projectiles land at Rust coordinates after seeking, including the edge of the map',()=>{
  const scene=new Scene(),height=(x,z)=>.03*x+.05*z
  const draw=volcanoes(scene,{apply(){}},height)
  const field={kind:'volcano',x:49.25,z:47.75,next:100,left:1}
  const game={settings:{mapType:'plains'},disasters:[field]}
  for(let left=1;left<=patterns.volcano.pulses;left++){
    field.left=left
    field.next=100-left*10
    const target=volcanoImpact(game.settings,field)
    draw(game,field.next)
    const head=scene.children[0].children[2]
    const end=new Vector3(target.x,height(target.x,target.z),target.z)
    assert.ok(head.getWorldPosition(new Vector3()).distanceTo(end)<1e-8)
    draw(game,field.next-5)
    assert.ok(head.getWorldPosition(new Vector3()).y>end.y+3)
    draw(game,field.next)
    assert.ok(head.getWorldPosition(new Vector3()).distanceTo(end)<1e-8)
  }
  draw({},100)
  assert.equal(scene.children.length,1)
  assert.equal(scene.children[0].visible,false)
})
