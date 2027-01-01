import test from 'node:test'
import assert from 'node:assert/strict'
import {flightButtons,flightPanel} from '../web/flight-hud.js'

function setup(lang,free=2){
  const flight={level:0,jobs:[],endurance:300,planes:[]}
  const panel=flightPanel({aviation:3,flight},{id:1,type:'airfield'})
  panel.planes.push({id:0,hp:panel.model.hp,fuel:300,phase:'Hangar'})
  const buttons={}
  const action=kind=>buttons[kind]={dataset:{},firstElementChild:{dataset:{}}}
  const names={gold:'Gold',iron:lang==='de'?'Eisen':'Iron'}
  const update=flightButtons(panel,lang,names,action,()=>{},()=>{},free)
  const player={epoch:15,gold:500,iron:500}
  return {panel,player,buttons,refresh:()=>update(panel,player)}
}

for(const lang of ['de','en']){
  test(lang+' airfield shortages track whole resources, epoch and busy state without replacing buttons',()=>{
    const {panel,player,buttons,refresh}=setup(lang)
    const train=buttons.fighter,upgrade=buttons.fighterUpgrade
    player.gold=panel.model.cost-.01
    player.iron=panel.model.cost-20
    player.epoch=panel.model.epoch
    refresh()
    assert.equal(train.dataset.blocked,'resources')
    assert.equal(train.firstElementChild.dataset.reason,lang==='de'?'Es fehlen 1 Gold + 20 Eisen':'Missing 1 Gold + 20 Iron')
    assert.equal(upgrade.dataset.blocked,'epoch')
    player.gold=panel.model.cost
    refresh()
    assert.equal(train.firstElementChild.dataset.reason,lang==='de'?'Es fehlen 20 Eisen':'Missing 20 Iron')
    panel.job={upgrade:false}
    refresh()
    assert.equal(train.dataset.blocked,'busy')
    assert.equal(upgrade.dataset.blocked,'busy')
    panel.job=null
    player.epoch=panel.next.epoch
    player.iron=player.gold=500
    refresh()
    for(const button of [train,upgrade]){
      assert.equal(button.disabled,false)
      assert.ok(!('blocked' in button.dataset))
      assert.ok(!('reason' in button.firstElementChild.dataset))
    }
    assert.equal(train,buttons.fighter)
  })
  test(lang+' hangar maintenance and fuel, flight status and population limits',()=>{
    const {panel,buttons,refresh}=setup(lang,0)
    const plane=panel.planes[0],launch=buttons.dispatch
    plane.hp--
    refresh()
    assert.equal(buttons.fighter.dataset.blocked,'population')
    assert.equal(launch.dataset.blocked,'service')
    assert.equal(launch.firstElementChild.dataset.reason,lang==='de'?'Wartung und Betankung':'Repairing and refuelling')
    plane.hp++
    plane.fuel--
    refresh()
    assert.ok(launch.disabled)
    plane.fuel++
    refresh()
    assert.ok(!launch.disabled)
    assert.equal(launch.firstElementChild.dataset.reason,undefined)
    plane.phase='Patrol'
    plane.fuel--
    refresh()
    assert.ok(!launch.disabled&&!buttons.recall.hidden)
    plane.phase='Return'
    refresh()
    assert.ok(launch.disabled&&buttons.recall.hidden)
    assert.equal(launch.firstElementChild.dataset.reason,undefined)
    assert.match(launch.firstElementChild.textContent,/Rückflug|Returning/)
  })
}
