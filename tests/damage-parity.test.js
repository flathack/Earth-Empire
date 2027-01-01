import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {roster} from '../web/infantry.js'
import {roster as archers} from '../web/archery.js'
import {catalogue} from '../web/army.js'
import {equip} from '../src/army.js'
import {damage,targetFamily} from '../src/damage.js'
import {command,createGame,step} from '../src/sim.js'
import {updateVision} from '../src/visibility.js'
import {checksum,recordFrom,recordOrder,replay} from '../src/replay.js'

// Captured from 79149e2 before moving direct hits into the Rust kernel.
const expected={EE:'d35296caa70198f0c53ffdec2d60f69d855fc797d52ace2c909425676b7c1110',AoC:'27d31a17b23ddf207e6682412da187129bedb677765f87a0b4c1856509ec9ca6'}
for(const profile of ['EE','AoC']){
  test(profile+' combat pairs retain the pre-port damage sequence',()=>{
    const attackers=[32,136,...roster(profile).map(u=>u.object),...archers(profile).map(u=>u.object)]
    const targets=[...attackers,34,35,37,41,42,43,52,54,60,5]
    const hash=createHash('sha256')
    for(const a of attackers)for(const b of targets){
      const samples=[{}, {morale:3}, {morale:5,moraleLimit:2}, {armor:500},
        {computerDifficulty:'easy'}, {computerDifficulty:'hard'},
        {objectClass:5,heightDifference:0.82}, {objectClass:5,heightDifference:-0.41}]
      hash.update(JSON.stringify(samples.map(opts=>damage(profile,a,b,opts))))
    }
    const result=hash.digest('hex')
    assert.equal(result,expected[profile])
  })

  test(profile+' spearman strikes a clubman in the simulation and replay',()=>{
    const game=createGame(2,{profile,startEpoch:2})
    const fighters=game.entities.filter(e=>e.type==='soldier')
    const [a,b]=[fighters[0],fighters[2]]
    const {byId}=catalogue(profile)
    equip(a,byId.get('spearman'))
    equip(b,byId.get('clubman'))
    Object.assign(a,{x:0,z:0})
    Object.assign(b,{x:0.5,z:0})
    const log=recordFrom(game,updateVision(game))
    const attack={type:'attack',ids:[a.id],target:b.id,aocStatus:true,attack:999}
    assert.equal(command(game,0,attack),null)
    recordOrder({game,replay:log},0,1,attack)
    const hp=b.hp
    step(game)
    assert.equal(hp-b.hp,22)
    assert.equal(checksum(replay(log,1)),checksum(game))
  })
}

test('naval hits match the combat catalogue for every frigate and civilian hull',async()=>{
  const {kernel}=await import('../web/kernel.js')
  const {frigates,frigateStatsFor}=await import('../web/navy.js')
  for(const profile of ['EE','AoC'])for(const third of [0,1<<11,63<<8]){
    const player={civilization:{mask:[0,0,third]}}
    for(const [level,ship] of frigates.entries()){
      const {attack}=frigateStatsFor(player,level)
      for(const [target,victim] of [...frigates,null].entries()){
        const points=damage(profile,ship.object,victim?.object??108,{attack})
        for(const hp of [1,attack,2100]){
          assert.equal(kernel.naval_remaining(2,level,third,!!victim,victim?target:0,hp),
            Math.max(0,hp-points),profile+' '+level+' vs '+target+' mask '+third)
        }
      }
    }
  }
})

// Freeze just the 55af3b5 object set. Adding units should not change these comparisons.
const objects=[
  1,2,5,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,
  25,26,28,29,30,31,32,34,35,36,37,39,41,42,43,52,54,58,
  59,60,62,63,64,91,92,96,101,102,103,104,105,106,107,108,121,136,
  137,138,139,141,142,143,144,149,150,151,152,159,160,165,167,170,171,173,
  174,177,179,183,186,187,191,192,193,195,197,201,203,204,205,207,216,218,
  219,220,232,233,234,236,242,245,246,248,249,252,253,255,258,261,262,266,
  275,277,287,296,308,311,312,324,368,512,513,602,603,657,658,673,674,676,
  677,678,679,682,683,684,685,788,817,818,65537,65538,65539,
]
const matrix={
  EE:'d7891ee297c9f7b1b61d0cfdbf8edc1235b1dae264567fa6f2acd9607d19ac64',
  AoC:'4d8c9b4307c5d1f20a557f6adcabf74064e19923e15fa76969cffed89c8a2c89'
}
for(const profile of ['EE','AoC']){
  test(profile+' damage matrix matches all ordered combat pairs from 55af3b5',()=>{
    const hash=createHash('sha256')
    const samples=[{}, {attack:100,armor:0}, {attack:171,armor:7,morale:3,computerDifficulty:'hard'}]
    for(const a of objects)for(const b of objects){
      hash.update(JSON.stringify(samples.map(opts=>damage(profile,a,b,opts))))
    }
    assert.equal(hash.digest('hex'),matrix[profile])
  })
}

// Captured before moving profile lookup and bonuses into Rust (06fedd9).
function digest(profile){
  const ids=[...objects,8,65,66,72,77,131,132,210,250,330].sort((a,b)=>a-b)
  const hash=createHash('sha256')
  const mask=[0xffffffff,0xffffffff,0xffffffff,15]
  const ranks={attackLevels:2,defenseLevels:0x3900}
  const probes=[{},ranks,{...ranks,attackMask:mask,defenseMask:mask,extraArmor:2,morale:3},
    {attack:32.75,armor:3.25,rounding:'up',computerDifficulty:'hard',aocStatus:true},
    {attackMask:mask,computerDifficulty:'easy',morale:4,moraleLimit:2},
    {defenseMask:mask,objectClass:5,heightDifference:0.82}]
  for(const a of ids){
    hash.update(JSON.stringify([a,targetFamily(a)]))
    for(const b of ids)hash.update(JSON.stringify(probes.map(opts=>damage(profile,a,b,opts))))
  }
  return [ids.length,hash.digest('hex')]
}

for(const [profile,hash] of [
  ['EE','24c28cb5d01503607df72219041af9d6ddebef2fcb392dba7881868373051293'],
  ['AoC','012e67db665a41912e6517c35eb99f5062d896bc0a2dc63cf75a5b26ebddd9b5']
]){
  test(profile+' combat profile families, armor, ranks and four bonus words match 06fedd9',()=>{
    assert.deepEqual(digest(profile),[149,hash])
  })
}

test('invalid object IDs and overrides cannot turn into valid damage through WASM coercion',()=>{
  for(const id of [24.5,'24',2**32+24,24-2**32,NaN,null,undefined]){
    assert.equal(targetFamily(id),undefined)
    assert.equal(damage('EE',id,20,{attack:15}),0)
    assert.equal(damage('EE',20,id),0)
  }
  for(const armor of [NaN,Infinity,null,'2'])assert.equal(damage('EE',24,20,{armor}),0)
  assert.equal(damage('EE',24,20,{armor:undefined}),22)
})
