import assert from 'node:assert/strict'
import {configure} from '../src/lobby.js'
import {command,createGame,step} from '../src/sim.js'
import {recordFrom,recordOrder,replay,checksum} from '../src/replay.js'
import {checkSave,encodeMatch} from '../src/saves.js'
import {presetChoice} from "../web/civilizations.js"

export const tick=(g,n)=>{while(n-->0)step(g)}
export function send(data,cmd,player=0){
  assert.equal(command(data.game,player,cmd),null,JSON.stringify(cmd))
  recordOrder(data,player,data.replay.orders.length+1,cmd)
}
export function verify(data){
  const {payload,format}=encodeMatch(data)
  const saved=JSON.parse(JSON.stringify({...payload,format}))
  checkSave(saved)
  assert.equal(checksum(replay(saved.replay,saved.game.tick)),checksum(data.game))
  return saved
}
export function presetMatch(profile,preset,startEpoch){
  const game=createGame(2,{profile,startEpoch,civilizations:'preset',stock:'deathmatch',wonderTarget:1,wonderSeconds:60})
  const data={game,seats:['a','b'],version:1,lobby:[0,1],roles:['human','human'],choices:[null,null]}
  const room={data,ready:[false,false],clients:new Map([0,1].map(i=>[i,{readyState:1}]))}
  const submit=(i,msg)=>assert.equal(configure(room,i,msg,()=>true),undefined)
  for(const i of [0,1])submit(i,{type:'civilization',choice:presetChoice(profile,i?2:preset)})
  for(const i of [0,1])submit(i,{type:'ready',ready:true})
  submit(0,{type:'start'})
  return room.data
}
