import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {botCommands} from '../src/bot.js'
import {createGame,withRoles} from '../src/sim.js'
import {playerView,updateVision} from '../src/visibility.js'

import {advancement} from '../web/epochs.js'
import {population,populationCost} from '../web/population.js'
import {isWarrior} from '../web/warriors.js'
import {canBuildStable} from '../web/army.js'
// Post-#308 command streams. Compared against 4bc332b, only previously
// overbooked plans changed. Check capacity independently of the digest.
const reference={
  EE:'c38fbb8018e9d5669fa5774464ee283724e7a3ccac7f08b958d5139253d4ca53',
  AoC:'c725dc9fefc8a0ae7620d5d4bd17f5234ec52b605124f86cc95d5a00b53216d7'
}
for(const profile of ['EE','AoC']){
  const stats={total:0,raid:0,peace:0,limited:0,occupied:0,research:0,advance:0,villager:0,hero:0,heroUpgrade:0,stable:0,stableUpgrade:0,infantry:0,upgrade:0}
  const hash=createHash('sha256')
  const max=profile==='EE'?14:15
  for(let epoch=1;epoch<=max;epoch++)for(const difficulty of ['easy','medium','hard']){
    const bases=[epoch,Math.max(1,epoch-1)].map(startEpoch=>{
      const g=withRoles(createGame(2,{profile,startEpoch,difficulty,worldLimit:100}),['computer','human'])
      return playerView(g,0,updateVision(g)[0],false)
    })
    for(let i=0;i<180;i++){
      let seed=epoch*1001+i+1
      function rnd(n){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%n}
      const pick=arr=>arr[rnd(arr.length)]
      const view=structuredClone(bases[rnd(2)])
      const p=view.players[0]
      p.epoch=epoch
      p.researched=epoch>=3&&rnd(5)!==0
      view.tick=rnd(200)*10
      const next=advancement(p,view.settings)
      const required=next?.required??2
      let id=700
      const own=t=>view.entities.filter(e=>e.type===t&&e.owner===0)
      function count(t,n){
        const arr=own(t)
        while(arr.length<n){const e={...structuredClone(arr[0]),id:id++,x:-14+rnd(10),z:10+rnd(10)};view.entities.push(e);arr.push(e)}
        while(arr.length>n){const e=arr.pop();view.entities.splice(view.entities.indexOf(e),1)}
        return arr
      }
      const town=own('town')[0]
      count('villager',pick([2,3,4,5,6,6,7]))
      const troops=count('soldier',pick([2,3,4,5,6,7,8,9,10,13,14]))
      const barracks=count('barracks',pick([1,2,3,required,required+1]))
      if(rnd(4)===0){barracks[0].queue.push({kind:'soldier',unit:troops[0].unit});stats.occupied++}
      if(rnd(7)===0)barracks.at(-1).buildLeft=5
      if(rnd(5)===0)town.queue.push({kind:next&&rnd(2)?'advance':'villager'})
      let stable
      if(canBuildStable(p)&&rnd(4)!==0){
        stable={...barracks[0],id:id++,type:'stable',x:-18,z:18,buildLeft:0,queue:[]}
        view.entities.push(stable)
        if(rnd(3)===0)troops[0].unit='horseman'
        if(rnd(8)===0)stable.queue.push({kind:'soldier',unit:'horseman'})
      }
      if(rnd(8)===0){
        for(let n=population(view,0).free-rnd(2);n>0;n--)view.entities.push({type:'boat',owner:0,id:id++,x:-20,z:0,hp:100,queue:[]})
        stats.limited++
      }
      const scenario=pick(['raid','raid','peace','peace','peace','field','remembered'])
      if(scenario!=='peace')view.entities.push({...troops.at(-1),id:id++,owner:1,x:town.x+(scenario==='field'?18:3),z:town.z,remembered:scenario==='remembered'})
      stats[scenario==='raid'?'raid':'peace']++
      for(const key of ['food','iron','wood','gold','stone']){
        const age=next?.price[key]??0
        const options=[0,29,30,49,50,99,100,150,300,450,625,1200,1730,2250,15000]
        const base=i%6===0?15000:i%6<=2?age+pick([0,30,100,450,530]):pick(options)
        p[key]=Math.max(0,base+pick([-1,0,0,1,.25]))
      }
      const label=[profile,epoch,difficulty,i,scenario].join('/')
      const actual=botCommands(view,0)
      const places=actual.filter(c=>c.type==='train').reduce((n,c)=>n+populationCost(c.kind),0)
      assert.ok(places<=Math.max(0,population(view,0).free),label)
      hash.update(label+JSON.stringify(actual)+'\n')
      stats.total++
      for(const o of actual){
        if(['research','advance'].includes(o.type))stats[o.type]++
        else if(['train','upgrade'].includes(o.type)){
          const up=o.type==='upgrade'
          if(isWarrior(o.kind))stats[up?'heroUpgrade':'hero']++
          else if(stable&&o.ids[0]===stable.id)stats[up?'stableUpgrade':'stable']++
          else if(o.kind==='villager')stats.villager++
          else stats[up?'upgrade':'infantry']++
        }
      }
    }
  }
  console.log(profile,stats)
  assert.equal(hash.digest('hex'),reference[profile],profile+' orders changed since #308')
}
