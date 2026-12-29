import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader']})
const url=(process.env.EARTH_URL||'http://127.0.0.1:8080')+'/?room=test-'+Date.now()
const errors=[]
async function join(){
  const page=await browser.newPage({viewport:{width:1152,height:720}})
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
  page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text())}})
  await page.goto(url+(process.env.LITE?'&lite':''))
  await page.locator('#status').getByText(/online/).waitFor()
  return page
}
try{
  const a=await join()
  await a.screenshot({path:'build/river.png'})
  const b=await join()
  await a.getByText('Spieler 1 · 2/2 online').waitFor()
  await b.getByText('Spieler 2 · 2/2 online').waitFor()
  await a.getByRole('button',{name:/Handaxt/}).click()
  await a.locator('#stock').getByText('1100').waitFor()
  await b.reload()
  await b.getByText('Spieler 2 · 2/2 online').waitFor()
  await a.getByRole('button',{name:/Handaxt/}).waitFor({state:'detached'})
  await b.close()
  await a.locator('#room').click()
  await a.locator('#solo').click()
  await a.getByText('Einzelspieler · gegen Computer').waitFor()
  await a.getByRole('button',{name:/Bürger/}).click()
  await a.locator('#stock').getByText('1150').waitFor()
  await a.locator('#room').click()
  await a.locator('#language').click()
  await a.getByText('Single player · against computer').waitFor()
  await a.getByRole('button',{name:/Citizen/}).waitFor()
  assert.deepEqual(errors,[])
  console.log('Two browser contexts joined, researched and reconnected')
}finally{await browser.close()}
