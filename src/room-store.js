import {readSync,writeSync} from 'node:fs'

// The Rust parent owns the directory. Only one request can be pending on
// these inherited pipes. Never resume after a truncated or malformed reply.
function readExactly(n){
  const bytes=Buffer.allocUnsafe(n)
  for(let offset=0;offset<n;){
    const count=readSync(0,bytes,offset,n-offset,null)
    if(!count)throw Error('Storage channel closed')
    offset+=count
  }
  return bytes
}
function callHost(op,...args){
  // A commit has a short JSON header followed by exactly N raw bytes.
  // Never escape or re-serialize the multi-megabyte save as a JSON string.
  const body=op==='commit'?args[1]:null
  if(body)args[1]=body.length
  const header=Buffer.from(JSON.stringify({[op]:args})+'\n')
  let reply
  try{
    for(const bytes of body?[header,body]:[header]){
      for(let offset=0;offset<bytes.length;){
        const count=writeSync(1,bytes,offset,bytes.length-offset)
        if(!count)throw Error('Storage channel closed')
        offset+=count
      }
    }
    reply=JSON.parse(readExactly(readExactly(4).readUInt32BE()).toString('utf8'))
  }catch{
    console.error('Lost Rust room channel')
    process.exit(1)
  }
  if(reply.error)throw Error(reply.error)
  return reply.value
}
export function openDirectory(){
  return Object.fromEntries(['read','register','commit','remove','authenticate','bind','disconnect','bindings','team']
    .map(op=>[op,(...args)=>callHost(op,...args)]))
}

// The native directory is the only seat -> connection index. JavaScript
// retains the actual stream objects by opaque, process-local connection ID.

export class Connections{
  #streams=new Map()
  constructor(directory,name){
    this.directory=directory
    this.name=name
  }
  get size(){return this.#streams.size}
  *entries(){
    const pairs=this.directory.bindings(this.name)
    for(let i=0;i<pairs.length;i+=2)yield [pairs[i],pairs[i+1]]
  }
  *[Symbol.iterator](){
    for(const [seat,id] of this.entries())yield [seat,this.#streams.get(id)]
  }
  *keys(){for(const [seat] of this.entries())yield seat}
  *values(){for(const [,socket] of this)yield socket}
  get(seat){
    for(const [index,id] of this.entries())if(index===seat)return this.#streams.get(id)
  }
  bind(seat,key,socket){
    const previous=this.get(seat)
    const id=this.directory.bind(this.name,seat,key)
    if(previous)this.#streams.delete(previous.connectionId)
    socket.connectionId=id
    this.#streams.set(id,socket)
    return previous
  }
  delete(seat){
    const id=this.get(seat)?.connectionId
    if(id!==undefined&&this.directory.disconnect(this.name,seat,id))this.#streams.delete(id)
  }
}
