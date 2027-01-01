import test from 'node:test'
import assert from 'node:assert/strict'
import {paintFog,side} from '../web/round-fog.js'

test('radial fog is symmetric and leaves no square corners or stale pixels',()=>{
  const data=new Uint8Array(side*side)
  const cell=5050,mask='0'.repeat(cell)+'2'+'0'.repeat(9999-cell)
  paintFog(data,mask,[],2048)
  const at=(x,z)=>data[(404+z)*side+404+x]
  assert.equal(at(0,0),255)
  assert.equal(at(6,6),0)
  assert.ok(at(5,0)>0&&at(5,0)<255)
  assert.equal(at(5,0),at(0,-6))
  paintFog(data,mask.replace('2','1'),[],2048)
  assert.equal(at(0,0),105)
  paintFog(data,'0'.repeat(10000),[10,10,12],2048)
  assert.ok(data.every(value=>value===0))
  paintFog(data,'2'.repeat(10000),[],2048)
  assert.ok(data.every(value=>value===255))
})

test('own scout uses its position while distant shared sight stays illuminated',()=>{
  const data=new Uint8Array(side*side)
  const mask=Array(10000).fill('1')
  mask[5050]=mask[6060]='2'
  paintFog(data,mask.join(''),[1,1,12],2048)
  assert.equal(data[400*side+400],255)
  assert.equal(data[407*side+407],105)
  assert.equal(data[484*side+484],255)
})
