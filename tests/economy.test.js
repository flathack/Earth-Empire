import test from 'node:test'
import assert from 'node:assert/strict'
import {command,createGame,step} from '../src/sim.js'
import {epochs} from '../web/epochs.js'

test('unmodified deathmatch economy funds all fourteen advances by harvesting and farming',()=>{
  const game=createGame(2,{profile:'AoC',startEpoch:1,stock:'deathmatch'})
  const [town,,builder,miner,smith,farmer]=game.entities
  const p=game.players[0]
  function send(unit,type,options={}){
    assert.equal(command(game,0,{type,ids:[unit.id],...options}),null)
  }
  function until(predicate,limit=900){
    for(let i=0;i<limit&&!predicate();i++)step(game)
    assert.ok(predicate(),'stalled in age '+p.epoch+' at tick '+game.tick+' '+JSON.stringify(p))
  }
  function build(kind,x,z){
    send(builder,'build',{kind,x,z})
    const site=game.entities.at(-1)
    until(()=>!site.buildLeft)
    return site
  }
  for(const [unit,type] of [[miner,'gold'],[smith,'iron'],[farmer,'berries']]){
    send(unit,'gather',{target:game.entities.find(e=>e.type===type).id})
  }
  let n=0
  for(let age=2;age<=15;age++){
    if(age===4){
      const granary=build('granary',10,16)
      const field=build('farm',14,16)
      send(builder,'move',{x:17,z:18})
      send(farmer,'gather',{target:field.id})
      send(granary,'research',{kind:'irrigation'})
    }
    while(n<2*(age-1)-1){
      build('barracks',-35+n%9*8,32+Math.floor(n/9)*7)
      n++
    }
    const {food,gold,iron}=epochs[age]
    until(()=>p.food>=food&&p.gold>=gold&&p.iron>=iron,25000)
    send(town,'advance')
    until(()=>p.epoch===age)
  }
  assert.ok(p.tech.includes('irrigation'))
  assert.ok(p.epoch===15 && game.winner===null)
  console.log('Final epoch reached after',game.tick,'ticks, stocks',p.food,p.wood,p.gold,p.iron)
})
