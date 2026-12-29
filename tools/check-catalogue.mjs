import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {catalogue,compareLinks} from './catalogue.mjs'
const data=['EE','AoC'].map(catalogue)
execFileSync('cargo',['run','--quiet','--locked','--manifest-path','tools/rules/Cargo.toml'],{
  input:JSON.stringify(data),stdio:['pipe','inherit','inherit'],
})
const file=process.argv[2]
if(file){
  const {database,conversion}=JSON.parse(readFileSync(file,'utf8'))
  const diff=compareLinks(database,conversion)
  console.log(JSON.stringify(diff,null,2))
  if(diff.differences.length)process.exitCode=1
}else console.log('Conversion check skipped. Use tools/audit-gold.py for the private installation.')
