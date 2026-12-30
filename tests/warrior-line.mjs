import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {connectTo} from './helpers/lobby.js'
import {warriors,strategists} from '../web/warriors.js'

const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const line=process.argv.includes('--strategists')?strategists:warriors
const dir=line===strategists?'build/strategists':'build/warrior-line'
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})

async function run(profile,startEpoch,lang){
  const room='line-'+profile+'-'+Date.now()
  const actor=await connectTo(new URL(origin).port,60000)
  const base=line[startEpoch-3],next=line[startEpoch-2]
  let token,heroId,gold
  try{
    const welcome=await actor.join({room,settings:{profile,startEpoch,stock:'deathmatch'}})
    token=welcome.token
    await actor.state()
    let seq=0
    const order=cmd=>actor.send({type:'command',seq:++seq,cmd})
    order({type:'build',ids:[3],kind:'barracks',x:-10.125,z:8.25})
    order({type:'train',ids:[1],kind:base.id})
    const first=await actor.state(s=>s.game.entities.some(e=>e.unit===base.id))
    heroId=first.game.entities.find(e=>e.unit===base.id).id
    order({type:'advance',ids:[1]})
    const after=await actor.state(s=>s.game.players[0].epoch===startEpoch+1)
    assert.equal(after.game.entities.find(e=>e.id===heroId).unit,base.id)
    gold=after.game.players[0].gold
  }finally{await actor.close()}
  const page=await browser.newPage({viewport:{width:1920,height:1080}})
  await page.addInitScript(({room,token,lang})=>{
    localStorage.setItem('earth:'+room,token)
    localStorage.setItem('language',lang)
  },{room,token,lang})
  const errors=[]
  let game,queued=false
  page.on('pageerror',err=>errors.push(err.message))
  page.on('websocket',socket=>socket.on('framereceived',({payload})=>{
    const packet=JSON.parse(payload)
    if(packet.type==='error')errors.push(packet.message)
    if(packet.type==='state'){
      game=packet.game
      if(game.entities.find(e=>e.id===1)?.queue.some(q=>q.unit===next.id&&q.total===60))queued=true
    }
  }))
  const snap=id=>page.screenshot({path:dir+'/'+profile+'-'+id+'.jpg',quality:90})
  try{
    await page.goto(origin+'/?room='+room+'&profile='+profile+'&startEpoch='+startEpoch+'&stock=deathmatch&frameProbe=1')
    const button=page.locator(line===strategists?'#upgrade-strategist':'#upgrade-warrior')
    await button.waitFor()
    assert.ok((await button.innerText()).includes(next[lang]))
    await snap('offer')
    await button.click()
    await button.waitFor({state:'detached'})
    assert.ok(queued)
    await page.reload()
    await page.locator('#status').getByText(/online/).waitFor()
    const until=Date.now()+15000
    while(game.entities.find(e=>e.id===heroId)?.unit!==next.id){
      assert.deepEqual(errors,[])
      assert.ok(Date.now()<until,'No hero promotion')
      await page.waitForTimeout(100)
    }
    assert.equal(game.players[0].gold,gold-next.upgrade.price.gold)
    assert.equal(game.entities.find(e=>e.id===heroId).hp,next.hp)
    assert.equal(await button.count(),0)
    await page.mouse.click(1069,587)
    await page.locator('#name').getByText(next[lang]).waitFor({timeout:5000})
    if(line===strategists)assert.match(await page.locator('#info').innerText(),/6 m/)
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
    await snap('promoted')
    assert.deepEqual(errors,[])
    console.log(profile,base.id,next.id,heroId,next.hp,browser.version(),fps.toFixed(1))
  }catch(error){await snap('failure');console.error(errors);throw error}
  finally{await page.close()}
}

try{
  await run('EE',3,'de')
  await run('AoC',14,'en')
}finally{await browser.close()}
