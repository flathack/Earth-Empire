import {technologies} from './research.js'

export const columns=10,rows=Math.ceil(technologies.length/columns)
const tiles=new Map(technologies.map(({id},i)=>[id,
  `url('/research-art.svg') ${100*(i%columns)/(columns-1)}% ${100*Math.floor(i/columns)/(rows-1)}% / ${columns*100}% ${rows*100}% no-repeat`]))
export const researchArt=id=>tiles.get(id)
