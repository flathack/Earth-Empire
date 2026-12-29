// Both hosts run the same Rust module. The browser only supplies visible
// obstacles. The authoritative server repeats the check with the full map.
const url=new URL('./earth_sim.wasm',import.meta.url)
async function load(){
  if(url.protocol==='file:'){
    const {readFile}=await import('node:fs/promises')
    return WebAssembly.instantiate(await readFile(url))
  }
  return WebAssembly.instantiateStreaming(fetch(url))
}
export const kernel=(await load()).instance.exports
