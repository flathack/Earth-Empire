import {execFileSync} from 'node:child_process'
import {copyFileSync} from 'node:fs'
import {join} from 'node:path'

const target='wasm32-unknown-unknown'
execFileSync('cargo',['build','--locked','--release','--target',target,'-p','earth-sim'],{stdio:'inherit'})
const metadata=JSON.parse(execFileSync('cargo',['metadata','--format-version=1','--no-deps']))
copyFileSync(join(metadata.target_directory,target,'release','earth_sim.wasm'),'web/earth_sim.wasm')
