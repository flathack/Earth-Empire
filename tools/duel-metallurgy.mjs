// Alternate the two bot seats on the same river map. Keep both observers.
import assert from 'node:assert/strict'
import {configure} from '../src/lobby.js'
import {runComputers} from '../src/computers.js'
import {command,createGame,step} from '../src/sim.js'
import {updateVision} from '../src/visibility.js'
import {checkpoint,checksum,replay,recordFrom} from '../src/replay.js'
import {checkSave,encodeMatch} from '../src/saves.js'
import {presetChoice} from '../web/civilizations.js'

for(const stock of [null,'gold','iron'])for(const seat of [1,3]){
  const room={
    data:{
      version:1,seats:['host',null,'guest',null],
      roles:['observer','computer','observer','computer'],lobby:[0,1,2,3],
      choices:[null,null,null,null],
      game:createGame(4,{profile:'AoC',difficulty:'hard',stock:'river',startEpoch:3,civilizations:'preset'})
    },
    clients:new Map([0,2].map(i=>[i,{readyState:1}])),ready:[false,false,false,false]
  }
  const submit=(i,msg)=>assert.equal(configure(room,i,msg,()=>true),undefined)
  for(const i of [1,3])submit(0,{type:'civilization',seat:i,choice:presetChoice('AoC',i===seat?16:2)})
  for(const i of [0,2])submit(i,{type:'ready',ready:true})
  submit(0,{type:'start'})
  const {data}=room,{game}=data
  if(stock){
    const p=game.players[seat]
    const total=p.gold+p.iron
    p.gold=stock==='gold'?total:0
    p.iron=total-p.gold
    data.replay=recordFrom(game,data.fog)
  }
  checkSave(data)
  assert.equal(game.players[seat].metallurgy,1)
  let paidGold=0,paidIron=0
  while(game.winner===null&&game.tick<24000){
    runComputers(data,(g,i,cmd)=>{
      const result=command(g,i,cmd)
      if(!result&&i===seat&&['train','advance','research','upgrade'].includes(cmd.type)){
        const shift=g.entities.find(e=>e.id===cmd.ids[0]).queue.at(-1).metalShift??0
        paidGold+=Math.max(0,shift)
        paidIron+=Math.max(0,-shift)
      }
      return result
    })
    step(game)
    data.fog=updateVision(game,data.fog)
    checkpoint(data)
  }
  const {payload,format}=encodeMatch(data)
  const saved=JSON.parse(JSON.stringify({...payload,format}))
  checkSave(saved)
  assert.equal(checksum(replay(saved.replay,game.tick)),checksum(game))
  console.log({stock,seat,tick:game.tick,winner:game.winner,paidGold,paidIron,orders:data.replay.orders.length})
  assert.notEqual(game.winner,null)
  if(stock)assert.ok(stock==='gold'?paidGold>0:paidIron>0)
}
