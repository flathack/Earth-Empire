import {gunzipSync} from 'node:zlib'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'

const origin=process.env.EARTH_URL||'http://127.0.0.1:8081'
const profile=process.env.PROFILE||'EE'
const room='ocean-'+profile+'-'+Date.now()
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
const page=await browser.newPage({viewport:{width:1920,height:1080}})
const errors=[]
let game,active,source,player,rules,seq
page.on('pageerror',err=>errors.push(err.message))
page.on('websocket',socket=>{
  active=socket
  socket.on('framereceived',({payload})=>{
    if(socket!==active)return
    const packet=JSON.parse(typeof payload==='string'?payload:gunzipSync(payload).toString())
    if(packet.type==='welcome')({player,rules,lastSeq:seq}=packet)
    if(packet.type==='error')errors.push(packet.message)
    if(packet.type==='state'){game=packet.game;source=socket}
  })
})
await page.addInitScript(()=>{
  window.WebSocket=class extends WebSocket {
    constructor(...args){super(...args);window.pilot=this}
  }
})
const send=cmd=>page.evaluate(packet=>window.pilot.send(JSON.stringify(packet)),
  {type:'command',player,rules,tick:game.tick,seq:++seq,cmd})
const yard=()=>game.entities.find(e=>e.type==='navalYard')
const boat=()=>game.entities.find(e=>e.hunter)
async function wait(check){
  const limit=Date.now()+95000
  while(!check()){
    assert.deepEqual(errors,[])
    if(Date.now()>limit)throw Error('Timeout '+check+' at '+game?.tick)
    await page.waitForTimeout(100)
  }
}
try{
  await page.goto(origin+'/?room='+room+'&profile='+profile+
    '&mapType=generated&terrainKind=1&mapSize=8&seed=42&speed=2&stock=deathmatch&startEpoch=14')
  await wait(()=>game?.tick>0)
  assert.equal(game.submarines,4)
  await send({type:'build',ids:[3],kind:'navalYard',x:-496.84,z:-1.95})
  await wait(()=>yard()&&!yard().buildLeft)
  console.log(profile,'yard',game.tick)
  const order={type:'train',kind:'hunter',ids:[yard().id]}
  await send(order)
  await wait(()=>boat()?.ocean)
  const {id,x,z}=boat()
  assert.equal(Math.hypot(x-yard().x,z-yard().z),10)
  const move={type:'move',ids:[id],x:-446.84,z}
  await send(move)
  await wait(()=>boat().x>x&&boat().order)
  const old=source
  await page.reload()
  await wait(()=>old!==source&&boat()?.id===id)
  await wait(()=>!boat().order&&boat().x===move.x)
  console.log(profile,'reconnected',game.tick)
  for(const level of [1,2]){
    await send({...order,type:'upgrade'})
    await wait(()=>boat()?.hunterLevel===level)
  }
  await send({...move,x})
  await wait(()=>!boat().order&&boat().x===x)
  assert.deepEqual(errors,[])
  console.log(profile,'returned',boat().hunterLevel,game.tick)
}finally{await browser.close()}
