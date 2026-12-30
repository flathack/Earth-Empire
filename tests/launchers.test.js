import test from 'node:test'
import assert from 'node:assert/strict'
import {command,step,createGame} from '../src/sim.js'
import {checkSave,encodeMatch,IncompatibleSave} from '../src/saves.js'
import {checksum,recordFrom,recordOrder,replay} from '../src/replay.js'
import {updateVision,playerView} from '../src/visibility.js'
import {siegeById} from '../web/siege.js'
import {productionOptions} from '../web/army.js'

const build={type:'build',kind:'siege',ids:[3,4,5,6],x:-19.79166,z:7.61284}
const make=(profile,startEpoch)=>createGame(2,{profile,startEpoch,stock:'deathmatch'})
const advance=(game,n)=>{while(n-->0)step(game)}

test('siege v1 keeps the two rams and excludes stone weapons',()=>{
  const game=make('EE',4)
  game.siege=1
  assert.equal(command(game,0,build),null)
  const site=game.entities.at(-1)
  advance(game,160)
  assert.deepEqual(productionOptions(game.settings,game.players[0],'siege',1).train.map(u=>u.id),['ram'])
  assert.equal(command(game,0,{type:'train',kind:'catapult',ids:[site.id]}),'invalid')
  const data={game,seats:['a','b'],version:1}
  checkSave(data)
  game.siege=2
  assert.equal(command(game,0,{type:'train',kind:'catapult',ids:[site.id]}),null)
  checkSave(data)
  game.siege=1
  assert.throws(()=>checkSave(data),IncompatibleSave)
})

for(const profile of ['EE','AoC']){
  for(const [unit,next,cost,ticks] of [['catapult','trebuchet',70,160],['stone-thrower','ballista',80,150]]){
    test(profile+' upgrades '+unit+' while another is queued',()=>{
      const game=make(profile,5),p=game.players[0]
      assert.equal(command(game,0,build),null)
      const site=game.entities.at(-1),order=(type,kind)=>command(game,0,{type,kind,ids:[site.id]})
      advance(game,160)
      assert.equal(order('train',unit),null)
      advance(game,100)
      const veteran=game.entities.at(-1)
      assert.equal(veteran.unit,unit)
      assert.equal(order('upgrade',next),'epoch')
      p.epoch=6
      const {wood,gold}=p
      assert.equal(order('upgrade',next),null)
      assert.deepEqual([p.wood,p.gold],[wood-cost,gold-cost])
      assert.equal(order('train',unit),null)
      advance(game,ticks)
      assert.equal(veteran.unit,next)
      assert.equal(site.queue[0].unit,next)
      assert.equal(site.queue[0].trainedAs,unit)
      const bad=structuredClone(game)
      bad.entities.find(e=>e.id===site.id).queue[0].trainedAs='ram'
      assert.throws(()=>checkSave({game:bad,seats:['a','b'],version:1}),IncompatibleSave)
      checkSave({game,seats:['a','b'],version:1})
    })
  }
  for(const [unit,hit] of Object.entries({
    catapult:298,trebuchet:525,'stone-thrower':65,ballista:75,
    basilisk:508,serpentine:718,howitzer:900,paladin:1530,culverin:80,'bronze-cannon':90,
    bombard:490,artillery:612,colossus:700,'at-57':18,'at-120':22,thor:26,hercules:31
  })){
    const {from:start,ticks,price}=siegeById.get(unit)
    const direct=['at-57','at-120'].includes(unit)
    const splash=['catapult','trebuchet','stone-thrower','ballista','culverin','bronze-cannon','bombard','artillery'].includes(unit)
    test(profile+' '+unit+' trains, fires and replays a workshop attack',()=>{
      const game=make(profile,start),fog=updateVision(game)
      const data={game,fog,version:1,seats:['a','b'],replay:recordFrom(game,fog)}
      const send=(owner,cmd)=>{
        assert.equal(command(game,owner,cmd),null)
        recordOrder(data,owner,data.replay.orders.length+1,cmd)
      }
      send(0,build)
      const site=game.entities.at(-1)
      send(1,{type:'build',ids:[27,28,29,30],kind:'wall',x:-13,z:7})
      const wall=game.entities.at(-1)
      const tick=()=>{step(game);data.fog=updateVision(game,data.fog)}
      while((site.buildLeft||wall.buildLeft)&&game.tick<300)tick()
      send(0,{type:'train',ids:[site.id],kind:unit})
      assert.deepEqual(site.queue[0].paid,price)
      const forged=structuredClone(game)
      forged.entities.find(e=>e.id===site.id).queue[0].paid.stone=1
      assert.throws(()=>checkSave({game:forged,version:1,seats:['a','b']}),IncompatibleSave)
      for(let i=0;i<ticks;i++)tick()
      const gun=game.entities.at(-1),hp=wall.hp
      assert.equal(gun.unit,unit)
      send(0,{type:'attack',ids:[gun.id],target:wall.id})
      while(!gun.shot&&game.tick<550)tick()
      if(direct){
        assert.equal(game.projectiles,undefined)
        assert.equal(wall.hp,hp-hit)
        assert.equal(checksum(replay(data.replay,game.tick)),checksum(game))
        return
      }
      const shot=game.projectiles[0]
      assert.equal(wall.hp,hp)
      assert.equal(playerView(game,0,data.fog[0]).entities.find(e=>e.id===gun.id).shot.target,wall.id)
      const {payload,format}=encodeMatch(data)
      const copy=JSON.parse(JSON.stringify({...payload,format}))
      checkSave(copy)
      assert.equal(checksum(replay(copy.replay,game.tick)),checksum(copy.game))
      const corrupt=structuredClone(copy)
      corrupt.game.projectiles[0].due++
      assert.throws(()=>checkSave(corrupt),IncompatibleSave)
      const blast=structuredClone(game)
      const [enemy,friend,far]=[27,3,28].map(id=>blast.entities.find(e=>e.id===id))
      for(const [u,offset] of [[enemy,1],[friend,-1],[far,4]]){
        Object.assign(u,{order:null,x:shot.x+offset,z:shot.z,hp:500,maxHp:500})
      }
      advance(blast,shot.due-blast.tick)
      assert.equal(enemy.hp<500,splash)
      assert.equal(friend.hp,500)
      assert.equal(far.hp,500)
      while(game.tick<shot.due){tick();step(copy.game)}
      assert.equal(wall.hp,Math.max(0,hp-hit))
      assert.equal(checksum(copy.game),checksum(game))
      assert.equal(checksum(replay(data.replay,game.tick)),checksum(game))
    })
  }
}

