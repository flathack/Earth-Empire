// Each invocation owns both volumes. Only the restored copy sees the new host.
import {execFileSync} from 'node:child_process'
import {setTimeout as delay} from 'node:timers/promises'
import assert from 'node:assert/strict'

const docker=(...args)=>execFileSync('docker',args,{encoding:'utf8',timeout:45000}).trim()
const imageId=image=>docker('image','inspect','--format','{{.Id}}',image)
const mount=(volume,readonly=false)=>'type=volume,src='+volume+',dst=/data'+(readonly?',readonly':'')
const run=['run','--rm','--pull=never']

async function serve(image,volume,root,play){
  const id=docker('run','--detach','--pull=never','--publish','127.0.0.1::8080','--mount',mount(volume),image)
  try{
    const address=docker('port',id,'8080/tcp')
    assert.match(address,/^127\.0\.0\.1:\d+$/)
    const origin='http://'+address
    for(let i=0;;i++){
      try{
        const res=await fetch(origin+'/health',{signal:AbortSignal.timeout(1000)})
        if(res.ok&&(await res.json()).ok)break
      }catch{}
      if(i>=100)throw Error('Upgrade host did not become ready')
      await delay(100)
    }
    await play(origin)
    docker('stop','--time','20',id)
    assert.equal(docker('inspect','--format','{{.State.ExitCode}}',id),'0')
    // Inspect the persisted bytes only after graceful shutdown.
    docker('cp',id+':/data/.',root)
  }finally{docker('rm','-f',id)}
}

export function upgradeVolumes(previous,current){
  const old=imageId(previous),next=imageId(current)
  assert.notEqual(old,next,'Expected two different server images')
  const volumes=[]
  function allocate(){
    const volume=docker('volume','create')
    volumes.push(volume)
    return volume
  }
  const original=allocate()
  return {
    before:(root,play)=>serve(old,original,root,play),
    async resume(root,play){
      const restored=allocate()
      const source=['--mount',mount(original,true)]
      const target=['--mount',mount(restored)]
      // Keep the private archive in memory. The new server has no mount
      // pointing at the old data, even if restoration fails.
      const options={maxBuffer:64*1024*1024,timeout:45000}
      const archive=execFileSync('docker',[...run,...source,next,'tar','-C','/data','-cf','-','.'],options)
      execFileSync('docker',[...run,'-i',...target,next,'tar','-C','/data','-xf','-'],{...options,input:archive})
      const sums=['sh','-ec','cd /data && sha256sum ./*.json']
      const expected=docker(...run,...source,next,...sums)
      assert.ok(docker(...run,...target,next,...sums)===expected,'Restored saves differ')
      await serve(next,restored,root,play)
      assert.ok(docker(...run,...source,next,...sums)===expected,'Original saves changed')
    },
    close(){docker('volume','rm',...volumes)}
  }
}
