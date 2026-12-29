// One private, ordered stream per Rust session. No listening TCP port in
// the game worker. Keep the existing connection identity and save lifecycle.
import {createServer} from 'node:net'
import {EventEmitter,once} from 'node:events'
import {spawn} from 'node:child_process'
import {mkdtemp,readFile,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {createInterface} from 'node:readline'

export function workerServer(hub){
  return createServer(stream=>{
    const peer=new EventEmitter()
    peer.readyState=1
    Object.defineProperty(peer,'bufferedAmount',{get:()=>stream.writableLength})
    peer.send=text=>{if(peer.readyState===1)stream.write(text+'\n')}
    peer.ping=()=>peer.send('!ping')
    peer.close=code=>{
      if(peer.readyState!==1)return
      peer.readyState=2
      stream.end('!close '+code+'\n')
    }
    peer.terminate=()=>stream.destroy()
    stream.on('error',()=>stream.destroy())
    stream.on('close',()=>{
      peer.readyState=3
      hub.clients.delete(peer)
      peer.emit('close')
    })
    hub.clients.add(peer)
    hub.emit('connection',peer)
    const input=createInterface({input:stream,crlfDelay:Infinity})
    input.on('error',()=>stream.destroy())
    input.on('line',line=>{
      if(peer.readyState!==1)return
      if(line==='!pong')return peer.emit('pong')
      let raw
      try{raw=JSON.parse(line)}catch{return stream.destroy()}
      peer.emit('message',raw,false)
    })
  })
}

export async function serveNative(server,binary){
  const dir=await mkdtemp(join(tmpdir(),'earth-'))
  const path=join(dir,'worker.sock')
  let stopping=false
  try{
    server.listen(path)
    await once(server,'listening')
    const bytes=await readFile(new URL('../web/earth_sim.wasm',import.meta.url))
    const child=spawn(binary,[],{stdio:'inherit',env:{...process.env,EARTH_WORKER:path,
      EARTH_KERNEL:'sha256-'+createHash('sha256').update(bytes).digest('base64')}})
    const stop=()=>{stopping=true;child.kill('SIGTERM')}
    for(const signal of ['SIGINT','SIGTERM'])process.once(signal,stop)
    const [code]=await once(child,'exit')
    if(!stopping)process.exitCode=code||1
  }finally{
    await server.shutdown()
    await rm(dir,{recursive:true,force:true})
  }
}
