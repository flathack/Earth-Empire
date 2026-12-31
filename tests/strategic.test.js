import test from 'node:test'
import assert from 'node:assert/strict'
import {kernel} from '../web/kernel.js'

test('air defense and strategic strike exports match catalogue profiles and concentric blast edges',()=>{
  assert.equal(kernel.strategic_version(),1)
  assert.deepEqual([0,1,2,3,4].map(i=>kernel.aa_epoch(i)),[10,12,12,12,0])
  assert.deepEqual([0,1,2,3,4].map(i=>kernel.aa_range(i)),[10,6,14,16,0])
  assert.deepEqual([0,1,2,3,4].map(i=>kernel.aa_sight(i)),[11,8,10,12,0])
  assert.equal(kernel.bomber_epoch(false),10)
  assert.equal(kernel.bomber_epoch(true),11)
  for(const expansion of [false,true]){
    // Stinger (attack 55, class 40): 125% vs fighter (0 armor) = 69, 100% vs bombers (armor 2/4) = 53/51.
    assert.equal(kernel.aa_damage(1,0,expansion),69)
    assert.equal(kernel.aa_damage(1,1,expansion),53)
    assert.equal(kernel.aa_damage(1,2,expansion),51)
    assert.equal(kernel.aa_damage(3,0,expansion),0)
    // Epoch X fighter (attack 17, class 12): 140% vs bombers (armor 2/4) -> round_ties_even(21.8)=22, round_ties_even(19.8)=20.
    assert.equal(kernel.bomber_intercept_damage(17,false,expansion),22)
    assert.equal(kernel.bomber_intercept_damage(17,true,expansion),20)
  }
  assert.equal(kernel.strategic_blast_damage(false,2,0),180)
  assert.equal(kernel.strategic_blast_damage(false,2.01,0),90)
  assert.equal(kernel.strategic_blast_damage(false,4.5,0),90)
  assert.equal(kernel.strategic_blast_damage(false,4.51,0),0)
  assert.equal(kernel.strategic_blast_damage(true,5,0),1200)
  assert.equal(kernel.strategic_blast_damage(true,5.01,0),450)
  assert.equal(kernel.strategic_blast_damage(true,10,0),450)
  assert.equal(kernel.strategic_blast_damage(true,10.01,0),0)
  assert.equal(kernel.strategic_blast_damage(true,NaN,0),0)
})
