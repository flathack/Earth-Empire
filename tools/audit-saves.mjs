// Rehearse a server upgrade on private copies. Never log room names or contents.
import {mkdtempSync,readFileSync,readdirSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {isDeepStrictEqual} from 'node:util'
import {checkSave,saveMatch,version} from '../src/saves.js'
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
  for(const entry of files){
    try{
      const data=JSON.parse(readFileSync(join(folder,entry.name),'utf8'))
      checkSave(data)
      const {format,...payload}=data
      saveMatch(copy,data)
      const loaded=JSON.parse(readFileSync(copy,'utf8'))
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
