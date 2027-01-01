import {techById} from '../web/research.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {createGame} from '../src/sim.js'
import {plainsLayout} from '../src/plains.js'

// Captured from a41feea before the Rust migration. Replay checksums depend on
// serialized field and entity order as well as coordinates and generator state.
const starts=[
  ['EE','river','a06df7f47331593c2be9e25d9a68c7d8cb9dacb7207bc1908e2720a83f567b1e'],
  ['EE','plains','bc90c149fa1cc68867bc971c27cdcb4bdbad40071183c787cf2861bb96a28616'],
  ['AoC','river','4749c5fe523bc914c60dffd361ccc4059e7e2d8b79620cfa4d6e01409713c424'],
  ['AoC','plains','f03840ee0e1188fa00ce19ea6831254db14c1ff50ed40521e9021d2044c001df']
]
for(const [profile,mapType,expected] of starts){
  test(profile+' '+mapType+' starting states match pre-migration saves',()=>{
    const hash=createHash('sha256')
    const seeds=mapType==='river'?[undefined]:[0,1,42,0x7fffffff,0x80000000,0xffffffff]
    for(let n=1;n<=8;n++){
      for(const seed of seeds){
        // a41feea predates harvesting and wildlife. Compare all original fields.
        const {harvest,hunting,fishing,ballistics,transport,foraging,shipyard,ward,medicine,faith,attributes,wonders,forts,heroes,siege,navy,stable,volley,submarines,aviation,...initial}=createGame(n,{profile,mapType,seed})
        assert.equal(wonders,1)
        assert.equal(aviation,3)
        assert.equal(submarines,mapType==='river'?2:undefined)
        assert.equal(volley,2)
        assert.equal(heroes,5)
        assert.equal(siege,5)
        assert.equal(stable,3)
        assert.equal(navy,2)
        assert.equal(forts,4)
        assert.equal(harvest,2)
        assert.equal(hunting,1)
        assert.equal(fishing,1)
        assert.equal(ballistics,2)
        assert.equal(transport,5)
        assert.equal(foraging,1)
        assert.equal(shipyard,1)
        assert.equal(ward,1)
        assert.equal(medicine,1)
        assert.equal(faith,8)
        assert.equal(attributes,2)
        // a41feea selected movement 5. Preserve its field order and checksum.
        assert.equal(initial.movement,8)
        initial.movement=5
        assert.deepEqual(initial.entities.filter(e=>e.type==='fish').map(e=>[e.x,e.z,e.hp]),
          mapType==='river'?[-18,18,-35,35].map(x=>[x,0,450]):[])
        const deer=initial.entities.filter(e=>e.type==='deer')
        assert.equal(deer.length,n)
        for(const [slot,animal] of deer.entries()){
          const town=initial.entities.find(e=>e.owner===slot&&e.type==='town')
          assert.equal(animal.id,-2-slot)
          assert.equal(animal.owner,-1)
          assert.ok(Math.abs(Math.hypot(animal.x-town.x,animal.z-town.z)-12)<.001)
        }
        initial.entities=initial.entities.filter(e=>e.type!=='deer'&&e.type!=='fish')
        for(const p of initial.players)p.tech=p.tech.filter(id=>techById.get(id).site!=='temple')
        hash.update(JSON.stringify(initial))
      }
    }
    assert.equal(hash.digest('hex'),expected)
  })
}

test('4096 version 1 plains layouts match the original generator',()=>{
  const hash=createHash('sha256')
  for(let n=1;n<=8;n++){
    for(let i=0;i<512;i++){
      // Spread samples across the unsigned 32-bit range using an odd stride.
      const seed=Math.imul(i,0x9e3779b9)>>>0
      hash.update(JSON.stringify(plainsLayout(n,seed)))
    }
  }
  assert.equal(hash.digest('hex'),'e1abcaae2feab6024c699b0fb2294f8acf789e9382544be327c3edf4aa4b1315')
})
