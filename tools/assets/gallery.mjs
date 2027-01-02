import assert from 'node:assert/strict'
import {readFileSync,writeFileSync,mkdirSync,existsSync,readdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {footprint,runwayDimensions} from '../../web/construction.js'
import {liveModels} from './model-list.mjs'
import {parts} from './model-parts.mjs'
import {extras} from './model-extras.js'
import {needs} from './model-needs.mjs'

const dir='docs/modelle/',repo='https://github.com/flathack/Dawn-to-Orbit'
const raw='https://raw.githubusercontent.com/flathack/Dawn-to-Orbit/main/'+dir
const seen=new Set(),pictures=new Map(),rows=[]
const titles={live:'Spielfiguren und Gebäude',extras:'Umwelt und Zustände',parts:'Einzelteile und GLB',needs:'Noch zu produzieren'}
const files={live:'spiel',extras:'umwelt',parts:'teile',needs:'bedarf'}
const expected={live:liveModels(),extras:extras().map(({make,...r})=>r),parts:parts(),needs}
const status=(mode,r)=>mode==='needs'?(r.group==='Szenarien'?'Optional · Entwurf':'Fehlt · Entwurf'):
  r.glb?r.id==='glb-lodge'?'GLB · Grundlage':'GLB · Archiv':mode==='parts'?'Vorhanden · Teil':
  r.aviation===1?'Vorhanden · Altspielstand':r.id.startsWith('hero-')?'Vorhanden · Truppenmodell':'Vorhanden'
const purpose=r=>{
  if(r.glb)return ''
  if(r.id==='ruin-colosseum-continental')return 'Ruine der Kontinentalarena. Bruchstücke am ovalen Grundriss mit Bauradius '+footprint({type:'colosseum',arena:2})+' m ausrichten. Stufen und Reste der Arkaden getrennt liefern.'
  if(r.id==='ruin-house-continental')return 'Ruine des Kontinentalhauses. Bruchstücke innerhalb des Bauradius von '+footprint({type:'house',housing:1})+' m anordnen. Mauerreste, Balken und Schutt getrennt liefern.'
  if(r.id==='ruin-barracks-continental')return 'Ruine der Kontinentalkaserne. Bauradius von 6 m einhalten. Mauerreste und Balken auf den 8 × 5 m großen Baukörper abstimmen.'
  if(/^ruin-(temple|hospital|university|granary|settlement|town|capital)-continental$/.test(r.id))return r.de+'. Bauradius 6 m. Mauerreste und Balken am 8 × 5 m großen Grundriss ausrichten.'
  if(r.base==='town'&&r.age===12)return 'Sockel frei platzierbar. '+(r.housing===2?'8 × 5 m, Bauradius 6 m, Treppe 28 cm Auftritt und 18 cm Steigung.':'4,34 × 3,10 m, Bauradius 3 m, rückwärtiger Aufzug.')+' Tor 1,80 × 2,20 m. Zwei Geschosse, Glasfassade und Solardach. Dachaufsätze einzeln liefern. XII–XIII Funkmast, XIV Radarkuppel, XV Satellitenschüssel.'
  if(r.housing===2&&['settlement','town','capital'].includes(r.base))return r.de+' mit Bauradius 6 m. Grundriss 8 × 5 m und Tor 1,80 × 2,20 m beim Ausbau beibehalten. '+(r.base==='settlement'?'Ein Geschoss.':'Zwei Geschosse, Treppe mit 28 cm Auftritt und 18 cm Steigung.')
  if(r.housing===2&&r.base==='granary')return r.de+' mit Bauradius 6 m. Außenwände 8 × 5 m, Tor 1,80 × 2,20 m, 2,40 m Mittelgang, vier 2,40 × 1,85 m Getreideboxen. Ladeluke, Seilzug und Ährenzeichen erhalten.'
  if(r.housing===2&&r.base!=='barracks')return r.de+' mit Bauradius 6 m. Außenwände 8 × 5 m, Wandstärke 25 cm. Mittiges Tor 1,80 × 2,20 m. Vorplatz und Durchgang frei lassen.'
  if(r.housing===2)return 'Kontinentalkaserne mit Bauradius '+footprint({type:r.base,housing:2})+' m. Außenwände 8 × 5 m, Wandstärke 25 cm. Mittiges Tor 1,80 × 2,20 m. Vorplatz und Durchgang frei lassen.'
  if(r.id==='ruin-farm-continental')return 'Abgebranntes Feld mit Bauradius 4 m. Vier Getreidebeete mit verkohlten Stoppeln. Beide Wege offen lassen.'
  if(r.housing===1&&r.base==='farm')return r.de+' mit Bauradius 4 m. Vier Getreidebeete, zwei kreuzende 1,20 m breite Wege und freier Ernteplatz mit 0,80 m Radius. Geräte an den Rand stellen.'
  if(r.housing===1)return 'Kontinentalhaus mit Bauradius '+footprint({type:r.base,housing:1})+' m. Außenwände 4,80 × 4 m, Wandstärke 20 cm. Türblatt 0,834 × 2,018 m. Eingang, Stufen und Dachüberstände freihalten.'
  if(r.arena===2){
    const radius=footprint({type:r.base,arena:r.arena})
    assert.ok(r.dimensions[0]>1.9*radius&&r.dimensions[0]<=2*radius&&Math.abs(r.dimensions[2]/r.dimensions[0]-.81)<.01,r.id)
    return 'Kontinentalarena mit Bauradius '+radius+' m. Ovale Grundfläche mit Achsenverhältnis 1 zu 0,81. Drei Ebenen mit je 32 Bögen und 2,92 m Geschosshöhe. Vier Zugänge entlang ±X und ±Z frei lassen. Sechs Sitzreihen mit vier Treppen. Bauphasen und beschädigte Teile getrennt liefern.'
  }
  if(r.base==='colosseum')return 'Kompakte Arena mit Bauradius '+footprint({type:r.base})+' m. Ovale Grundfläche mit Achsenverhältnis 1 zu 0,81. Zwei Ebenen mit je zwölf Bögen und 2,76 m Geschosshöhe. Vier Zugänge entlang ±X und ±Z nach dem Einpassen auf mindestens 0,94 × 2,12 m frei lassen. Sitzstufen je 45 cm hoch und mindestens 59 cm tief. Bauphasen und beschädigte Teile getrennt liefern.'
  if(r.base==='pharos')return 'Bauradius '+footprint({type:r.base})+' m. Eingang nach +Z, Tür 1,05 × 2,16 m. Vier Steigungen zu je 17 cm bis zur Schwelle. Fenster in einer Reihe je Geschoss. Achteckige Galerie auf 7,15 m Höhe mit 2,18 m Kopffreiheit. Rund um die Feuerschale mindestens 0,73 m frei halten. Geländer 1,10 m hoch. Bauphasen und beschädigte Teile getrennt liefern.'
  if(r.base==='alexandria')return 'Bauradius '+footprint({type:r.base})+' m. Eingang nach +Z. Zwei Stufen zu je 15,5 cm mit 32 cm Auftritt bis zum Hof. Unter dem Querbalken 2,30 m Kopffreiheit. Zwischen den Wasserbecken 1,16 m trocken lassen. Doppeltür der Rotunde 1,04 × 2,16 m. Bauphasen und beschädigte Teile getrennt liefern.'
  if(r.base==='zeus')return 'Bauradius '+footprint({type:r.base})+' m einschließlich Treppen. Doppeltüren an beiden Stirnseiten entlang ±Z, je 1,20 × 2,16 m. Zwischen den Säulensockeln 1,23 m frei lassen. Drei gleich hohe Stufen auf 44 cm Podesthöhe, je 32 cm Auftritt. Bauphasen und beschädigte Teile getrennt liefern.'
  if(r.family==='dock'){
    const equipment={
      2:'Holzunterstand mit Netzen und Fischkörben.',
      6:'Steinerner Wachturm neben der Entladezone.',
      9:'Industriekran mit mindestens 2,26 m Platz unter dem Haken und gemauertem Schornstein.',
      12:'Portalkran mit mindestens 2,41 m Platz unter dem Haken und Solarmast.'
    }
    assert.ok(equipment[r.age],r.id)
    return 'Landzugang nach +Z, Steg nach −Z getrennt und längs skalierbar liefern. Deck etwa 0,194 m über dem Ursprung. Im Entladegang mindestens 2,12 m Kopffreiheit ab Oberkante der Planken. '+equipment[r.age]
  }
  if(r.family==='navalYard'){
    const controls=r.age===10?'Handhebel 1,21 m':'Drucktaster 1,05 und 1,21 m'
    return 'Kaideck 0,17 m über dem Ursprung. Rolltor nach +Z, 1,12 × 2,16 m. Über den Schienen mindestens 2,20 m Kopffreiheit. Rampe nach −Z getrennt und längs skalierbar liefern. Kran ohne Kabine, '+controls+' über Deck. Haken mittig über den Schienen parken, mindestens 2,20 m über Deck. Bauphasen und beschädigte Teile getrennt liefern.'
  }
  if(r.base==='granary'||r.base==='farm'){
    const radius=footprint({type:r.base}).toLocaleString('de-DE')
    const entry=r.base==='granary'?
      'Tür nach +Z, lichte Maße 0,96 × 2,12 m. Zwei Stufen zu je 16 cm.'+(r.age===9?' Leiter seitlich anbringen.':''):
      'Ernteplatz mit 0,70 m Radius frei halten. Durchgang entlang der Z-Achse mindestens 0,64 m breit. Pflanzen und Geräte seitlich anordnen.'
    return 'Bauradius '+radius+' m ab dem Mittelpunkt. '+entry+' Bauphasen und beschädigte Teile getrennt liefern.'
  }
  if(r.family==='airfield'){
    const model='Hangar mit beweglichen Toren und Kontrollturm. Ursprung am Baupunkt des Hangars. Hangarausfahrt nach +Z frei halten. '
    if(r.aviation===1)return model+'Nur für alte Spielstände der Version 1. Kurzes Rollfeld ohne separate Pistenkollision beibehalten.'
    const {length,width,center}=runwayDimensions(r.aviation)
    const metres=n=>n.toLocaleString('de-DE')
    const strip='Piste '+length+' × '+metres(width)+' m entlang X von −'+length/2+' bis +'+length/2+' m, Mitte bei Z = '+metres(center)+' m.'
    assert.ok(Math.abs(r.dimensions[0]-length)<.05,r.id+' runway length')
    return model+strip+' Bahn und Hangar gemeinsam um den Ursprung drehen. Bauphasen und beschädigte Teile getrennt liefern.'
  }
  if(r.family==='fighter')return [
    'Zwei verspannt montierte Tragflächen und Sternmotor mit Zweiblattpropeller.',
    'Elliptische Flügel, schmale Motorhaube und Dreiblattpropeller.',
    'Langer Motorvorbau, Bauchluftkühler und Vierblattpropeller.',
    'Gepfeilte Flügel, paarige Triebwerke und zwei fast senkrechte Seitenflossen.',
    'Deltaflügel mit Vorflügeln und zwei nach außen geneigten Seitenflossen.',
    'Flacher Rumpf mit breitem Flügelansatz und zwei flach geneigten Leitflächen.',
  ][r.level]+' Nase nach +Z. Schwerpunkt und '+(r.level<3?'Propellerachse markieren. Propeller separat liefern.':'Schubachsen markieren. Düsen separat liefern.')
  if(r.family==='hunter')return [
    'Schmaler Küstenrumpf, offener Turm und Deckgeschütz.',
    'Gerundeter Druckkörper mit Tiefenrudern, schlankem Turm und Heckschraube.',
    'Stromlinienförmiger Tiefseerumpf mit gekapseltem Antrieb.',
  ][r.level]+' Bug und Wasserlinie markieren. Periskop, Ruder und Propeller getrennt liefern.'
  if(r.id.startsWith('wreck-hunter-'))return 'Beschädigte Variante von '+r.id.slice(6)+'. Rumpfmaße, Drehpunkt und Wasserlinie beibehalten. Bruchkanten und sichtbare Innenflächen ausarbeiten.'
  if(r.shield||r.group==='Handwaffen')return 'Griffpunkt und Handabstand beibehalten. Ausrüstung abnehmbar liefern.'
  if(r.mount||r.group==='Reiter und Gespanne')return 'Sitz, Zügel und Sattel separat. Kontaktpunkte für Reiter und Boden markieren.'
  if(r.family==='person'||r.shape==='person')return 'Natürliche Anatomie. Neutralpose und bewegliche Hände, Kopf, Beine und Arme. Ausrüstung separat.'
  if(r.base==='boat-refit-3'||r.base==='boat-refit-4')return 'Offener Steuerstand. Sitzbreite 46 cm, Sitzhöhe 43 cm über Deck. Lenkrad 34 cm Durchmesser. Höchstens 1,17 m Gesamtbreite mit Auslegern. Wasserlinie und Bug markieren. Antrieb und Ruder separat.'
  if(r.type==='boat'||r.group==='Seefahrt')return 'Wasserlinie und Bug markieren. Antrieb, Ruder und Bewaffnung separat.'
  if(['Flugzeuge','Hubschrauber'].includes(r.group))return 'Schwerpunkt und Schubrichtung markieren. Bewegliche Teile getrennt liefern.'
  if(['Gebäude','Befestigungen','Weltwunder','Infrastruktur'].includes(r.group))return 'Sockel frei platzierbar. Bauphasen und beschädigte Teile getrennt liefern.'
  if(['Fahrzeuge','Geschütze und Belagerung','Robotik'].includes(r.group))return 'Fahrwerk, Gelenke und Richtachsen als getrennte Teile liefern.'
  if(['Bäume','Landschaft','Rohstoffe'].includes(r.group))return 'Natürliche Wuchsformen und Materialvariation. Drehpunkt am Boden.'
  if(r.id==='deer')return 'Rothirsch mit etwa 1,16 m Rückenhöhe und bis zu 2,08 m Gesamthöhe einschließlich Geweih. Nase nach +Z. Ohren, Hals und vier Läufe getrennt beweglich. Äsen und Viertakt-Schritt mit sicherem Bodenkontakt.'
  if(r.id==='carcass')return 'Dasselbe Rotwildmodell in ruhender Seitenlage. Rumpf und abgesenktes Haupt am Boden ausrichten. Keine Laufanimation.'
  if(['Tiere','Landtruppen'].includes(r.group))return 'Glaubwürdige Anatomie und Gelenke für Ruhe und Fortbewegung.'
  return 'Silhouette und Maßstab aus der Spielkamera prüfen.'
}
for(const mode of Object.keys(titles)){
  const input=JSON.parse(readFileSync(dir+mode+'/index.json'))
  assert.deepEqual(input.map(({dimensions,triangles,...row})=>row),JSON.parse(JSON.stringify(expected[mode])),mode+' list out of date')
  assert.equal(readdirSync(dir+mode).filter(f=>f.endsWith('.webp')).length,input.length)
  for(const r of input){
    assert.ok(!seen.has(r.id)&&/^[A-Za-z0-9_-]+$/.test(r.id),r.id)
    seen.add(r.id)
    assert.ok(r.de&&r.group&&r.epoch&&r.triangles>0&&r.dimensions.every(n=>n>0&&Number.isFinite(n)),r.id)
    if(r.source)assert.ok(existsSync(r.source),r.source)
    const image=mode+'/'+r.id+'.webp',bytes=readFileSync(dir+image)
    assert.equal(bytes.toString('ascii',8,12),'WEBP')
    const hash=createHash('sha256').update(bytes).digest('hex')
    const same=pictures.get(hash)??''
    if(!same)pictures.set(hash,r.id)
    const brief=[r.brief,purpose(r)].filter(Boolean).join(' ')
    const prompt=[r.de+' · '+r.epoch+'.',brief,'Eigenständiges, realistisch proportioniertes 3D-Modell für ein historisches bis futuristisches Echtzeitstrategiespiel. Natürliche Materialien, dezente Gebrauchsspuren, klare Silhouette aus schräger Aufsicht. Freigestellt ohne Bodenplatte, Schrift oder Logos. PBR, saubere UVs, metrischer Maßstab.'].join(' ')
    rows.push({...r,image,mode,status:status(mode,r),same,brief,prompt})
  }
}
const csv=row=>row.map(field=>'"'+String(field??'').replaceAll('"','""')+'"').join(';')
const headers=['ID','Bezeichnung','Status','Gruppe','Epoche','Profil','Basis','Objekt','Bild','Bildgleich mit','Quelle / Kontext','Breite X','Höhe Y','Tiefe Z','Dreiecke','Briefing','Zieldatei']
const lines=rows.map(r=>csv([r.id,r.de,r.status,r.group,r.epoch,r.profile,r.base,r.object,raw+r.image,r.same,r.source,
  ...r.dimensions,r.triangles,r.prompt,r.glb?'':r.id+'.glb']))
writeFileSync(dir+'modelle.csv','\ufeff'+[csv(headers),...lines].join('\n')+'\n')
const byMode=Object.groupBy(rows,r=>r.mode)
const groups=list=>Object.entries(Object.groupBy(list,r=>r.group))
const summaries=[]
const shot=(r,w,prefix='')=>'<img alt="'+r.de+'" width="'+w+'" src="'+prefix+r.image+'">'
mkdirSync('build/issue366',{recursive:true})
let part=0
for(const [mode,list] of Object.entries(byMode)){
  let text='# '+titles[mode]+'\n\n[Übersicht](README.md) · [CSV](modelle.csv) · [Produktionsvorgaben](lieferung.md)\n\n'
  text+=mode==='needs'?'Die Bilder sind Formstudien. Die Epochen sind Vorschläge für die Gestaltung. Die Maße der Studien sind keine Bauvorgaben.\n\n':'Die Bilder zeigen Projektmodelle in neutralem Licht. Maße gelten für die gezeigte Pose.\n\n'
  let comment='',count=0,first
  function flush(){
    if(!count)return
    part++
    const head='## '+part+' · '+titles[mode]+' · '+count+' Bilder\n\n'
    const note=mode==='needs'?'**Entwürfe** für fehlende Spielmodelle. Die letzte Gruppe enthält optionale Kampagnenmotive.':'Bilder aus dem Projekt. Gleiche Bilder und technische Details stehen im Katalog.'
    const body=head+note+' [Einzelheiten und Quellen]('+repo+'/blob/main/'+dir+files[mode]+'.md)\n'+comment
    assert.ok(Buffer.byteLength(body)<64000)
    writeFileSync('build/issue366/'+part+'.md',body)
    summaries.push({part,mode,count,first,groups:comment.split('\n### ').slice(1).map(s=>s.split('\n')[0])})
    count=0;comment=''
  }
  for(const [group,items] of groups(list)){
    if(count+items.length>(part===0?160:145))flush()
    if(!count)first=items[0].image
    count+=items.length
    comment+='\n### '+group+'\n\n| Ansicht | Modell | Epoche | Status |\n|---|---|---|---|\n'
    text+='## '+group+'\n\n| Bild | Modell und Status | Geometrie | Hinweise |\n|---|---|---|---|\n'
    for(const r of items){
      const label='**'+r.de+'**<br>`'+r.id+'`'
      const ref=r.source?'[Quelle](../../'+r.source+')':'[Entwurf](../../tools/assets/concepts.js)'
      const note=r.same?'<br>Bildgleich mit `'+r.same+'`':''
      const data=r.dimensions.join(' × ')+'<br>'+r.triangles+' Dreiecke'
      text+='| ['+shot(r,188)+']('+r.image+') | '+label+'<br>'+r.status+' · '+r.epoch+'<br>'+ref+note+' | '+data+' | '+r.brief+' |\n'
      comment+='| '+shot(r,146,raw)+' | '+label+' | '+r.epoch+' | '+r.status+' |\n'
    }
    text+='\n'
  }
  flush()
  writeFileSync(dir+files[mode]+'.md',text.trimEnd()+'\n')
}
writeFileSync('build/issue366/sections.json',JSON.stringify(summaries,null,2))
const data=rows.map(({id,de,group,epoch,profile,status,image,brief,prompt,source,mode,same,dimensions,triangles})=>
  ({id,de,group,epoch,profile,status,image,brief,prompt,source,mode,same,dimensions,triangles}))
writeFileSync(dir+'index.html',readFileSync('tools/assets/gallery.html','utf8').replace('/*MODELS*/',()=>JSON.stringify(data).replaceAll('<','\\u003c')))
console.log(rows.length,'entries,',pictures.size,'unique pictures,',part,'issue sections')
