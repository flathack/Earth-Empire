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

test('brisk step doubles walking after bonuses without speeding up mounts or engines',()=>{
  const player={tech:['citizenSpeed2','priestSpeed1','prophetSpeed3'],improvements:{spearman:{levels:16}}}
  const nav={player,settings:{profile:'AoC'},siege:5,medicine:1}
  for(const type of ['villager','priest','prophet']){
    const unit={type}
    assert.equal(landSpeed({...nav,footPace:1},unit),2*landSpeed(nav,unit))
  }
  const {cavalry,siege,byId}=catalogue('AoC')
  const unchanged=new Set([...cavalry,...siege].map(u=>u.id).concat(['cavalry-archer','chariot-archer','elephant-archer']))
  for(const id of byId.keys()){
    const soldier={type:'soldier',unit:id}
    assert.equal(landSpeed({...nav,footPace:1},soldier),landSpeed(nav,soldier)*(unchanged.has(id)?1:2),id)
  }
})

test('brisk walking changes travel distance only, preserving work, harvest and training ticks',()=>{
  function run(rule){
    const game={...createGame(2,{profile:'AoC',startEpoch:1,stock:'river'}),...rule}
    const [town,,worker,builder,walker]=game.entities
    const tree=game.entities.find(e=>e.type==='tree')
    Object.assign(worker,{x:tree.x+1,z:tree.z})
    Object.assign(builder,{x:-19.25,z:10})
    assert.equal(command(game,0,{type:'move',ids:[walker.id],x:47,z:walker.z}),null)
    assert.equal(command(game,0,{type:'train',kind:'villager',ids:[town.id]}),null)
    assert.equal(command(game,0,{type:'gather',target:tree.id,ids:[worker.id]}),null)
    assert.equal(command(game,0,{type:'build',ids:[builder.id],kind:'house',x:-17,z:10}),null)
    const house=game.entities.at(-1),start=walker.x,timeline=[]
    for(let i=1;i<=70;i++){
      step(game)
      if(i===1)assert.ok(Math.abs(walker.x-start-(rule.footPace===3?.972:rule.footPace===2?.81:rule.footPace?.72:.36))<1e-10)
      if(i===20)assert.equal(worker.load,rule.footPace>=2?6:10)
      if(i===30&&rule.footPace>=2)assert.equal(worker.load,10)
      if(i===56)assert.equal(town.queue.length,0)
      timeline.push([i<=20?worker.load:undefined,house.buildLeft,town.queue[0]?.left])
    }
    assert.equal(house.buildLeft,0)
    return timeline
  }
  assert.deepEqual(run({footPace:1}),run({}))
  for(const footPace of [2,3])assert.deepEqual(run({footPace}).map(r=>r.slice(1)),run({}).map(r=>r.slice(1)))
})
