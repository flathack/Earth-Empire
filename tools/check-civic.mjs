// Local check only. Requires the private archive reader and dclimplode.
// PYTHON=/path/to/python node tools/check-civic.mjs "/path/to/Empire Earth Gold"
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {civic, marginalBonus} from '../web/civic.js'

if (!process.argv[2]) throw Error('Pass the local Gold Edition installation directory.')
const reader = String.raw`
import csv, json, struct, sys
from pathlib import Path
from auswertung import database

def read(profile, name):
    with (Path(profile)/(name+'.csv')).open(encoding='utf-8-sig',newline='') as f:
        return list(csv.DictReader(f,delimiter=';'))

def profile_data(profile, folder, width):
    tech=read(profile,'Techniklinks')
    effects=read(profile,'Effektketten')
    with (Path(sys.argv[1])/folder/'Data/data.ssa').open('rb') as f:
        raw=database(f,b'objects')
    if len(raw)!=4+width*struct.unpack_from('<I',raw)[0]:
        raise ValueError('Unexpected object record size')
    result={}
    for name,i in [('settlement',43),('town',35),('capital',41),('granary',52),('improved',698)]:
        start=4+width*i
        obj,hp=struct.unpack_from('<ii',raw,start+116)
        maximum,minimum,key=struct.unpack_from('<iii',raw,start+824)
        rate,=struct.unpack_from('<f',raw,start+864)
        if i!=obj:
            raise ValueError('Unexpected object order')
        successor=None
        if key!=-1:
            event,=[r['EventID'] for r in tech if int(r['Schluessel'])==key]
            successor,=[int(r['ZielID']) for r in effects if r['EventID']==event
                        and r['AktionCode']=='22' and int(r['QuelleID'])==obj]
        result[name]=dict(object=obj,hp=hp,min=minimum,max=maximum,rate=rate,successor=successor)
    return result

print(json.dumps({
    'EE':profile_data('EE','Empire Earth',1948),
    'AoC':profile_data('AoC','Empire Earth - The Art of Conquest',1960)
}))
`
const reference=JSON.parse(execFileSync(process.env.PYTHON || 'python3',
  ['-B','-c',reader,resolve(process.argv[2])], {
    cwd:fileURLToPath(new URL('../local/recherche/',import.meta.url)), encoding:'utf8',
  }))

for (const [profile,rows] of Object.entries(reference)) {
  const links={settlement:'town',town:'capital',granary:'improved'}
  for (const [type,row] of Object.entries(rows)) {
    const label=profile+' '+type
    assert.equal(row.successor,rows[links[type]]?.object ?? null,label+' transition')
    if (type==='improved') {
      // The completed granary is represented by full occupancy in the client.
      assert.equal(row.min,rows.granary.max,label+' threshold')
      assert.equal(row.max,row.min,label+' capacity')
      assert.equal(row.rate,rows.granary.rate,label+' multiplier')
      assert.equal(row.hp,rows.granary.hp,label+' HP')
      continue
    }
    const model=civic[type]
    for (const key of ['object','hp','min','max']) assert.equal(model[key],row[key],label+' '+key)
    assert.equal(Math.fround(model.rate/1000),row.rate,label+' multiplier')
    if (type!=='granary') assert.equal(model.next,links[type],label+' upgrade')
  }
  let checks=0
  for (const chain of [['settlement','town','capital'],['granary']]) {
    let bonus=0
    for (const type of chain) {
      const row=rows[type]
      for (let staff=row.min;staff<=row.max;staff++) {
        if (staff>row.min) bonus+=Math.round(row.rate*1000)
        assert.equal(marginalBonus({type,staff}),bonus,profile+' '+type+' staff='+staff)
        checks++
      }
    }
  }
  console.log(profile+' · 5 civic records · 3 upgrade links · '+checks+' occupancy checks passed')
}
