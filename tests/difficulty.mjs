import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'

const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--enable-unsafe-swiftshader']})
const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const room='levels-'+Date.now()
const dir='build/ai'
const errors=[]
async function page(){
  const p=await browser.newPage({viewport:{width:1366,height:768}})
  p.setDefaultTimeout(60000)
  p.on('pageerror',e=>errors.push(e.message))
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  return p
}
const preference=p=>p.evaluate(()=>localStorage.getItem('ai-difficulty'))
try{
  await mkdir(dir,{recursive:true})
  const a=await page(),b=await page()
  const select='[name=difficulty]'
  await a.goto(origin+'/?room='+room+'-entry')
  await a.locator('#status').getByText(/online/).waitFor()
  await a.click('#room')
  assert.equal(await a.inputValue(select),'medium')
  await a.selectOption('[name=profile]','AoC')
  await a.selectOption(select,'hard')
  await a.screenshot({path:dir+'/difficulty.png'})
  await a.click('#solo')
  await a.locator('#ai-difficulty').getByText('Computer · Schwer').waitFor()
  assert.equal(await preference(a),'hard')
  const url=new URL(a.url())
  const solo=url.searchParams.get('room')
  url.searchParams.set('difficulty','easy')
  await a.goto(url.href)
  await a.locator('#ai-difficulty').getByText('Computer · Schwer').waitFor()
  await a.click('#room')
  await a.click('#language')
  await a.locator('#ai-difficulty').getByText('Computer · Hard').waitFor()
  await a.screenshot({path:dir+'/hard.png'})
  await b.goto(origin+'/?room='+room+'&lobby=1&count=3&difficulty=easy')
  await b.locator('#waiting-settings').getByText(/Computer · Leicht/).waitFor()
  await b.selectOption('[data-slot="2"]','computer')
  await b.waitForSelector('[data-team="2"]')
  await a.goto(await b.inputValue('#invite'))
  await a.locator('#waiting-settings').getByText(/Computer · Easy/).waitFor()
  assert.equal(await preference(a),'hard')
  assert.equal(await preference(b),null)
  await a.click('#ready')
  await b.click('#ready')
  await b.click('#start-match')
  await a.locator('#ai-difficulty').getByText('Computer · Easy').waitFor()
  await b.locator('#ai-difficulty').getByText('Computer · Leicht').waitFor()
  await a.click('#room')
  assert.equal(await a.inputValue(select),'hard')
  assert.deepEqual(errors,[])
  console.log(solo,room,'difficulty defaults, language, solo restore, preferences and lobby override passed')
}finally{await browser.close()}
