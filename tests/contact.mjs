import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'

const dir='build/contact'
await mkdir(dir,{recursive:true})
const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const url=origin+'/?room=contact-'+Date.now()+'&revealMap=1'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']})
const errors=[],views=[]
const wait=async condition=>{
  const until=Date.now()+25000
  while(!condition()){
    assert.deepEqual(errors,[])
    if(Date.now()>until)throw Error('Timeout '+condition)
    await new Promise(resolve=>setTimeout(resolve,80))
  }
}
async function seat(i){
  const page=await browser.newPage({viewport:{width:1280,height:800}})
  page.on('pageerror',err=>errors.push(err.message))
  page.on('websocket',ws=>ws.on('framereceived',({payload})=>{
    const packet=JSON.parse(payload)
    if(packet.type==='error')errors.push(packet.message)
    if(packet.game)views[i]=packet.game
  }))
  if(i===1)await page.addInitScript(()=>{
    window.WebSocket=class extends WebSocket {
      constructor(...params){
        super(...params)
        let seq=0
        window.move=(id,z)=>this.send(JSON.stringify({seq:++seq,type:'command',cmd:{type:'move',ids:[id],x:0,z}}))
      }
    }
  })
  await page.goto(url)
  await page.getByText('Spieler '+(i+1)+' · ',{exact:false}).waitFor()
  return page
}
let a
try{
  a=await seat(0)
  const b=await seat(1)
  const id=views[1].entities.filter(e=>e.type==='villager'&&e.owner===1).at(-1).id
  const contact=i=>views[i].entities.find(e=>e.id===id)
  assert.ok(!contact(0))
  const center=()=>a.locator('#map').click({position:{x:86,y:96}})
  await center()
  const crossing=()=>a.locator('#map').evaluate(m=>Array.from(m.getContext('2d').getImageData(86,96,1,1).data))
  await a.waitForFunction(()=>document.querySelector('#map').getContext('2d').getImageData(86,96,1,1).data[3]===255)
  const empty=await crossing()
  const red=async()=>a.evaluate(()=>{
    const pixels=document.querySelector('#map').getContext('2d').getImageData(0,0,172,172).data
    for(let i=0;i<pixels.length;i+=4)if(pixels[i]===197&&pixels[i+1]===77&&pixels[i+2]===50)return true
    return false
  })
  assert.ok(!await red())
  await b.evaluate(id=>window.move(id,6),id)
  await wait(()=>contact(0)?.z>5.9)
  await a.waitForTimeout(600)
  assert.ok(await red())
  const name=a.locator('#name')
  for(const y of [385,390,380,395,400,375]){
    await a.mouse.click(640,y)
    if(await name.textContent()==='Bürger')break
  }
  assert.equal(await name.textContent(),'Bürger')
  await a.screenshot({path:dir+'/selected.png'})
  assert.deepEqual(await crossing(),[255,255,255,255])
  await b.evaluate(id=>window.move(id,-8),id)
  await wait(()=>!contact(0)&&contact(1).z< -7.9)
  await name.getByText('Flusswacht').waitFor()
  assert.ok(!await red())
  await a.screenshot({path:dir+'/lost.png'})
  assert.deepEqual(await crossing(),empty)
  views[0]=null
  await a.reload()
  await a.getByText('Spieler 1 · 2/2 online').waitFor()
  assert.ok(!contact(0))
  await a.waitForFunction(()=>document.querySelector('#map').getContext('2d').getImageData(86,96,1,1).data[3]===255)
  assert.deepEqual(await crossing(),empty)
  assert.ok(!await red())
  assert.deepEqual(errors,[])
  console.log('Selected scout disappeared from server view, HUD and minimap through reconnect')
}catch(error){
  await a?.screenshot({path:dir+'/failure.png'})
  throw error
}finally{await browser.close()}
