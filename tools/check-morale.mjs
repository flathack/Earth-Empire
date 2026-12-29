// Local reference audit. Run with the private archive reader and dclimplode:
// PYTHON=/path/to/python node tools/check-morale.mjs "/path/to/Empire Earth Gold"
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {resolve} from 'node:path'
import {buildings} from '../web/construction.js'
import {moraleRules, moraleCapBonus} from '../web/morale.js'
import {roster as infantry} from '../web/infantry.js'
import {roster as archery} from '../web/archery.js'

if (!process.argv[2]) throw Error('Pass the local Gold Edition installation directory.')

// Area base limits are absent from the older CSV export. Read them directly,
// and follow the unit-set links rather than assuming every soldier qualifies.
const reader=String.raw`
import csv, json, struct, sys
from pathlib import Path
from auswertung import database

def read(profile, name):
    with (Path(profile)/(name+'.csv')).open(encoding='utf-8-sig',newline='') as f:
        return list(csv.DictReader(f,delimiter=';'))

def load(profile,folder,width):
    def record(data,size,i):
        if len(data)!=4+size*struct.unpack_from('<I',data)[0]:
            raise ValueError('Unexpected record width')
        return data[4+i*size:4+(i+1)*size]
    def integer(data,offset):
        return struct.unpack_from('<i',data,offset)[0]
    with (Path(sys.argv[1])/folder/'Data/data.ssa').open('rb') as f:
        objects=database(f,b'objects')
        areas=database(f,b'areaeffect')
        variants=database(f,b'gamevariant')
    groups={int(r['ID']):r for r in read(profile,'Gruppen')}
    with Path(profile+'-Bauten.csv').open(encoding='utf-8-sig',newline='') as f:
        house,=[r for r in csv.DictReader(f,delimiter=';') if r['Objekt']=='b  House']
    obj=record(objects,width,37)
    if integer(obj,120)!=int(house['LP']) or integer(obj,404)!=1:
        raise ValueError('House health or tile size mismatch')
    cost=dict(wood=int(house['Holz']),stone=int(house['Stein']),
              ticks=int(house['Zeit_roh'])/500,hp=integer(obj,120))
    rules={}
    for name,obj in [('town',35),('capital',41)]:
        building=record(objects,width,obj)
        if integer(building,404)!=2:
            raise ValueError('Unexpected centre tile size')
        area=integer(building,752)
        effect=record(areas,188,area)
        if integer(effect,108)!=5:
            raise ValueError('Expected building morale')
        if integer(effect,112)!=1 or integer(effect,124)!=2:
            raise ValueError('Unexpected area shape or recipient scope')
        families=set()
        members=set()
        seen=set()
        group=integer(effect,120)
        while group!=-1:
            if group in seen:
                raise ValueError('Cyclic unit set')
            seen.add(group)
            row=groups[group]
            families.update(int(v) for v in row['Familienfelder'].split('|') if int(v)>0)
            members.update(int(v) for v in row['Objektfelder'].split('|') if int(v)>0)
            group=int(row['F172'])
        members.update(int(row['ObjektID']) for row in read(profile,'Kampf')
                       if int(row['FamilieID']) in families)
        rules[name]=dict(area=area,max=integer(effect,136),
                         radius=struct.unpack_from('<f',effect,156)[0],members=sorted(members))
    bonus={}
    for row in read(profile,'Spielmodi'):
        variant=record(variants,276,int(row['Index']))
        name=variant[:100].split(b'\0')[0].decode('cp1252')
        if name!=row['Name'] or integer(variant,200)!=int(row['F200']):
            raise ValueError('Game mode export mismatch')
        bonus[{'Scenarios':'scenario','Tournament':'tournament','Standard':'standard'}[name]]=integer(variant,200)
    return dict(rules=rules,bonus=bonus,house=cost)

print(json.dumps({'EE':load('EE','Empire Earth',1948),
                  'AoC':load('AoC','Empire Earth - The Art of Conquest',1960)}))
`
const reference=JSON.parse(execFileSync(process.env.PYTHON || 'python3',
  ['-B','-c',reader,resolve(process.argv[2])], {
    cwd:fileURLToPath(new URL('../local/recherche/',import.meta.url)), encoding:'utf8',
  }))

for (const [profile,{rules,bonus,house}] of Object.entries(reference)) {
  assert.deepEqual(buildings.house,house,profile+' house')
  assert.deepEqual(moraleCapBonus,bonus,profile+' mode bonuses')
  const units=[{id:'villager',object:32},...infantry(profile),...archery(profile)]
  for (const [name,{members,...expected}] of Object.entries(rules)) {
    const {area,max,radius}=moraleRules[name]
    assert.deepEqual({area,max,radius},expected,profile+' '+name)
    const eligible=new Set(members)
    for (const unit of units) assert.ok(eligible.has(unit.object),profile+' '+name+' '+unit.id)
    for (const structure of [35,37,41,43,52]) assert.ok(!eligible.has(structure),profile+' building '+structure)
  }
  console.log(profile+' · house · 2 morale areas · 3 game modes · '+units.length+' mobile catalogue entries per area')
}
