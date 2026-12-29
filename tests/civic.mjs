import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']})
const dir='build/civic'
await mkdir(dir,{recursive:true})
try{
  const page=await browser.newPage({viewport:{width:1280,height:800}})
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  const base=(process.env.EARTH_URL||'http://127.0.0.1:8080')+'/?stock=deathmatch&room=civic-'+Date.now()
  const button=name=>page.getByRole('button',{name})
  async function selectWorkers(){
    await page.mouse.move(490,290)
    await page.mouse.down()
    await page.mouse.move(670,405,{steps:6})
    await page.mouse.up()
  }
  await page.goto(base)
  await page.getByText('Spieler 1 · 1/2 online').waitFor()
  await page.mouse.click(545,330,{button:'right'})
  await button('Sammelpunkt löschen').waitFor({timeout:4000})
  for(let i=0;i<6;i++)await button(/^Bürger ·/).click()
  await page.locator('#population').getByText(/12\/200/).waitFor({timeout:45000})
  await page.waitForTimeout(3000)
  await selectWorkers()
  await page.screenshot({path:dir+'/workers.png'})
  await button('Besiedeln').click({timeout:4000})
  await page.mouse.click(620,433)
  await page.keyboard.press('Space')
  await page.locator('#name').getByText('Hauptstadt').waitFor({timeout:8000})
  await page.locator('#info').getByText(/15\/50/).waitFor({timeout:4000})
  await page.mouse.wheel(0,-500)
  await page.screenshot({path:dir+'/capital.png'})
  await page.reload()
  await page.locator('#name').getByText('Hauptstadt').waitFor()
  await button(/^Bürger ·/).click()
  await page.locator('#population').getByText(/2 \+1\/200/).waitFor({timeout:4000})
  await page.goto(base+'-outpost')
  await page.getByText('Spieler 1 · 1/2 online').waitFor()
  await selectWorkers()
  await button(/^Siedlung ·/).click()
  await page.mouse.click(280,399)
  await page.locator('#stock').getByText(/14900/).waitFor({timeout:4000})
  await page.mouse.click(280,399)
  await page.locator('#info').getByText(/Besetzung 0\/5/).waitFor({timeout:16000})
  await page.screenshot({path:dir+'/settlement.png'})
  assert.deepEqual(errors,[])
  console.log('Settlement, capital upgrade, released population and production after reload passed')
}catch(err){
  await browser.contexts()[0]?.pages()[0]?.screenshot({path:dir+'/failure.png'})
  throw err
}finally{await browser.close()}
