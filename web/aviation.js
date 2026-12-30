import {kernel} from './kernel.js'

// A wing owns its WASM state. The module is compiled once and can be shared
// between separate hosts without sharing contacts, stock or orders.
let compiled
export async function createWing(profile,timing,stock){
  if(profile!=='EE'&&profile!=='AoC')throw RangeError('profile')
  const url=new URL('./earth_sim.wasm',import.meta.url)
  compiled??=url.protocol==='file:'?
    import('node:fs/promises').then(fs=>fs.readFile(url)).then(bytes=>WebAssembly.compile(bytes)):
    WebAssembly.compileStreaming(fetch(url))
  const api=new WebAssembly.Instance(await compiled).exports
  const encode=new TextEncoder(),decode=new TextDecoder()
  function apply(command){
    const data=encode.encode(JSON.stringify(command))
    const ptr=api.aviation_input(data.length)
    if(!ptr)throw RangeError('aviation input')
    new Uint8Array(api.memory.buffer,ptr,data.length).set(data)
    const len=api.aviation_apply()
    if(!len)return null
    const [wing,resources,shots]=JSON.parse(decode.decode(new Uint8Array(api.memory.buffer,api.aviation_result(),len)))
    return {wing,stock:resources,shots}
  }
  if(!apply({Start:[profile==='AoC',timing,stock]}))throw RangeError('wing')
  return command=>command?.Start===undefined?apply(command):null
}

export function fighter(level){
  if(!Number.isInteger(level)||level<0||level>=6)return null
  const keys=['object','epoch','hp','attack','range','sight','reload','speed100','armor','cost','ticks','upgrade','upgradeTicks']
  return Object.fromEntries(keys.map((name,i)=>[name,kernel.fighter_stat(level,i)]))
}
