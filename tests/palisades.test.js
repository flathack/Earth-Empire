import test from 'node:test'
import assert from 'node:assert/strict'
import {checkSave,IncompatibleSave} from '../src/saves.js'
import {playerView,updateVision} from '../src/visibility.js'
import {palisadesArmor,palisadesPreset} from '../web/palisades.js'
import {command} from '../src/sim.js'
import {presetMatch,send,tick,verify} from './preset-match.mjs'

const protect=e=>({type:'palisades',version:1,ids:[e.id]})

function directHit(game,attackerId,targetId,ticks=1){
  const target=game.entities.find(e=>e.id===targetId)
  const before=target.hp
  assert.equal(command(game,1,{type:'attack',ids:[attackerId],target:targetId}),null)
  tick(game,ticks)
  return before-target.hp
}

test('only new AoC Preset 12 reduces non-siege damage on civic centers in epochs I–VI and replays cleanly',()=>{
  const results=[]
  for(const [profile,preset,epoch,legacy] of [
    ['AoC',12,4,false],['AoC',12,4,true],['EE',12,4,false],['AoC',11,4,false],['AoC',12,7,false]
  ]){
    const data=presetMatch(profile,preset,epoch),g=data.game,p=g.players[0]
    if(legacy){
      delete p.palisades
      delete data.replay.initial.game.players[0].palisades
    }
    const active=profile==='AoC'&&preset===12&&epoch<=6&&!legacy
    assert.equal(p.palisades,profile==='AoC'&&preset===12&&!legacy?1:undefined)
    const town=g.entities.find(e=>e.owner===0&&e.type==='town')
    const barracks=g.entities.find(e=>e.owner===0&&e.type==='barracks')
    assert.equal(palisadesArmor(g,town),0)
    assert.equal(palisadesArmor(g,barracks),0)
    // March an enemy soldier via real orders across the river bridge to the town center.
    const enemy=g.entities.find(e=>e.owner===1&&e.type==='soldier')
    send(data,{type:'move',ids:[enemy.id],x:-7,z:14},1)
    tick(g,220)
    if(active)send(data,protect(town))
    else assert.equal(command(g,0,protect(town)),'invalid')
    assert.equal(palisadesArmor(g,town),active?4:0)
    const before=town.hp
    send(data,{type:'attack',ids:[enemy.id],target:town.id},1)
    tick(g,40)
    const townLoss=before-town.hp
    assert.ok(townLoss>0)
    verify(data)
    // Privacy: opponent never sees private player palisades flag.
    const enemyView=playerView(g,1,updateVision(g)[1])
    assert.equal(enemyView.players[0],null)
    results.push({profile,preset,epoch,legacy,active,townLoss})
  }
  const activeLoss=results.find(r=>r.active).townLoss
  const legacyLoss=results.find(r=>r.legacy).townLoss
  const eeLoss=results.find(r=>r.profile==='EE').townLoss
  const otherLoss=results.find(r=>r.preset===11).townLoss
  const lateLoss=results.find(r=>r.epoch===7).townLoss
  assert.ok(activeLoss<legacyLoss,`active ${activeLoss} should be < legacy ${legacyLoss}`)
  assert.equal(legacyLoss,eeLoss)
  assert.equal(legacyLoss,otherLoss)
  assert.ok(lateLoss>0)
  assert.equal(palisadesPreset('AoC',12),true)
  assert.equal(palisadesPreset('EE',12),false)
})

