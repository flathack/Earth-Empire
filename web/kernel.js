// Both hosts run the same Rust module. The browser only supplies visible
// obstacles. The authoritative server repeats the check with the full map.
const url=new URL('./earth_sim.wasm',import.meta.url)
export let kernelIntegrity
async function load(){
  if(url.protocol==='file:'){
    const {readFile}=await import('node:fs/promises')
    const {createHash}=await import('node:crypto')
    const bytes=await readFile(url)
    kernelIntegrity='sha256-'+createHash('sha256').update(bytes).digest('base64')
    return WebAssembly.instantiate(bytes)
  }
  // Only the independently deployed bundle needs a version handshake.
  const integrity=globalThis.document?.querySelector('meta[name="earth-kernel"]')?.content
  if(!integrity)return WebAssembly.instantiateStreaming(fetch(url))
  try{
    const health=await fetch('/health',{cache:'no-store'})
    if(!health.ok||health.headers.get('X-Kernel-Integrity')!==integrity)
      throw Error('Incompatible game kernel')
    return await WebAssembly.instantiateStreaming(fetch(url,{integrity}))
  }catch(error){
    const failure=new Error('Could not load the game kernel',{cause:error})
    failure.name='KernelLoadError'
    throw failure
  }
}
export const kernel=(await load()).instance.exports

// A Rust allocation can grow WebAssembly.Memory and detach the previous
// ArrayBuffer. Resolve the pointer before reading the current buffer.
export function floatView(ptr,length){
  return new Float64Array(kernel.memory.buffer,ptr,length)
}
