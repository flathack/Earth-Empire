import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']})
const dir='build/rally'
await mkdir(dir,{recursive:true})
try{
  const page=await browser.newPage({viewport:{width:1280,height:800}})
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  let view
  page.on('websocket',socket=>socket.on('framereceived',({payload})=>{
    const packet=JSON.parse(payload)
    if(packet.type==='state')view=packet.game
    if(packet.type==='error')errors.push(packet.message)
  }))
  await page.goto((process.env.EARTH_URL||'http://127.0.0.1:8080')+'/?room=rally-'+Date.now())
  await page.getByText('Spieler 1 · 1/2 online').waitFor()
  const clear=page.getByRole('button',{name:'Sammelpunkt löschen'})
  const town=()=>view.entities.find(e=>e.type==='town'&&e.owner===0)
  await page.mouse.click(423,461,{button:'right'})
  await clear.waitFor({timeout:4000})
  assert.equal(town().rally.type,'gather')
  const source=town().rally.target
  assert.equal(view.entities.find(e=>e.id===source).type,'berries')
  await page.getByRole('button',{name:/^Bürger/}).click()
  await page.locator('#population').getByText(/7\/200/).waitFor({timeout:10000})
  assert.ok(view.entities.some(e=>e.type==='villager'&&e.order?.target===source))
  // The rally must result in a credited delivery, not just a queued order.
  await page.locator('#stock').getByText('1160').waitFor({timeout:15000})
  assert.equal(view.players[0].food,1160)
  await clear.click()
  await clear.waitFor({state:'detached'})
  await page.locator('#map').click({button:'right',position:{x:68,y:118}})
  await clear.waitFor({timeout:4000})
  assert.equal(town().rally.type,'move')
  await page.screenshot({path:dir+'/flag.png'})
  await clear.click()
  await clear.waitFor({state:'detached'})
  await page.getByRole('button',{name:'Sammelpunkt',exact:true}).click()
  await page.mouse.click(285,414)
  await clear.waitFor({timeout:4000})
  await page.screenshot({path:dir+'/ground.png'})
  assert.deepEqual(errors,[])
  console.log('Rally to berries, automatic gathering, clearing, minimap and ground passed')
}catch(err){
  await browser.contexts()[0]?.pages()[0]?.screenshot({path:dir+'/failure.png'})
  throw err
}finally{await browser.close()}
