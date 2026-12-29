import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']})
try{
  const page=await browser.newPage({viewport:{width:1280,height:800}})
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  const url=process.env.EARTH_URL||'http://127.0.0.1:8080'
  await page.goto(url+'/?room=fields-'+Date.now()+'&stock=deathmatch')
  await page.getByText('Spieler 1 · 1/2 online').waitFor()
  await page.mouse.move(493,283)
  await page.mouse.down()
  await page.mouse.move(665,377)
  await page.mouse.up()
  await page.screenshot({path:'build/field-workers.png'})
  await page.getByRole('button',{name:/^Kornspeicher/}).click({timeout:5000})
  await page.mouse.click(830,351)
  await page.locator('#stock').getByText('14875').waitFor({timeout:5000})
  await page.waitForTimeout(8000)
  await page.getByRole('button',{name:/^Feld/}).click()
  await page.mouse.click(938,330)
  await page.locator('#stock').getByText('14825').waitFor({timeout:5000})
  await page.locator('#stock').getByText('15010').waitFor({timeout:25000})
  await page.screenshot({path:'build/field.png'})
  assert.deepEqual(errors,[])
  console.log('Granary and field built through pointer input. First delivery received.')
}catch(e){
  await browser.contexts()[0]?.pages()[0]?.screenshot({path:'build/field-error.png'})
  throw e
}finally{await browser.close()}
