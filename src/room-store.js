import {createRequire} from 'node:module'

// The native directory is the only seat -> connection index. JavaScript
// retains the actual stream objects by opaque, process-local connection ID.
export function openDirectory(root){
  if(!process.env.EARTH_STORE)return null
  const {Rooms}=createRequire(import.meta.url)(process.env.EARTH_STORE)
  return new Rooms(root)
}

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
