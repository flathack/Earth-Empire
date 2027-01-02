// Time from a move order to the first visible metre (#643), on both map
// shapes. Run against a server with EARTH_PACE=reference.
import assert from 'node:assert/strict'
import {launch} from '../tools/bench/launch.js'

const browser=await launch(process.env.GPU?'hardware':'software')
const base=process.env.EARTH_URL??'http://127.0.0.1:8080'
try{
  const page=await browser.newPage()
  await page.goto(base+'/planet.html')
  const run=(path,open,parse)=>page.evaluate(async([path,open,parse])=>{
    const read=new Function('m','me','return '+parse)
    const ws=new WebSocket(new URL(path,location.href.replace(/^http/,'ws')))
    const frames=[],started=performance.now()
    let state,wake,config,fail
    const failed=new Promise((_,reject)=>{fail=reject;setTimeout(reject,45000,Error('Timeout '+path))})
    ws.onmessage=({data})=>{try{
      const m=JSON.parse(data)
      if(m.type==='welcome'||m.tickMs)config=m
      if(m.rejected||m.type==='error')throw Error(data)
      const next=read(m,config)
      if(!next)return
      state=next
      frames.push([performance.now(),next.tick,next.hold])
      wake?.()
    }catch(error){fail(error)}}
    await new Promise(done=>{ws.onopen=done})
    ws.send(JSON.stringify(open))
    const until=async test=>{while(!state||!test())await Promise.race([failed,new Promise(done=>{wake=done})])}
    await until(()=>state.tick>2)
    const delays=[]
    for(let i=0;i<8;i++){
      // Different moments between two regular steps.
      await new Promise(done=>setTimeout(done,1700+i*57))
      const before=JSON.stringify(state.at),sent=performance.now(),[x,z]=[(i%2?1:-1)*3,2]
      ws.send(JSON.stringify(state.move(x,z,i)))
      await until(()=>JSON.stringify(state.at)!==before)
      delays.push(Math.round(performance.now()-sent))
    }
    await new Promise(done=>setTimeout(done,3000))
    const first=frames[2],last=frames.at(-1)
    ws.close()
    return {delays,pace:(last[0]-first[0])/(last[1]-first[1]),holds:frames.slice(3).map(f=>f[2])}
  },[path,open,parse])
  const results=await Promise.all([
    run('/planet-match',{v:1,seed:42,radius:2048,epoch:1,profile:'AoC',solo:true},`m.player&&(()=>{
      const e=m.entities.find(e=>e.kind==='Villager'&&e.owner===m.player.seat)
      return {tick:m.tick,hold:m.hold,at:e.up,move(x,z){
        const u=e.up,l=Math.hypot(u[0],u[1]),east=[-u[1]/l,u[0]/l,0],t=u.map((v,i)=>v+east[i]*x/2048),n=Math.hypot(...t)
        return {Move:{unit_id:e.id,body_id:m.player.viewed_body??m.body??0,target_up:t.map(v=>v/n)}}
      }}
    })()`),
    run('/ws',{type:'join',room:'delay-'+Date.now(),solo:true,settings:{profile:'AoC'}},`m.type==='state'&&(()=>{
      const e=m.game.entities.find(e=>e.type==='villager'&&e.owner===me.player)
      return {tick:m.game.tick,hold:m.hold,at:[e.x,e.z],move:(x,z,i)=>({type:'command',player:me.player,seq:i+1,tick:m.game.tick,rules:me.rules,cmd:{type:'move',ids:[e.id],x:e.x+x,z:e.z+z}})}
    })()`)
  ])
  for(const [i,{delays,pace,holds}] of results.entries()){
    console.log(['Kugel','Rechteck'][i],delays.join(' '),'ms, Takt',pace.toFixed(0),'ms')
    const sorted=delays.toSorted((a,b)=>a-b)
    assert(sorted[4]<160,'median '+sorted[4])
    assert(sorted[7]<300,'longest '+sorted[7])
    // Borrowed time is paid back, the match is not any faster.
    assert(pace>455&&pace<535,'pace '+pace)
    assert(holds.every(h=>h>300&&h<=1130),holds.join())
  }
}finally{await browser.close()}
