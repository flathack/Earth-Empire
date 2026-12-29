import {kernel} from './kernel.js'

// Resolve identifiers before sending a complete, synchronous batch to Rust.
// A dangling link must never turn into the zero index used for a root.
export function validateTiers(rows,last){
  const indices=new Map(rows.map(({id},index)=>[id,index+1]))
  if(indices.size!==rows.length)throw Error('Duplicate progression id')
  const tiers=rows.map(({epoch,from=epoch,to=last,previous,requires})=>{
    const parent=previous??requires
    if(!Number.isInteger(from)||!Number.isInteger(to)||from<1||to<from||to>15)
      throw Error('Invalid progression age')
    return [from,to,parent==null?0:indices.get(parent)??rows.length+1]
  })
  for(const [from,to,parent] of tiers)kernel.tier_push(from,to,parent)
  if(!kernel.tier_validate(last))throw Error('Invalid progression graph')
}
