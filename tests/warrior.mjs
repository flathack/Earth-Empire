import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'

const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const strategist=process.argv.includes('--strategists')
const dir=strategist?'build/strategists':'build/warrior'
const unit=strategist?'sargon':'gilgamesh'
const name=strategist?/Sargon/i:/Gilgames(ch|h)/i
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
async function run(profile,lang){
  const page=await browser.newPage({viewport:{width:1920,height:1080}})
  await page.addInitScript(lang=>localStorage.setItem('language',lang),lang)
  const errors=[]
  let game
  const town=()=>game?.entities.find(e=>e.owner===0&&e.type==='town')
  const hero=()=>game?.entities.find(e=>e.unit===unit)
  page.on('pageerror',err=>errors.push(err.message))
  page.on('websocket',socket=>socket.on('framereceived',({payload})=>{
    const packet=JSON.parse(payload)
    if(packet.type==='error')errors.push(packet.message)
    if(packet.type==='state')game=packet.game
  }))
  async function wait(condition){
    const limit=Date.now()+45000
    while(!condition()){
      assert.deepEqual(errors,[])
      if(Date.now()>limit)throw Error('Timeout '+condition)
      await page.waitForTimeout(100)
    }
  }
  try{
    await page.goto(origin+'/?room=hero-'+profile+'-'+Date.now()+'&profile='+profile+'&startEpoch=3&stock=deathmatch&frameProbe=1')
    const button=page.locator(strategist?'#train-strategist':'#train-warrior')
    await button.waitFor()
    assert.match(await button.innerText(),strategist?name:lang==='de'?/Gilgamesch/i:/Gilgamesh/i)
    assert.equal(game.settings.profile,profile)
    const {food,iron,gold}=game.players[0]
    await page.screenshot({path:dir+'/'+profile+'-town.jpg',quality:90})
    await button.click()
    await wait(()=>town()?.queue[0]?.unit===unit)
    assert.equal(town().queue[0].total,320)
    await button.waitFor({state:'detached'})
    await page.reload()
    await page.locator('#status').getByText(/online/).waitFor()
    await wait(hero)
    assert.equal(hero().hp,strategist?900:1275)
    assert.equal(game.players[0].food,food-(strategist?430:530))
    assert.equal(game.players[0].iron,iron-(strategist?0:450))
    assert.equal(game.players[0].gold,gold-(strategist?360:0))
    assert.equal(await page.locator('#train-warrior,#train-strategist').count(),0)
    await page.mouse.click(1069,587)
    await page.locator('#name').getByText(name).waitFor({timeout:4000})
    assert.match(await page.locator('#info').innerText(),strategist?/6 m/:/8 m/)
    assert.doesNotMatch(await page.locator("#info").innerText(),/Schritte|Steps/)
    assert.equal(await page.locator("#improve").count(),0)
    const fps=await page.evaluate(async()=>{
      const canvas=document.querySelector('#world')
      let frames=0
      const count=()=>frames++
      canvas.addEventListener('earth-render',count)
      const start=performance.now()
      await new Promise(resolve=>setTimeout(resolve,5000))
      canvas.removeEventListener('earth-render',count)
      return 1000*frames/(performance.now()-start)
    })
    assert.ok(fps>0)
    await page.screenshot({path:dir+'/'+profile+'-trained.jpg',quality:90})
    assert.deepEqual(errors,[])
    console.log(profile,lang,hero().id,hero().hp,game.tick,browser.version(),fps.toFixed(1))
  }finally{await page.close()}
}
try{await run('EE','de');await run('AoC','en')}finally{await browser.close()}
