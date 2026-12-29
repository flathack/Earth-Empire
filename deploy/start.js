// Check both artifacts before the prototype opens a room or sends credentials.
try {
  const [{instance},response]=await Promise.all([
    WebAssembly.instantiateStreaming(fetch('/client.wasm')),
    fetch('/health',{cache:'no-store'}),
  ])
  if(!response.ok)throw Error('Game server unavailable')
  const {ok,minClient,maxClient}=await response.json()
  const valid=n=>Number.isSafeInteger(n)&&n>=1&&n<=0xffffffff
  if(!ok||!valid(minClient)||!valid(maxClient)||!instance.exports.compatible(minClient,maxClient))
    throw Error('Incompatible deployment')
} catch(error) {
  document.getElementById('notice').textContent=localStorage.getItem('language')==='en'
    ? 'Could not start the client. Check the server and reload.'
    : 'Clientstart fehlgeschlagen. Server prüfen und Seite neu laden.'
  throw error
}
await import('./main.js')
