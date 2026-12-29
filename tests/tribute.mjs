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
const research=msg=>msg.type==='command'&&msg.cmd.type==='research'&&msg.cmd.kind==='commercialLaw'
let academy,sender,requests=0,tributes=0
// Subscribe before activating the button. Even a single frame containing the
// debit and the completed technology is a valid response on a busy runner.
async function researchLaw(law){
  const [sent,paid]=await Promise.all([
    sender.waitForEvent('framesent',{timeout:45000,predicate:({payload})=>research(JSON.parse(payload))}),
    sender.waitForEvent('framereceived',{timeout:45000,predicate:({payload})=>{
      const msg=JSON.parse(payload)
      if(!requests||msg.type!=='state')return false
      const {wood,iron,tech}=msg.game.players[0]
      const university=msg.game.entities.find(e=>e.id===academy.id)
      return wood===275&&iron===550&&(tech.includes('commercialLaw')||
        university?.queue.some(job=>job.kind==='commercialLaw'))
    }}),
    law.press('Enter'),
  ])
  const {seq,tick}=JSON.parse(sent.payload)
  const {game}=JSON.parse(paid.payload)
  assert.ok(game.tick>=tick)
  assert.equal(requests,1)
  console.log('Commercial Law confirmed',{seq,tick,paidAt:game.tick,wood:game.players[0].wood,iron:game.players[0].iron})
}
async function join(lang){
  const page=await browser.newPage({viewport:{width:1280,height:800}})
  page.setDefaultTimeout(45000)
  page.on('pageerror',()=>errors.push([lang,'page']))
  page.on('console',m=>{if(m.type()==='error')errors.push([lang,'console'])})
  await page.addInitScript(lang=>localStorage.setItem('language',lang),lang)
  page.on('websocket',socket=>{
    if(lang==='de')sender=socket
    socket.on('close',()=>trace.push([lang,'closed']))
    socket.on('framesent',({payload})=>{
      const msg=JSON.parse(payload)
      if(msg.type!=='command')return
      if(research(msg))requests++
      if(msg.cmd.type==='tribute')tributes++
      trace.push([lang,'sent',msg.seq,msg.tick,msg.cmd.type,msg.cmd.kind])
    })
    let lastStock
    socket.on('framereceived',({payload})=>{
      const msg=JSON.parse(payload)
      if(msg.type==='error')errors.push([lang,'server'])
      if(msg.type!=='state')return
      if(!academy&&lang==='de')academy=msg.game.entities.find(e=>e.type==='university')
      const own=msg.game.players.find(Boolean)
      const value=[own.food,own.wood,own.iron,own.tech.includes('commercialLaw')]
      if(value.join()!==lastStock)trace.push([lang,msg.game.tick,...value])
      lastStock=value.join()
    })
  })
  await page.goto(url)
  await page.locator('#status').getByText(/online/).waitFor()
  return page
}
const stock=(page,resource,n)=>page.locator('#stock span').nth(resource)
  .filter({hasText:new RegExp('(^|[^0-9])'+n+'$')}).waitFor()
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
  await stock(a,1,375)
  await stock(a,4,650)
  await a.mouse.click(280,399)
  await a.locator('#name').getByText('Universität').waitFor()
  const law=a.getByRole('button',{name:/^Handelsrecht/})
  await law.waitFor()
  // With CPU WebGL, give the next 3D frame time to show the completed
  // building before capturing it. HUD and network run at normal speed.
  if(process.env.LITE)await a.waitForTimeout(10200)
  await a.screenshot({path:dir+'/university.png'})
  await researchLaw(law)
  await stock(a,1,275)
  await stock(a,4,550)
  await a.click('#tribute-open')
  await food.click()
  // Finishing the research changes the fee while the dialog is open.
  await a.locator('#tribute-fees td').first().getByText('25').waitFor()
  await law.waitFor({state:'detached'})
  await a.click('[data-to="1"][data-resource="wood"]')
  assert.equal(await a.locator('#tribute-fees td').first().textContent(),'25')
  await a.screenshot({path:dir+'/send.png'})
  await a.click('#tribute-send')
  await stock(a,0,1075)
  await stock(a,1,150)
  await stock(b,0,1300)
  await stock(b,1,650)
  assert.match(await b.locator('#history-list .tribute-event').last().textContent(),/Player 1 sent tribute to Player 2/)
  assert.match(await b.locator('#messages p').last().textContent(),/Player 1 sent tribute to Player 2/)
  await b.click('#tribute-open')
  await b.click('[data-to="0"][data-resource="wood"]')
  assert.equal(await b.locator('#tribute-fees td').nth(1).textContent(),'40')
  await b.screenshot({path:dir+'/receive.png'})
  await b.keyboard.press('Escape')
  await b.reload()
  await stock(b,0,1300)
  await stock(b,1,650)
  await b.close()
  assert.ok(academy)
  const map=await a.locator('#map').boundingBox()
  await a.mouse.click(map.x+map.width*(.5+academy.x/100),map.y+map.height*(.5+(academy.z-1)/100))
  await a.mouse.move(640,350)
  await a.mouse.wheel(0,-1100)
  await a.waitForTimeout(process.env.LITE?10200:900)
  await a.screenshot({path:dir+'/detail.png'})
  assert.equal(requests,1)
  assert.equal(tributes,1)
  assert.deepEqual(errors,[])
  console.log('University, commercial law, two clients, localized tribute, reconnect OK')
}catch(err){
  console.error(errors,trace)
  // A crashed page must not prevent the other screenshot or mask the error.
  const captures=await Promise.allSettled(browser.contexts().flatMap(ctx=>ctx.pages())
    .map((page,i)=>page.screenshot({path:dir+'/failure-'+i+'.png',timeout:15000})))
  console.error('Failure screenshots',captures.map(c=>c.status))
  throw err
}finally{await browser.close()}
