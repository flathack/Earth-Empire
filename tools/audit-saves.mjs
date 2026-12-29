// Rehearse a server upgrade on private copies. Never log room names or contents.
import {mkdtempSync,readFileSync,readdirSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {isDeepStrictEqual} from 'node:util'
import {spawnSync} from 'node:child_process'
import {checkSave,encodeMatch,saveMatch,version} from '../src/saves.js'
import {checksum,replay} from '../src/replay.js'

const folder=process.argv[2]
if(!folder||process.argv.length!==3)throw Error('Usage: node tools/audit-saves.mjs DIRECTORY')
const files=readdirSync(folder,{withFileTypes:true})
  .filter(entry=>entry.isFile()&&/\.json(?:\.auto-[1-3])?$/.test(entry.name))
if(!files.length)throw Error('No saves found')
const counts={total:files.length,verified:0,noReplay:0,zeroTick:0,failed:0}
const scratch=mkdtempSync(join(tmpdir(),'earth-audit-'))
const copy=join(scratch,'copy.json')
try{
  const host=process.env.EARTH_TEST_WEB
  for(const entry of files){
    try{
      const data=JSON.parse(readFileSync(join(folder,entry.name),'utf8'))
      checkSave(data)
      const {format,...payload}=data
      saveMatch(copy,data)
      const reference=readFileSync(copy,'utf8')
      if(host){
        // Run the same command protocol as the simulation against a private
        // temporary Rust directory. Never pass save contents via argv.
        const next=encodeMatch(data)
        const input=[{register:['copy',JSON.stringify(data)]},
          {commit:['copy',JSON.stringify(next.payload),JSON.stringify(next.format),false]},
          {read:['copy']},{remove:['copy']}].map(op=>JSON.stringify(op)+'\n').join('')
        const {status,stdout}=spawnSync(host,['--audit-store'],{input,maxBuffer:Buffer.byteLength(input)+4096})
        if(status!==0)throw Error('Storage audit failed')
        let offset=0
        for(const expected of [null,null,reference,true]){
          const size=stdout.readUInt32BE(offset)
          offset+=4
          const reply=JSON.parse(stdout.toString('utf8',offset,offset+size))
          if(reply.value!==expected)throw Error('Native save mismatch')
          offset+=size
        }
        if(offset!==stdout.length)throw Error('Unexpected storage response')
      }
      const loaded=JSON.parse(reference)
      checkSave(loaded)
      const {format:manifest,...restored}=loaded
      if(!manifest||!isDeepStrictEqual(restored,{...payload,version}))throw Error('Migration mismatch')
      if(!loaded.replay)counts.noReplay++
      else if(loaded.game.tick===0)counts.zeroTick++
      else{
        const end=replay(loaded.replay,loaded.game.tick)
        if(checksum(end)!==checksum(loaded.game))throw Error('Replay mismatch')
        counts.verified++
      }
    }catch{
      counts.failed++
      process.exitCode=1
    }
  }
}finally{
  rmSync(scratch,{recursive:true,force:true})
}
console.log(JSON.stringify(counts))
