import {kernel} from '../web/kernel.js'
import {isWonder} from '../web/wonders.js'
import {initialStances} from '../web/diplomacy.js'

export function advanceWonders(game,alive){
  const required=game.settings?.wonderTarget
  if(!required||game.winner!==null)return
  const n=game.players.length
  const rows=game.stances??initialStances(game.teams??game.players.map((_,i)=>i))
  const word=start=>rows.slice(start,start+4).reduce((bits,row,i)=>bits|(row<<(8*i)),0)
  const low=word(0),high=word(4)
  const counts=Array(n).fill(0)
  for(const e of game.entities){
    if(isWonder(e.type)&&e.hp>0&&!e.planned&&!e.buildLeft)counts[e.owner]++
  }
  const clocks=[]
  for(let i=0;i<n;i++){
    const members=kernel.wonder_coalition(n,i,alive,low,high)
    if(!members||clocks.some(c=>c.members===members))continue
    const total=counts.reduce((sum,c,j)=>sum+((members>>j&1)?c:0),0)
    if(total<required)continue
    const old=game.wonderClocks.find(c=>c.members===members)
    const changed=!old&&game.wonderClocks.some(c=>(members&c.members)&&(members&~c.members))
    const elapsed=kernel.wonder_elapsed(old?.elapsed??0,required,total,changed)
    clocks.push({members,elapsed})
    if(elapsed>=game.settings.wonderSeconds*10&&game.winner===null){
      game.winner=31-Math.clz32(members&-members)
      game.victors=members
      game.wonderVictory=true
    }
  }
  game.wonderClocks=clocks
}
