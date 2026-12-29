// Local verification only. The extracted reference CSVs stay outside the
// repository, CI images and web bundle. Run with node tools/check-epochs.mjs.
import { readFileSync } from 'node:fs'
import { epochs } from '../web/epochs.js'

const fields = { food:'Nahrung', gold:'Gold', iron:'Eisen', ms:'Zeit_roh' }
const failures = []
const check = (condition,message) => {
  if (!condition) failures.push(message)
}

function compare(profile, count) {
  const csv = new URL(`../local/recherche/${profile}-Epochen.csv`,import.meta.url)
  const [header,...lines] = readFileSync(csv,'utf8').replace(/^\uFEFF/,'').trimEnd().split(/\r?\n/)
  // The local epoch export consists solely of unquoted semicolon-delimited fields.
  const columns = header.split(';')
  for (const name of ['Block','Gruppe','Hinweis','Holz','Stein',...Object.values(fields)]) {
    if (!columns.includes(name)) throw Error(`${profile} – missing column ${name}`)
  }
  check(lines.length===count,`${profile} – expected ${count} rows, found ${lines.length}`)
  for (const [index,line] of lines.entries()) {
    const n=index+1
    const values=line.split(';')
    const get=name=>values[columns.indexOf(name)]
    const label=`${profile} ${n}`
    check(values.length===columns.length && !line.includes('"'),`${label} – malformed row`)
    check(get('Block')===String(n) && get('Gruppe')==='Epochen',`${label} – unexpected block`)
    check(get('Hinweis')===(n===1?'Start':'Aufstieg'),`${label} – unexpected transition`)
    check(get('Holz')==='0' && get('Stein')==='0',`${label} – unexpected wood or stone requirement`)
    for (const [key,column] of Object.entries(fields)) {
      const expected=get(column)
      const actual=epochs[n]?.[key]
      check(/^\d+$/.test(expected) && actual===Number(expected),
        `${label} ${key} – expected ${expected}, found ${actual}`)
    }
  }
}

check(Array.isArray(epochs) && epochs.length===16 && !epochs[0],'Expected epoch indices 1–15')
for (let n=1;n<=15;n++) {
  for (const lang of ['de','en']) {
    const name=epochs[n]?.[lang]
    check(typeof name==='string' && name.trim(),`Missing ${lang} name for epoch ${n}`)
  }
}
compare('EE',14)
compare('AoC',15)
if (failures.length) {
  console.error(failures.join('\n'))
  process.exitCode=1
} else {
  console.log('EE 14/14 · AoC 15/15 · 116 numerical fields match the local epoch exports')
}
