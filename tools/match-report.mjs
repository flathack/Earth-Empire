import {appendFileSync,mkdirSync,writeFileSync} from 'node:fs'

const cases=[
  ['generated','EE','III','Lobby','Mittelmeer 42','generated-match','Startsichten und Wiederbeitritt auf Mittel und Welt'],
  ['drafts','EE + AoC','III','Lobby','Fluss','civ-drafts','Entwürfe nach Profil und Speicherplatz'],
  ['tribute','AoC','V','Freie Partie','Fluss','tribute','Handelsrecht und Tributgebühr'],
  ['foraging','EE + AoC','III','Freie Partie','Fluss','foraging','Jagd- und Sammelforschung DE/EN'],
  ['yard','EE / AoC','X / XIV','Freie Partie','Fluss','naval-yard','Marinewerft frei bauen und wiederbeitreten'],
  ['sound','EE','III','Freie Partie','Fluss','sound','Alarmvorrang und Untertitel DE/EN'],
  ['pack','EE','III','Freie Partie 0,4×','Fluss','local-audio','Flussklang nach Profilwechsel'],
  ['space','AoC','XV','Deathmatch','Fluss','space-hospital','Weltraumhafen-Reparatur DE/EN'],
  ['fortEE','EE','XIV','Deathmatch','Fluss','forts','Kostenloser Torumbau und Wiederbeitritt'],
  ['fortAoC','AoC','XIV','Deathmatch','Fluss','forts','Kostenloser Torumbau und Wiederbeitritt'],
]
const labels={success:'Bestanden',failure:'Fehlgeschlagen',cancelled:'Abgebrochen',skipped:'Übersprungen',missing:'Fehlt'}

export function matchReport(outcomes){
  const counts={success:0,failure:0,cancelled:0,skipped:0,missing:0}
  const lines=[
    '## Browserprüfung der freien Partien','',
    '| Profil | Start | Modus | Karte | Browser | Referenzfall | Ergebnis |',
    '|---|---|---|---|---|---|---|',
  ]
  for(const [id,profile,age,mode,map,file,reference] of cases){
    const value=outcomes[id]
    const status=Object.hasOwn(labels,value)?value:'missing'
    counts[status]++
    lines.push(`| ${profile} | ${age} | ${mode} | ${map} | Chromium Lite | ${reference} (\`tests/${file}.mjs\`) | ${labels[status]} |`)
  }
  const open=cases.length-counts.success
  lines.push('',`Offen ${open} von ${cases.length} · `+Object.entries(counts).map(([key,n])=>labels[key]+' '+n).join(' · '),'')
  return {markdown:lines.join('\n'),open}
}

if(import.meta.main){
  const {markdown,open}=matchReport(process.env)
  mkdirSync('build',{recursive:true})
  writeFileSync('build/match-report.md',markdown)
  if(process.env.GITHUB_STEP_SUMMARY)appendFileSync(process.env.GITHUB_STEP_SUMMARY,markdown)
  console.log(markdown)
  if(open)process.exitCode=1
}
