import test from 'node:test'
import assert from 'node:assert/strict'
import {command,step,createGame} from '../src/sim.js'
import {damage} from '../src/damage.js'
import {checkSave,encodeMatch,IncompatibleSave} from '../src/saves.js'
import {checksum,recordFrom,recordOrder,replay} from '../src/replay.js'
import {updateVision,playerView} from '../src/visibility.js'
import {population} from '../web/population.js'
import {productionOptions} from '../web/army.js'

const build={type:'build',kind:'siege',ids:[3,4,5,6],x:-19.79166,z:7.61284}
const make=(profile,startEpoch)=>createGame(2,{profile,startEpoch,stock:'deathmatch'})
const advance=(game,n)=>{while(n-->0)step(game)}

test('siege is absent from old saves and v2 workshop production ends after VI',()=>{
  for(const epoch of [1,3,7,14,15]){
    const game=make('AoC',epoch)
    game.siege=2
    assert.equal(command(game,0,build),'epoch')
    assert.deepEqual(productionOptions(game.settings,game.players[0],'siege',game.siege),{train:[],upgrade:[]})
  }
  const game=make('EE',4)
  delete game.siege
  assert.equal(command(game,0,build),'epoch')
  checkSave({version:1,game,seats:['a','b']})
  game.entities[6].unit='ram'
  assert.throws(()=>checkSave({version:1,game,seats:['a','b']}),IncompatibleSave)
})

for(const profile of ['EE','AoC']){
  test(profile+' training, refund, forged queue and upgrade across the VI boundary',()=>{
    const game=make(profile,5),p=game.players[0],{wood,gold}=p
    assert.equal(command(game,0,build),null)
    const site=game.entities.at(-1),order=(type,kind)=>command(game,0,{type,kind,ids:[site.id]})
    assert.deepEqual([site.x,site.z,site.buildLeft,p.wood],[build.x,build.z,110,wood-275])
    assert.equal(order('train','ram'),'site')
    advance(game,160)
    assert.equal(order('train','heavy-ram'),'invalid')
    assert.equal(order('train','ram'),null)
    assert.equal(order('cancel','soldier'),null)
    assert.deepEqual([p.wood,p.gold],[wood-275,gold])
    assert.equal(order('train','ram'),null)
    advance(game,80)
    const ram=game.entities.at(-1)
    assert.equal(ram.unit,'ram')
    assert.equal(order('upgrade','heavy-ram'),'epoch')
    p.epoch=6
    ram.hp=110
    assert.equal(order('upgrade','heavy-ram'),null)
    assert.equal(order('train','ram'),null)
    assert.deepEqual([p.wood,p.gold],[wood-485,gold-210])
    const data={game,seats:['a','b'],version:1}
    checkSave(data)
    for(const change of [q=>q.paid.gold=0,q=>q.left=121,q=>q.unit='ram',q=>q.paid.food=40]){
      const copy=structuredClone(data)
      change(copy.game.entities.find(e=>e.type==='siege').queue[0])
      assert.throws(()=>checkSave(copy),IncompatibleSave)
    }
    advance(game,120)
    assert.equal(ram.unit,'heavy-ram')
    assert.equal(ram.hp,130)
    assert.equal(site.queue[0].unit,'heavy-ram')
    checkSave(data)
    advance(game,80)
    assert.equal(game.entities.at(-1).hp,325)
    assert.equal(order('train','ram'),'invalid')
  })
  for(const [epoch,unit,amount] of [[4,'ram',125],[6,'heavy-ram',200]]){
    for(const kind of ['wall','gate','tower'])test(profile+' '+unit+' destroys '+kind+' after save, reload and replay',()=>{
      const game=make(profile,epoch),fog=updateVision(game)
      const data={game,fog,version:1,seats:['a','b'],replay:recordFrom(game,fog)}
      const send=(owner,cmd)=>{
        assert.equal(command(game,owner,cmd),null)
        recordOrder(data,owner,data.replay.orders.length+1,cmd)
      }
      send(0,build)
      const site=game.entities.at(-1)
      send(1,{type:'build',ids:[27,28,29,30],kind,x:-13,z:7})
      const target=game.entities.at(-1)
      const tick=()=>{step(game);data.fog=updateVision(game,data.fog)}
      while((site.buildLeft||target.buildLeft)&&game.tick<300)tick()
      assert.equal(target.buildLeft,0)
      const before=population(game,0)
      send(0,{type:'train',ids:[site.id],kind:unit})
      assert.equal(population(game,0).reserved,before.reserved+1)
      for(let i=0;i<80;i++)tick()
      const ram=game.entities.at(-1)
      assert.equal(ram.unit,unit)
      assert.equal(population(game,0).active,game.entities.filter(e=>e.owner===0&&['soldier','villager'].includes(e.type)).length)
      assert.equal(command(game,0,{type:'attack',ids:[ram.id],target:27}),'targetClass')
      send(0,{type:'attack',ids:[ram.id],target:target.id})
      const hp=target.hp,hits=[]
      while(target.hp&&game.tick<600){
        tick()
        if(ram.shot?.tick===game.tick){
          hits.push(game.tick)
          assert.equal(target.hp,Math.max(0,hp-amount*hits.length))
          if(hits.length===1){
            assert.equal(playerView(game,1,data.fog[1]).entities.find(e=>e.id===ram.id)?.shot?.target,target.id)
            const {payload,format}=encodeMatch(data)
            const copy=JSON.parse(JSON.stringify({...payload,format}))
            checkSave(copy)
            assert.equal(copy.format.components.siege,5)
            assert.equal(checksum(replay(copy.replay,game.tick)),checksum(copy.game))
          }
        }
      }
      assert.equal(hits.length,Math.ceil(hp/amount))
      assert.ok(hits.every((t,i)=>t===hits[0]+8*i))
      assert.equal(game.projectiles,undefined)
      assert.equal(checksum(replay(data.replay,game.tick)),checksum(game))
    })
  }
  test(profile+' archers inflict reduced damage and rams cannot attack one another',()=>{
    assert.equal(damage(profile,10,102,{attack:100}),10)
    assert.equal(damage(profile,20,287,{attack:100}),100)
    assert.equal(damage(profile,287,102),0)
    assert.equal(damage(profile,102,63),125)
  })
}
