// Local, read-only reference check using the private archive reader and dclimplode.
// PYTHON=/path/to/python node tools/check-deer.mjs "/path/to/Empire Earth Gold"
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'

if (!process.argv[2]) throw Error('Pass the local Gold Edition installation directory.')
const reader=String.raw`
import json, struct, sys
from pathlib import Path
from auswertung import database, label

def deer(folder, width):
    with (Path(sys.argv[1])/folder/'Data/data.ssa').open('rb') as f:
        objects=database(f,b'objects')
    count,=struct.unpack_from('<I',objects)
    if len(objects)!=4+count*width:
        raise ValueError('Unexpected object record size')
    matches=[i for i in range(count) if label(objects,4+i*width)=='Res - Deer']
    if len(matches)!=1:
        raise ValueError('Expected exactly one deer record')
    start=4+matches[0]*width
    obj,hp=struct.unpack_from('<ii',objects,start+116)
    if obj!=matches[0]:
        raise ValueError('Unexpected object order')
    speed,=struct.unpack_from('<f',objects,start+148)
    resource,food=struct.unpack_from('<if',objects,start+408)
    return dict(object=obj,hp=hp,resource=resource,food=food,speed=speed)

print(json.dumps({
    'EE':deer('Empire Earth',1948),
    'AoC':deer('Empire Earth - The Art of Conquest',1960)
}))
`
const reference=JSON.parse(execFileSync(process.env.PYTHON || 'python3',
  ['-B','-c',reader,resolve(process.argv[2])], {
    cwd:fileURLToPath(new URL('../local/recherche/',import.meta.url)), encoding:'utf8',
  }))

// These fields describe the live animal. Carcass decay, losses from military
// kills and the conversion from raw speed to world units need separate tests.
for (const profile of ['EE','AoC']) {
  assert.deepEqual(reference[profile],{
    object:261,hp:12,resource:2,food:120,speed:Math.fround(0.6),
  },profile+' deer record')
  console.log(profile+' deer verified (object 261, 12 HP, 120 food, raw speed 0.6)')
}
