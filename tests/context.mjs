import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage({viewport:{width:800,height:600}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto((process.env.EARTH_URL||'http://127.0.0.1:8080')+'/?lite&room=context-'+Date.now())
  await page.locator('#status').getByText(/online/).waitFor({state:'attached'})
  await page.evaluate(()=>{
    window.loss=document.getElementById('world').getContext('webgl2').getExtension('WEBGL_lose_context')
    window.loss.loseContext()
  })
  await page.locator('#lost').waitFor()
  assert.equal(await page.locator('#actions').evaluate(el=>el.inert),true)
  await page.evaluate(()=>window.loss.restoreContext())
  await page.locator('#lost').waitFor({state:'hidden'})
  await page.getByRole('button',{name:/Bürger/}).click()
  await page.locator('#stock').getByText('1150').waitFor()
  assert.deepEqual(errors,[])
  console.log('Context recovered and command accepted')
}finally{await browser.close()}
