import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'

const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--enable-unsafe-swiftshader']})
const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const room='teams-'+Date.now()
const dir='build/teams'
const errors=[],traffic=new Map()
async function open(url,en=false){
  const page=await browser.newPage({viewport:{width:1366,height:768}})
  page.setDefaultTimeout(60000)
  const signals=[],orders=[]
  traffic.set(page,{signals,orders})
  page.on('websocket',socket=>{
    socket.on('framereceived',({payload})=>{
      if(typeof payload!=='string')return
      const msg=JSON.parse(payload)
      if(msg.type==='flare')signals.push(msg)
    })
    socket.on('framesent',({payload})=>{
      const msg=JSON.parse(payload)
      if(msg.type==='command')orders.push(msg.cmd)
    })
  })
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  if(en)await page.addInitScript(()=>localStorage.setItem('language','en'))
  await page.goto(url+(process.env.LITE?'&lite=1':''))
  await page.locator('#status').getByText(/online/).waitFor()
  return page
}
try{
  await mkdir(dir,{recursive:true})
  const a=await open(origin+'/?room='+room+'-entry')
  await a.click('#room')
  await a.fill('[name=room]',room)
  await a.fill('[name=count]','3')
  await a.check('[name=lobby]')
  await a.click('#lobby [type=submit]')
  await a.waitForSelector('#waiting[open]')
  const invite=await a.inputValue('#invite')
  assert.deepEqual(Object.fromEntries(new URL(invite).searchParams),{room,count:'3',lobby:'1'})
  const b=await open(invite,true),c=await open(invite)
  await a.locator('#waiting-settings').getByText(/3\/3/).waitFor()
  await a.fill('#waiting-input','Wir starten am Fluss')
  await a.press('#waiting-input','Enter')
  await c.locator('#waiting-messages').getByText(/Wir starten am Fluss/).waitFor()
  await a.click('#ready')
  await a.waitForSelector('#ready[aria-pressed=true]')
  assert.ok(await a.isDisabled('#team'))
  await b.selectOption('#team','0')
  await a.waitForSelector('#ready[aria-pressed=false]')
  await b.getByRole('button',{name:'Ready',exact:true}).click()
  await c.click('#ready')
  await a.waitForSelector('#seats .ready:nth-child(3)')
  await a.click('#ready')
  await a.waitForSelector('#start-match:enabled')
  await a.screenshot({path:dir+'/waiting.png'})
  await a.click('#start-match')
  for(const p of [a,b,c])await p.waitForSelector('#chat-toggle')
  // One point on the minimap, one in the world. The other side must not
  // receive the coordinates even if the UI would hide the notification.
  const signals=[[],[],[]],orders=[]
  for(const [index,page] of [a,b,c].entries()){
    const mark=page.locator('#flare')
    if(index===2)assert.ok(await mark.isHidden())
    else await mark.waitFor()
  }
  await a.click('#flare')
  await a.keyboard.press('Escape')
  assert.equal(await a.getAttribute('#flare','aria-pressed'),'false')
  await a.click('#flare')
  const map=await a.locator('#map').boundingBox()
  await a.mouse.click(map.x+map.width*.25,map.y+map.height*.75)
  await b.getByText('Signal from player 1').waitFor({timeout:4000})
  assert.equal(await c.isVisible('#flare-note'),false)
  await b.screenshot({path:dir+'/signal.png'})
  await b.click('#flare')
  await b.mouse.click(683,384)
  await a.getByText('Signal von Spieler 2').waitFor({timeout:4000})
  await a.locator('#flare-note').waitFor({state:'hidden',timeout:6000})
  for(const [index,page] of [a,b,c].entries()){
    signals[index]=traffic.get(page).signals
    orders.push(...traffic.get(page).orders)
  }
  assert.deepEqual(signals[0],signals[1])
  assert.deepEqual(signals[0].map(m=>m.player),[0,1])
  assert.ok(Math.abs(signals[0][0].x+25)<1&&Math.abs(signals[0][0].z-25)<1)
  assert.deepEqual(signals[2],[])
  assert.deepEqual(orders,[])
  await a.getByRole('button',{name:/^Handaxt/}).click()
  await a.locator('#stock').getByText('1100').waitFor()
  await a.reload()
  await a.locator('#stock').getByText('1100').waitFor()
  await a.getByText('Spieler 1 · 3/3 online').waitFor()
  for(const p of [a,b,c])await p.click('#chat-toggle')
  const note='Treffpunkt an der Brücke <Nord>'
  await a.fill('#chat-input',note)
  await a.press('#chat-input','Enter')
  await b.locator('#messages').getByText(note,{exact:false}).waitFor()
  await b.screenshot({path:dir+'/chat.png'})
  await c.fill('#chat-input','Eigenes Team')
  await c.press('#chat-input','Enter')
  await c.locator('#messages').getByText(/Eigenes Team/).waitFor()
  assert.equal(await c.locator('#messages p').count(),1)
  await a.selectOption('#chat-channel','custom')
  await a.uncheck('#chat-recipients input[value="1"]')
  await a.check('#chat-recipients input[value="2"]')
  await a.fill('#chat-input','Nur an den dritten Platz')
  await a.press('#chat-input','Enter')
  await c.locator('#messages').getByText(/Nur an den dritten Platz/).waitFor()
  await a.selectOption('#chat-channel','all')
  await a.fill('#chat-input','An alle')
  await a.press('#chat-input','Enter')
  await b.locator('#messages').getByText(/An alle/).waitFor()
  assert.equal(await b.locator('#messages p').count(),2)
  await c.click('#chat-close')
  await c.click('#room')
  await c.click('#resign')
  await c.click('#resign-no')
  await c.click('#resign')
  await c.click('#resign-yes')
  for(const [p,word] of [[a,'Sieg'],[b,'Victory'],[c,'Niederlage']])
    await p.locator('#notice').getByText(word+' · Team 1',{exact:true}).waitFor()
  assert.deepEqual(errors,[])
  console.log(room,'three seats, consent, private signals, team chat, research, reconnect, resignation and victory passed')
}finally{await browser.close()}
