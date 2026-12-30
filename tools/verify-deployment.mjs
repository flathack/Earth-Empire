import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {botCommands} from '../src/bot.js'
import {createGame,command,withRoles} from '../src/sim.js'
import {playerView,updateVision,canTarget} from '../src/visibility.js'

// Full command streams from 677c1ef. Run manually when checking changes
// intended to preserve the tactical decisions of this revision.
const reference={
  EE:'4d9ffd04658f9acf9715468f8bd50b6951bf68397105ff1168e197ee8d6cd308',
  AoC:'4e2ff60d1d42e74e45debd3423a33d5b147e9bbeeee7b96d3af217a3962b4335'
}
const ticks=[10,290,300,310,590,600,610,890,900,910,930,990,1000,1200]
const scenes=['quiet','memory','guard','ties','raid','split','engaged','reinforce','field','frontier','lost','lost-visible']
for(const profile of ['EE','AoC']){
  const hash=createHash('sha256')
  const stats={total:0,attack:0,move:0,split:0,memory:0,noTown:0,held:0}
  for(const seat of [0,1])for(const difficulty of ['easy','medium','hard']){
    const roles=['human','human'];roles[seat]='computer'
    const initial=withRoles(createGame(2,{profile,difficulty}),roles)
    for(const n of [1,2,3,4,5,8])for(const scene of scenes){
      const game=structuredClone(initial)
      const by=(owner,type)=>game.entities.filter(e=>e.owner===owner&&e.type===type)
      const town=by(seat,'town')[0],enemy=1-seat,d=seat?-1:1
      const put=(unit,x,z)=>Object.assign(unit,{x:d*x,z:d*z})
      const own=by(seat,'soldier'),foes=by(enemy,'soldier')
      if(n===1)game.entities=game.entities.filter(e=>e!==own[1])
      if(n===1)own.length=1
      while(own.length<n){
        const soldier={...own[0],id:game.nextId++}
        game.entities.push(soldier);own.push(soldier)
      }
      const lost=scene.startsWith('lost')
      if(lost)game.entities=game.entities.filter(e=>e!==town)
      let previous=[]
      if(scene==='memory'){
        put(own[0],6,-13)
        previous=updateVision(game)
      }
      const field=['field','reinforce'].includes(scene)
      const split=['split','engaged'].includes(scene)
      for(const [i,w] of own.entries()){
        if(field||split&&i%2===0)put(w,5+i,-8)
        else put(w,-10+(i%2?1:-1)*(3+Math.floor(i/2)),12)
      }
      if(scene==='guard')assert.equal(command(game,seat,{type:'move',ids:[own[0].id],x:d*2,z:d*11}),null)
      if(scene==='ties'){
        put(foes[0],-15,9)
        put(foes[1],-11,9)
        put(by(enemy,'villager')[0],-13,11)
      }
      if(['raid','split','engaged','lost-visible'].includes(scene))put(foes[0],-14,11)
      if(scene==='frontier'){
        put(own[0],5,14)
        put(foes[0],7,16)
        put(foes[1],7,17)
      }
      const fog=updateVision(game,previous)[seat]
      if(['engaged','reinforce'].includes(scene)){
        const active=own.filter((_,i)=>i%2===0).map(e=>e.id)
        const attack={type:'attack',ids:active,target:foes[1].id}
        assert.ok(canTarget(game,fog,attack));assert.equal(command(game,seat,attack),null)
      }
      const view=playerView(game,seat,fog,false)
      const contacts=view.entities.filter(e=>e.owner===enemy)
      if(scene==='memory')assert.ok(contacts.length&&contacts.every(e=>e.remembered))
      if(scene==='quiet')assert.equal(contacts.length,0)
      for(const tick of ticks){
        view.tick=tick
        const actual=botCommands(view,seat)
        const label=[profile,seat,difficulty,scene,n,tick].join('/')
        const attacks=actual.filter(c=>c.type==='attack')
        for(const c of attacks)assert.ok(contacts.some(e=>e.id===c.target&&!e.remembered),label)
        hash.update(label+JSON.stringify(actual)+'\n')
        stats.total++
        stats.attack+=attacks.length
        stats.split+=Number(attacks.length>1)
        stats.move+=actual.filter(c=>c.type==='move').length
        stats.memory+=Number(contacts.some(e=>e.remembered))
        stats.noTown+=Number(lost)
        stats.held+=Number(!actual.some(c=>['attack','move'].includes(c.type)))
      }
    }
  }
  assert.ok(stats.split&&stats.move&&stats.memory&&stats.noTown&&stats.held)
  console.log(profile,stats)
  assert.equal(hash.digest('hex'),reference[profile],profile+' orders changed since 677c1ef')
}
