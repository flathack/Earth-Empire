import test from 'node:test'
import assert from 'node:assert/strict'
import {equip} from '../src/army.js'
import {catalogue} from '../web/army.js'
import {configure} from '../src/lobby.js'
import {createGame,command,step} from '../src/sim.js'
import {recordFrom,recordOrder,replay,checksum} from '../src/replay.js'
import {updateVision} from '../src/visibility.js'
import {checkSave,IncompatibleSave} from '../src/saves.js'
import {kernel} from '../web/kernel.js'

const own=(game,type,owner=0)=>game.entities.find(e=>e.owner===owner&&e.type===type)
const tick=(game,n)=>{while(n-->0)step(game)}
function send(data,player,cmd){
  assert.equal(command(data.game,player,cmd),null,JSON.stringify(cmd))
  recordOrder(data,player,data.replay.orders.length+1,cmd)
}
function verify(data){
  checkSave(structuredClone(data))
  assert.equal(checksum(replay(data.replay,data.game.tick)),checksum(data.game))
}

function camp(profile,startEpoch,firstBit){
  const game=createGame(2,{profile,startEpoch,civilizations:'custom',stock:'deathmatch'})
  const data={game,seats:['a','b'],version:1,lobby:[0,1],roles:['human','human'],choices:[null,null]}
  const room={data,ready:[false,false],clients:new Map([0,1].map(i=>[i,{readyState:1}]))}
  const submit=(i,msg)=>assert.equal(configure(room,i,msg,()=>true),undefined)
  const mask=[0,63<<(firstBit-32)]
  submit(0,{type:'civilization',choice:{profile,preset:0,version:9,mask}})
  submit(1,{type:'civilization',choice:{profile,preset:0,version:1,mask:1}})
  for(const i of [0,1])submit(i,{type:'ready',ready:true})
  submit(0,{type:'start'})
  const live=room.data.game
  const order=cmd=>send(room.data,0,cmd)
  order({type:'build',ids:[3],kind:'barracks',x:-16.124,z:9.125})
  tick(live,200)
  const site=own(live,'barracks')
  const issue=(type,kind)=>order({type,kind,ids:[site.id]})
  return {game:live,data:room.data,site,order,issue}
}

for(const profile of ['EE','AoC']){
  test(profile+' sword and spear drafts affect only their own starting and trained units',()=>{
    for(const [bit,epoch,kind,ticks,cost,hp,stride=.54] of [
      [33,1,'clubman',45,24,162],
      [33,3,'maceman',45,24,180],
      [33,4,'shortsword',45,24,258],
      [33,5,'viking',56,28,192],
      [33,5,'barbarian',56,28,390],
      [33,6,'longsword',45,24,480],
      [39,2,'spearman',45,24,102],
      [39,4,'phalanx',45,24,186],
      [39,6,'pikeman',45,24,288],
      [39,8,'halberdier',35,24,420],
      [33,2,'spearman',64,30,85,.45],
      [39,1,'clubman',64,30,135,.45],
      [39,7,'arquebus',80,40,270,.45]
    ]){
      const {game,data,site,order,issue}=camp(profile,epoch,bit)
      if(own(game,'soldier').unit===kind){
        assert.equal(own(game,'soldier').maxHp,hp)
        assert.equal(own(game,'soldier',1).maxHp,catalogue(profile).byId.get(kind).hp)
      }
      issue('train',kind)
      assert.deepEqual(site.queue[0].paid,{food:cost,iron:cost},kind)
      assert.equal(site.queue[0].total,ticks,kind)
      tick(game,ticks)
      const soldier=game.entities.at(-1),ids=[soldier.id]
      assert.deepEqual([soldier.unit,soldier.hp,soldier.maxHp],[kind,hp,hp])
      order({type:'move',ids,x:-25.26,z:20.732})
      tick(game,120)
      const {x,z}=soldier
      order({type:'move',ids,x:-14.26,z:24.732})
      step(game)
      assert.ok(Math.abs(Math.hypot(soldier.x-x,soldier.z-z)-stride)<1e-9,kind)
      verify(data)
    }
  })

  test(profile+' melee attack and armor apply in combat without extending reach',()=>{
    for(const [bit,kind,enemy,hit,loss] of [
      [33,'shortsword','bowman',38,2],
      [39,'phalanx','maceman',30,9]
    ]){
      const {game,data,issue}=camp(profile,4,bit)
      issue('train',kind)
      tick(game,45)
      verify(data)
      for(const [defend,distance] of [[false,1.05],[false,1.051],[true,.8]]){
        const duel=structuredClone(game)
        const unit=duel.entities.at(-1),other=own(duel,defend?'soldier':'villager',1)
        if(defend)equip(other,catalogue(profile).byId.get(enemy))
        Object.assign(unit,{x:-25,z:20})
        Object.assign(other,{x:-25+distance,z:20})
        const [actor,target]=defend?[other,unit]:[unit,other]
        const log={game:duel,replay:recordFrom(duel,updateVision(duel))}
        send(log,actor.owner,{type:'attack',ids:[actor.id],target:target.id})
        step(duel)
        assert.equal(target.maxHp-target.hp,defend?loss:distance>1.05?0:hit,kind)
        assert.equal(checksum(replay(log.replay,duel.tick)),checksum(duel))
      }
    }
  })

  test(profile+' epoch IV preserves both melee line upgrades and discounted payments',()=>{
    for(const [bit,previous,next,hp] of [[33,'maceman','shortsword',258],[39,'spearman','phalanx',186]]){
      const {game,data,site,order,issue}=camp(profile,3,bit)
      issue('train',previous)
      tick(game,45)
      const soldier=game.entities.at(-1),town=own(game,'town')
      order({type:'advance',ids:[town.id]})
      tick(game,town.queue[0].total)
      assert.equal(game.players[0].epoch,4)
      issue('upgrade',next)
      assert.deepEqual(site.queue[0].paid,{food:55,iron:55})
      issue('train',previous)
      tick(game,80)
      assert.deepEqual([soldier.unit,soldier.maxHp],[next,hp])
      const job=site.queue[0]
      assert.deepEqual([job.trainedAs,job.unit,job.total,job.paid],[previous,next,45,{food:24,iron:24}])
      verify(data)
      const bad=structuredClone(data)
      own(bad.game,'barracks').queue[0].paid.iron++
      assert.throws(()=>checkSave(bad),IncompatibleSave)
      const p=game.players[0],{food,iron}=p
      issue('cancel','soldier')
      assert.deepEqual([p.food-food,p.iron-iron],[24,24])
      verify(data)
    }
  })

  test(profile+' a converted phalanx adopts the new owner’s bonus without healing',()=>{
    const {game,order}=camp(profile,4,39)
    order({type:'build',ids:[3],kind:'temple',x:-10.125,z:8.25})
    tick(game,300)
    order({type:'train',kind:'priest',ids:[own(game,'temple').id]})
    tick(game,90)
    const priest=own(game,'priest'),unit=own(game,'soldier',1)
    assert.equal(unit.unit,'phalanx')
    Object.assign(unit,{x:-24,z:20,hp:50})
    Object.assign(priest,{x:-25,z:20})
    const log={game,replay:recordFrom(game,updateVision(game))}
    send(log,0,{type:'convert',target:unit.id,ids:[priest.id]})
    tick(game,kernel.faith_delay(false))
    assert.deepEqual([unit.owner,unit.hp,unit.maxHp],[0,60,186])
    assert.equal(checksum(replay(log.replay,game.tick)),checksum(game))
  })
}
