import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'

const root=process.env.EARTH_URL||'http://127.0.0.1:8080'
const keys=['fighter','conscript','flaming','heal','malaria','plague','volcano','hurricane','fighterUpgrade','dispatch','recall']
const dir='build/ability-art'
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
try{
  const page=await browser.newPage({viewport:{width:1280,height:720}})
  await page.goto(root+'/health')
  await page.addStyleTag({url:root+'/style.css'})
  await page.addStyleTag({url:root+'/hud.css'})
  const coverage=await page.evaluate(async keys=>{
    const {actionArt}=await import('/action-art.js')
    const strip=new Image(),lock=new Image()
    strip.src='/ability-art.svg'
    lock.src='/command-lock.svg'
    await Promise.all([strip.decode(),lock.decode()])
    if(strip.naturalWidth!==keys.length*64||strip.naturalHeight!==64)throw Error('strip dimensions')
    const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true})
    canvas.width=strip.naturalWidth
    canvas.height=64
    ctx.drawImage(strip,0,0)
    const images=new Set()
    const counts=keys.map((key,i)=>{
      const tile=ctx.getImageData(i*64,0,64,64).data
      images.add(tile.join(','))
      return tile.filter((value,j)=>j%4===3&&value>=128).length
    })
    if(images.size!==keys.length)throw Error('duplicate drawing')
    document.body.innerHTML='<div id="sheet"><img src="/ability-art.svg" alt=""><div id="actions"></div></div>'
    const actions=document.getElementById('actions')
    for(const disabled of [false,true])for(const key of keys){
      const button=document.createElement('button')
      button.setAttribute('aria-label',key)
      actionArt(button,key)
      button.disabled=disabled
      actions.append(button)
    }
    return counts
  },keys)
  console.log('Opaque pixels',coverage)
  assert.ok(Math.min(...coverage)>450)
  // Show the atlas and both button states without hiding the native control.
  await page.addStyleTag({content:`
    #sheet{width:max-content;padding:14px;container-type:normal;background:#172522}
    #sheet img{display:block;width:704px;margin:0 auto 10px}
    #sheet #actions{display:grid;grid-template-columns:repeat(11,64px);justify-content:center;justify-items:center;gap:6px 0;
      max-height:none;overflow:visible}
    #sheet #actions button{margin:0;padding:3px}
  `})
  for(const size of [28,22]){
    await page.locator('#sheet').evaluate((node,width)=>{
      node.style.width=width+'px'
      node.style.containerType='inline-size'
    },size===28?1120:764)
    const states=await page.locator('#actions button').evaluateAll(nodes=>nodes.map(button=>{
      const s=getComputedStyle(button,'::before')
      return {width:parseFloat(s.width),image:s.backgroundImage,
        offset:parseFloat(s.backgroundPositionX.split(',')[button.disabled?1:0])}
    }))
    assert.equal(states.length,keys.length*2)
    for(const [i,state] of states.entries()){
      assert.equal(state.width,size)
      assert.match(state.image,/ability-art\.svg/)
      assert.equal(state.image.includes('command-lock.svg'),i>=keys.length)
      assert.equal(state.offset,i%keys.length*10)
    }
    await page.locator('#sheet').screenshot({path:dir+'/'+size+'.png'})
  }
}finally{await browser.close()}
