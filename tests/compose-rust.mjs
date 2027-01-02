// Own the test project and its volumes. Never restart a developer's stack.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createHash,randomUUID} from 'node:crypto'
import {once,on} from 'node:events'
import {appendFile,cp,mkdir,mkdtemp,rm,writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {WebSocket} from 'ws'
import {chromium} from 'playwright'

const cwd=await mkdtemp(join(tmpdir(),'earth-stack-'))
const project='earth-test-'+randomUUID()
const env={...process.env,EARTH_PORT:'0',EARTH_TLS_PORT:'0'}
const docker=(...args)=>execFileSync('docker',args,{cwd,env,encoding:'utf8',timeout:600000,maxBuffer:40*1024*1024})
// A machine with many projects may have no address pool left for one more.
const subnet=process.env.EARTH_TEST_SUBNET
const extra=subnet?['-f','subnet.yaml']:[]
const compose=(...args)=>docker('compose','-f','compose.rust.yaml',...extra,'--project-name',project,...args)
const legacy=(...args)=>docker('compose','-f','compose.yaml',...extra,'--project-name',project,...args)
const start=()=>compose('up','--build','--wait','--wait-timeout','90','-d')
const endpoint=port=>{
  const address=compose('port','proxy',String(port)).trim()
  assert.match(address,/^127\.0\.0\.1:\d+$/)
  return address
}
const clients=[]
async function checkClient(base){
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-gpu-compositing']})
  try{
    const page=await browser.newPage({viewport:{width:800,height:600}})
    const requests=[]
    page.on('request',req=>requests.push(new URL(req.url()).pathname))
    const sockets=[]
    page.on('websocket',ws=>sockets.push(ws.url()))
    const url=base+'/?room=compatibility&lite'
    await page.route('**/health',route=>route.fulfill({headers:{'X-Kernel-Integrity':'outdated'},json:{ok:true}}))
    await page.goto(url)
    await page.getByText(/Spielkern konnte nicht geladen werden/).waitFor()
    assert.ok(!requests.includes('/earth_sim.wasm'))
    assert.deepEqual(sockets,[])
    await page.unroute('**/health')
    // A valid but different WASM module must fail the browser integrity check.
    await page.route('**/earth_sim.wasm',route=>route.fulfill({
      contentType:'application/wasm',body:Buffer.from('0061736d01000000','hex')}))
    await page.reload()
    await page.getByText(/Spielkern konnte nicht geladen werden/).waitFor()
    assert.ok(requests.includes('/earth_sim.wasm'))
    assert.deepEqual(sockets,[])
    await page.unroute('**/earth_sim.wasm')
    await page.setViewportSize({width:1152,height:720})
    await page.reload()
    await page.locator('#status').getByText(/online/).waitFor()
    // The figure worker imports the shared kernel without a DOM.
    await page.evaluate(async()=>{
      const bundle=new URL('/near-worker.bundle.js',location.href)
      const source=`import "${bundle}"; postMessage("ready")`
      const url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}))
      const worker=new Worker(url,{type:'module'})
      try{
        await new Promise((resolve,reject)=>{
          worker.onmessage=resolve
          worker.onerror=event=>reject(Error(event.message))
        })
      }finally{
        worker.terminate()
        URL.revokeObjectURL(url)
      }
    })
    assert.ok(sockets.includes(base.replace('http:','ws:')+'/ws'))
  }finally{await browser.close()}
}
async function joinRoom(protocol,address,ca,token){
  const origin=(protocol==='wss'?'https':'http')+'://'+address
  const ws=new WebSocket(protocol+'://'+address+'/ws',{ca,origin,handshakeTimeout:5000})
  clients.push(ws)
  await once(ws,'open')
  const packets=on(ws,'message',{close:['close'],signal:AbortSignal.timeout(10000)})
  async function read(type,check=()=>true){
    for(;;){
      const {done,value}=await packets.next()
      assert.ok(!done)
      const msg=JSON.parse(value[0])
      assert.notEqual(msg.type,'error',msg.message)
      if(msg.type===type&&check(msg))return msg
    }
  }
  ws.send(JSON.stringify({type:'join',room:'restart',token}))
  const welcome=await read('welcome')
  const {game}=await read('state')
  return {ws,read,welcome,game}
}
// Globe matches use their own endpoint. The proxy has to pass it on as well.
async function globe(protocol,address,ca,message){
  const origin=(protocol==='wss'?'https':'http')+'://'+address
  const ws=new WebSocket(protocol+'://'+address+'/planet-match',{ca,origin,handshakeTimeout:5000})
  clients.push(ws)
  await once(ws,'open')
  const packets=on(ws,'message',{close:['close'],signal:AbortSignal.timeout(20000)})
  async function read(check){
    for(;;){
      const {done,value}=await packets.next()
      assert.ok(!done)
      const msg=JSON.parse(value[0])
      assert.equal(msg.rejected,undefined)
      if(check(msg))return msg
    }
  }
  ws.send(JSON.stringify({v:1,...message}))
  const setup=await read(msg=>msg.room)
  const frame=await read(msg=>msg.entities?.length)
  return {ws,setup,frame}
}
try{
  await mkdir(join(cwd,'deploy'))
  if(subnet)await writeFile(join(cwd,'subnet.yaml'),JSON.stringify({networks:{default:{ipam:{config:[{subnet}]}}}}))
  for(const name of ['compose.yaml','Dockerfile','.dockerignore','compose.rust.yaml','deploy/Dockerfile','deploy/Dockerfile.dockerignore',
    'deploy/Caddyfile',
    'web','src','package.json','package-lock.json','crates','Cargo.toml','Cargo.lock','rust-toolchain.toml'])
    await cp(name,join(cwd,name),{recursive:true})
  start()
  const address=endpoint(8080)
  const base='http://'+address
  for(const name of ['earth','proxy']){
    const id=compose('ps','-q',name).trim()
    const [container]=JSON.parse(docker('inspect',id))
    assert.equal(container.State.Health.Status,'healthy')
    assert.deepEqual(container.HostConfig.LogConfig,{Type:'json-file',Config:{'max-size':'10m','max-file':'3'}})
    if(name!=='proxy')assert.deepEqual(container.HostConfig.PortBindings??{},{})
  }
  // Exercise the configured 3 x 10 MiB retention in an isolated container.
  // Read only the first and last marker from the resulting log content.
  const earth=compose('ps','-q','earth').trim()
  compose('exec','-T','earth','node','-e',`
    const fs=require('node:fs')
    const fd=fs.openSync('/proc/1/fd/1','w')
    fs.writeSync(fd,'roll-start\\n')
    const line='x'.repeat(8191)+'\\n'
    for(let i=0;i<4352;i++)fs.writeSync(fd,line)
    fs.writeSync(fd,'roll-end\\n')
  `)
  const log=docker('logs',earth)
  assert.ok(log.includes('roll-end')&&!log.includes('roll-start'),'old logs must rotate')
  const health=await fetch(base+'/health')
  assert.equal(health.headers.get('x-earth-transport'),'rust-1')
  assert.equal(health.headers.get('x-earth-store'),'rust-1')
  assert.deepEqual(await health.json(),{ok:true})
  for(const path of ['/data/restart.json','/src/server.js','/etc/caddy/client-version'])
    assert.equal((await fetch(base+path)).status,404)
  const page=await fetch(base)
  assert.ok((await page.text()).includes('id="world"'))
  const version=page.headers.get('x-client-version')
  assert.match(version,/^[a-f0-9]{64}$/)
  const kernel=await fetch(base+'/earth_sim.wasm')
  assert.equal(kernel.headers.get('content-type'),'application/wasm')
  assert.equal(kernel.headers.get('x-client-version'),version)
  const bytes=await kernel.clone().arrayBuffer()
  const integrity='sha256-'+createHash('sha256').update(new Uint8Array(bytes)).digest('base64')
  assert.equal(health.headers.get('x-kernel-integrity'),integrity)
  const {instance:sim}=await WebAssembly.instantiateStreaming(kernel)
  assert.ok(sim.exports.generate(2,1,42)>0)
  assert.equal(sim.exports.site_allowed(47.99991,6.00001,1),1)
  assert.equal(sim.exports.site_allowed(48.00001,6.00001,1),0)
  const script=await fetch(base+'/main.js')
  assert.equal(script.headers.get('cache-control'),'no-cache')
  const etag=script.headers.get('etag')
  assert.ok(etag)
  const cached={headers:{'If-None-Match':etag}}
  assert.equal((await fetch(base+'/main.js',cached)).status,304)
  await checkClient(base)

  // Trust only this test stack's local CA. Normal hostname verification stays on.
  const ca=compose('exec','-T','proxy','cat','/data/caddy/pki/authorities/local/root.crt')
  const {ws,welcome,game,read}=await joinRoom('wss',endpoint(8443),ca)
  const town=game.entities.find(e=>e.type==='town'&&e.owner===welcome.player)
  ws.send(JSON.stringify({type:'command',player:welcome.player,rules:welcome.rules,tick:game.tick,
    seq:1,cmd:{type:'train',kind:'villager',ids:[town.id]}}))
  const paid=await read('state',s=>s.game.players[0].food===game.players[0].food-50)
  const planet=await globe('wss',endpoint(8443),ca,{seed:42,profile:'AoC',epoch:3,solo:true})
  assert.equal(planet.setup.seed,42)
  planet.ws.close()
  await once(planet.ws,'close')
  compose('restart','earth')
  compose('up','--wait','--wait-timeout','60','-d')
  const back=await joinRoom('ws',address,undefined,welcome.token)
  assert.equal(back.welcome.player,welcome.player)
  assert.equal(back.game.players[0].food,paid.game.players[0].food)
  assert.ok(back.game.tick>=paid.game.tick)
  back.ws.close()
  await once(back.ws,'close')

  // Only modify the disposable source copy. Both the changed entity and the
  // client bundle must invalidate their previous cache identifiers.
  await appendFile(join(cwd,'web/main.js'),'\n// compose upgrade test\n')
  start()
  const updated=await fetch('http://'+endpoint(8080)+'/main.js',cached)
  assert.equal(updated.status,200)
  assert.notEqual(updated.headers.get('etag'),etag)
  assert.match(updated.headers.get('x-client-version'),/^[a-f0-9]{64}$/)
  assert.notEqual(updated.headers.get('x-client-version'),version)
  assert.ok((await updated.text()).endsWith('// compose upgrade test\n'))
  const upgraded=await joinRoom('wss',endpoint(8443),ca,welcome.token)
  assert.equal(upgraded.game.players[0].food,paid.game.players[0].food)
  upgraded.ws.close()
  await once(upgraded.ws,'close')
  compose('down')
  // Rebuild the original stack with the same project and volume. Never let
  // both versions write to a room at the same time.
  await cp('web/main.js',join(cwd,'web/main.js'))
  legacy('up','--build','--wait','--wait-timeout','90','-d')
  const original=await joinRoom('ws',legacy('port','earth','8080').trim(),undefined,welcome.token)
  assert.equal(original.welcome.player,welcome.player)
  assert.equal(original.game.players[0].food,paid.game.players[0].food)
  assert.ok(original.game.tick>=upgraded.game.tick)
  console.log('Compose OK: health, rotation, WASM, cache, WS/WSS, globe match, restart, upgrade and rollback')
}finally{
  for(const ws of clients)ws.terminate()
  try{compose('down','--volumes','--rmi','local')}finally{await rm(cwd,{recursive:true,force:true})}
}
