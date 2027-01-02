import {createHash,randomBytes} from 'node:crypto'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdirSync,mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'
import {gunzipSync} from 'node:zlib'
import {riders} from './helpers/recon.js'
import {bindUser} from './docker-user.js'
import {checkSave,saveMatch} from '../src/saves.js'
import {checksum,replay} from '../src/replay.js'

const docker=(...args)=>execFileSync('docker',args,{encoding:'utf8',timeout:30000}).trim()
const user=bindUser(JSON.parse(docker('info','--format','{{json .SecurityOptions}}'))??[],process.getuid(),process.getgid())
const dir=mkdtempSync(join(tmpdir(),'earth-recon-'))
const file=join(dir,'river.json')
const {data,rider,enemy}=riders(7,'carabineer',Number(process.env.RECON_PRESET??22))
const tokens=[0,1].map(()=>randomBytes(24).toString('hex'))
data.seats=tokens.map(t=>createHash('sha256').update(t).digest('hex'))
let container,browser
const lang=process.env.LANG_RECON==='en'?'en':'de'
const views=[],errors=[]
try{
  mkdirSync('build/recon',{recursive:true})
  saveMatch(file,data)
  container=docker('run','--detach','--pull=never','--publish','127.0.0.1::8080','--user',user,
    '--mount','type=bind,src='+dir+',dst=/data',process.env.EARTH_IMAGE||'dawn-to-orbit-earth:latest')
  const origin='http://'+docker('port',container,'8080/tcp')
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
    ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
    ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
  await delay(2000)
  async function wait(fn){
    const limit=Date.now()+15000
    while(!await fn()){
      assert.deepEqual(errors,[])
      if(Date.now()>limit)throw Error('Missing '+fn)
      await delay(60)
    }
  }
  async function connect(i){
    const page=await browser.newPage({viewport:{width:1280,height:800}})
    await page.addInitScript(token=>localStorage.setItem('earth:river',token),tokens[i])
    page.setDefaultTimeout(10000)
    page.on('pageerror',e=>errors.push(e.message))
    page.on('websocket',s=>s.on('framereceived',({payload})=>{
      const packet=JSON.parse(typeof payload==='string'?payload:gunzipSync(payload))
      if(packet.type==='error')errors.push(packet.message)
      if(packet.type==='state')views[i]=packet.game
    }))
    await page.goto(origin+'/?room=river&lang='+(i?'en':lang))
    await wait(()=>views[i]?.players[i])
    return page
  }
  const page=await connect(0)
  await connect(1)
  await page.bringToFront()
  const visible=()=>views[0].entities.some(e=>e.id===enemy.id)
  assert.ok(!visible())
  assert.equal(views[1].players[0],null)
  const button=page.locator('[data-command=recon]')
  async function select(){
    const map=page.locator('#map'),box=await map.boundingBox()
    await map.click({position:{x:box.width*(.5+rider.x/100),y:box.height*(.5+rider.z/100)}})
    await page.waitForTimeout(300)
    await page.mouse.move(555,300)
    await page.mouse.down()
    await page.mouse.move(725,480,{steps:5})
    await page.mouse.up()
    await button.waitFor()
  }
  try{
    await select()
    await page.locator('#info').filter({hasText:'22 m'}).waitFor()
    assert.match(await button.textContent(),lang==='de'?/Fernblick/:/Far sight/)
    await button.click()
    await wait(()=>visible()&&views[0].players[0].reconCast)
    const cast=views[0].players[0].reconCast
    assert.equal(cast.id,rider.id)
    await page.locator('#info').filter({hasText:'32 m'}).waitFor()
    assert.ok(await button.isDisabled())
    const fps=await page.evaluate(async()=>{
      const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve))
      const start=await frame()
      let end=start,n=0
      while(end-start<1000){end=await frame();n++}
      const gl=document.querySelector('#world').getContext('webgl2')
      const ext=gl.getExtension('WEBGL_debug_renderer_info')
      return {rate:1000*n/(end-start),renderer:ext&&gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)}
    })
    console.log(lang,fps)
    await page.screenshot({path:'build/recon/active-'+lang+'.jpg'})
    views[0]=undefined
    await page.reload()
    await wait(()=>views[0]?.players[0]?.reconCast)
    await page.locator('#status').getByText(/online/).waitFor()
    await select()
    assert.deepEqual(views[0].players[0].reconCast,cast)
    assert.ok(visible())
    await wait(()=>views[0].tick>=cast.tick+100)
    assert.ok(!visible())
    await page.locator('#info').filter({hasText:'22 m'}).waitFor()
    await wait(()=>views[0].tick>=cast.tick+120)
    await wait(()=>button.isEnabled())
    assert.equal(views[1].players[0],null)
    assert.deepEqual(errors,[])
  }catch(error){
    console.log(errors,await page.locator('#info').textContent())
    await page.screenshot({path:'build/recon/error.jpg'})
    throw error
  }
  docker('stop',container)
  const saved=JSON.parse(readFileSync(file,'utf8'))
  checkSave(saved)
  assert.equal(checksum(replay(saved.replay,saved.game.tick)),checksum(saved.game))
  console.log('Recon, enemy privacy, reload, expiry, recharge and replay passed',saved.game.tick)
}finally{
  await browser?.close()
  try{if(container)docker('rm','-f',container)}finally{rmSync(dir,{recursive:true,force:true})}
}
