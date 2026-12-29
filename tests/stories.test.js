import test from 'node:test'
import assert from 'node:assert/strict'
import {stories,storyPack} from '../web/stories.js'
import {checkScenario} from '../web/scenarios.js'
import {available,technologies} from '../web/research.js'
import {checkSite} from '../web/construction.js'
import {createGame,command,step} from '../src/sim.js'
import {runComputers} from '../src/computers.js'
import {updateVision,canTarget,playerView} from '../src/visibility.js'
import {checkSave,encodeMatch,IncompatibleSave} from '../src/saves.js'
import {checksum,recordFrom,recordOrder,replay,checkpoint} from '../src/replay.js'

function start(script){
  const game=createGame(2,{},script)
  game.roles=['human','computer']
  const fog=updateVision(game)
  return {version:1,game,replay:recordFrom(game,fog),fog,solo:true,seats:['local','computer']}
}

function play(s){
  const data=start(s)
  const {game}=data
  let seq=0
  function send(cmd){
    assert.ok(canTarget(game,data.fog[0],cmd))
    assert.equal(command(game,0,cmd),null,JSON.stringify(cmd))
    recordOrder(data,0,++seq,cmd)
  }
  function wait(done){
    const limit=game.tick+650
    while(!done()&&game.winner==null&&game.tick<limit){
      runComputers(data,command)
      step(game)
      data.fog=updateVision(game,data.fog)
      checkpoint(data)
    }
    assert.ok(done(),s.title+' tick '+game.tick+' '+JSON.stringify(game.mission.history))
  }
  const own=type=>game.entities.filter(e=>e.type===type&&e.owner===0)
  const ids=type=>own(type).map(e=>e.id)
  const town=own('town')[0]
  const kinds={houses:'house',barracks:'barracks',hospitals:'hospital',temples:'temple',granaries:'granary'}
  const p=game.players[0]
  for(const [i,r] of s.rules.entries()){
    if(r.then!=='goal'||game.mission.history[i][0])continue
    const {when,need}=r
    if(when==='enter'){
      const {x,z}=s.areas.find(a=>a.id===r.area)
      send({type:'move',ids:[...ids('soldier'),...ids('villager')].slice(0,need),x,z})
    }else if(when==='defeated'){
      send({type:'attack',ids:ids('soldier'),target:game.mission.opponents[0]})
    }else if(when==='citizens'||when==='soldiers'){
      const citizen=when==='citizens',kind=citizen?'villager':'soldier'
      for(let j=own(kind).length;j<need;j++)send({type:'train',kind,ids:[citizen?town.id:2]})
    }else if(when==='wood'||when==='food'){
      const source=when==='food'?'berries':'tree'
      const near=e=>Math.hypot(e.x-town.x,e.z-town.z)
      const target=game.entities.filter(e=>e.type===source).sort((a,b)=>near(a)-near(b))[0]
      send({type:'gather',ids:ids('villager'),target:target.id})
    }else if(when==='research'){
      const tech=technologies.find(t=>t.site==='town'&&available(p,t))
      send({type:'research',ids:[town.id],kind:tech.id})
    }else{
      const kind=kinds[when]
      for(let j=own(kind).length;j<need;j++){
        const units=own('villager')
        const options=[]
        for(let x=town.x-11;x<=town.x+11;x+=.75)for(let z=town.z-11;z<=town.z+11;z+=.75){
          if(!checkSite(game.entities,0,kind,{x,z},game.settings).error&&
            units.every(u=>Math.hypot(x-u.x,z-u.z)>2.6)){
            options.push({x,z,d:Math.hypot(x-units[0].x,z-units[0].z)})
          }
        }
        const {x,z}=options.sort((a,b)=>a.d-b.d)[0]
        send({type:'build',ids:ids('villager'),kind,x,z})
        wait(()=>own(kind).filter(e=>!e.planned&&!e.buildLeft).length>j)
      }
    }
    wait(()=>game.mission.history[i][0]===1)
  }
  wait(()=>game.winner!==null)
  assert.equal(game.winner,0)
  const goals=playerView(game,0,data.fog[0]).mission.goals
  assert.ok(goals.length>0&&goals.every(g=>g.done))
  const {payload,format}=encodeMatch(data)
  const saved=JSON.parse(JSON.stringify({...payload,format}))
  checkSave(saved)
  assert.equal(checksum(replay(saved.replay,game.tick)),checksum(game))
  return game.tick
}

const baseStories=stories.filter(b=>b.profile==='EE')

test('campaign order, v1 isolation, malformed goals and changed targets',()=>{
  assert.deepEqual(baseStories.map(b=>storyPack(b.id).chapters.length),[8,8,8,7,6])
  const s=storyPack('schule').chapters.at(-1)
  assert.throws(()=>checkScenario({...s,version:1}))
  for(const when of ['defeated','goals']){
    const bad=structuredClone(s)
    bad.rules.find(r=>r.when===when).need++
    assert.throws(()=>checkScenario(bad))
  }
  const data=start(s)
  data.game.mission.opponents=[]
  assert.throws(()=>checkSave(data),IncompatibleSave)
})
for(const b of baseStories)for(const [i,s] of storyPack(b.id).chapters.entries()){
  test(b.id+' '+(i+1)+' · '+s.title,()=>{
    const won=play(s)
    const game=createGame(2,{},s)
    const end=s.rules.at(-1).at
    while(game.tick<end&&game.winner===null)step(game)
    assert.equal(game.winner,1)
    assert.equal(game.tick,end)
    console.log('story',s.seed,won,end)
  })
}
