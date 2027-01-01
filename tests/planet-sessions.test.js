import test from 'node:test'
import assert from 'node:assert/strict'
import {availableMatches,clearSession,readSession,writeSession} from '../web/planet-sessions.js'

test('the menu exposes only display metadata and skips damaged entries independently',t=>{
  const items=new Map()
  const original=Object.getOwnPropertyDescriptor(globalThis,'sessionStorage')
  t.after(()=>{
    if(original)Object.defineProperty(globalThis,'sessionStorage',original)
    else delete globalThis.sessionStorage
  })
  Object.defineProperty(globalThis,'sessionStorage',{configurable:true,value:{
    get length(){return items.size},
    key:i=>[...items.keys()][i],
    setItem:(key,value)=>items.set(key,value),
    getItem:key=>items.get(key),
    removeItem:key=>items.delete(key)
  }})
  writeSession('first','one',1,0)
  items.set('earth-planet-match:broken','{')
  items.set('unrelated','{}')
  writeSession('bad/room','two',0,1)
  writeSession('other','three',8,20)
  writeSession('badseed','four',0,-1)
  writeSession('last','five',0,4294967295,12000,'EE')
  assert.deepEqual(availableMatches(),[
    {room:'first',seat:1,seed:0,radius:2048,profile:'AoC'},
    {room:'last',seat:0,seed:4294967295,radius:12000,profile:'EE'}
  ])
  clearSession('first')
  assert.equal(readSession('first'),null)
  assert.equal(readSession('last').token,'five')
  assert.equal(availableMatches().length,1)
  Object.defineProperty(globalThis,'sessionStorage',{configurable:true,get(){throw Error('disabled')}})
  assert.deepEqual(availableMatches(),[])
  assert.equal(readSession('last'),null)
})
