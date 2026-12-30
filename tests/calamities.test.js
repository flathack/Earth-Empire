import test from 'node:test'
import assert from 'node:assert/strict'
import {command,step,createGame,hostile} from '../src/sim.js'
import {faithStep} from '../src/faith.js'
import {updateVision} from '../src/visibility.js'
import {checkSave,IncompatibleSave} from '../src/saves.js'
import {checksum,recordFrom,recordOrder,replay} from '../src/replay.js'
import {invocationTarget} from '../web/faith.js'

const run=(game,n)=>{while(n-->0)step(game)}
function prepare(profile,startEpoch){
  const game=createGame(2,{profile,startEpoch,stock:'deathmatch'})
  const worker=game.entities.find(e=>e.owner===0&&e.type==='villager')
  assert.equal(command(game,0,{type:'build',ids:[worker.id],kind:'temple',x:-10.125,z:8.25}),null)
  run(game,300)
  const temple=game.entities.find(e=>e.type==='temple')
  if(startEpoch===15){
    assert.equal(command(game,0,{type:'research',ids:[temple.id],kind:'prophetHp4'}),null)
    run(game,30)
  }
  assert.equal(command(game,0,{type:'train',ids:[temple.id],kind:'prophet'}),null)
  run(game,100)
  return {game,temple,prophet:game.entities.find(e=>e.type==='prophet')}
}

for(const profile of ['EE','AoC']){
  for(const [epoch,range,ward] of [[1,16,8],[3,18,9],[5,18,10],[7,20,11],[10,22,12],[profile==='EE'?14:15,22,12]]){
    for(const [kind,cost,radius,damage,count] of [['storm',40,5,6,4],['quake',70,7,12,3]]){
      test(profile+' epoch '+epoch+' '+kind+' boundary, pulse schedule, ward and replay',()=>{
        const {game,temple,prophet}=prepare(profile,epoch)
        // Static targets sample both sides of each circle, independent of pathfinding.
        const x=10,z=30
        Object.assign(prophet,{x:x-range,z})
        Object.assign(temple,{x,z:z+ward})
        function probe(dx,dz,owner=1){
          const e={id:game.nextId++,owner,x:x+dx,z:z+dz,type:'house',hp:500,maxHp:500,queue:[]}
          game.entities.push(e)
          return e
        }
        const safe=probe(0,0),outside=probe(0,-.001)
        const edge=probe(-radius,0),far=probe(-radius-.001,0),own=probe(0,-radius,0)
        const cmd={type:'invoke',ids:[prophet.id],kind,x,z}
        assert.equal(command(game,0,{...cmd,x:x+.001}),'target')
        assert.equal(prophet.power,100)
        const fog=updateVision(game),data={game,version:1,seats:['a','b'],fog,replay:recordFrom(game,fog)}
        const start=game.tick
        assert.equal(command(game,0,cmd),null)
        recordOrder(data,0,1,cmd)
        const rate=epoch===15?3:2
        let loaded
        const hits=[]
        for(let tick=0;tick<=40;tick++){
          const previous=edge.hp
          if(tick)step(game)
          if(loaded)step(loaded)
          if(tick===11){
            const copy=JSON.parse(JSON.stringify(data))
            checkSave(copy)
            loaded=copy.game
          }
          if(edge.hp!==previous)hits.push(game.tick-start)
          const hp=500-Math.min(count,Math.floor(tick/10))*damage
          assert.deepEqual([safe.hp,outside.hp,edge.hp,far.hp,own.hp],[500,hp,hp,500,hp])
          assert.equal(prophet.power,100-cost+Math.floor(tick/10)*rate)
          assert.equal(prophet.cooldown,40-tick)
          assert.equal(!!game.disasters,tick>=10&&tick<count*10)
        }
        assert.equal(checksum(game),checksum(loaded))
        assert.equal(checksum(game),checksum(replay(data.replay,game.tick)))
        run(game,10*Math.ceil(cost/rate)-40)
        assert.equal(prophet.power,100)
        console.log('calamity',profile,epoch,kind,'cost',cost,'regen',rate,'reach',range,'radius',radius,'ward',ward,'hits',hits.join(','))
      })
    }
  }

  test(profile+' quake refuses water before payment and during load, legacy rules remain playable',()=>{
    const {game,prophet}=prepare(profile,3)
    const cmd={type:'invoke',kind:'quake',ids:[prophet.id],x:-10,z:0}
    assert.equal(invocationTarget(game,prophet,cmd),false)
    assert.equal(command(game,0,cmd),'target')
    assert.equal(prophet.power,100)
    game.faith=profile==='EE'?1:2
    assert.equal(command(game,0,cmd),null)
    checkSave({game,version:1,seats:['a','b']})
    game.faith=3
    assert.throws(()=>checkSave({game,version:1,seats:['a','b']}),IncompatibleSave)
  })

  test(profile+' damage classes, friendly fire, immunity and unfinished wards',()=>{
    const game=createGame(3,{profile,startEpoch:5,stock:'deathmatch'})
    game.teams=[0,0,1]
    for(const kind of ['storm','quake']){
      const types=['house','wall','gate','tower','boat','soldier','villager','prophet','farm']
      const hurt=kind==='quake'?['house','wall','gate','tower','farm']:['house','boat','farm']
      const targets=[0,1,2].flatMap(owner=>types.map(type=>({type,owner,hp:100,x:0,z:10})))
      const temple={type:'temple',owner:1,x:0,z:10,hp:100,buildLeft:1}
      game.entities=[...targets,temple]
      const pulse=()=>{
        game.disasters=[{owner:0,x:0,z:10,kind,next:game.tick,left:1}]
        faithStep(game,new Map(),hostile)
      }
      pulse()
      for(const e of targets)assert.equal(e.hp,hurt.includes(e.type)?kind==='quake'?88:94:100,e.type)
      temple.buildLeft=0
      const hp=game.entities.map(e=>e.hp)
      pulse()
      assert.deepEqual(game.entities.map(e=>e.hp),hp)
    }
  })
}
