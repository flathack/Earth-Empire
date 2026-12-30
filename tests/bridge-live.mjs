// Two independent browser sessions per profile exercise the deployed socket
// protocol. The traffic UI test covers selection, gestures and rejoining.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--disable-gpu']})
async function trial(profile,late){
  const room='cross-'+profile+'-'+Date.now()
  const pages=[await browser.newPage(),await browser.newPage()]
  try{
    for(const [seat,page] of pages.entries()){
      await page.goto(origin+'/health')
      const player=await page.evaluate(({room,profile})=>new Promise((resolve,reject)=>{
        const socket=new WebSocket('/ws')
        const timer=setTimeout(()=>reject(Error('join timeout')),10000)
        window.historyByTick={}
        let welcome
        socket.onopen=()=>socket.send(JSON.stringify({type:'join',room,settings:{profile}}))
        socket.onmessage=({data})=>{
          const p=JSON.parse(data)
          if(p.type==='error'){window.failure=p.message;reject(Error(p.message));return}
          if(p.type==='welcome')welcome=p
          if(p.type!=='state')return
          const {player,lastSeq,rules}=welcome
          const {entities,tick,settings}=p.game
          if(settings.profile!==profile)return reject(Error('wrong profile'))
          const group=entities.filter(e=>e.owner===player&&e.type==='villager')
          window.historyByTick[tick]=group
          window.startMarch=()=>socket.send(JSON.stringify({type:'command',player,tick,rules,seq:lastSeq+1,
            cmd:{type:'move',ids:group.map(e=>e.id),x:0,z:player?10:-10}}))
          clearTimeout(timer)
          resolve(player)
        }
      }),{room,profile})
      assert.equal(player,seat)
    }
    await pages[0].evaluate(()=>window.startMarch())
    if(late)await pages[0].waitForFunction(()=>Object.values(window.historyByTick).some(group=>
      group.some(e=>Math.abs(e.z)<4.2)),null,{timeout:10000})
    await pages[1].evaluate(()=>window.startMarch())
    const histories=await Promise.all(pages.map(async(page,seat)=>{
      await page.waitForFunction(side=>window.failure||Object.values(window.historyByTick).some(group=>
        group.length===4&&group.every(e=>!e.order&&e.z*side>7)),seat?1:-1,{timeout:22000})
      return page.evaluate(()=>{
        if(window.failure)throw Error(window.failure)
        return window.historyByTick
      })
    }))
    let together=0,extended=false,split=false
    for(const [tick,a] of Object.entries(histories[0])){
      const b=histories[1][tick]
      if(!b)continue
      const all=a.concat(b)
      assert.equal(all.length,8)
      if([a,b].every(group=>group.some(e=>Math.abs(e.z)<4)))together++
      extended||=all.some(e=>e.order?.extendedExit===true)
      split||=all.some(e=>e.order?.lane&&e.order.wideLane===undefined)
      for(const [i,e] of all.entries()){
        assert.ok(Math.abs(e.z)>=4||Math.abs(e.x)<5)
        for(const other of all.slice(0,i))assert.ok(Math.hypot(e.x-other.x,e.z-other.z)>=.7-1e-8)
      }
    }
    assert.ok(together>0)
    assert.ok(split)
    assert.equal(extended,late)
    for(const history of histories){
      const orders=Object.values(history).find(group=>group.every(e=>e.order?.lane))
      const final=Object.values(history).at(-1)
      for(const e of final){
        const {order}=orders.find(other=>other.id===e.id)
        assert.ok(Math.hypot(e.x-order.x,e.z-order.z)<.011)
      }
    }
    console.log(room,{together,extended,split})
  }finally{await Promise.all(pages.map(p=>p.close()))}
}
try{await Promise.all([trial('EE',false),trial('AoC',true)])}
finally{await browser.close()}
