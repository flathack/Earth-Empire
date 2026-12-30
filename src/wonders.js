import {kernel} from '../web/kernel.js'
import {isWonder} from '../web/wonders.js'
import {initialStances,stanceWords} from '../web/diplomacy.js'

export function advanceWonders(game,alive){
  const required=game.settings?.wonderTarget
  if(!required||game.winner!==null)return
  const n=game.players.length
  const rows=game.stances??initialStances(game.teams??game.players.map((_,i)=>i))
  const [low,high]=stanceWords(rows)
  // The synchronous kernel call overwrites the eight input clock slots.
  const ptr=kernel.wonder_buffer()
  const state=new Uint32Array(kernel.memory.buffer,ptr,25)
  for(const e of game.entities){
    if(isWonder(e.type)&&e.hp>0&&!e.planned&&!e.buildLeft&&e.owner>=0&&e.owner<n)state[e.owner]++
  }
  for(const [i,clock] of game.wonderClocks.entries()){
    state[8+2*i]=clock.members
    state[9+2*i]=clock.elapsed
  }
  const winner=kernel.wonder_advance(n,alive,low,high,required,game.settings.wonderSeconds)
  const clocks=[]
  for(let i=8;i<24&&state[i];i+=2)clocks.push({members:state[i],elapsed:state[i+1]})
  if(winner>=0){
    game.winner=winner
    game.victors=state[24]
    game.wonderVictory=true
  }
  game.wonderClocks=clocks
}
