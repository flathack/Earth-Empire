import test from 'node:test'
import assert from 'node:assert/strict'
import {botCommands} from '../src/bot.js'
import {command,step,createGame} from '../src/sim.js'
import {nearestDepot} from '../src/civic.js'
import {updateVision,playerView} from '../src/visibility.js'

for(const profile of ['EE','AoC']){
  test(profile+' builds and uses a mining settlement, including after reload',()=>{
    let game=createGame(2,{profile})
    let fog=updateVision(game),outpost,delivered=false
    while(game.tick<600){
      if(game.tick%10===0){
        const view=playerView(game,0,fog[0])
        for(const order of botCommands(view,0))assert.equal(command(game,0,order),null)
      }
      const miner=game.entities.find(e=>e.owner===0&&e.resource==='iron'&&e.load&&e.order?.returning)
      const depot=miner&&nearestDepot(game,miner)
      const iron=game.players[0].iron
      step(game)
      fog=updateVision(game,fog)
      if(!outpost)outpost=game.entities.find(e=>e.type==='settlement'&&!e.buildLeft)
      if(miner&&depot===outpost&&outpost&&!miner.load&&game.players[0].iron>iron)delivered=true
      if(game.tick===300){
        const view=playerView(game,0,fog[0])
        game=JSON.parse(JSON.stringify(game))
        fog=updateVision(game,JSON.parse(JSON.stringify(fog)))
        assert.deepEqual(botCommands(view,0),botCommands(playerView(game,0,fog[0]),0))
        outpost=game.entities.find(e=>e.type==='settlement'&&!e.buildLeft)
        delivered=false
      }
    }
    assert.ok(outpost&&delivered)
    assert.equal(game.entities.filter(e=>e.type==='settlement').length,1)
  })
  test(profile+' farms when the home berries run out and delivers food',()=>{
    const game=createGame(2,{profile})
    for(const e of game.entities)if(e.type==='berries')e.hp=1
    let fog=updateVision(game),delivered=false
    for(let i=0;i<700;i++){
      if(i%10===0){
        const view=playerView(game,0,fog[0])
        for(const order of botCommands(view,0))assert.equal(command(game,0,order),null)
      }
      const farmer=game.entities.find(e=>e.owner===0&&e.load&&e.order?.returning&&
        game.entities.some(f=>f.type==='farm'&&f.id===e.order.target))
      const food=game.players[0].food
      step(game)
      fog=updateVision(game,fog)
      if(farmer&&!farmer.load&&game.players[0].food>food)delivered=true
    }
    assert.ok(delivered)
  })
}
