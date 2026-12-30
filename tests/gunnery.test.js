import test from 'node:test'
import assert from 'node:assert/strict'
import {damage,structureID,targetFamily} from '../src/damage.js'
import {siege} from '../web/siege.js'

for(const profile of ['EE','AoC']){
  test(profile+' siege and field guns use distinct wall and tower multipliers',()=>{
    const wall=structureID(profile,'wall'),gate=structureID(profile,'gate')
    const tower=structureID(profile,'tower'),town=structureID(profile,'town')
    const lines=[
      [141,31,508,435,218],[107,31,718,615,308],
      [602,31,900,750,375],[603,31,1530,1275,638],
      [106,11,80,80,80],[142,11,90,90,90],
      [187,53,490,420,210],[143,53,612,525,262],[101,53,700,600,300],
      [91,4,18,35,14],[18,4,22,44,18],[248,4,26,52,21],[174,4,31,62,25],
    ]
    assert.deepEqual(new Set(siege.filter(u=>u.gear==='field-gun').map(u=>u.object)),new Set(lines.map(([id])=>id)))
    for(const [id,family,w,t,b] of lines){
      assert.equal(targetFamily(id),family)
      assert.deepEqual([wall,gate,tower,town,5].map(target=>damage(profile,id,target)),[w,w,t,b,0],String(id))
      assert.equal(damage(profile,19,id),0)
      assert.equal(damage(profile,102,id),0)
    }
    // The existing class-45 infantry still apply their old building bonus.
    assert.equal(damage(profile,149,wall,{attack:100}),150)
  })
  test(profile+' gun counters apply before weapon-specific armour',()=>{
    const hit=(a,b)=>damage(profile,a,b,{attack:100})
    assert.equal(hit(104,106),92)
    assert.equal(hit(106,91),37)
    assert.equal(hit(187,248),38)
    assert.equal(hit(91,602),137)
    assert.equal(hit(174,187),130)
    assert.equal(hit(18,248),163)
    assert.equal(hit(10,106),1)
    assert.equal(hit(150,174),85)
    assert.equal(hit(92,174),75)
    assert.equal(hit(149,18),40)
    assert.equal(hit(136,101),125)
  })
}
