// Run on a Linux desktop with a running Dawn to Orbit container.
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {mkdir,readFile,readdir,writeFile} from 'node:fs/promises'

const label='firefox-timeout-'+process.pid
const folder='build/bench/'+label
await mkdir(folder,{recursive:true})
await writeFile(folder+'/report.json','{"stale":true}')
const env={...process.env,PROFILE_BROWSER:'firefox',PROFILE_LABEL:label,PROFILE_HEADED:'1',
  PROFILE_TIMEOUT_MS:'100',PROFILE_FRAMES:'180'}
const result=spawnSync(process.execPath,['tools/profile.mjs'],{env,encoding:'utf8',timeout:60000})
assert.ifError(result.error)
assert.equal(result.status,1,result.stderr)
assert.ok(!(await readdir(folder)).includes('report.json'))
const failure=JSON.parse(await readFile(folder+'/failure.json','utf8'))
assert.equal(failure.stage,'normal')
assert.equal(failure.completed,0)
assert.equal(failure.limit,100)
assert.equal(failure.software,false)
assert.match(failure.error,/firefox normal exceeded 100 ms/)
console.log(folder,failure.error)
