import {kernel} from './kernel.js'
import {worldSize} from './terrain-rules.js'
import {rule,scenarioSettings,checkCampaign} from './scenarios.js'

// Original fiction for base game (EE) and expansion (AoC).
// Each book entry: [id, profile, title, era, summary, side, rival, rows].
// Each chapter row: [title, terrain, age, seconds, tasks, hint, help?, options?].
const baseSchoolRows=[
  ['Ein Platz am Herd',3,3,120,'citizens5','Im Stadtzentrum auf „Bürger“ klicken. Die Ausbildung verbraucht 50 Nahrung.'],
  ['Der gelbe Kreis',0,3,120,'enter1','Ziehe mit der linken Maustaste einen Rahmen um die Soldaten. Schicke sie per Rechtsklick in den Kreis.'],
  ['Brennholz',2,3,150,'wood20','Bürger markieren und einen Baum mit rechts anklicken. Erst die Rückkehr zum Zentrum zählt.'],
  ['Vorräte für den Weg',4,3,150,'food20','Wähle die vier Bürger und klicke mit rechts auf den Beerenstrauch neben der Stadt.'],
  ['Unter Dach',3,3,150,'houses1','Bürger wählen, „Wohnhaus“ anklicken und auf freiem Boden platzieren. Die Vorschau zeigt Hindernisse.'],
  ['Werkzeuge',0,3,120,'research1','Wähle im Stadtzentrum die Handaxt. Mit der Maus über dem Angebot siehst du die Wirkung.'],
  ['Eine zweite Reihe',2,3,150,'soldiers4 enter2','Bilde in der Kaserne zwei weitere Soldaten aus. Bewege zwei eigene Einheiten gemeinsam zum Sammelplatz.'],
  ['Die Marktprüfung',3,3,210,'defeated1 granaries1 citizens5','Gib beiden Soldaten per Rechtsklick den roten Angreifer als Ziel. Baue einen Kornspeicher und bilde einen Bürger aus.','reinforce'],
]

// AoC learning campaign: chapters 1, 2, 3, 4 and 6 mirror the base school
// structure; chapters 5 (Building Up), 7 (Combat and Defense) and 8 (Priests
// and Prophets) diverge with AoC v3 triggers and Epoch XV temple rules.
const expansionSchoolRows=[
  baseSchoolRows[0],
  baseSchoolRows[1],
  baseSchoolRows[2],
  baseSchoolRows[3],
  ['Aufbau im Grenzland',3,4,180,'houses1 universities1','Baue ein Wohnhaus und eine Universität, um Ausbau und Schutz im Erweiterungsprofil zu sichern.','wood',{version:3,gold:600,iron:500}],
  baseSchoolRows[5],
  ['Kampf und Verteidigung',2,6,210,'defeated1 soldiers4 enter2','Wehre den markierten Angreifer und den Überfall ab, verstärke die Wache auf vier Soldaten und halte den Sammelplatz.','reinforce',{version:3,raid:65,gold:600,iron:600}],
  ['Priester und Propheten',3,15,260,'temples1 priests1 prophets1 expansionTech1','Errichte in Epoche XV einen Tempel, bilde einen Priester und einen Propheten aus und erforsche eine AoC-Tempelstufe.','gold',{version:3,food:900,wood:700,gold:950,iron:650}],
]

