// One Chromium process per configuration. Only retain specific driver signals
// from Playwright's stderr, never the full local browser command line.
import {graphicsResult} from './graphics-result.mjs'
import {spawnSync} from 'node:child_process'
import {readFile,rm,writeFile} from 'node:fs/promises'

const control=process.argv[2]==='--control'
if(process.argv.length!==(control?3:2))throw Error('Usage: node tools/bench-radv.mjs [--control]')
const report=control?'build/radv-control.json':'build/radv.json'
const runs=[]
async function run(label,angle='',off=false,readback=false){
  const town=label==='town',pair=!town&&label!=='full'
  const dir=(control?'radv-control-':'radv-')+label
  const path=town?'build/terrain/'+dir+'/graphics.json':'build/people/'+dir+'/metrics.json'
  await rm(path,{force:true})
  const env={...process.env,DEBUG:'pw:browser',GPU:'1',REQUIRE_AMD:'1',GPU_ICD:'',
    TERRAIN_FROM_ANGLE:control?'1':'',PEOPLE_PAIR:pair?'1':'',PEOPLE_READBACK:readback?'1':'',PEOPLE_ANGLE:angle,NO_COMPOSITOR:off?'1':''}
  const child=spawnSync(process.execPath,[town?'tests/terrain.mjs':'tools/bench-people.mjs',dir],
    {env,encoding:'utf8',timeout:120000})
  const data=JSON.parse(await readFile(path,'utf8').catch(()=>'{ "complete": false }'))
  const {device,compositing,webgl,events,stage,chromium,args}=data
  const driverLost=/VK_ERROR_DEVICE_LOST/i.test(child.stderr)
  const gpuExit=/GPU process exited unexpectedly/i.test(child.stderr)
  const {ok,failures,results}=graphicsResult(label,data,{status:child.status,driverLost,gpuExit})
  runs.push({label,ok,failures,chromium,args,device,angle:data.angle,compositing,webgl,events,stage,driverLost,gpuExit,results})
  console.log(label,ok?'ok':'failed',stage,device,compositing,webgl)
  if(!ok){
    process.exitCode=1
    console.error(child.error?.message??child.stdout.slice(-300),events,{driverLost,gpuExit})
  }
  await writeFile(report,JSON.stringify(runs,null,2)+'\n')
}
if(control){
  await run('original-default-screenshot')
}else{
  for(const angle of ['vulkan','gl','']){
    for(const off of [false,true])for(const readback of [false,true]){
      const label=[angle||'original',off?'flag':'default',readback?'canvas':'screenshot'].join('-')
      await run(label,angle,off,readback)
    }
  }
}
await run('full')
await run('town')
