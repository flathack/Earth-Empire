import {kernel} from '../web/kernel.js'

const encoder=new TextEncoder(),decoder=new TextDecoder()

export function decide(plan,input){
  const bytes=encoder.encode(JSON.stringify(input))
  const ptr=kernel.purchase_buffer(bytes.length)
  new Uint8Array(kernel.memory.buffer,ptr,bytes.length).set(bytes)
  const size=plan()
  if(!size)throw new Error('Invalid AI planning input')
  const result=kernel.purchase_buffer(0)
  return JSON.parse(decoder.decode(new Uint8Array(kernel.memory.buffer,result,size)))
}