const books=[
  ['schule','EE','Die Flussschule','Grundlagen','Vom ersten Auftrag bis zur Verteidigung eines Marktorts.',
    'Schüler der Furt','Gegenufer',baseSchoolRows],
  ['inseln','EE','Die Schreiber der Ägäis','Antike','Auf acht Inseln fehlen die Lieferlisten. Nur die Tontafeln einer jungen Schreiberin blieben lesbar.',
    'Rat der Inseln','Freibeuter',[
    ['Die leere Tafel',4,3,150,'food30 enter1','Eine Kerbe für jeden Korb. Am Abend erwartet der Fährmann die erste Abschrift.'],
    ['Die Zedernbucht',5,3,180,'wood40 citizens5','Der Zimmermann hat Holz bestellt. Sein Lehrling sitzt noch beim Rat und wartet auf Arbeit.'],
    ['Ein Dach für Gäste',1,3,170,'houses2 enter2','Zwei Familien haben ihre Boote verloren. Am Strand halten die Kinder Ausschau nach den Eltern.','wood'],
    ['Die Siegelprobe',4,4,150,'research1 granaries1','Nur wer das Getreide trocken lagert und neue Werkzeuge prüft, erhält das Siegel des Hafens.'],
    ['Rauch vor der Insel',6,4,160,'defeated1 soldiers3','Der Rauch kommt vom Signalfeuer. Ein Freibeuter hat den ersten Posten überwunden.'],
    ['Das stille Heiligtum',1,4,180,'temples1 food30','Der Tempel verwahrte die alten Maße. Bringt die erste Ernte auf den Platz und baut die Halle neu.'],
    ['Die fehlende Wache',5,4,180,'barracks2 soldiers4 enter2','Die letzte Fähre kommt bei Dunkelheit. Stellt eine zweite Wache auf und besetzt die Landestelle.','food'],
    ['Die achte Abschrift',4,4,210,'defeated1 temples1 research1','Eine letzte Tafel liegt im Staub. Sichert die Werkstatt und bringt das Wissen ins neue Heiligtum.','reinforce'],
  ]],
  ['weber','EE','Das Tuch der Marktflecken','Englisches Mittelalter','Eine Weberin zieht mit einem unvollendeten Ballen von Markt zu Markt. Jede Stadt liefert einen Teil des Geschäfts.',
    'Weberzunft','Wegelagerer',[
    ['Die erste Spule',0,5,150,'citizens6 food20','Zwei neue Hände fehlen an den Spinnrädern. Vor der ersten Schicht gibt es eine warme Mahlzeit.'],
    ['Holz für den Rahmen',2,5,150,'wood30 enter2','Der schwere Webrahmen passt durch kein Tor. Tragt die Balken zum Treffpunkt draußen.'],
    ['Der volle Speicher',3,5,180,'granaries1 houses1','Zwischen Werkstatt und Markt braucht die Zunft ein Vorratshaus und eine Unterkunft.','wood'],
    ['Auf dem Damm',1,5,160,'defeated1 enter1','Der Wagen steckt fest. Befreit den Weg und gebt am Ende des Damms ein Zeichen.'],
    ['Das blaue Band',3,6,180,'research1 citizens6','Die Farbe wäscht sich aus. Die Meisterin bittet um Zeit für einen Versuch und zwei Helfer.'],
    ['Die Krankenstube',0,6,200,'hospitals1 food30','Drei Fuhrleute kommen krank zurück. Baut eine Krankenstube und legt frisches Essen bereit.','food'],
    ['Ein Geleitbrief',2,6,180,'soldiers5 enter3','Die Zunft bezahlt ein Geleit. Am Wegstein müssen drei Reisende zugleich eintreffen.'],
    ['Marktschluss',3,6,220,'defeated1 houses2 granaries1','Der letzte Ballen erreicht den Markt. Haltet die Räuber auf und schafft Platz für die Verkäufer.','reinforce'],
  ]],
  ['salz','EE','Salz für die Ostsee','Zeit der Hanse','Ein Schiffer sucht im Winter nach einem offenen Hafen. Sein Salz soll die Vorräte der Küstenorte retten.',
    'Küstenbund','Strandräuber',[
    ['Die flache Reede',1,6,150,'enter2 wood30','Das Schiff liegt vor der Sandbank. Schickt zwei Leute mit Material zur Anlegestelle.'],
    ['Das Fasslager',4,6,180,'granaries1 research1','Ein Daubenring ist gebrochen. Im neuen Lager ist Platz für eine Werkbank.'],
    ['Nacht am Zollhaus',0,6,160,'defeated1 barracks2','Die Strandräuber haben den Schlagbaum geöffnet. Sichert den Übergang von beiden Seiten.','reinforce'],
    ['Am Backofen',3,6,200,'food40 houses2','Das Backhaus arbeitet bis zum Morgen. Die Besatzung schläft in zwei neuen Häusern.'],
    ['Ein warmer Platz',2,7,190,'hospitals1 citizens5','Der Schiffsarzt will an Land bleiben. Richtet ihm eine Stube ein und stellt einen Gehilfen ein.'],
    ['Die eisfreie Rinne',5,7,210,'soldiers4 research1 enter3','Ein Fischer hat offenes Wasser entdeckt. Prüft seine Ausrüstung und schickt ein Geleit zu ihm.','food'],
    ['Der letzte Sack',1,7,230,'defeated1 granaries1 hospitals1','Das Salz ist fast verteilt. Jetzt müssen das Lager und die Kranken versorgt werden.','wood'],
  ]],
  ['pass','EE','Die Boten der Anden','Vor der Kolonialzeit','Über einen Gebirgspass tragen Läufer Nachrichten zwischen entlegenen Tälern. Ein Unwetter unterbricht die Route.',
    'Botenstaffel','Plünderer',[
    ['Vor dem Aufstieg',2,4,150,'citizens5 enter1','Die erste Läuferin braucht eine Ablösung. Oben an der Biegung wartet die nächste Staffel.'],
    ['Ein trockener Boden',0,4,180,'granaries1 food40','Der Regen erreicht die Terrassen. Rettet genug Vorräte für die höher gelegenen Höfe.'],
    ['Das gerissene Seil',2,5,170,'wood40 research1','Die Träger bitten um Verstärkung für die Brücke. Probiert eine neue Verbindung für die Stützen.'],
    ['An der Felswand',2,5,190,'defeated1 enter2','Jemand hat die Boten abgefangen. Öffnet den Weg und schickt zwei Leute zur Engstelle.','reinforce'],
    ['Die leere Station',3,5,200,'houses2 citizens6 hospitals1','Von der Station steht nur noch die Feuerstelle. Schafft Unterkunft und Pflege für die erschöpften Läufer.','wood'],
    ['Ein Ruf durchs Tal',2,5,230,'temples1 research1 enter4','Das Tal wartet auf das Signal. Versammelt vier Menschen am Pass und eröffnet den neuen Festplatz.','food'],
  ]],
  ['schule-aoc','AoC','Die Flussschule · Erweiterung','AoC-Grundlagen','Acht Lernmissionen im Erweiterungsprofil: fünf gemeinsame Grundlagen und drei erweiterte Prüfungen.',
    'Schüler der Furt','Gegenufer',expansionSchoolRows],
  ['tiber','AoC','Die Brücken des Südens','Antike · AoC','Eine Straßenmeisterin verbindet sechs Kastelle entlang alter Handelswege am Mittelmeer.',
    'Brückenwacht','Grenzgänger',[
    ['Meilenstein eins',1,3,170,'citizens5 granaries1','Der erste Posten braucht Vorräte und eine zusätzliche Hand für die Baustelle.',null,{version:3,gold:500,iron:500}],
    ['Die Furt im Schilf',0,3,180,'houses2 enter2','Zwei Unterkünfte sichern die Fähre. Danach rücken zwei Posten zum Ufer vor.','wood',{version:3,gold:500,iron:500}],
    ['Das Archiv am Hang',2,4,200,'universities1 research1','Die Straßenrollen müssen sicher verwahrt werden. Baut eine Universität und prüft ein neues Verfahren.','iron',{version:3,wood:650,gold:550,iron:550}],
    ['Fackeln an der Brücke',1,4,200,'defeated1 barracks2 soldiers4','Grenzgänger stören den Übergang. Vertreibt den Späher und verstärkt die Garnison.','reinforce',{version:3,raid:70,food:750,wood:650,gold:550,iron:600}],
    ['Der Schwur im Heiligtum',3,5,230,'temples1 priests1 enter2','Ein Tempel sammelt die Wachen. Bilde einen Priester aus und schicke zwei Leute zum Sammelpunkt.','gold',{version:3,food:750,wood:650,gold:750,iron:550}],
    ['Die letzte Brücke',0,5,250,'defeated1 universities1 hospitals1','Vor dem Winter stehen Lager, Gelehrtenhaus und Krankenstube unter Druck. Haltet alle drei sicher.','reinforce',{version:3,raid:80,food:800,wood:750,gold:700,iron:650}],
  ]],
  ['atoll','AoC','Die Leuchtfeuer der Lagune','Inselkrieg · AoC','Sechs Atolle bilden eine Versorgungskette im offenen Meer. Häfen, Boote und Feldlazarette halten die Route offen.',
    'Lagunenflotte','Kaperfahrer',[
    ['Der erste Kai',4,10,200,'docks1 boats1','Legt einen Hafen an der Küste an und lasst das erste Boot zu Wasser.',null,{version:3,food:750,wood:700,gold:600,iron:650}],
    ['Signale im Nebel',5,10,210,'docks1 soldiers4 enter2','Sichert den Landeplatz mit einem Hafen, vier Soldaten und zwei Posten am Zielkreis.','wood',{version:3,food:800,wood:700,gold:650,iron:700}],
    ['Krankenstation am Riff',4,11,220,'hospitals1 citizens5 food30','Sturmfluten haben die Besatzung geschwächt. Baut ein Hospital und sichert frische Nahrung.','food',{version:3,food:700,wood:700,gold:650,iron:650}],
    ['Wache am Durchbruch',1,11,230,'defeated1 docks1 boats1','Kaperfahrer nähern sich dem Durchbruch. Schlagt den Vorposten zurück und rüstet Hafen und Boot auf.','reinforce',{version:3,raid:75,food:800,wood:750,gold:650,iron:700}],
    ['Sturm über den Inseln',6,12,230,'universities1 research1 soldiers4','Koordiniert die Flottenstützpunkte über eine Universität, neue Forschung und vier Soldaten.','iron',{version:3,food:850,wood:700,gold:700,iron:750}],
    ['Das sechste Leuchtfeuer',5,12,250,'defeated1 docks1 hospitals1','Das letzte Atoll braucht Hafen, Lazarett und freie Sicht auf die Einfahrt.','reinforce',{version:3,raid:80,food:850,wood:800,gold:750,iron:750}],
  ]],
  ['stern','AoC','Die Werften der Morgenröte','Zukunft & Weltraum · AoC','Von den Küstenlaboren des Digitalzeitalters bis zu den Tempeln und Versorgungsstationen der Epoche XV.',
    'Morgenröte','Störflotte',[
    ['Daten am Kamm',2,13,210,'universities1 citizens6','Die Relaisstation im Digitalzeitalter verlangt eine Universität und sechs Bürger.',null,{version:3,food:800,wood:700,gold:700,iron:700}],
    ['Kühlung im Tal',0,13,220,'hospitals1 granaries1 wood30','Sichert Medizin, Vorratslager und Bauholz für die nächste Ausbaustufe.','wood',{version:3,food:800,wood:750,gold:700,iron:700}],
    ['Alarm im Sektor',3,14,220,'defeated1 soldiers4 enter2','Ein Störtrupp ist im Nanozeitalter gelandet. Bereinigt die Lage und besetzt die Zielmarke.','reinforce',{version:3,raid:75,food:850,wood:700,gold:700,iron:750}],
    ['Das leise Netz',1,14,240,'temples1 priests1 universities1','Zwischen den Stationen schützen Universität und Priester die Mannschaft vor Übernahmen.','gold',{version:3,food:850,wood:750,gold:850,iron:750}],
    ['Schwelle zur Bahn',0,15,260,'temples1 prophets1 expansionTech1','Epoche XV beginnt: Baut einen Tempel, ruft einen Propheten und schließt eine AoC-Tempelstufe ab.','gold',{version:3,food:950,wood:750,gold:950,iron:750}],
    ['Startfenster Morgenröte',3,15,280,'defeated1 temples1 priests1 expansionTech2','Die letzte Prüfung in Epoche XV: Wehrt den Störtrupp ab, stellt einen Priester bereit und erforscht beide AoC-Tempelstufen.','reinforce',{version:3,raid:85,food:1000,wood:800,gold:1100,iron:850}],
  ]],
]

