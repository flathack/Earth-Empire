import {gunzipSync} from 'node:zlib'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {updateVision,playerView} from '../src/visibility.js'
import {createStateReconstructor} from '../web/state-stream.js'
import {createGame} from '../src/sim.js'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:['--enable-unsafe-swiftshader','--disable-gpu-compositing']})
const seed=Number(process.env.MAP_SEED??42)
const defaultSize=process.env.MAP_SIZE==="default"
const mapSize=defaultSize?8:Number(process.env.MAP_SIZE??2)
const room='coast-'+Date.now()
const url=(process.env.EARTH_URL||'http://127.0.0.1:8080')+'/?room='+room+'&lobby=1&count=2'+(process.env.LITE?'&lite&fps=0.1':'')
const errors=[]
async function join(index){
  const page=await browser.newPage({viewport:{width:1280,height:800}})
  const client={page}
  page.on('console',message=>{if(message.type()==='error')errors.push(message.text())})
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
  page.on('websocket',socket=>{
    const reconstruct=createStateReconstructor()
    socket.on('framereceived',({payload})=>{
      const packet=JSON.parse(typeof payload==='string'?payload:gunzipSync(payload).toString())
      if(packet.type==='error')errors.push(packet.message)
      if(packet.type==='state'){
        if(packet.game.staticDelta)client.deltas=(client.deltas??0)+1
        else client.baselines=(client.baselines??0)+1
        client.game=reconstruct(packet).game
      }
    })
  })
  await page.goto(url+(index?'&mapType=plains&seed=2':`&mapType=generated&terrainKind=1${defaultSize?"":"&mapSize="+mapSize}&seed=${seed}`))
  await page.locator('#waiting-settings').filter({hasText:/Mittelmeer/}).waitFor()
  const game=client.game
  assert.equal(game.settings.mapPlayers,2)
  assert.equal(game.settings.seed,seed)
  assert.equal(game.settings.terrainVersion,mapSize>=8?7:4)
  assert.equal(game.settings.terrainKind,1)
  assert.equal(game.settings.mapSize,mapSize)
  const base=g=>g.entities.find(e=>e.type==='town'&&e.owner===index)
  const initial=createGame(2,game.settings)
  const expected=base(initial)
  if(mapSize>=6){
    const view=playerView(initial,index,updateVision(initial)[index])
    assert.equal(game.vision,view.vision)
    assert.equal(game.contactVision,1)
    const ids=g=>g.entities.map(e=>e.id).sort((a,b)=>a-b)
    assert.deepEqual(ids(game),ids(view))
    assert.equal(game.players[1-index],null)
  }
  assert.equal(base(game).x,expected.x)
  assert.equal(base(game).z,expected.z)
  return client
}
try{
  await mkdir('build/generated',{recursive:true})
  const a=await join(0),b=await join(1)
  await b.page.locator('#ready').click()
  await a.page.bringToFront()
  await a.page.locator('#ready').click()
  await a.page.locator('#start-match').click()
  await a.page.locator('#waiting').waitFor({state:'hidden'})
  await a.page.locator('#population').getByText(/6\/200/).waitFor()
  await a.page.getByRole('button',{name:/^Handaxt/}).click()
  await a.page.locator('#stock').getByText('1100').waitFor()
  await a.page.screenshot({path:seed===42?'build/generated/host.png':'build/generated/host-'+seed+'.png'})
  await b.page.bringToFront()
  await b.page.screenshot({path:'build/generated/guest.png'})
  const previous=b.baselines
  assert.ok(a.deltas>0&&b.deltas>0)
  await b.page.reload()
  await b.page.getByText('Spieler 2 · 2/2 online').waitFor()
  assert.ok(b.baselines>previous)
  assert.deepEqual(b.game.settings,a.game.settings)
  assert.ok(b.game.tick>0)
  assert.deepEqual(errors,[])
  console.log(room,'Two clients, map selection, research and reconnect passed')
}finally{await browser.close()}
