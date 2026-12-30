// Continue the eight cutoff cases from the rescue benchmark with live AI.
// Each worker prints one JSON record. Replay independently checks all orders.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {command,step,createGame,withRoles} from '../src/sim.js'
import {updateVision} from '../src/visibility.js'
import {runComputers} from '../src/computers.js'
import {recordFrom,checkpoint,checksum,replay} from '../src/replay.js'

const cases=readFileSync(new URL('../docs/bench/island-rescue.jsonl',import.meta.url),'utf8')
  .trim().split('\n').map(JSON.parse).filter(row=>row.winner===null)
const {profile,seed,difficulty,camps,hash}=cases[Number(process.argv[2])]
const game=withRoles(createGame(2,{profile,seed,difficulty,mapType:'generated',
  terrainKind:5,mapSize:0,startEpoch:3,stock:'river'}),['computer','computer'])
if(camps==='swapped')for(const e of game.entities)if(e.owner>=0)e.owner=1-e.owner
const fog=updateVision(game),data={game,fog,replay:recordFrom(game,fog)}
const windows=[]
let cutoff=null
while(game.winner===null&&game.tick<108000){
  const first=data.replay.orders.length,until=game.tick+36000
  while(game.winner===null&&game.tick<until){
    runComputers(data,(game,seat,cmd)=>{
      assert.equal(command(game,seat,cmd),null,JSON.stringify(cmd))
      return null
    })
    step(game)
    data.fog=updateVision(game,data.fog)
    checkpoint(data)
  }
  if(game.tick===36000)cutoff=checksum(game)===hash
  const orders=data.replay.orders.slice(first)
  const sides=game.players.map((p,i)=>{
    const own=game.entities.filter(e=>e.owner===i)
    const count=type=>own.filter(e=>e.type===type).length
    const issued=type=>orders.filter(o=>o.player===i&&o.cmd.type===type).length
    return {age:p.epoch,food:p.food,iron:p.iron,workers:count('villager'),soldiers:count('soldier'),
      townHp:own.find(e=>e.type==='town')?.hp??0,train:issued('train'),attack:issued('attack'),
      lands:issued('disembark')}
  })
  windows.push({tick:game.tick,sides})
}
const result=checksum(game)
assert.equal(checksum(replay(data.replay,game.tick)),result)
console.log(JSON.stringify({profile,seed,difficulty,camps,cutoff,windows,winner:game.winner,hash:result}))
