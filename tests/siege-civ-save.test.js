import test from 'node:test'
import assert from 'node:assert/strict'
import {configure} from '../src/lobby.js'
import {command,createGame,step} from '../src/sim.js'
import {checkSave,IncompatibleSave} from '../src/saves.js'
import {checksum,recordOrder,replay} from '../src/replay.js'

const tick=(game,n)=>{while(n-->0)step(game)}
const own=(game,type)=>game.entities.find(e=>e.owner===0&&e.type===type)
function verify(data){
  checkSave(structuredClone(data))
  assert.equal(checksum(replay(data.replay,data.game.tick)),checksum(data.game))
}

for(const profile of ['EE','AoC']){
  for(const [unit,next,fee,duration,wood,gold,ticks,hp] of [
    ['catapult','trebuchet',70,160,120,120,70,280],
    ['stone-thrower','ballista',80,150,128,128,70,250],
    ['ram','heavy-ram',50,120,64,64,56,423],
    ['siege-tower','heavy-siege-tower',40,80,64,20,42,936]
  ])test(profile+' discounted '+unit+' retains its paid quote through an upgrade, save and refund',()=>{
    const initial=createGame(2,{profile,startEpoch:5,civilizations:'custom',stock:'deathmatch'})
    const room={data:{game:initial,version:1,seats:['a','b'],lobby:[0,1],roles:['human','human'],choices:[null,null]},
      ready:[false,false],clients:new Map([0,1].map(i=>[i,{readyState:1}]))}
    const submit=(seat,message)=>assert.equal(configure(room,seat,message,()=>true),undefined)
    // Training time, price and health for both workshop groups.
    const mask=[0,(35<<13)|(35<<20)]
    submit(0,{type:'civilization',choice:{profile,preset:0,version:10,mask}})
    submit(1,{type:'civilization',choice:{profile,preset:0,version:1,mask:1}})
    for(const seat of [0,1])submit(seat,{type:'ready',ready:true})
    submit(0,{type:'start'})
    const {data}=room,{game}=data
    function send(cmd){
      assert.equal(command(game,0,cmd),null,JSON.stringify(cmd))
      recordOrder(data,0,data.replay.orders.length+1,cmd)
    }
    send({type:'build',kind:'siege',ids:[3,4,5,6],x:-19.79166,z:7.61284})
    tick(game,160)
    send({type:'build',kind:'barracks',ids:[3,4,5,6],x:-10.125,z:8.25})
    tick(game,200)
    const site=own(game,'siege'),town=own(game,'town')
    const order=(type,kind)=>send({type,kind,ids:[site.id]})
    order('train',unit)
    tick(game,ticks)
    const veteran=game.entities.at(-1)
    assert.equal(veteran.unit,unit)
    send({type:'advance',ids:[town.id]})
    tick(game,town.queue[0].total)
    order('upgrade',next)
    order('train',unit)
    assert.deepEqual([site.queue[0].paid,site.queue[0].total],[{wood:fee,gold:fee},duration])
    verify(data)
    tick(game,duration)
    assert.deepEqual([veteran.unit,veteran.hp,veteran.maxHp],[next,hp,hp])
    const [job]=site.queue
    assert.deepEqual([job.unit,job.total,job.paid],[next,ticks,{wood,gold}])
    verify(data)
    for(const change of [q=>q.paid.gold++,q=>q.total++,q=>q.trainedAs=next]){
      const bad=structuredClone(data)
      change(own(bad.game,'siege').queue[0])
      assert.throws(()=>checkSave(bad),IncompatibleSave)
    }
    const p=game.players[0],before=[p.wood,p.gold]
    order('cancel','soldier')
    assert.deepEqual([p.wood-before[0],p.gold-before[1]],[wood,gold])
    verify(data)
  })
}
