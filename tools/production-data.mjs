import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

export function rows(file) {
  const csv=readFileSync(new URL('../local/recherche/'+file+'.csv',import.meta.url),'utf8')
  const [header,...lines]=csv.replace(/^\uFEFF/,'').trimEnd().split(/\r?\n/)
  const names=header.split(';')
  return lines.map((line,i)=>{
    const fields=line.split(';')
    assert.equal(fields.length,names.length,`${file} row ${i+2} column count`)
    return Object.fromEntries(names.map((name,j)=>[name,fields[j].replace(/^"(.*)"$/,'$1').replaceAll('""','"')]))
  })
}

export function production(record) {
  const price={}
  for (const [key,label] of Object.entries({food:'Nahrung',wood:'Holz',stone:'Stein',gold:'Gold',iron:'Eisen'})) {
    assert.match(record[label],/^\d+$/)
    if (+record[label]) price[key]=+record[label]
  }
  return {price,ticks:Number(record.Zeit_roh)/500}
}
