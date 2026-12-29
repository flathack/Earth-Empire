import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'

const dir='build/fishing'
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']})
const page=await browser.newPage({viewport:{width:1280,height:800}})
const errors=[],orders=[]
let game
page.on('pageerror',err=>errors.push(err.message))
page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
page.on('websocket',socket=>{
  socket.on('framereceived',({payload})=>{
    const packet=JSON.parse(payload)
    if(packet.type==='state')game=packet.game
    if(packet.type==='error')errors.push(packet.message)
  })
  socket.on('framesent',({payload})=>{
    const {cmd}=JSON.parse(payload)
    if(cmd)orders.push(cmd)
  })
})
const entity=type=>game.entities.find(e=>e.type===type&&e.owner===0)
const snap=name=>page.screenshot({path:dir+'/'+name+'.png'})
const button=name=>page.getByRole('button',{name})
async function box(x,y,x2,y2){
  await page.mouse.move(x,y)
  await page.mouse.down()
  await page.mouse.move(x2,y2,{steps:6})
  await page.mouse.up()
}
async function waitFor(condition,label){
  const end=Date.now()+20000
  while(!condition()){
    assert.deepEqual(errors,[])
    if(Date.now()>end)throw Error('Timeout: '+label)
    await page.waitForTimeout(100)
  }
}
try{
  await page.goto((process.env.EARTH_URL||'http://127.0.0.1:8080')+'/?room=fishing-'+Date.now())
  await page.getByText('Spieler 1 · 1/2 online').waitFor()
  await box(490,290,670,405)
  // Centre on a free stretch of the southern bank before placing the dock.
  const map=page.locator('#map')
  await map.click({position:{x:64,y:94}})
  await page.mouse.move(640,350)
  await page.mouse.wheel(0,-920)
  await button(/^Hafen · 175 Holz/).click()
  await page.mouse.move(643,399)
  await page.waitForTimeout(500)
  await snap('preview')
  await page.mouse.click(643,399)
  await waitFor(()=>entity('dock'),'dock placement')
  const dock=entity('dock')
  assert.equal(dock.x,orders[0].x)
  assert.equal(dock.z,orders[0].z)
  assert.ok(!Number.isInteger(dock.x)&&!Number.isInteger(dock.z))
  assert.equal(game.players[0].wood,375)
  await waitFor(()=>!entity('dock').buildLeft,'construction')
  await snap('dock')
  await page.mouse.click(643,373)
  await page.locator('#info').getByText(/Schiffsreparatur · \+1 TP\/s · 6 m/).waitFor({timeout:3000})
  await page.click('#game-time')
  await page.locator('#game-time').getByText(/^\d+(\.\d+)? FPS$/).waitFor()
  await snap('repair-radius')
  console.log('Dock range',await page.textContent('#game-time'))
  await button(/^Fischerboot · 50 Holz/).click({timeout:3000})
  await waitFor(()=>entity('boat'),'launch')
  assert.equal(game.players[0].wood,325)
  assert.ok(Math.abs(entity('boat').z)<2)
  await snap('launch')
  // Frame the river, keeping the workers outside the selection.
  await map.click({position:{x:64,y:88}})
  await page.waitForTimeout(450)
  await box(570,297,702,449)
  await page.locator('#name').getByText('Fischerboot').waitFor({timeout:2000})
  assert.match(await page.locator('#info').textContent(),/Im Reparaturbereich/)
  await snap('in-range')
  await button('Fischgrund zeigen').click()
  await page.waitForTimeout(500)
  await snap('school')
  await page.mouse.click(640,419,{button:'right'})
  await waitFor(()=>entity('boat').order?.type==='gather','fish order')
  const target=entity('boat').order.target
  const school=()=>game.entities.find(e=>e.id===target)
  assert.equal(school().type,'fish')
  await waitFor(()=>entity('boat').load>0,'catch')
  await snap('catch')
  const fps=await page.evaluate(()=>new Promise(resolve=>{
    requestAnimationFrame(start=>{
      let n=0
      function measure(now){
        n++
        if(now-start>=1500)resolve(n*1000/(now-start))
        else requestAnimationFrame(measure)
      }
      requestAnimationFrame(measure)
    })
  }))
  console.log('Fishing animation callbacks per second',fps)
  await waitFor(()=>game.players[0].food>1200,'delivery')
  assert.equal(game.players[0].food,1220)
  assert.equal(game.players[0].food-1200+entity('boat').load+school().hp,450)
  await snap('delivery')
  await page.keyboard.press('p')
  await waitFor(()=>!entity('boat').order,'stop fishing')
  assert.deepEqual(orders.map(order=>order.type),['build','train','gather','stop'])
  assert.deepEqual(errors,[])
  console.log('Dock, launch and fishing verified',dock.x,dock.z,game.tick,game.players[0].food)
}catch(error){
  console.error(errors,orders,await page.locator('#name').textContent(),await page.locator('#info').textContent())
  await snap('failure')
  throw error
}finally{await browser.close()}
