import assert from 'node:assert/strict'
import {presetBrowser} from './preset-browser.mjs'

await presetBrowser({power:'insurance',number:5,epoch:4,hints:{de:/Versicherung/,en:/Insurance/}},
  async({profile,lang,active,send,wait,workers,current,reload,snap})=>{
    const town=current().entities.find(e=>e.owner===0&&e.type==='town')
    const food=()=>current().players[0].food
    const before=food()
    const old=new Set(workers().map(e=>e.id))
    await send({type:'train',kind:'villager',ids:[town.id]})
    await wait(()=>workers().length===5)
    const recruit=workers().find(e=>!old.has(e.id))
    const paid=before-food()
    assert.ok(paid>0)
    assert.equal(recruit.insured,active?'villager':undefined)
    await reload()
    assert.equal(food(),before-paid)
    await send({type:'move',ids:[recruit.id],x:5,z:-12})
    await wait(()=>!workers().some(e=>e.id===recruit.id))
    const expected=before-paid+(active?Math.floor(paid/10):0)
    assert.equal(food(),expected)
    await snap('claim')
    await reload()
    assert.equal(food(),expected)
    console.log(profile,lang,'paid',paid,'recovered',food()+paid-before)
  })
