import assert from 'node:assert/strict'
import {barracksOptions,defaultTroop,startUpgrades} from '../web/army.js'

const url=new URL('/planet-match',process.env.EARTH_URL||'http://127.0.0.1:8080')
url.protocol=url.protocol==='https:'?'wss:':'ws:'
async function compare(profile,epoch){
  const p={epoch,upgrades:startUpgrades(profile,epoch)}
  const {train,upgrade}=barracksOptions(profile,p)
  const quote=(u,upgrade=false)=>{
    const {ticks,price}=upgrade?u.upgrade:u
    return {object:u.object,upgrade,ticks,price}
  }
  const expected=[...train.map(u=>quote(u)),...upgrade.map(u=>quote(u,true))]
  const ws=new WebSocket(url)
  try{
    await new Promise((resolve,reject)=>{
      ws.onerror=reject
      ws.onclose=()=>reject(Error('Room closed before first frame'))
      ws.onopen=()=>ws.send(JSON.stringify({v:1,seed:42,profile,epoch,solo:true}))
      let checked=false
      ws.onmessage=({data})=>{
        const msg=JSON.parse(data)
        assert.ok(!msg.rejected,JSON.stringify(msg.rejected))
        if(msg.training){
          const actual=msg.training.filter(o=>o.sites.includes('Barracks')).map(({object,upgrade,ticks,cost})=>({
            object,upgrade,ticks,price:Object.fromEntries(Object.entries(cost).filter(([,n])=>n))
          }))
          assert.deepEqual(actual,expected,profile+' '+epoch)
          checked=true
        }
        if(msg.player&&checked){
          assert.equal(msg.entities.find(e=>e.kind==='Soldier'&&e.owner===0).troop,defaultTroop(profile,p).object)
          ws.send(JSON.stringify('Resign'))
          resolve()
        }
      }
    })
  }finally{ws.close()}
}
for(const profile of ['EE','AoC'])for(let epoch=1;epoch<=(profile==='EE'?14:15);epoch++)await compare(profile,epoch)
console.log('Barracks and initial troops match all 29 rectangular starts')
