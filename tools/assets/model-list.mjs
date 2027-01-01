import assert from 'node:assert/strict'
import {inventory} from '../check-models.mjs'
import {catalogue} from '../../web/army.js'
import {heroes} from '../../web/warriors.js'
import {kernel} from '../../web/kernel.js'
import {wonders} from '../../web/wonders.js'
import {presets} from '../../web/civilizations.js'
import {epochStyle} from '../../web/epoch-style.js'
import {hunterLabels} from '../../web/portraits.js'
import {frigateLabels} from '../../web/frigate-labels.js'
import {ferryLabels} from '../../web/ferry-labels.js'
import {isMounted} from '../../web/mounts.js'

const labels={
  wall:'Mauer',gate:'Tor',tower:'Wachturm',dock:'Hafen',navalYard:'Marinewerft',airfield:'Flugplatz',house:'Wohnhaus',settlement:'Siedlung',
  stable:'Stall',siege:'Belagerungswerkstatt',barracks:'Kaserne',archery:'Bogenschießplatz',
  farm:'Feld',granary:'Kornspeicher',temple:'Tempel',hospital:'Hospital',university:'Universität',
  town:'Stadtzentrum',capital:'Hauptstadt',villager:'Bürger',priest:'Priester',prophet:'Prophet',
  'fighter-0':'Doppeldecker','fighter-1':'Propellerabfangjäger','fighter-2':'Begleitjäger',
  'fighter-3':'Überschalljäger','fighter-4':'Digitaler Abfangjäger','fighter-5':'Nanojäger',
  boat:'Fischerboot',...Object.fromEntries([...frigateLabels,...ferryLabels,...hunterLabels].map(o=>[o.id,o.de]))
}
const numbers='– I II III IV V VI VII VIII IX X XI XII XIII XIV XV'.split(' ')
const span=list=>numbers[list[0]]+(list.length===1?'':'–'+numbers[list.at(-1)])
export function liveModels(){
  const rows=[],ee=inventory('EE'),aoc=inventory('AoC')
  const ids=new Set(ee.objects.map(o=>o.id))
  const roster=catalogue('AoC').byId
  assert.ok([...ids].every(id=>aoc.objects.some(o=>o.id===id)))
  for(const entry of aoc.objects){
    const {id,family,epochs,kind,object,animations,states}=entry
    const unit=roster.get(id),mount=isMounted(id)
    const level=entry.frigateLevel??entry.ferryLevel??entry.hunterLevel??entry.fighterLevel??Number(id.split('refit-')[1]??0)
    const de=labels[id]??wonders[id]?.[2]??unit?.de??(id.startsWith('boat-refit-')?'Fischerboot · Ausbau '+level:null)
    assert.ok(de,id)
    const ship=entry.site==='dock'||entry.site==='navalYard'
    const group=family==='wonder'?'Weltwunder':family==='fort'?'Befestigungen':kind==='building'?'Gebäude':
      ship?'Schiffe':family==='fighter'?'Flugzeuge':mount?'Reiter und Gespanne':family!=='person'?'Geschütze und Belagerung':
      !unit?'Siedler und Religion':entry.site==='archery'?'Fernkämpfer':'Infanterie'
    const styles=new Map()
    const styleFor=kind==='building'||family==='person'||family==='vessel'||family==='transport'&&!level?
      id==='siege'?kernel.workshop_style:epochStyle:()=>0
    for(const n of epochs){
      const style=styleFor(n)
      if(!styles.has(style))styles.set(style,[])
      styles.get(style).push(n)
    }
    for(const [style,ages] of styles)for(let variant=0;variant<(id==='house'?3:1);variant++){
      const type=ship?'boat':family==='fighter'?'fighter':kind==='building'||!unit?id:'soldier'
      const key=id+(styles.size>1?'-s'+style:'')+(id==='house'?'-v'+(variant+1):'')
      const row={id:key,base:id,de:de+(id==='house'?' · Variante '+(variant+1):''),object,group,
        profile:ids.has(id)?'EE + AoC':'AoC',epoch:span(ages),age:ages[0],variant,type,level,family,
        gear:unit?.gear,source:mount?'web/mounts.js':entry.module,animations,states}
      if(id==='airfield'){
        // Revisions 2 and 3 share the original long strip and delivery ID.
        rows.push({...row,aviation:3,de:de+' · 20 m'},
          {...row,aviation:4,id:key+'-continental',de:de+' · Kontinental 100 m'},
          {...row,aviation:1,id:key+'-legacy',de:de+' · Altes Rollfeld'})
      }else if(['hospital','temple','university','granary'].includes(id)){
        rows.push(row,{...row,housing:2,source:'web/continental-'+id+'.js',id:key+'-continental',de:row.de+' · Kontinental'})
      }else if(['settlement','town','capital'].includes(id)){
        rows.push(row,{...row,housing:2,source:'web/continental-town.js',id:key+'-continental',de:row.de+' · Kontinental'})
      }else if(id==='barracks'){
        rows.push(row,{...row,housing:2,source:'web/barracks.js',id:key+'-continental',de:row.de+' · Kontinental'})
      }else if(id==='farm'){
        rows.push(row,{...row,housing:1,source:'web/continental-farm.js',id:key+'-continental',de:row.de+' · Kontinental'})
      }else if(id==='house'){
        rows.push(row,{...row,housing:1,id:key+'-continental',de:row.de+' · Kontinental'})
      }else if(id==='colosseum'){
        rows.push(row,{...row,arena:2,id:key+'-continental',de:de+' · Kontinental'})
      }else rows.push(row)
    }
  }
  for(const hero of heroes)rows.push({id:'hero-'+hero.id,base:hero.id,de:hero.de,object:hero.object,
    group:hero.strategist?'Strategen':'Kriegerhelden',epoch:numbers[hero.from],age:hero.from,
    profile:hero.from===15?'AoC':'EE + AoC',type:'soldier',gear:hero.gear,family:'person',source:'web/people.js',
    brief:'Geteiltes Truppenmodell. Eigene Silhouette und Rangabzeichen für die Heldenrolle gestalten.'})
  for(const [profile,list] of Object.entries(presets))for(const [i,names] of list.entries()){
    const heritage=kernel.civ_wardrobe(profile==='AoC',i+1)
    const ages=Array.from({length:15},(_,j)=>j+1).filter(n=>kernel.figure_textile(heritage,n))
    assert.ok(ages.length)
    rows.push({id:'costume-'+heritage,base:'villager',de:names[0],group:'Gewänder',epoch:span(ages),age:ages[0],
      profile,heritage,type:'villager',variant:3,family:'person',source:'web/costume.js',
      brief:'Schnitt als wechselbare Kleidung auf dem Bürger-Rig. Alle Körperformen berücksichtigen.'})
  }
  for(let i=0;i<12;i++)rows.push({id:'citizen-'+(i+1),base:'villager',de:'Bürger · Körper '+(i%6+1)+' · Gesicht '+(i+1),
    group:'Körper und Gesichter',epoch:'I–XV',age:3,profile:'EE + AoC',variant:i,type:'villager',family:'person',source:'web/anatomy.js'})
  for(const [tool,de] of [['axe','Holzfäller'],['pick','Bergarbeiter'],['hammer','Bauarbeiter']])
    rows.push({id:'worker-'+tool,base:'villager',de,group:'Werkzeuge',epoch:'I–XV',age:3,profile:'EE + AoC',
      tool,type:'villager',family:'person',source:'web/people.js'})
  for(const id of roster.keys())assert.ok(rows.some(r=>r.base===id),id)
  assert.equal(new Set(rows.map(r=>r.id)).size,rows.length)
  return rows
}