export const stories=books.map(([id,profile,title,era,summary,side,rival,rows])=>({id,profile,title,era,summary,side,rival,rows}))
export const sharedLearningChapters=[0,1,2,3,5]
export const divergingLearningChapters=[4,6,7]

const goalLabels={
  citizens:n=>n+' Bürger beschäftigen',soldiers:n=>n+' Soldaten aufstellen',
  houses:n=>n+(n===1?' Wohnhaus':' Wohnhäuser')+' fertigstellen',
  barracks:()=>'Eine zweite Kaserne bauen',temples:()=>'Einen Tempel bauen',
  hospitals:()=>'Ein Hospital bauen',granaries:()=>'Einen Kornspeicher bauen',
  universities:()=>'Eine Universität bauen',docks:()=>'Einen Hafen bauen',
  boats:n=>n+(n===1?' Boot':' Boote')+' zu Wasser lassen',
  priests:n=>n+(n===1?' Priester':' Priester')+' ausbilden',
  prophets:n=>n+(n===1?' Propheten':' Propheten')+' ausbilden',
  expansionTech:n=>n===1?'Eine AoC-Epoche-XV-Tempelstufe erforschen':'Beide AoC-Epoche-XV-Tempelstufen erforschen',
  wood:n=>'Holzvorrat auf '+n+' bringen',food:n=>'Nahrungsvorrat auf '+n+' bringen',
  enter:n=>n+(n===1?' Einheit':' Einheiten')+' im Zielkreis versammeln',
  research:()=>'Eine neue Technologie erforschen',defeated:()=>'Den markierten Angreifer ausschalten',
}

