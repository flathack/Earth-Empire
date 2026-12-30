// Fixed stress formation, not a generated map or a normal saved match.
import {presetMatch} from '../tests/preset-match.mjs'
import {step} from '../src/sim.js'
import {updateVision,playerView} from '../src/visibility.js'
import {checksum} from '../src/replay.js'
import assert from 'node:assert/strict'

for(const n of [256,1024]){
  const g=presetMatch('AoC',9,7).game
  g.tick=110
  const troops=g.players.map((_,owner)=>g.entities.find(e=>e.owner===owner&&e.type==='soldier'))
  g.entities=[]
  for(let i=0;i<n;i++)for(const a of troops){
    const x=i%32*.75-12,z=(a.owner?-1:1)*(1.6+Math.floor(i/32)*.75)
    const role=a.owner?{behaviour:'aggressive'}:{cover:100}
    g.entities.push({...a,id:g.nextId++,x,z,...role})
  }
  const ticks=[],views=[]
  for(let i=0;i<35;i++){
    const start=performance.now()
    step(g)
    const mid=performance.now()
    const fog=updateVision(g),view=playerView(g,1,fog[1])
    if(i>=5){
      ticks.push(mid-start)
      views.push(performance.now()-mid)
    }
    assert.equal(view.entities.length,n)
    assert.ok(view.entities.every(e=>e.owner===1&&!e.shot&&!e.order?.target))
  }
  const stats=a=>[.5,.95].map(p=>+a.toSorted((a,b)=>a-b)[Math.ceil(p*a.length)-1].toFixed(2))
  console.log(JSON.stringify({actors:2*n,tick:stats(ticks),view:stats(views),hash:checksum(g)}))
}
