import test from 'node:test'
import assert from 'node:assert/strict'
import {gzipSync} from 'node:zlib'
import {receiveStates,stateCodec} from '../web/state-stream.js'

const frame=value=>({data:new Blob([gzipSync(JSON.stringify(value))])})
function stream(){
  const packets=[],codes=[]
  const ws={readyState:1,close(code){codes.push(code);this.readyState=2}}
  return {ws,packets,codes,receive:receiveStates(ws,packet=>packets.push(packet))}
}

test('binary snapshots and text stay ordered with fractional positions and non-ASCII names',async()=>{
  assert.equal(stateCodec(),'gzip-1')
  const {receive,packets,codes}=stream()
  const state={type:'state',tick:70,x:0.0123456789,label:'Küste',vision:'2'.repeat(100000)}
  const chat={type:'chat',text:'Fähre'}
  receive(frame(state))
  receive({data:JSON.stringify(chat)})
  await receive(frame({...state,tick:71}))
  assert.deepEqual(packets,[state,chat,{...state,tick:71}])
  assert.deepEqual(codes,[])
})

test('old connection cannot deliver a pending state after replacement',async()=>{
  const {receive,ws,packets}=stream()
  const reading=receive(frame({type:'state'}))
  await Promise.resolve()
  ws.readyState=3
  await reading
  assert.deepEqual(packets,[])
})

test('reject malformed, non-state binary and excessive backlog before applying later packets',async()=>{
  for(const first of [{data:new Blob(['bad gzip'])},frame({type:'welcome'})]){
    const {receive,packets,codes}=stream()
    receive(first)
    await receive({data:'{"type":"state"}'})
    assert.deepEqual(codes,[4003])
    assert.deepEqual(packets,[])
  }
  const {receive,packets,codes}=stream()
  await Promise.all(Array.from({length:65},()=>receive({data:'{"type":"state"}'})))
  assert.deepEqual(codes,[4003])
  assert.deepEqual(packets,[])
})

test('only applied live snapshots acknowledge the window on their own socket',async()=>{
  const {ws,packets,codes,receive}=stream()
  const sent=[]
  ws.send=raw=>sent.push([JSON.parse(raw),packets.length])
  await receive(frame({type:'state',receipt:1}))
  await receive({data:'{"type":"chat","receipt":2}'})
  await receive({data:'{"type":"state","receipt":2}'})
  await receive(frame({type:'state',receipt:3}))
  await receive(frame({type:'state',receipt:4}))
  assert.deepEqual(sent,[[{type:'applied',receipt:2},3],[{type:'applied',receipt:4},5]])
  await receiveStates(ws,()=>{throw Error('presentation failed')})(frame({type:'state',receipt:6}))
  assert.deepEqual(codes,[4003])
  assert.equal(sent.length,2)
})
