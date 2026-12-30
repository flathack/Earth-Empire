import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {catalogue} from '../web/army.js'
import {line} from '../web/attributes.js'
import {landSpeed} from '../src/stride.js'
import {command,createGame,step} from '../src/sim.js'

// Values captured from the pre-port approach() in 6e1434f. Each mask word
// is also probed separately to catch swapped or truncated bonus arguments.
const masks=[0,0xffffffff,...[0,1,2,3].map(word=>[0,1,2,3].map(i=>i===word?0xffffffff:0))]
for(const profile of ['EE','AoC'])test(profile+' land speed keeps catalogue and replay rounding',()=>{
  const results=[]
  for(const mask of masks)for(const version of [0,3,4,20]){
    const civilization=version?{mask,version}:undefined
    const settings={profile}
    for(const siege of [undefined,3,4,5]){
      for(const troop of [undefined,...catalogue(profile).byId.values()]){
        const unit={type:'soldier',unit:troop?.id}
        const root=troop?line(profile,troop):'legacy'
        for(const improvements of [undefined,{},...[1,2,3].map(rank=>({[root]:{levels:rank<<4}}))]){
          const player={civilization,improvements}
          results.push(landSpeed({player,settings,siege},unit))
        }
      }
    }
    for(const medicine of [undefined,1])for(let i=0;i<=4;i++){
      const tech=['citizenSpeed','priestSpeed','prophetSpeed'].map(key=>key+i)
      const player={civilization,tech}
      for(const type of ['villager','priest','prophet'])
        results.push(landSpeed({player,settings,medicine},{type}))
    }
  }
  const bytes=Buffer.alloc(8*results.length)
  results.forEach((speed,i)=>bytes.writeDoubleLE(speed,i*8))
  const hash=createHash('sha256').update(bytes).digest('hex')
  assert.equal(hash,profile==='EE'?
    '40abf515548c2d0a95788461474e67a04817b62dd2670bddba71463d87487795':
    '171910e0123eb627126828118d84ecd259d080d60e9f47d5d54fe82b7d75582f')
})

for(const profile of ['EE','AoC'])test(profile+' training changes an existing march on the completion tick',()=>{
  const game=createGame(2,{profile,startEpoch:3})
  const soldier=game.entities.find(e=>e.id===8)
  assert.equal(soldier.unit,'spearman')
  assert.equal(command(game,0,{type:'attribute',ids:[soldier.id],kind:'speed'}),null)
  assert.equal(command(game,0,{type:'move',ids:[soldier.id],x:47,z:13}),null)
  for(let tick=1;tick<=52;tick++){
    const x=soldier.x
    step(game)
    const expected=tick<50?.45:.495
    assert.ok(Math.abs(soldier.x-x-expected)<1e-10,'tick '+tick)
  }
})
