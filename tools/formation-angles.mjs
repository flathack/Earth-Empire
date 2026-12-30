// Freeze the legacy V8 trigonometry used at 6ff9377. No per-match generation.
// A ring of n members uses 2n+1 doubles starting at index n²-4.
import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const path=new URL('../crates/earth-sim/src/march/rings.f64le',import.meta.url)
const data=Buffer.alloc((54**2-4)*8)
let offset=0
for(let n=2;n<=53;n++){
  offset=data.writeDoubleLE(Math.sin(Math.PI/n),offset)
  for(let i=0;i<n;i++){
    const angle=2*Math.PI*i/n
    offset=data.writeDoubleLE(Math.sin(angle),offset)
    offset=data.writeDoubleLE(Math.cos(angle),offset)
  }
}
assert.equal(offset,data.length)
if(process.argv.includes('--write'))writeFileSync(path,data)
else assert.ok(data.equals(readFileSync(path)),'ring values differ from the recorded runtime')
