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
    assert.deepEqual([run.clients,run.frames,binaryFrames+textFrames,simMs.length,tickMs.length],[7,700,100,100,100])
    assert.deepEqual(pressure,[25,50,75,100].map(tick=>({tick,visible:2048,damaged:2048})))
    rows.push({run:index+1,profile,image,...config,frames:intervals.length+1,
      fps:+(1000*intervals.length/intervals.reduce((a,b)=>a+b,0)).toFixed(2),
      frameMs:[.5,.95,.99].map(q=>quantile(intervals,q)),simP95:quantile(simMs,.95),
      tickP95:quantile(tickMs,.95),maxTickMs:quantile(tickMs,1),autosaveMs:+tickMs.at(-1).toFixed(2),
      over100:tickMs.flatMap((ms,i)=>ms>100?[i+1]:[]),peakMiB:Math.round(Math.max(...memory)/1048576)})
  }
}
for(const row of rows)console.log(JSON.stringify(row))