const seedBases={schule:81000,inseln:81100,weber:81200,salz:81300,pass:81400,'schule-aoc':81000,tiber:82100,atoll:82200,stern:82300}

export function storyPack(id){
  const book=stories.find(b=>b.id===id)
  if(!book)throw Error('Unbekannte Kampagne')
  const chapters=book.rows.map(([title,terrain,age,seconds,tasks,hint,help,opts],i)=>{
    const version=opts?.version??2
    // Keep the five confirmed-identical learning lessons on the exact same
    // seed as the base school; give the three diverging AoC lessons fresh seeds.
    const seed=id==='schule-aoc'&&divergingLearningChapters.includes(i)?82000+i:seedBases[id]+i
    const p0={name:book.side,food:opts?.food??600,wood:opts?.wood??550,
      ...(version>=3?{gold:opts?.gold??600,iron:opts?.iron??600}:{})}
    const p1={name:book.rival,food:300,wood:250,
      ...(version>=3?{gold:300,iron:300}:{})}
    const players=[p0,p1]
    const s={version,title,profile:book.profile,age,terrain,size:0,seed,players,areas:[],objects:[],rules:[]}
    worldSize(scenarioSettings(s))
    kernel.terrain_rows()
    const row=new Float64Array(kernel.memory.buffer,kernel.terrain_ptr(),6)
    const [,x,z,,bx,bz]=row
    const dx=Math.round((bx-x)/6.5),dz=Math.round((bz-z)/6.5)
    const point=(a,b)=>({x:x+a*dx-b*dz,z:z+a*dz+b*dx})
    const goals=tasks.split(' ').map(task=>{
      const [,when,n]=task.match(/^([a-zA-Z]+)(\d+)$/)
      const need=Number(n)+(when==='food'||when==='wood'?players[0][when]:0)
      return rule({when,need,then:'goal',text:goalLabels[when](need),area:when==='enter'?'Ziel':''})
    })
    s.objective=hint
    const move=tasks.includes('enter'),fight=tasks.includes('defeated')
    if(fight){
      const p=point(5,-6.8)
      s.objects.push({...p,kind:'soldier',side:1})
      s.areas.push({...p,id:'Angriff',r:1.55})
      s.rules.push(rule({then:'camera',target:'Angriff',at:10}))
    }
    if(move){
      s.areas.push({...point(6,-9),id:'Ziel',r:2.55})
      s.rules.push(rule({then:'camera',target:'Ziel',at:fight?75:10}))
    }
    if(opts?.raid){
      const target=fight?'Angriff':'Überfall'
      if(!fight)s.areas.push({...point(5,-6.8),id:target,r:2})
      s.rules.push(rule({then:'raid',target,at:opts.raid}))
    }
    if(help==='reinforce'){
      s.areas.push({...point(8,-4),id:'Wache',r:2})
      s.rules.push(rule({then:'reinforce',target:'Wache',at:50}))
    }else if(help)s.rules.push(rule({then:help,value:125,at:80}))
    s.rules.push(...goals,rule({when:'goals',need:goals.length}),
      rule({then:'message',at:(seconds-30)*10,text:'Noch 30 Sekunden.'}),
      rule({then:'defeat',at:seconds*10}))
    return s
  })
  return checkCampaign({version:1,chapters})
}
