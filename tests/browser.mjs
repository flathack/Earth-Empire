import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:['--enable-unsafe-swiftshader','--disable-gpu-compositing']})
const url=(process.env.EARTH_URL||'http://127.0.0.1:8080')+'/?room=test-'+Date.now()
const errors=[]
// Record only command metadata and stock, never join packets or seat tokens.
const research={sent:[],errors:[]}
let firstSocket
function traceResearch(socket){
  firstSocket=socket
  socket.on('framesent',({payload})=>{
    const packet=JSON.parse(payload)
    if(packet.type==='command'&&packet.cmd.type==='research')
      research.sent.push({seq:packet.seq,tick:packet.tick,kind:packet.cmd.kind})
  })
  socket.on('framereceived',({payload})=>{
    const packet=JSON.parse(payload)
    if(packet.type==='error')research.errors.push(packet.message)
    if(packet.type!=='state'||!packet.game.players[0])return
    const {food,wood}=packet.game.players[0]
    research.latest={tick:packet.game.tick,food,wood}
    if(food===1100&&wood===450)research.paid??=research.latest
  })
}
async function join(trace=false){
  const page=await browser.newPage({viewport:{width:1152,height:720}})
  if(trace)page.once('websocket',traceResearch)
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
  page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text())}})
  await page.goto(url+(process.env.LITE?'&lite&fps=0.1':''))
  await page.locator('#status').getByText(/online/).waitFor()
  return page
}
try{
  const a=await join(true)
  await a.locator('#population').getByText(/6\/200/).waitFor()
  await a.screenshot({path:'build/river.png'})
  const b=await join()
  await a.getByText('Spieler 1 · 2/2 online').waitFor()
  await b.getByText('Spieler 2 · 2/2 online').waitFor()
  try{
    // On software renderers loading the second world can stall the first
    // tab. Wait for fresh simulation traffic before issuing a single order.
    await a.bringToFront()
    const handAxe=a.getByRole('button',{name:/^Handaxt/})
    await handAxe.focus()
    const previous=research.latest.tick
    await firstSocket.waitForEvent('framereceived',{timeout:15000,predicate:({payload})=>{
      const packet=JSON.parse(payload)
      return packet.type==='state'&&packet.game.tick>previous
    }})
    await Promise.all([
      firstSocket.waitForEvent('framereceived',{timeout:15000,predicate:({payload})=>{
        const packet=JSON.parse(payload)
        return packet.type==='error'||packet.type==='state'&&packet.game.players[0]?.food===1100
      }}),
      handAxe.press('Enter')
    ])
    assert.deepEqual(research.errors,[])
    await a.locator('#stock').getByText('1100').waitFor()
    assert.equal(research.sent.length,1)
    assert.equal(research.sent[0].kind,'research')
    assert.ok(research.paid)
    console.log('Hand axe',research)
  }catch(error){
    console.error('Hand axe',research,await a.locator('#stock').textContent())
    throw error
  }
  await b.reload()
  await b.getByText('Spieler 2 · 2/2 online').waitFor()
  await a.getByRole('button',{name:/^Handaxt/}).waitFor({state:'detached'})
  await b.close()
  await a.locator('#room').click()
  await a.locator('#solo').click()
  await a.getByText('Einzelspieler · gegen Computer').waitFor()
  await a.getByRole('button',{name:/^Bürger/}).click()
  await a.locator('#stock').getByText('1150').waitFor()
  await a.locator('#room').click()
  await a.locator('#language').click()
  await a.getByText('Single player · against computer').waitFor()
  await a.getByRole('button',{name:/^Citizen/}).waitFor()
  await a.locator('#room').click()
  await a.locator('[name=profile]').selectOption('AoC')
  await a.locator('[name=startEpoch]').selectOption('14')
  await a.locator('[name=stock]').selectOption('deathmatch')
  await a.locator('[name=worldLimit]').selectOption('800')
  await a.screenshot({path:'build/room.png'})
  await a.locator('#solo').click()
  await a.locator('#age').getByText('Nano Age').waitFor()
  await a.getByRole('button',{name:/Space Age/}).waitFor()
  await a.locator('#stock').getByText('15000').first().waitFor()
  // Epoch XIV starts with Sanitation I–III. Rank IV still needs research.
  await a.locator('#population').getByText(/6\/415/).waitFor()
  await a.getByRole('button',{name:/^Citizen/}).click()
  await a.locator('#population').getByText(/6 \+1\/415/).waitFor()
  assert.deepEqual(errors,[])
  console.log('Two browser contexts joined, researched and reconnected')
}finally{await browser.close()}
