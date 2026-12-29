import {writeFile} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import {economyArt} from './research-economy.mjs'
import {civicArt} from './research-civic.mjs'
import {specialArt} from './research-special.mjs'
import {technologies} from '../web/research.js'
import {columns,rows} from '../web/research-art.js'

const palette={
  brass:['fff7d1','edc57d','995122','ffdb8d','85481c'],
  iron:['5d7781','efffff','acbbc0','748999','253946'],
  wood:['f8cb84','ca864b','9c542b','b16a3b','602c18'],
  leaf:['cedf8d','97ba60','4b854c','386a41','203d2b'],
  blue:['c3f4ff','74c2d6','357ca1','365c82','183353'],
  red:['ffa88c','da6250','aa3127','872321','551d18'],
  paper:['fffce7','ffecc3','dbb47e','efd49d','b58c5b'],
  stone:['f4e3bf','d5cab3','ac9f8c','948e82','686254']
}
const gradients=Object.entries(palette).map(([id,colors])=>
  '<linearGradient id="'+id+'" x2=".35" y2="1">'+colors.map((c,i)=>
    '<stop offset="'+i/4+'" stop-color="#'+c+'"/>').join('')+'</linearGradient>')
const drawings={...economyArt,...civicArt,...specialArt}
const families=technologies.map(t=>t.id.replace(/\d+$/,''))
function tile({id},i){
  const key=families[i],art=drawings[key]
  if(!art)throw new Error('Missing artwork for '+key)
  const rank=Number(id.slice(key.length))
  const count=families.filter(k=>k===key).length
  const pips=rank?Array.from({length:count},(_,j)=>{
    const x=32+(j-(count-1)/2)*Math.min(10,54/(count-1))
    return '<path d="M'+x+' 53l4.6 5-4.6 5-4.6-5Z" fill="'+(j<rank?'#ffdc84':'#152529')+'" stroke="'+(j<rank?'#6c431e':'#ac956a')+'" stroke-width="1"/>'
  }).join(''):''
  return '<svg id="tech-'+id+'" x="'+64*(i%columns)+'" y="'+64*Math.floor(i/columns)+'" width="64" height="64" overflow="hidden">'+art+pips+'</svg>'
}
export function atlas(){
  return ['<svg xmlns="http://www.w3.org/2000/svg" width="'+64*columns+'" height="'+64*rows+'" viewBox="0 0 '+64*columns+' '+64*rows+'" stroke="#251a12" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" fill="url(#brass)">',
    '<defs>',...gradients,'</defs>',...technologies.map(tile),'</svg>',''].join('\n')
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)
  await writeFile(new URL('../web/research-art.svg',import.meta.url),atlas())
