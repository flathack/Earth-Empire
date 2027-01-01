// Requires compose.models.yaml and local packed town models for all four styles.
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {launch} from '../tools/bench/launch.js'

const base=process.env.EARTH_URL??'http://127.0.0.1:32944'
const browser=await launch(process.env.GPU?'hardware':'software')
const out='build/globe-buildings'
await mkdir(out,{recursive:true})
try{
  for(const [age,style] of [[3,0],[7,1],[10,2],[15,3]]){
    const host=await browser.newPage({viewport:{width:1600,height:900}})
    const guest=await browser.newPage()
    const errors=[],files=[]
    for(const page of [host,guest]){
      page.on('pageerror',e=>errors.push(e.message))
      page.on('response',r=>{
        if(r.url().includes('/model-preview/')&&r.url().endsWith('.glb')){
          if(!r.ok()||page===guest)errors.push(r.url())
          files.push(r.url())
        }
      })
    }
    await host.goto(base+'/planet.html?seed=42&startEpoch='+age+'#host')
    await host.waitForSelector('#invite[href]')
    const url=new URL(await host.getAttribute('#invite','href'))
    url.searchParams.set('modelle','0')
    await guest.goto(url.href)
    await guest.waitForSelector('#controls')
    const id='town-s'+style+'-continental'
    await host.waitForSelector('[data-kind="TownCentre"][data-asset="'+id+'"]',{state:'attached',timeout:60000})
    await host.waitForFunction(()=>document.querySelector('[data-kind="TownCentre"].modelled'))
    await host.waitForTimeout(500)
    await host.screenshot({path:out+'/town-'+style+'.jpg',quality:94})
    for(const name of [id,'lod1','lod2','lod3'])assert.ok(files.some(path=>path.endsWith('/'+id+'/'+name+'.glb')))
    assert.equal(await guest.locator('[data-asset]').count(),0)
    assert.deepEqual(errors,[])
    console.log(id,files.length,'GLBs, second client opted out')
    guest.once('dialog',d=>d.accept())
    await guest.click('#resign')
    await host.getByText('Sieg',{exact:true}).waitFor()
    await guest.close()
    await host.close()
  }
}finally{await browser.close()}
