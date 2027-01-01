import test from 'node:test'
import assert from 'node:assert/strict'
import {groupSlots} from '../web/planet-groups.js'
import {clearSession} from '../web/planet-sessions.js'

test('group slots filter casualties, invalid ids and duplicates, preserving other bodies across reload',t=>{
  const data=new Map()
  globalThis.sessionStorage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)}
  t.after(()=>delete globalThis.sessionStorage)
  const bank=groupSlots('abc',0)
  bank.visit(0,[3,4,5],3)[0]={ids:[3,4,4,5,6],formation:'Box'}
  bank.visit(1,[7],3)[1]={ids:[7],formation:'bad'}
  bank.persist()
  const reload=groupSlots('abc',0)
  assert.deepEqual(reload.visit(0,[4,5],3)[0],{ids:[4,5],formation:'Box'})
  reload.persist()
  assert.deepEqual(groupSlots('abc',0).visit(1,[7],3)[1],{ids:[7],formation:'Line'})
  assert.equal(groupSlots('abc',1).visit(0,[4,5],3)[0],null)
  assert.equal(groupSlots('abc',0).visit(0,[4,5],0)[0],null)
  assert.equal(reload.visit(0,[],3)[0],null)
  clearSession('abc')
  assert.equal(data.size,0)
})

test('five-slot sessions keep their key assignments when expanded',t=>{
  const fifth={ids:[7],formation:'Wedge'}
  const saved={seat:0,bodies:{0:[null,null,null,null,fifth]}}
  globalThis.sessionStorage={getItem:()=>JSON.stringify(saved)}
  t.after(()=>delete globalThis.sessionStorage)
  const slots=groupSlots('legacy',0).visit(0,[7],12)
  assert.deepEqual(slots,[...saved.bodies[0],null,null,null,null,null])
})
