import {orderSender} from './orders.js'
import {spawn} from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { WebSocket } from 'ws'
import {saveMatch} from '../../src/saves.js'
import { createMatchServer } from '../../src/server.js'

export const room = 'river'

// Keep the first state even when welcome and state arrive in a single frame
// batch. Waiting for the next broadcast would mask stale reconnect snapshots.
export async function setup(t,initial) {
  const saveDir = await mkdtemp(join(tmpdir(), 'earth-lobby-'))
  let server
  async function stop() {
    if (server) await server.shutdown()
    server = null
  }
  t.after(async () => {
    await stop()
    await rm(saveDir, { recursive:true, force:true })
  })
  async function start() {
    if(process.env.EARTH_TEST_WEB){
      const worker=spawn(process.env.EARTH_TEST_WEB,[],{env:{...process.env,PORT:'0',SAVE_DIR:saveDir},stdio:['ignore','pipe','inherit']})
      const exited=once(worker,'exit')
      const line=await Promise.race([once(worker.stdout,'data').then(([data])=>String(data)),
        exited.then(()=>null)])
      const port=Number(line?.match(/Dawn to Orbit Rust listening on .*:(\d+)/)?.[1])
      if(!port){worker.kill();throw Error('Rust server failed to start')}
      server={address:()=>({port}),shutdown:async()=>{
        worker.kill()
        const [code]=await exited
        if(code!==0)throw Error('Rust server shutdown failed')
      }}
      return
    }
    server = await createMatchServer({ saveDir })
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
  }
  const connect=()=>connectTo(server.address().port)
  if(initial)saveMatch(join(saveDir,room+'.json'),initial)
  await start()
  const origin=()=> 'http://127.0.0.1:'+server.address().port
  return { connect, stop, start, origin, snapshot: () => readFile(join(saveDir, room+'.json'), 'utf8') }
}

export async function connectTo(port,timeout=3500,observe) {
  const ws = new WebSocket('ws://127.0.0.1:' + port + '/ws')
  await once(ws, 'open')
  const messages = []
  const send=orderSender(ws,(message,size,body,binary)=>{
    observe?.(message,size,body,binary)
    messages.push(message)
  })
  async function receive(type, check = () => true) {
    const signal = AbortSignal.timeout(timeout)
    for (;;) {
      // Read each stream in order. Never reuse an earlier roster when a
      // seat changes roles twice, or discard another stream's chat.
      const index = messages.findIndex(msg => msg.type === type)
      if (index >= 0) {
        const [msg] = messages.splice(index, 1)
        if (check(msg)) return msg
        continue
      }
      if (type !== 'error') {
        const error = messages.find(msg => msg.type === 'error')
        if (error) throw Error(error.message)
      }
      await once(ws, 'message', { signal })
    }
  }
  return {
    send,
    async join(options = {}) {
      send({ type:'join', room, ...options })
      return receive('welcome')
    },
    async reject(msg) {
      send(msg)
      await receive('error')
    },
    state: check => receive('state', check),
    chat: () => receive('chat'),
    flare: () => receive('flare'),
    pendingFlares: () => messages.filter(m=>m.type==='flare').length,
    lobbyChat: () => receive('lobby-chat'),
    closed: async () => (await once(ws, 'close', { signal:AbortSignal.timeout(timeout) }))[0],
    close: async () => { ws.close(); await once(ws, 'close') },
  }
}
