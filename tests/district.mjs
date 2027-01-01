import {execFileSync} from 'node:child_process'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
const origin=process.env.EARTH_URL??'http://127.0.0.1:8080'
const layouts=execFileSync('cargo',['run','--locked','--release','--quiet','-p','earth-sim','--example','district'],
  {encoding:'utf8'}).trim().split('\n').map(s=>JSON.parse(s))
assert.equal(layouts.length,24)
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage({viewport:{width:1440,height:1000}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto(origin+'/health')
  const count=await page.evaluate(async layouts=>{
    const {instance}=await WebAssembly.instantiateStreaming(fetch('/earth_sim.wasm'))
    const k=instance.exports
    let built=0
    for(const [[radius,seat],attempts] of layouts){
      const socket=new WebSocket('/district')
      const exchange=data=>new Promise((resolve,reject)=>{
        const timeout=setTimeout(()=>reject(Error('server timeout')),10000)
        socket.onmessage=e=>{clearTimeout(timeout);resolve(e.data)}
        socket.send(JSON.stringify(data))
      })
      await new Promise((ok,fail)=>{socket.onopen=ok;socket.onerror=fail})
      if(!k.district_open(0,radius,42,seat)||await exchange({id:0,radius,seed:42,seat})!=='ready')throw Error('open')
      for(const [at,yaw,airfield,want] of attempts){
        const preview=k.district_check(...at,yaw,+airfield,0)
        const server=Number(await exchange({at,yaw,airfield}))
        const apply=k.district_check(...at,yaw,+airfield,1)
        if([preview,server,apply].some(v=>v!==want))throw Error(JSON.stringify({seat,radius,at,preview,server,apply,want}))
        if(!server)built++
      }
      socket.close()
    }
    if(k.district_open(0,384,42,8)||k.district_check(20,0,0,0,1)!==1)throw Error('stale preview')
    return built
  },layouts)
  assert.equal(count,24*17)
  await mkdir('build/planet-atlas',{recursive:true})
  for(const mobile of [false,true]){
    if(mobile)await page.setViewportSize({width:390,height:844})
    await page.goto(origin+'/planet.html?seed=42&atlas=1&radius=12000&seats=8'+(mobile?'&lang=en':''))
    await page.click('#camp')
    await page.click('#plan')
    const status=page.locator('#verdict')
    await status.getByText(mobile?/Occupied/:/Belegt/).waitFor()
    const map=page.locator('#siteMap')
    const {width,height}=await map.boundingBox()
    const place=async(x,z,n)=>{
      await map.click({position:{x:width*(.5+x/256),y:height*(.5+z/256)}})
      await status.getByText(new RegExp((mobile?'Built ':'Gebaut ')+n+'$')).waitFor({timeout:4000})
    }
    await place(42,33,1)
    await place(42,33,1)
    await page.selectOption('#structure','1')
    await page.fill('#angle','88.75')
    await place(-68,4,2)
    await page.selectOption('#structure','0')
    let n=2
    for(const x of [-9,9]){
      await page.fill('#angle',String(Math.sign(x)*90))
      for(let j=0;j<8;j++)await place(x,-25-j*12,++n)
    }
    const rect=await map.boundingBox()
    await page.mouse.move(rect.x+width*.73,rect.y+height*.65)
    assert.match(await status.textContent(),mobile?/Clear to build/:/Bau möglich/)
    assert.ok(await page.evaluate(()=>document.querySelector('dialog').scrollWidth<=document.querySelector('dialog').clientWidth))
    await page.screenshot({path:'build/planet-atlas/district'+(mobile?'-mobile':'')+'.png'})
    await page.click('#leave')
    await page.click('#plan')
    await status.getByText(mobile?/Built 0/:/Gebaut 0/).waitFor()
    await page.click('#leave')
  }
  assert.deepEqual(errors,[])
  console.log(count,'placements across',layouts.length,'districts agree across Rust, browser WASM and Axum. Desktop and mobile planner passed.')
}finally{await browser.close()}
