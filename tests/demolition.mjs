import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {setTimeout as delay} from 'node:timers/promises'

const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--enable-unsafe-swiftshader','--disable-gpu-compositing']})
try{
  for(const [profile,lang,remove,keep,confirm] of [
    ['EE','de','Abreißen','Behalten','Ohne Erstattung abreißen'],
    ['AoC','en','Demolish','Keep','Demolish without refund'],
  ]){
    const page=await browser.newPage({viewport:{width:1280,height:800}})
    await page.addInitScript(lang=>localStorage.setItem('language',lang),lang)
    const errors=[],commands=[]
    let state
    page.on('pageerror',err=>errors.push(err.message))
    page.on('websocket',socket=>{
      socket.on('framereceived',({payload})=>{
        const packet=JSON.parse(payload)
        if(packet.type==='state')state=packet.game
        if(packet.type==='error')errors.push(packet.message)
      })
      socket.on('framesent',({payload})=>{
        const packet=JSON.parse(payload)
        if(packet.cmd?.type==='demolish')commands.push(packet.cmd)
      })
    })
    await page.goto(origin+'/?room=demolition-'+profile+'-'+Date.now()+'&profile='+profile+'&startEpoch=4&stock=deathmatch')
    await page.locator('#status').getByText(/online/).waitFor()
    await page.mouse.move(510,330)
    await page.mouse.down()
    await page.mouse.move(650,398,{steps:6})
    await page.mouse.up()
    await page.getByRole('button',{name:/^Universit/}).click()
    await page.mouse.click(280,399)
    await page.locator('#stock').getByText(/14825$/).waitFor()
    await page.mouse.click(280,399)
    const click=name=>page.getByRole('button',{name,exact:true}).click()
    const site=()=>state.entities.find(e=>e.type==='university'&&e.owner===0)
    await click(remove)
    const {id}=site()
    await click(keep)
    assert.equal(commands.length,0)
    assert.equal(site().id,id)
    await click(remove)
    await click(confirm)
    for(let i=0;i<100&&site();i++)await delay(100)
    assert.deepEqual(errors,[])
    assert.equal(site(),undefined)
    assert.deepEqual(commands,[{type:'demolish',ids:[id],kind:'university'}])
    assert.equal(state.players[0].wood,14825)
    assert.equal(state.players[0].stone,4950)
    console.log(profile,lang,'cancel, confirm and one removal without refund')
    await page.close()
  }
}finally{await browser.close()}
