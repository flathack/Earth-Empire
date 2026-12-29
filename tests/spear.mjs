import {chromium} from 'playwright'
import assert from 'node:assert/strict'

// Both seats use the public WebSocket. No injected game state or test endpoint.
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
try{
  const page=await browser.newPage()
  await page.goto(new URL('/health',process.env.EARTH_URL||'http://127.0.0.1:8080').href)
  const results=await page.evaluate(()=>Promise.all(['EE','AoC'].map(profile=>
    new Promise((resolve,reject)=>{
      const room='spear-'+profile+'-'+Date.now()
      const sockets=[]
      const timeout=setTimeout(()=>end(null,'duel timeout: '+profile),30000)
      function end(result,error){
        clearTimeout(timeout)
        for(const socket of sockets)socket.close()
        if(error)reject(Error(error))
        else resolve(result)
      }
      for(let seat=0;seat<2;seat++){
        const ws=new WebSocket('/ws')
        sockets.push(ws)
        let player,rules,seq=0,training=false,moving=false,attacking=false
        ws.onopen=()=>ws.send(JSON.stringify({type:'join',room,settings:{profile,startEpoch:2}}))
        ws.onmessage=({data})=>{
          const message=JSON.parse(data)
          if(message.type==='error')return end(null,message.message)
          if(message.type==='welcome'){player=message.player;rules=message.rules;seq=message.lastSeq;return}
          if(message.type!=='state')return
          const {entities,tick}=message.game
          function order(entity,cmd){
            ws.send(JSON.stringify({type:'command',player,tick,seq:++seq,rules,
              cmd:{ids:[entity.id],...cmd}}))
          }
          if(player===1&&!training){
            order(entities.find(e=>e.owner===player&&e.type==='barracks'),{type:'train',kind:'clubman'})
            training=true
          }
          const fighter=entities.find(e=>e.owner===player&&e.unit===(player?'clubman':'spearman'))
          if(!fighter)return
          if(!moving){
            order(fighter,{type:'move',x:0,z:player?-0.5:0.5})
            moving=true
          }
          if(player===1&&fighter.hp<fighter.maxHp)
            return end({profile,loss:fighter.maxHp-fighter.hp,tick})
          const target=entities.find(e=>e.owner===1&&e.unit==='clubman')
          if(player===0&&!attacking&&target){
            order(fighter,{type:'attack',target:target.id})
            attacking=true
          }
        }
      }
    })
  )))
  for(const result of results){
    assert.equal(result.loss,22,result.profile)
    console.log(result)
  }
}finally{await browser.close()}
