import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'

const dir='build/fort-research'
await mkdir(dir,{recursive:true})
const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const timeout=process.env.LITE?90000:33000
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})

async function run(profile,lang){
  const page=await browser.newPage({viewport:{width:1280,height:800}})
  page.setDefaultTimeout(timeout)
  await page.addInitScript(lang=>localStorage.setItem('language',lang),lang)
  const errors=[]
  let game,generation=0,queued
  const town=()=>game?.entities.find(e=>e.owner===0&&e.type==='town')
  const player=()=>game.players[0]
  page.on('pageerror',err=>errors.push(err.message))
  page.on('websocket',socket=>{
    const current=++generation
    socket.on('framereceived',({payload})=>{
      if(current!==generation)return
      const packet=JSON.parse(payload)
      if(packet.type==='error')errors.push(packet.message)
      if(packet.type!=='state')return
      game=packet.game
      const job=town()?.queue.find(j=>j.kind==='fortification1')
      if(job&&!queued)queued={job,stone:player().stone,tech:player().tech}
    })
  })
  async function wait(condition,label){
    const limit=Date.now()+timeout
    while(!condition()){
      assert.deepEqual(errors,[])
      if(Date.now()>limit)throw Error(profile+' '+lang+' timeout '+label)
      await page.waitForTimeout(70)
    }
  }
  const online=()=>page.locator('#status').getByText(/online/).waitFor()
  const snap=name=>page.screenshot({path:dir+'/'+profile+'-'+lang+'-'+name+'.jpg',quality:90})
  const button=(de,en,price)=>page.getByRole('button',{
    name:(lang==='de'?de:en)+' · '+price+(lang==='de'?' Stein':' Stone'),exact:true})
  const first=button('Turmbau I','Tower engineering I',50)
  const second=button('Befestigungen II','Fortifications II',100)
  async function completed(stone){
    await second.waitFor()
    assert.ok(await second.isEnabled())
    assert.equal(await first.count(),0)
    assert.equal(await page.locator('[data-job=fortification1]').count(),0)
    assert.deepEqual(player().tech.filter(id=>id.startsWith('fortification')),['fortification1'])
    assert.equal(player().stone,stone-50)
    assert.equal(town().queue.length,0)
  }
  try{
    await page.goto(origin+'/?room=fort-research-'+profile+'-'+lang+'-'+Date.now()+
      '&profile='+profile+'&startEpoch=14&stock=deathmatch'+(process.env.LITE?'&lite=1&fps=2':''))
    await online()
    await wait(()=>town(),'town')
    assert.equal(game.settings.profile,profile)
    assert.equal(player().epoch,14)
    const {id}=town(),{stone}=player()
    await first.waitFor()
    assert.match(await first.getAttribute('title'),/9 s$/)
    assert.equal(await second.count(),0)
    await first.click()
    await wait(()=>queued,'queue')
    assert.equal(queued.job.total,90)
    assert.ok(queued.job.left>0&&queued.job.left<=90)
    assert.equal(queued.stone,stone-50)
    assert.ok(!queued.tech.includes('fortification1'))
    await page.locator('[data-job=fortification1]').waitFor()
    assert.ok(await first.isDisabled())
    assert.equal(await second.count(),0)
    await snap('queued')
    await wait(()=>player().tech.includes('fortification1'),'completion')
    await completed(stone)
    // Invalidate in-flight frames so only the new socket can prove persistence.
    generation++
    game=undefined
    await page.reload()
    await online()
    await wait(()=>town()?.id===id,'restored town')
    await completed(stone)
    await page.click('#sight-mode')
    await page.click('#sight-mode')
    await page.locator('#sight-mode[data-mode=solid]').waitFor()
    await page.waitForTimeout(process.env.LITE?800:250)
    await snap('restored')
    assert.deepEqual(errors,[])
    console.log(profile,lang,'fortification1 queued for 90 ticks, 50 stone charged once, fortification2 ready after reload')
  }catch(error){
    await snap('error').catch(()=>{})
    throw error
  }finally{await page.close()}
}

try{
  await run('EE','de')
  await run('AoC','en')
}finally{await browser.close()}
