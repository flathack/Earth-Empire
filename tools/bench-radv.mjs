// One Chromium process per configuration. Only retain specific driver signals
// from Playwright's stderr, never the full local browser command line.
import {spawnSync} from 'node:child_process'
import {readFile,rm,writeFile} from 'node:fs/promises'

const runs=[]
async function run(label,angle='',off=false,readback=false){
  const town=label==='town',pair=!town&&label!=='full'
  const dir='radv-'+label
  const path=town?'build/terrain/'+dir+'/graphics.json':'build/people/'+dir+'/metrics.json'
  await rm(path,{force:true})
  const env={...process.env,DEBUG:'pw:browser',GPU:'1',REQUIRE_AMD:'1',GPU_ICD:'',
    PEOPLE_PAIR:pair?'1':'',PEOPLE_READBACK:readback?'1':'',PEOPLE_ANGLE:angle,NO_COMPOSITOR:off?'1':''}
  const child=spawnSync(process.execPath,[town?'tests/terrain.mjs':'tools/bench-people.mjs',dir],
    {env,encoding:'utf8',timeout:120000})
  const data=JSON.parse(await readFile(path,'utf8').catch(()=>'{ "complete": false }'))
  const {device,compositing,webgl,events,stage,chromium,args}=data
  const driverLost=/VK_ERROR_DEVICE_LOST/i.test(child.stderr)
  const gpuExit=/GPU process exited unexpectedly/i.test(child.stderr)
  const expected=angle==='gl'?/angle=opengl\)/:/angle=vulkan\)/
  const ok=child.status===0&&data.complete&&!driverLost&&!gpuExit&&expected.test(data.angle)
    &&(town||data.results.length===(pair?2:9))
  const results=data.results?.map(({count,distance,fps,p95})=>[count,distance,+fps.toFixed(2),+p95.toFixed(2)])
  runs.push({label,ok,chromium,args,device,angle:data.angle,compositing,webgl,events,stage,driverLost,gpuExit,results})
  console.log(label,ok?'ok':'failed',stage,device,compositing,webgl)
  if(!ok){
    process.exitCode=1
    console.error(child.error?.message??child.stdout.slice(-300),events,{driverLost,gpuExit})
  }
  await writeFile('build/radv.json',JSON.stringify(runs,null,2)+'\n')
}
for(const angle of ['vulkan','gl','']){
  for(const off of [false,true])for(const readback of [false,true]){
    const label=[angle||'original',off?'flag':'default',readback?'canvas':'screenshot'].join('-')
    await run(label,angle,off,readback)
  }
}
await run('full')
await run('town')
