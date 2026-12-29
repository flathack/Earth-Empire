// Fixed 10 Hz duels. Output one JSON object per match for offline comparison.
import assert from 'node:assert/strict'
import {command,step,createGame,withRoles} from '../src/sim.js'
import {runComputers} from '../src/computers.js'
import {updateVision} from '../src/visibility.js'
import {recordFrom,checkpoint,checksum,replay} from '../src/replay.js'
import {resources} from '../web/tribute.js'

function run(settings){
  const game=withRoles(createGame(2,settings),['computer','computer'])
  const data={game,fog:updateVision(game)}
  data.replay=recordFrom(game,data.fog)
  const players=game.players.map(()=>({build:[],ages:{},loads:[],landings:[],firstAttack:null,maxIdle:0}))
  let last=[0,0]
  const rejected={}
  while(game.winner===null&&game.tick<6000){
    runComputers(data,(game,seat,cmd)=>{
      const error=command(game,seat,cmd)
      if(error){
        const key=cmd.type+' '+error
        rejected[key]=(rejected[key]||0)+1
        return error
      }
      const info=players[seat]
      if(cmd.type==='attack')info.firstAttack??=game.tick
      if(cmd.type==='board')info.loads.push([game.tick,cmd.ids.length])
      if(cmd.type==='disembark')info.landings.push(game.tick)
      if(cmd.type==='build'&&cmd.kind)info.build.push([game.tick,cmd.kind])
      // A repeated march or gather order is not strategic progress.
      if(['attack','board','disembark','train','research','upgrade','advance'].includes(cmd.type)||
          cmd.type==='build'&&cmd.kind)last[seat]=game.tick
      return null
    })
    step(game)
    data.fog=updateVision(game,data.fog)
    checkpoint(data)
    for(const [seat,info] of players.entries()){
      info.maxIdle=Math.max(info.maxIdle,game.tick-last[seat])
      if(game.players[seat].epoch>settings.startEpoch)
        info.ages[game.players[seat].epoch]??=game.tick
    }
  }
  for(const [seat,info] of players.entries())
    info.stock=Object.fromEntries(resources.map(k=>[k,game.players[seat][k]]))
  const hash=checksum(game)
  assert.equal(checksum(replay(data.replay,game.tick)),hash)
  return {...settings,tick:game.tick,winner:game.winner,players,rejected,hash}
}

for(const terrainKind of [4,5])for(const profile of ['EE','AoC'])for(const difficulty of ['easy','medium','hard']){
  console.log(JSON.stringify(run({profile,difficulty,mapType:'generated',terrainKind,
    seed:42,mapSize:0,startEpoch:3,stock:'river'})))
}
