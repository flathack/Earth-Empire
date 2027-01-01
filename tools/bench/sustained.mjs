// One JSON line per profile and run. Refuse comparisons across different
// client configurations or different sequences of visible game states.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

const files=process.argv.slice(2)
assert.ok(files.length,'Pass one or more ARMY_SUSTAINED browser reports')
const baseline=new Map(),rows=[]
function quantile(values,fraction){
  assert.ok(values.length&&values.every(v=>Number.isFinite(v)&&v>=0))
  return +values.toSorted((a,b)=>a-b)[Math.ceil(values.length*fraction)-1].toFixed(2)
}
function slowTicks(timings){
  assert.deepEqual(timings.map(t=>t.tick),Array.from({length:200},(_,i)=>i+1))
  assert.deepEqual(timings.filter(t=>t.encodeMs>0&&t.commitMs>0).map(t=>t.tick),[100,200])
  return timings.filter(t=>t.tick%100===0||t.totalMs>100).map(t=>{
    const row={tick:t.tick}
    for(const key of ['totalMs','simulationMs','checkpointMs','encodeMs','commitMs','storeMs','viewMs','jsonMs','handoffMs']){
      if(key==='storeMs'&&t[key]===undefined)continue // baseline before the Rust timer
      assert.ok(Number.isFinite(t[key])&&t[key]>=0)
      row[key]=+t[key].toFixed(2)
    }
    if(t.tick%100===0&&t.storeMs!==undefined)assert.ok(t.storeMs>0&&t.storeMs<=t.commitMs)
    return row
  })
}
for(const [index,path] of files.entries()){
  const data=JSON.parse(readFileSync(path,'utf8'))
  assert.deepEqual(data.map(x=>x.profile),['EE','AoC'])
  for(const run of data){
    const {profile,wireHash,graphics,simMs,tickMs,pressure,memory,image}=run
    const {width,height,gpu,chromium,cap,intervals,binaryFrames,textFrames}=graphics
    const config={width,height,gpu,chromium,cap,wireHash}
    if(!index)baseline.set(profile,config)
    assert.deepEqual(config,baseline.get(profile),path+' '+profile)
    assert.match(wireHash,/^[0-9a-f]{64}$/)
    const count=run.timings?200:100
    assert.deepEqual([run.clients,run.frames,binaryFrames+textFrames,simMs.length,tickMs.length],[7,7*count,count,count,count])
    assert.deepEqual(pressure,Array.from({length:count/25},(_,i)=>({tick:(i+1)*25,visible:2048,damaged:2048})))
    rows.push({run:index+1,profile,image,...config,frames:intervals.length+1,
      ...(run.timings?{phases:slowTicks(run.timings)}:{}),
      fps:+(1000*intervals.length/intervals.reduce((a,b)=>a+b,0)).toFixed(2),
      frameMs:[.5,.95,.99].map(q=>quantile(intervals,q)),simP95:quantile(simMs,.95),
      tickP95:quantile(tickMs,.95),maxTickMs:quantile(tickMs,1),autosaveMs:+tickMs.at(-1).toFixed(2),
      over100:tickMs.flatMap((ms,i)=>ms>100?[i+1]:[]),peakMiB:Math.round(Math.max(...memory)/1048576)})
  }
}
for(const row of rows)console.log(JSON.stringify(row))
