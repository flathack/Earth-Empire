import {chromium} from 'playwright'
import assert from 'node:assert/strict'

const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try{
  for(const [file,lang,failures] of [['view.js','de',1],['main.js','en',2],['earth_sim.wasm','de',2]]){
    const page=await browser.newPage()
    page.setDefaultTimeout(60000)
    const room='startup-'+Date.now()
    let requests=0,sockets=0,joins=0
    page.on('websocket',socket=>{
      sockets++
      socket.on('framesent',({payload})=>{
        if(JSON.parse(payload).type==='join')joins++
      })
    })
    await page.route('**/'+file,route=>++requests<=failures?route.abort('connectionreset'):route.continue())
    await page.goto(origin+'/?room='+room+'&profile=AoC&lang='+lang+'&lite=1&fps=1')
    if(failures===2){
      const alert=page.locator('#lost')
      await alert.getByText(lang==='en'?'Could not load game files.':'Spieldateien konnten nicht geladen werden.').waitFor()
      await page.waitForTimeout(1400)
      assert.equal(requests,2)
      assert.equal(sockets,0)
      await alert.getByRole('button',{name:lang==='en'?'Try again':'Erneut versuchen'}).click()
    }
    await page.locator('#status').getByText(/online/).waitFor()
    const params=new URL(page.url()).searchParams
    assert.deepEqual([params.get('room'),params.get('profile'),params.get('lang')],[room,'AoC',lang])
    assert.equal(requests,failures+1)
    assert.equal(sockets,1)
    assert.equal(joins,1)
    assert.equal(await page.locator('#lost').isVisible(),false)
    assert.equal(await page.evaluate(()=>!!history.state?.earthRetry),false)
    await page.close()
    console.log(file,failures,'interrupted downloads, one join')
  }
}finally{await browser.close()}
