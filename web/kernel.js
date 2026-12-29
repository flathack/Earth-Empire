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
  const integrity=document.querySelector('meta[name="earth-kernel"]')?.content
  if(!integrity)return WebAssembly.instantiateStreaming(fetch(url))
  try{
    const health=await fetch('/health',{cache:'no-store'})
    if(!health.ok||health.headers.get('X-Kernel-Integrity')!==integrity)
      throw Error('Incompatible game kernel')
    return await WebAssembly.instantiateStreaming(fetch(url,{integrity}))
  }catch(error){
    document.getElementById('notice').textContent=localStorage.getItem('language')==='en'
      ? 'Could not load the game kernel. Check the server and reload.'
      : 'Spielkern konnte nicht geladen werden. Server prüfen und Seite neu laden.'
    throw error
  }
}
export const kernel=(await load()).instance.exports
