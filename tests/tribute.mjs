import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'

const dir='build/tribute'
await mkdir(dir,{recursive:true})
const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const url=origin+'/?room=trade-'+Date.now()+'&profile=AoC&startEpoch=5'+(process.env.LITE?'&lite=1&fps=0.1':'')
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--enable-unsafe-swiftshader','--disable-gpu-compositing']})
const errors=[],trace=[]
let academy,sender
async function join(lang){
  const page=await browser.newPage({viewport:{width:1280,height:800}})
  page.setDefaultTimeout(45000)
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.addInitScript(lang=>localStorage.setItem('language',lang),lang)
  page.on('websocket',socket=>{
    if(lang==='de')sender=socket
    socket.on('close',()=>trace.push([lang,'closed']))
    socket.on('framesent',({payload})=>{
      const msg=JSON.parse(payload)
      if(msg.type==='command')trace.push([lang,'sent',msg.seq,msg.cmd.type,msg.cmd.kind])
    })
    let lastStock
    socket.on('framereceived',({payload})=>{
      const msg=JSON.parse(payload)
      if(msg.type==='error')trace.push([lang,'server',msg.message])
      if(msg.type!=='state')return
      if(!academy&&lang==='de')academy=msg.game.entities.find(e=>e.type==='university')
      const own=msg.game.players.find(Boolean)
      if(own.wood!==lastStock)trace.push([lang,msg.game.tick,own.wood])
      lastStock=own.wood
    })
  })
  await page.goto(url)
  await page.locator('#status').getByText(/online/).waitFor()
  return page
}
const stock=(page,n)=>page.locator('#stock').getByText(new RegExp(n+'$')).first().waitFor()
try{
  const a=await join('de'),b=await join('en')
  const food=a.locator('[data-to="1"][data-resource="food"]')
  const stone=a.locator('[data-to="1"][data-resource="stone"]')
  await a.click('#tribute-open')
  await food.click()
  assert.equal(await a.locator('#tribute-fees td').first().textContent(),'40')
  await food.click({button:'right'})
  assert.ok(await a.isDisabled('#tribute-send'))
  await stone.click()
  await stone.click()
  assert.ok(await a.isDisabled('#tribute-send'))
  await a.click('#tribute-clear')
  assert.equal(await stone.textContent(),'0')
  await a.click('#tribute-cancel')
  await a.mouse.move(510,330)
  await a.mouse.down()
  await a.mouse.move(650,398,{steps:6})
  await a.mouse.up()
  await a.getByRole('button',{name:/^Universität/}).click()
  await a.mouse.click(280,399)
  await stock(a,375)
  await a.mouse.click(280,399)
  await a.locator('#name').getByText('Universität').waitFor()
  const law=a.getByRole('button',{name:/^Handelsrecht/})
  await law.waitFor()
  // With CPU WebGL, give the next 3D frame time to show the completed
  // building before capturing it. HUD and network run at normal speed.
  if(process.env.LITE)await a.waitForTimeout(10200)
  await a.screenshot({path:dir+'/university.png'})
  // Use keyboard activation for research, independently of slow pointer
  // frames on software renderers. Only continue once the client sent it.
  await Promise.all([
    sender.waitForEvent('framesent',{predicate:({payload})=>{
      const {cmd}=JSON.parse(payload)
      return cmd?.type==='research'&&cmd.kind==='commercialLaw'
    },timeout:45000}),
    law.press('Enter'),
  ])
  await stock(a,275)
  await a.click('#tribute-open')
  await food.click()
  // Finishing the research changes the fee while the dialog is open.
  await a.locator('#tribute-fees td').first().getByText('25').waitFor()
  await law.waitFor({state:'detached'})
  await a.click('[data-to="1"][data-resource="wood"]')
  assert.equal(await a.locator('#tribute-fees td').first().textContent(),'25')
  await a.screenshot({path:dir+'/send.png'})
  await a.click('#tribute-send')
  await stock(a,1075)
  await stock(b,1300)
  assert.match(await b.locator('#messages p').last().textContent(),/Player 1 sent tribute to Player 2/)
  await b.click('#tribute-open')
  await b.click('[data-to="0"][data-resource="wood"]')
  assert.equal(await b.locator('#tribute-fees td').nth(1).textContent(),'40')
  await b.screenshot({path:dir+'/receive.png'})
  await b.keyboard.press('Escape')
  await b.reload()
  await stock(b,1300)
  await b.close()
  assert.ok(academy)
  const map=await a.locator('#map').boundingBox()
  await a.mouse.click(map.x+map.width*(.5+academy.x/100),map.y+map.height*(.5+(academy.z-1)/100))
  await a.mouse.move(640,350)
  await a.mouse.wheel(0,-1100)
  await a.waitForTimeout(process.env.LITE?10200:900)
  await a.screenshot({path:dir+'/detail.png'})
  assert.deepEqual(errors,[])
  console.log('University, commercial law, two clients, localized tribute, reconnect OK')
}catch(err){
  console.error(errors,trace)
  for(const [i,ctx] of browser.contexts().entries())await ctx.pages()[0]?.screenshot({path:dir+'/failure-'+i+'.png'})
  throw err
}finally{await browser.close()}