test('palisades grant exact +4 armor to town and watchtower, exclude barracks, and are bypassed by siege and fire',()=>{
  const palData=presetMatch('AoC',12,4)
  const ctrlData=presetMatch('AoC',11,4)
  for(const data of [palData,ctrlData]){
    send(data,{type:'build',ids:[3,4,5,6],kind:'tower',x:-20.25,z:7.5})
    tick(data.game,260)
  }
  const palTower=palData.game.entities.find(e=>e.owner===0&&e.type==='tower')
  const ctrlTower=ctrlData.game.entities.find(e=>e.owner===0&&e.type==='tower')
  assert.equal(palTower.buildLeft,0)
  const palTown=palData.game.entities.find(e=>e.owner===0&&e.type==='town')
  send(palData,protect(palTown))
  tick(palData.game,100)
  tick(ctrlData.game,100)
  send(palData,protect(palTower))
  assert.equal(palisadesArmor(palData.game,palTower),4)
  assert.equal(palisadesArmor(ctrlData.game,ctrlTower),0)
  verify(palData)

  // Non-siege melee soldier deals exactly 4 less damage per hit to Palisades town and tower.
  const ctrlTown=ctrlData.game.entities.find(e=>e.owner===0&&e.type==='town')
  const palEnemy=palData.game.entities.find(e=>e.owner===1&&e.type==='soldier')
  const ctrlEnemy=ctrlData.game.entities.find(e=>e.owner===1&&e.type==='soldier')
  palEnemy.x=palTown.x+2.4;palEnemy.z=palTown.z
  ctrlEnemy.x=ctrlTown.x+2.4;ctrlEnemy.z=ctrlTown.z
  assert.equal(directHit(ctrlData.game,ctrlEnemy.id,ctrlTown.id,1)-directHit(palData.game,palEnemy.id,palTown.id,1),4)

  palEnemy.x=palTower.x+1.6;palEnemy.z=palTower.z;palEnemy.cooldown=0
  ctrlEnemy.x=ctrlTower.x+1.6;ctrlEnemy.z=ctrlTower.z;ctrlEnemy.cooldown=0
  assert.equal(directHit(ctrlData.game,ctrlEnemy.id,ctrlTower.id,1)-directHit(palData.game,palEnemy.id,palTower.id,1),4)

  // Barracks receives identical damage with or without Palisades.
  const palBar=palData.game.entities.find(e=>e.owner===0&&e.type==='barracks')
  const ctrlBar=ctrlData.game.entities.find(e=>e.owner===0&&e.type==='barracks')
  palEnemy.x=palBar.x+2;palEnemy.z=palBar.z;palEnemy.cooldown=0
  ctrlEnemy.x=ctrlBar.x+2;ctrlEnemy.z=ctrlBar.z;ctrlEnemy.cooldown=0
  assert.equal(directHit(palData.game,palEnemy.id,palBar.id,1),directHit(ctrlData.game,ctrlEnemy.id,ctrlBar.id,1))

  // Siege weapons (ram & catapult) bypass Palisades +4 armor completely.
  for(const [unit,dist,wait] of [['ram',1.6,5],['catapult',6.5,45]]){
    for(const [data,tower] of [[palData,palTower],[ctrlData,ctrlTower]]){
      const g=data.game
      tower.hp=tower.maxHp
      g.entities.push({id:g.nextId++,type:'soldier',unit,owner:1,x:tower.x+dist,z:tower.z,hp:200,maxHp:200})
    }
    const palSiege=palData.game.entities.at(-1),ctrlSiege=ctrlData.game.entities.at(-1)
    const palLoss=directHit(palData.game,palSiege.id,palTower.id,wait)
    const ctrlLoss=directHit(ctrlData.game,ctrlSiege.id,ctrlTower.id,wait)
    assert.ok(palLoss>0)
    assert.equal(palLoss,ctrlLoss,'Siege '+unit+' must bypass Palisades')
    palSiege.hp=0;ctrlSiege.hp=0
    tick(palData.game,1);tick(ctrlData.game,1)
  }

  // Fire ticks bypass Palisades armor on the town center.
  tick(palData.game,100)
  tick(ctrlData.game,100)
  send(palData,protect(palTown))
  const palBefore=palTown.hp,ctrlBefore=ctrlTown.hp
  palTown.burning=20;ctrlTown.burning=20
  tick(palData.game,10);tick(ctrlData.game,10)
  assert.ok(palBefore-palTown.hp>0)
  assert.equal(palBefore-palTown.hp,ctrlBefore-ctrlTown.hp)
})

test('forged or mismatched palisades flags are rejected on save load',()=>{
  const data=presetMatch('AoC',12,4)
  for(const mutate of [
    s=>delete s.game.players[0].palisades,
    s=>{s.game.players[0].palisades=2;s.replay.initial.game.players[0].palisades=2},
    s=>{s.game.players[1].palisades=1;s.replay.initial.game.players[1].palisades=1},
  ]){
    const saved=verify(data)
    mutate(saved)
    assert.throws(()=>checkSave(saved),IncompatibleSave)
  }
  const ee=presetMatch('EE',12,4)
  const savedEe=verify(ee)
  savedEe.game.players[0].palisades=1
  savedEe.replay.initial.game.players[0].palisades=1
  assert.throws(()=>checkSave(savedEe),IncompatibleSave)
})

test('palisades enforce ownership, version, recharge, expiry and recorded activation time',()=>{
  const data=presetMatch('AoC',12,6),g=data.game
  const town=g.entities.find(e=>e.type==='town'&&e.owner===0)
  const order=protect(town)
  assert.equal(command(g,1,order),'ownership')
  assert.equal(command(g,0,{...order,version:2}),'invalid')
  assert.equal(command(g,0,protect(g.entities.find(e=>e.type==='barracks'&&e.owner===0))),'invalid')
  send(data,order)
  tick(g,99)
  assert.equal(command(g,0,order),'invalid')
  tick(g,20)
  assert.equal(palisadesArmor(g,town),4)
  tick(g,1)
  assert.equal(palisadesArmor(g,town),0)
  send(data,order)
  tick(g,1)
  const saved=verify(data)
  saved.game.players[0].palisadeCasts[1].tick++
  assert.throws(()=>checkSave(saved),IncompatibleSave)
})