for(const profile of ['EE','AoC']){
  test(profile+' siege v2 forbids gun production and v3 retains early workshop lines',()=>{
    for(const start of [7,8,9,10,11,12,13,14,...(profile==='AoC'?[15]:[])]){
      const game=make(profile,start)
      game.siege=2
      assert.equal(command(game,0,build),'epoch')
      assert.deepEqual(productionOptions(game.settings,game.players[0],'siege',2).train,[])
      game.siege=3
      assert.equal(command(game,0,build),null)
      const options=productionOptions(game.settings,game.players[0],'siege',3)
      assert.deepEqual(options.upgrade,[])
      assert.deepEqual(options.train.map(u=>u.id),[
        start<9?'basilisk':start<10?'serpentine':start<13?'howitzer':'paladin',
        ...(start<10?[start===9?'bronze-cannon':'culverin']:[]),
        ...(start>=8?[start<10?'bombard':start<13?'artillery':'colossus']:[]),
        ...(start>=10?[start<12?'at-57':start<13?'at-120':start<14?'thor':'hercules']:[])
      ])
    }
  })

  test(profile+' a paid queue outlasts two upgrades and still refunds the initial order',()=>{
    const game=make(profile,7),p=game.players[0]
    assert.equal(command(game,0,build),null)
    const a=game.entities.at(-1)
    advance(game,160)
    assert.equal(command(game,0,{...build,x:-35,z:32}),null)
    const b=game.entities.at(-1)
    advance(game,400)
    const order=(site,type,kind)=>command(game,0,{type,kind,ids:[site.id]})
    for(let i=0;i<5;i++)assert.equal(order(a,'train','basilisk'),null)
    p.epoch=10
    assert.equal(order(b,'upgrade','howitzer'),'epoch')
    for(const next of ['serpentine','howitzer']){
      assert.equal(order(b,'upgrade',next),null)
      advance(game,160)
    }
    const save={game,version:1,seats:['a','b']}
    assert.equal(a.queue.at(-1).unit,'howitzer')
    assert.equal(a.queue.at(-1).trainedAs,'basilisk')
    checkSave(save)
    const bad=structuredClone(save)
    bad.game.players[0].upgrades=bad.game.players[0].upgrades.filter(u=>u!=='serpentine')
    assert.throws(()=>checkSave(bad),IncompatibleSave)
    const {wood,iron}=p
    assert.equal(order(a,'cancel','soldier'),null)
    assert.deepEqual([p.wood,p.iron],[wood+170,iron+170])
    game.siege=2
    assert.throws(()=>checkSave(save),IncompatibleSave)
  })
}

for(const profile of ['EE','AoC'])test(profile+' free matches reject the scenario Scorpion across workshop revisions',()=>{
  for(const revision of [1,2,3,4,5]){
    for(const epoch of [4,5,6]){
      const game=make(profile,epoch)
      game.siege=revision
      assert.equal(command(game,0,build),null)
      const site=game.entities.at(-1)
      advance(game,160)
      const options=productionOptions(game.settings,game.players[0],'siege',revision)
      assert.ok([...options.train,...options.upgrade].every(u=>u.object!==738&&u.id!=='scorpion'))
      const before=checksum(game)
      const data={game,replay:recordFrom(game,updateVision(game))}
      const cmd={type:'train',kind:'scorpion',ids:[site.id]}
      assert.equal(command(game,0,cmd),'invalid')
      assert.equal(checksum(game),before)
      recordOrder(data,0,1,cmd)
      assert.throws(()=>replay(data.replay,game.tick),/Invalid order/)
      const unit=revision===1?(epoch===6?'heavy-ram':'ram'):(epoch===6?'ballista':'stone-thrower')
      assert.equal(command(game,0,{...cmd,kind:unit}),null)
      const save={game,seats:['a','b'],version:1}
      checkSave(save)
      site.queue[0].unit='scorpion'
      assert.throws(()=>checkSave(save),IncompatibleSave)
    }
  }
})
