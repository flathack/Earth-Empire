// Own the test project and its volumes. Never restart a developer's stack.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {randomUUID} from 'node:crypto'
import {once,on} from 'node:events'
import {appendFile,cp,mkdir,mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {WebSocket} from 'ws'
import {chromium} from 'playwright'

const cwd=await mkdtemp(join(tmpdir(),'earth-stack-'))
const project='earth-test-'+randomUUID()
const env={...process.env,EARTH_PORT:'0',EARTH_TLS_PORT:'0'}
const docker=(...args)=>execFileSync('docker',args,{cwd,env,encoding:'utf8',timeout:600000,maxBuffer:40*1024*1024})
const compose=(...args)=>docker('compose','-f','compose.rust.yaml','--project-name',project,...args)
const legacy=(...args)=>docker('compose','-f','compose.yaml','--project-name',project,...args)
const start=()=>compose('up','--build','--wait','--wait-timeout','90','-d')
const endpoint=port=>{
  const address=compose('port','proxy',String(port)).trim()
  assert.match(address,/^127\.0\.0\.1:\d+$/)
  return address
}
const clients=[]
async function checkClient(base){
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
    args:['--enable-unsafe-swiftshader','--disable-gpu-compositing']})
  try{
    const page=await browser.newPage({viewport:{width:800,height:600}})
    const requests=[]
    page.on('request',req=>requests.push(new URL(req.url()).pathname))
    const sockets=[]
    page.on('websocket',ws=>sockets.push(ws.url()))
    const url=base+'/?room=compatibility&lite'
    await page.route('**/health',route=>route.fulfill({json:{ok:true,minClient:2,maxClient:2}}))
    await page.goto(url)
    await page.getByText(/Clientstart fehlgeschlagen/).waitFor()
    assert.ok(requests.includes('/client.wasm'))
    assert.ok(!requests.includes('/main.js'))
    assert.deepEqual(sockets,[])
    await page.unroute('**/health')
    await page.setViewportSize({width:1152,height:720})
    await page.reload()
    await page.locator('#status').getByText(/online/).waitFor()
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
try{
  await mkdir(join(cwd,'deploy'))
  for(const name of ['compose.yaml','Dockerfile','.dockerignore','compose.rust.yaml','deploy/Dockerfile','deploy/Dockerfile.dockerignore',
    'deploy/Cargo.lock','deploy/Cargo.toml','deploy/src','deploy/Caddyfile','deploy/start.js',
    'web','src','package.json','package-lock.json'])
    await cp(name,join(cwd,name),{recursive:true})
  start()
  const address=endpoint(8080)
  const base='http://'+address
  for(const name of ['earth','server','proxy']){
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
  const health=await (await fetch(base+'/health')).json()
  assert.deepEqual(health,{ok:true,minClient:1,maxClient:1})
  for(const path of ['/data/restart.json','/src/server.js','/etc/caddy/client-version'])
    assert.equal((await fetch(base+path)).status,404)
  const page=await fetch(base)
  assert.ok((await page.text()).includes('id="world"'))
  const version=page.headers.get('x-client-version')
  assert.match(version,/^[a-f0-9]{64}$/)
  const wasm=await fetch(base+'/client.wasm')
  assert.equal(wasm.headers.get('content-type'),'application/wasm')
  assert.equal(wasm.headers.get('x-client-version'),version)
  const {instance}=await WebAssembly.instantiateStreaming(wasm)
  assert.equal(instance.exports.compatible(health.minClient,health.maxClient),1)
  assert.equal(instance.exports.compatible(2,2),0)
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
  compose('restart','earth','server')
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
  console.log('Compose OK: health, rotation, WASM, cache, WS/WSS, restart, upgrade and rollback')
}finally{
  for(const ws of clients)ws.terminate()
  try{compose('down','--volumes','--rmi','local')}finally{await rm(cwd,{recursive:true,force:true})}
}
