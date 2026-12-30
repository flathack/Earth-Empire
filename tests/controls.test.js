import assert from 'node:assert/strict'
import test from 'node:test'
import {gameKey,preferences,rebind,minimapPoint} from '../web/controls.js'

test('binding swaps preserve one distinct shortcut per action and persist independently of scale',()=>{
  const draft=preferences()
  rebind(draft.bindings,'stop','KeyW')
  assert.equal(draft.bindings.up,'KeyP')
  assert.equal(draft.bindings.stop,'KeyW')
  draft.scale=125
  const loaded=preferences(JSON.parse(JSON.stringify(draft)))
  assert.deepEqual(loaded,draft)
  rebind(loaded.bindings,'town','ArrowUp')
  assert.equal(loaded.bindings.town,'ArrowUp')
  assert.equal(draft.bindings.town,'Space')
  rebind(loaded.bindings,'guard','Ctrl+KeyR')
  assert.equal(loaded.bindings.guard,'Alt+KeyG')
  loaded.bindings.down='KeyP'
  assert.deepEqual(preferences(loaded),{...preferences(),scale:125})
  assert.deepEqual(preferences({scale:-5,bindings:{left:'KeyZ'}}),preferences())
})
test('browser modifiers, repeat, text and composition never trigger an action',()=>{
  for(const flag of ['ctrlKey','metaKey','altKey','repeat','isComposing','defaultPrevented']){
    for(const code of ['KeyW','KeyP','Digit1','Delete','Space'])assert.equal(gameKey({code,[flag]:true}),undefined)
  }
  assert.equal(gameKey({code:'KeyY',key:'z'}),'KeyZ')
  assert.equal(gameKey({code:'KeyW',target:{closest:()=>true}}),undefined)
  assert.equal(gameKey({code:'KeyG',altKey:true}),'Alt+KeyG')
  assert.equal(gameKey({code:'Digit0',shiftKey:true}),'Digit0')
  assert.equal(gameKey({code:'KeyM',shiftKey:true}),undefined)
})
test('scaled minimap projects a free target independent of zoom, map size and border',()=>{
  for(const zoom of [.85,1,1.15,1.25])for(const width of [100,208,448,768,1024]){
    const currentTarget={clientWidth:172,clientHeight:172,clientLeft:1,clientTop:1,offsetWidth:174,offsetHeight:174,
      getBoundingClientRect:()=>({left:211,top:370,width:174*zoom,height:174*zoom})}
    const event={currentTarget,clientX:211+(1+172*.6742)*zoom,clientY:370+(1+172*.3718)*zoom}
    const {x,z}=minimapPoint(event,width)
    assert.ok(Math.abs(x-.1742*width)<1e-10&&Math.abs(z+.1282*width)<1e-10)
  }
})

test('existing layouts with a custom B shortcut survive the addition of behaviour',()=>{
  const old=preferences()
  delete old.bindings.behaviour
  old.bindings.patrol='KeyB'
  const {bindings}=preferences(old)
  assert.equal(bindings.patrol,'KeyB')
  assert.notEqual(bindings.behaviour,'KeyB')
  assert.equal(new Set(Object.values(bindings)).size,Object.keys(preferences().bindings).length)
  assert.equal(preferences().bindings.behaviour,'KeyB')
})

test('older bindings keep custom C when the battle cry is added',()=>{
  const old=preferences()
  delete old.bindings.cry
  old.bindings.guard='KeyC'
  const {bindings}=preferences(old)
  assert.equal(bindings.guard,'KeyC')
  assert.notEqual(bindings.cry,'KeyC')
  assert.equal(new Set(Object.values(bindings)).size,Object.keys(preferences().bindings).length)
  assert.equal(preferences().bindings.cry,'KeyC')
})

test('citizen training defaults to V without overwriting existing custom layouts',()=>{
  const old=preferences()
  assert.equal(old.bindings.trainVillager,'KeyV')
  delete old.bindings.trainVillager
  old.bindings.stop='KeyV'
  const {bindings}=preferences(old)
  assert.equal(bindings.stop,'KeyV')
  assert.notEqual(bindings.trainVillager,'KeyV')
  assert.equal(new Set(Object.values(bindings)).size,Object.keys(preferences().bindings).length)
})

test('age and cancellation shortcuts migrate without stealing N or K',()=>{
  const old=preferences()
  assert.equal(old.bindings.advanceAge,'KeyN')
  assert.equal(old.bindings.cancelJob,'KeyK')
  delete old.bindings.advanceAge
  delete old.bindings.cancelJob
  old.bindings.up='KeyN'
  old.bindings.down='KeyK'
  const {bindings}=preferences(old)
  for(const [action,key] of Object.entries(old.bindings))assert.equal(bindings[action],key)
  assert.equal(new Set(Object.values(bindings)).size,Object.keys(preferences().bindings).length)
})

test('all six prophet shortcuts migrate without taking over existing custom keys',()=>{
  const old=preferences()
  const powers=['storm','quake','hurricane','volcano','malaria','plague']
  const actions=['stop','town','patrol','cry','trainVillager','cancelJob']
  for(const [index,power] of powers.entries()){
    old.bindings[actions[index]]=old.bindings[power]
    delete old.bindings[power]
  }
  const {bindings}=preferences(old)
  for(const [action,key] of Object.entries(old.bindings))assert.equal(bindings[action],key)
  assert.equal(new Set(Object.values(bindings)).size,23)
  assert.deepEqual(preferences({bindings}).bindings,bindings)
})
