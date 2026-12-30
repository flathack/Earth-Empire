import test from 'node:test'
import assert from 'node:assert/strict'
import {command,contenders,createGame,hostile,step} from '../src/sim.js'
import {configure} from '../src/lobby.js'
import {checkpoint,checksum,recordFrom,recordOrder,replay} from '../src/replay.js'
import {updateVision} from '../src/visibility.js'
import {checkSave} from '../src/saves.js'

for(const profile of ['EE','AoC']){
  test(profile+' conquest distinguishes production, fortifications and civilian support',()=>{
    for(const type of ['house','hospital','university','granary','farm','wall','tower','gate',
      'boat','dock','town','barracks','archery','settlement','soldier','villager']){
      const game=createGame(2,{profile})
      game.entities=game.entities.filter(e=>e.owner!==1)
      game.entities.push({type,owner:1,x:25,z:15,id:game.nextId++,hp:10,maxHp:10})
      const active=['town','barracks','archery','settlement','soldier','villager'].includes(type)
      assert.equal(contenders(game).has(1),active,type)
      step(game)
      assert.equal(game.winner,active?null:0,type)
    }
  })

  test(profile+' teams are locked before launch and allies cannot be attacked',()=>{
    const locked=createGame(3,{profile,lockTeams:true})
    const room={data:{game:locked,seats:['a','b','c'],lobby:[0,1,2]},ready:[false,false,false]}
    assert.equal(configure(room,1,{type:'team',team:0},()=>true),'team')
    assert.deepEqual(room.data.lobby,[0,1,2])
    const game=createGame(3,{profile})
    game.teams=[0,0,1]
    const unit=i=>game.entities.find(e=>e.owner===i&&e.type==='soldier')
    const attack=i=>command(game,0,{type:'attack',ids:[unit(0).id],target:unit(i).id})
    assert.equal(hostile(game,0,1),false)
    assert.equal(hostile(game,0,2),true)
    assert.equal(attack(1),'target')
    assert.equal(attack(2),null)
  })

  for(const first of ['tribute','resign'])test(profile+' same tick with '+first+' first survives save and replay',()=>{
    const game=createGame(3,{profile,startEpoch:5})
    game.teams=[0,0,1]
    game.players[0].food=280
    const data={version:1,seats:['a','b','c'],game,fog:updateVision(game)}
    data.replay=recordFrom(game,data.fog)
    const gifts=[{to:1,food:100},{to:2,food:100}]
    const orders={tribute:[0,{type:'tribute',gifts}],resign:[2,{type:'resign'}]}
    for(const name of first==='tribute'?['tribute','resign']:['resign','tribute']){
      const [seat,cmd]=orders[name]
      const refusal=command(game,seat,cmd)
      if(first==='resign'&&name==='tribute')assert.equal(refusal,'tribute')
      else{
        assert.equal(refusal,null)
        recordOrder(data,seat,1,cmd)
      }
    }
    assert.equal(game.winner,null)
    assert.deepEqual(game.players.map(p=>p.food),first==='tribute'?[0,1300,1300]:[280,1200,1200])
    assert.equal(command(game,1,{type:'resign'}),'finished')
    const saved=JSON.parse(JSON.stringify(data))
    checkSave(saved)
    for(const room of [data,saved]){
      step(room.game)
      room.fog=updateVision(room.game,room.fog)
      checkpoint(room)
      assert.equal(room.game.winner,0)
      assert.equal(room.game.tick,1)
      assert.equal(checksum(replay(room.replay,1)),checksum(room.game))
    }
    assert.deepEqual(saved.replay.checks,data.replay.checks)
  })
}

test('resignations on the same tick keep the last reciprocal coalition across both stance words',()=>{
  const game=createGame(8)
  game.diplomacy=1
  game.stances=[128,0,0,0,0,0,0,1]
  for(const owner of [6,2,4,3,1,5]){
    assert.equal(command(game,owner,{type:'resign'}),null)
    assert.equal(command(game,owner,{type:'resign'}),'finished')
  }
  for(const owner of [0,7])assert.equal(command(game,owner,{type:'resign'}),'finished')
  assert.deepEqual(contenders(game),new Set([0,7]))
  step(game)
  assert.equal(game.winner,0)
  assert.equal(game.victors,129)
})

test('one-way diplomacy permits resignation while observers and closed seats cannot sustain play',()=>{
  const game=createGame(8)
  game.roles=['computer','observer','closed','open','closed','observer','closed','human']
  game.diplomacy=1
  game.stances=[128,0,0,0,0,0,0,0]
  assert.deepEqual(contenders(game),new Set([0,7]))
  for(const owner of [1,2,3])assert.equal(command(game,owner,{type:'resign'}),'finished')
  assert.equal(command(game,0,{type:'resign'}),null)
  assert.equal(command(game,7,{type:'resign'}),'finished')
  step(game)
  assert.equal(game.winner,7)
  assert.equal(game.victors,128)
})
