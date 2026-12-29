import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'

const dir='build/space-temple'
await mkdir(dir,{recursive:true})
const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--enable-unsafe-swiftshader','--disable-gpu-compositing']})

async function run(lang){
  const page=await browser.newPage({viewport:{width:1280,height:800}})
  page.setDefaultTimeout(33000)
  await page.addInitScript(lang=>localStorage.setItem('language',lang),lang)
  const errors=[],queued=new Map()
  let state
  const temple=()=>state?.entities.find(e=>e.owner===0&&e.type==='temple')
  const player=()=>state.players[0]
  page.on('pageerror',err=>errors.push(err.message))
  page.on('websocket',socket=>socket.on('framereceived',({payload})=>{
    const packet=JSON.parse(payload)
    if(packet.type==='error')errors.push(packet.message)
    if(packet.type==='state'){
      state=packet.game
      for(const job of temple()?.queue??[])queued.set(job.kind,job.total)
    }
  }))
  async function wait(condition,label){
    const limit=Date.now()+33000
    while(!condition()){
      assert.deepEqual(errors,[])
      if(Date.now()>limit)throw Error(lang+' timeout '+label)
      await page.waitForTimeout(70)
    }
  }
  const upgrades=[
    ['priestHp5',lang==='de'?'Fasten 5':'Fasting 5',125],
    ['prophetHp4',lang==='de'?'Standhaftigkeit 4':'Fortitude 4',100],
  ]
  const button=(name,gold)=>page.getByRole('button',{name:name+' · '+gold+' Gold',exact:true})
  const snap=name=>page.screenshot({path:dir+'/'+lang+'-'+name+'.jpg',quality:86})
  try{
    await page.goto(origin+'/?room=space-temple-'+lang+'-'+Date.now()+
      '&profile=AoC&startEpoch=15&stock=deathmatch'+(process.env.LITE?'&lite=1':''))
    await page.locator('#status').getByText(/online/).waitFor()
    await page.mouse.move(510,330)
    await page.mouse.down()
    await page.mouse.move(650,398,{steps:6})
    await page.mouse.up()
    await page.getByRole('button',{name:/^Temp(el|le)/}).click()
    await page.mouse.click(280,399)
    await wait(()=>temple()?.buildLeft===0,'construction')
    const {id,x,z}=temple()
    assert.equal(state.settings.profile,'AoC')
    assert.equal(player().epoch,15)
    assert.ok(player().tech.includes('priestHp4')&&player().tech.includes('prophetHp3'))
    assert.equal(player().gold,10000)
    await page.mouse.click(280,399)
    for(const [key,name,cost] of upgrades){
      assert.ok(!player().tech.includes(key))
      const option=button(name,cost)
      await option.waitFor()
      const effect=key==='priestHp5'?(lang==='de'?'Priester · 150 TP':'Priest · 150 HP'):
        (lang==='de'?'Prophet · 210 TP · +3 Energie/s':'Prophet · 210 HP · +3 energy/s')
      assert.equal(await option.getAttribute('title'),effect+' · 3 s')
    }
    await snap('available')
    let gold=player().gold
    for(const [key,name,cost] of upgrades){
      await button(name,cost).click()
      await wait(()=>player().tech.includes(key),key)
      gold-=cost
      assert.equal(queued.get(key),30)
      assert.equal(player().gold,gold)
      await button(name,cost).waitFor({state:'detached'})
    }
    page.once('websocket',()=>{state=undefined})
    await page.reload()
    await page.locator('#status').getByText(/online/).waitFor()
    await wait(()=>temple()?.id===id,'restored temple')
    assert.deepEqual([temple().x,temple().z],[x,z])
    assert.deepEqual([player().food,player().wood,player().stone,player().gold],[15000,14775,4950,9775])
    assert.equal(temple().queue.length,0)
    await page.mouse.click(280,399)
    await page.getByRole('button',{name:/^Priest(er)? ·/}).waitFor()
    for(const [key,name,cost] of upgrades){
      assert.equal(player().tech.filter(t=>t===key).length,1)
      assert.equal(await button(name,cost).count(),0)
    }
    await snap('restored')
    assert.deepEqual(errors,[])
    console.log('AoC XV',lang,'priestHp5 and prophetHp4, 30 ticks each, 9775 gold after reload')
  }catch(err){
    await snap('failed')
    throw err
  }finally{await page.close()}
}
try{
  await run('de')
  await run('en')
}finally{await browser.close()}
