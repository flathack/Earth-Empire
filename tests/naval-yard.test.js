import test from 'node:test'
import assert from 'node:assert/strict'
import {createGame,command,step,contenders} from '../src/sim.js'
import {updateVision,playerView} from '../src/visibility.js'
import {checkSave,encodeMatch,IncompatibleSave} from '../src/saves.js'
import {recordFrom,recordOrder,replay,checksum,checkpoint} from '../src/replay.js'
import {buildingHealth,sightRadius} from '../web/building-stats.js'
import {checkSite} from '../web/construction.js'
import {damage,structureID} from '../src/damage.js'
import {operationalDock} from '../web/shipyard.js'

const river={x:-12.12345,z:4.23891}
const build={type:'build',ids:[3],kind:'navalYard',...river}
const coast={mapType:'generated',terrainKind:1,mapSize:2,seed:42}

for(const profile of ['EE','AoC']){
  test(profile+' shipyard gates, shore validation and refunds are atomic',()=>{
    for(const settings of [{startEpoch:9},{startEpoch:10,mapType:'plains',seed:42},{startEpoch:10}]){
      const game=createGame(2,{profile,...settings})
      if(settings.startEpoch===10&&!settings.mapType)delete game.submarines
      const prior=checksum(game)
      assert.equal(command(game,0,build),'epoch')
      assert.equal(checksum(game),prior)
    }
    const game=createGame(2,{profile,startEpoch:10}),p=game.players[0]
    const wood=p.wood
    assert.equal(command(game,0,{...build,z:8}),'shore')
    assert.equal(p.wood,wood)
    assert.equal(command(game,0,build),null)
    const site=game.entities.at(-1)
    assert.equal(command(game,0,build),'occupied')
    assert.equal(p.wood,wood-225)
    assert.equal(command(game,0,{type:'abandon',ids:[site.id]}),null)
    assert.equal(p.wood,wood)
    assert.equal(command(game,0,{type:'abandon',ids:[site.id]}),'ownership')
    p.wood=224
    assert.equal(command(game,0,build),'resources')
    assert.equal(p.wood,224)
  })
  for(const generated of [false,true])test(profile+' naval yard preserves exact '+(generated?'coast':'river')+' position on reload and replay',()=>{
    const game=createGame(2,{profile,startEpoch:10,...generated?coast:{}})
    const fog=updateVision(game),data={version:1,game,fog,seats:['a','b'],replay:recordFrom(game,fog)}
    const cmd=generated?{...build,x:-52.65,z:4.78}:build
    assert.equal(playerView(game,0,fog[0]).submarines,generated?3:2)
    assert.equal(checkSite(game.entities,0,cmd.kind,cmd,game.settings).error,undefined)
    assert.equal(command(game,0,cmd),null)
    recordOrder(data,0,1,cmd)
    const site=game.entities.at(-1)
    assert.deepEqual([site.x,site.z,site.buildLeft,site.maxHp],[cmd.x,cmd.z,90,10000])
    checkSave(data)
    for(let i=0;i<350&&site.buildLeft;i++){
      step(game)
      data.fog=updateVision(game,data.fog)
      checkpoint(data)
    }
    assert.equal(site.buildLeft,0)
    assert.equal(site.hp,10000)
    assert.equal(!!operationalDock(site),false)
    assert.equal(command(game,0,{type:'train',kind:'boat',ids:[site.id]}),'site')
    const {payload,format}=encodeMatch(data)
    assert.equal(format.components.submarines,generated?3:2)
    checkSave(JSON.parse(JSON.stringify({...payload,format})))
    assert.equal(checksum(replay(data.replay,game.tick)),checksum(game))
    for(const change of [s=>delete s.game.submarines,s=>s.game.submarines=4,s=>s.game.entities.at(-1).x=0,
      s=>s.game.entities.at(-1).maxHp++,s=>s.game.entities.at(-1).queue.push({kind:'boat'})]){
      const saved=structuredClone(data)
      change(saved)
      assert.throws(()=>checkSave(saved),IncompatibleSave)
    }
    game.entities=[site]
    assert.equal(contenders(game).size,0)
  })
}

test('yard belongs only to building codes, not the early building upgrades',()=>{
  const player={tech:['pulley','concrete']}
  assert.equal(buildingHealth('navalYard',player),10000)
  player.tech.push('buildingCodes')
  assert.equal(buildingHealth('navalYard',player),15000)
  assert.equal(sightRadius('navalYard',9),3)
  assert.equal(structureID('EE','navalYard'),65)
  assert.equal(damage('EE',20,65),damage('EE',20,36))
})
