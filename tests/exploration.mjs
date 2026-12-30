import assert from 'node:assert/strict'
import {presetBrowser} from './preset-browser.mjs'

await presetBrowser({power:'exploration',number:8,epoch:6,hints:{de:/Erkundung/,en:/Exploration/}},
  async({profile,lang,active,send,wait,workers,current,reload,snap})=>{
    const town=current().entities.find(e=>e.owner===0&&e.type==='town')
    const site=()=>current()?.entities.find(e=>e.owner===0&&e.buildTotal&&e.type!=='house')
    const explored=()=>current().vision[34*100+60]
    assert.equal(explored(),'0')
    await send({type:'train',kind:'villager',ids:[town.id]})
    await send({type:'build',kind:'settlement',ids:workers().map(w=>w.id),x:-17.125,z:8.625})
    await wait(()=>site()?.type==='settlement'&&!site().buildLeft&&workers().length===5)
    assert.equal(explored(),'0')
    await snap('before')
    await send({type:'populate',target:site().id,ids:workers().map(w=>w.id)})
    await wait(()=>site()?.type==='town')
    assert.equal(explored(),active?'1':'0')
    assert.ok(!current().entities.some(e=>e.owner===1&&e.type==='town'))
    await snap('after')
    await reload()
    assert.equal(explored(),active?'1':'0')
    console.log(profile,lang,'promotion, terrain and reload passed')
  })
