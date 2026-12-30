import test from 'node:test'
import assert from 'node:assert/strict'
import {kernel} from '../web/kernel.js'
import {hunterOrder,hunterStep,hunters} from '../web/submarine.js'
import {frigates} from '../web/navy.js'
import {damage,targetFamily} from '../src/damage.js'

for(const profile of ['EE','AoC']){
  test(profile+' consecutive hunter orders, epochs and discounts',()=>{
    for(const [level,hull] of hunters.entries()){
      assert.equal(hunterOrder(profile,hull.epoch-1,level),null)
      const job=hunterOrder(profile,hull.epoch,level)
      assert.deepEqual(job,{object:hull.object,hp:hull.hp,price:{wood:190,iron:190},ticks:160})
      assert.equal(!!hunterOrder(profile,15,level),profile==='AoC')
      if(level){
        assert.equal(hunterOrder(profile,hull.epoch-1,level-1,true),null)
        const upgrade=hunterOrder(profile,hull.epoch,level-1,true)
        const improved=hunterOrder(profile,hull.epoch,level-1,true,15<<14)
        assert.deepEqual(improved.price,upgrade.price)
        assert.equal(improved.ticks,upgrade.ticks)
        assert.ok(improved.hp>upgrade.hp)
        assert.equal(upgrade.object,hull.object)
        assert.equal(upgrade.ticks,180)
      }
    }
    assert.equal(hunterOrder(profile,14,2,true),null)
    assert.equal(hunterOrder(profile,14,2**32),null)
    assert.equal(kernel.damage_percent(64,7,250,false,profile==='AoC'),profile==='AoC'?100:0)
  })

  test(profile+' frigates counter submerged targets, civilians cannot detect them',()=>{
    for(const sub of hunters){
      assert.equal(targetFamily(sub.object),7)
      assert.equal(damage(profile,sub.object,108),sub.attack)
      assert.equal(damage(profile,sub.object,34),0)
      assert.equal(damage(profile,32,sub.object),0)
      assert.equal(kernel.sub_detects(108,20,0,0),0)
      for(const frigate of frigates){
        assert.equal(kernel.sub_detects(frigate.object,frigate.sight,frigate.sight,0),1)
        assert.equal(kernel.sub_detects(frigate.object,frigate.sight,frigate.sight,.01),0)
        assert.equal(damage(profile,frigate.object,sub.object),frigate.attack)
        assert.equal(damage(profile,sub.object,frigate.object),sub.attack)
      }
    }
  })
}

test('hunter loses submerged contact and does not shoot through the ford',()=>{
  const boat={x:10,z:0,level:0}
  const target={x:18,z:0,family:7}
  const approach=hunterStep(boat,target)
  assert.equal(approach.action,'approach')
  assert.ok(approach.x>boat.x)
  assert.equal(hunterStep(boat,{...target,x:18.01}).action,'drop')
  assert.equal(hunterStep(boat,{...target,x:-10}).action,'drop')
  assert.equal(hunterStep(boat,null).action,'drop')
  assert.equal(hunterStep(boat,{...target,x:17}).damage,130)
})
