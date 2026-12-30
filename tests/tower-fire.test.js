import test from 'node:test'
import assert from 'node:assert/strict'
import {createGame,step,hostile} from '../src/sim.js'
import {defend} from '../src/forts.js'
import {kernel} from '../web/kernel.js'
import {recordFrom,replay,checksum} from '../src/replay.js'
import {updateVision} from '../src/visibility.js'
import {fortSpec} from '../web/forts.js'

for(const profile of ['EE','AoC']){
  test(profile+' two ready towers retarget after a kill and replay the same volley',()=>{
    const game=createGame(2,{profile,startEpoch:3})
    const [a,b]=game.entities.filter(e=>e.owner===1&&e.type==='villager')
    Object.assign(a,{x:0,z:6,hp:12})
    Object.assign(b,{x:0,z:8})
    const {hp,ticks}=fortSpec('tower')
    for(const x of [-2,2])game.entities.push({type:'tower',owner:0,id:game.nextId++,x,z:4.5,
      hp,maxHp:hp,buildTotal:ticks,buildLeft:0})
    const [first,second]=game.entities.slice(-2)
    const log=recordFrom(game,updateVision(game))
    step(game)
    assert.equal(first.shot.target,a.id)
    assert.equal(a.hp,0)
    assert.equal(second.shot.target,b.id)
    assert.equal(b.hp,b.maxHp-12)
    assert.equal(checksum(replay(log,1)),checksum(game))
  })

  test(profile+' tower choice matches scalar rule across revisions, ties and directed stances',()=>{
    const game=createGame(3,{profile,startEpoch:3})
    Object.assign(game,{diplomacy:1,stances:[2,0,1]})
    const tower={owner:0,x:0,z:0,type:'tower'}
    for(const revision of [1,2,3,4]){
      game.forts=revision
      const ranks=revision===4?(profile==='EE'?6:7):0
      for(let rank=0;rank<=ranks;rank++){
        game.players[0].tech=rank?['fortification'+rank]:[]
        const range=kernel.tower_range(revision)+kernel.tower_bonus(revision,rank)
        for(const d of [range,range+.000001,range-.000001,0]){
          const target={type:'prophet',owner:2,id:4,x:d,z:0,hp:150}
          game.entities=[
            {...target,type:'villager',id:7,x:0,z:d},
            {...target,type:'priest',id:6,x:-d},
            {...target,type:'soldier',owner:1,id:2,x:0},
            {...target,type:'boat',id:3,x:0},
            {...target,id:1,x:0,hp:0},target
          ]
          const shot={...tower}
          let hit
          defend(game,shot,hostile,(_,e)=>{hit=e})
          const damage=kernel.tower_rank_damage(revision,rank,d,true)
          assert.equal(hit,damage?target:undefined)
          assert.equal(target.hp,150-damage)
          assert.equal(shot.cooldown,damage?10:undefined)
          assert.equal(shot.shot?.target,damage?4:undefined)
        }
      }
    }
  })
}

for(const profile of ['EE','AoC'])test(profile+' a tower uses ground relief for mountain combat, regardless of tower height',()=>{
  const game=createGame(2,{profile,startEpoch:3,mapType:'generated',terrainKind:3,mapSize:0,seed:42})
  game.players[0].civilization={profile,preset:0,version:13,mask:[0,0,128]}
  for(const [from,to,loss] of [[18,24,14],[24,18,12],[15,21,12]]){
    const tower={owner:0,x:from,z:-11,type:'tower'}
    const target={type:'soldier',owner:1,id:2,x:to,z:-11,hp:90}
    game.entities=[target]
    defend(game,tower,hostile,()=>{})
    assert.equal(90-target.hp,loss)
  }
})
