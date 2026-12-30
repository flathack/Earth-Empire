// Working garments derived from drapery and textile references in docs/ostgewaender.md.
// Keep belts, pendants and fastenings in torso coordinates so tailor() fits them too.
const madder=0x8d3e2e, indigo=0x30465a, bronze=0xae793c, plum=0x5d3451

function clasp({shape,finishes},x,y,z,r,color=bronze){
  shape(color,[[y-r,.003,.003,x,z],[y,r,.009,x,z],[y+r,.003,.003,x,z]],10,0,finishes.metal)
}

export const eastCuts={
  30:{ // Hittite short wrap, gathered toward the hip
    palette:[0xbba073,0xc0ad8e,0x937957],
    hem:.617,flare:.248,pleat:.005,
    color:(y,a,c)=>y<.99?madder:c,
    trim({band,strip,waist,hem,dark,cream}){
      strip(hem+.021,waist,y=>.61-(waist-y)*2.12,.064,cream)
      band(waist,.065,dark)
      band(1.405,.018,madder)
    },
    accessories(ctx){
      clasp(ctx,.098,1.016,.13,.024)
    }
  },
  31:{ // Khmer front folds and a tucked sash
    palette:[0xb28555,0xd1ae76,0xb7a179],
    hem:.538,flare:.24,pleat:.003,
    color:(y,a,c)=>y<1.002?0x405e56:c,
    drape:(y,a)=>y<1?.012*Math.exp(-a*a*4)*Math.cos(24*a):0,
    trim({band,waist,gold}){
      band(waist,.047,bronze)
      band(waist+.015,.01,gold,.013)
    },
    accessories({shape,level,finishes}){
      if(level===2)return
      for(let i=-2;i<=2;i++){
        const x=i*.025
        shape(i%2?0x54786c:0x689281,[
          [.557+.015*Math.abs(i),.013,.009,x*1.35,.181],
          [.698,.016,.013,x*1.18,.179],
          [.884,.013,.012,x,.16],[.989,.009,.007,x*.71,.143]
        ],8,0,finishes.cloth)
      }
    }
  },
  32:{ // Nabataean folded girdle and mantle pin
    palette:[0xb47651,0xad875f,0x977554],
    hem:.481,flare:.257,pleat:.006,
    color:(y,a,c)=>y>1.29+.082*Math.cos(a+.7)?0xe0cfaa:c,
    trim({band,strip,waist,cream,dark}){
      band(waist-.041,.127,indigo)
      for(const y of [.955,.983,1.027])band(y,.009,cream,.014)
      strip(.702,.942,y=>-.75+.8*(y-.702),.095,dark)
    },
    accessories(ctx){clasp(ctx,-.124,1.339,.125,.024)}
  },
  33:{ // Etruscan mantle with contrasting curved woven border
    palette:[0xc4b491,0xdbc598,0xbba987],
    hem:.492,flare:.247,pleat:.004,
    drape:(y,a)=>.02*Math.max(0,y-.92)*(1+Math.cos(a+.8)),
    color:(y,a,c)=>y>1.015+.236*Math.sin(a)?madder:c,
    trim({strip,band,hem,cream}){
      const edge=y=>Math.asin((y-1.015)/.236)
      strip(.787,1.243,edge,.084,indigo,.013)
      band(hem+.048,.034,indigo)
      band(hem+.091,.012,madder)
      band(1.401,.018,cream)
    },
    accessories(ctx){clasp(ctx,.132,1.352,.126,.02,0xc6a962)}
  },
  34:{ // Punic paired overlapping panels
    palette:[0xc5ac84,0xa59376,0xc6b89b],
    hem:.443,flare:.26,pleat:.003,
    color:(y,a,c)=>y<.98?(Math.sin(a)<0?0x3e615b:indigo):c,
    trim({band,strip,hem,waist,gold,cream}){
      for(const side of [-1,1]){
        const edge=y=>side*(.041+3.26*(y-hem-.055)**2)
        strip(hem+.042,waist,edge,.038,cream)
      }
      band(waist,.061,plum)
      band(1.383,.022,gold)
    },
    accessories(ctx){
      if(ctx.level===0)clasp(ctx,0,1.37,.147,.019)
    }
  },
  35:{ // Armenian red outer coat with soft woven belt
    palette:[0x873936,0x954730,0x783034],
    hem:.554,flare:.238,pleat:.005,
    color:(y,a,c)=>Math.abs(a)<.105+Math.max(0,.94-y)*.57?0xceb797:c,
    trim({strip,band,waist,cream}){
      for(const side of [-1,1])
        strip(.577,1.428,y=>side*(.113+Math.max(0,.94-y)*.57),.048,indigo)
      band(waist,.086,cream,.015)
    },
    accessories({shape,finishes}){
      shape(0x675039,[[.814,.022,.021,.162,.09],[.83,.049,.043,.16,.09],
        [.927,.052,.045,.155,.09],[.961,.033,.026,.153,.083],[.998,.02,.018,.148,.08]],12,.034,finishes.leather)
    }
  },
  36:{ // Georgian collar and vertical woven panel
    palette:[0x56374d,0x59415d,0x6c465b],
    hem:.466,flare:.263,pleat:.005,
    trim({strip,band,hem,gold,cream}){
      strip(hem+.049,1.376,()=>0,.166,gold)
      strip(hem+.051,1.378,()=>0,.078,plum,.016)
      band(1.361,.052,gold,.015)
      band(1.382,.01,cream,.02)
      band(hem+.033,.018,gold,.013)
    },
    accessories(ctx){
      if(ctx.level===2)return
      for(const side of [-1,1])clasp(ctx,side*.074,1.382,.141,.012,0xded1ae)
    }
  },
  37:{ // Tibetan crossover with a full, bloused waist
    palette:[0x583931,0x464553,0x615044],
    hem:.503,flare:.252,pleat:.005,
    drape:(y,a)=>.029*Math.exp(-(((y-1.123)/.071)**2))*(1+.21*Math.sin(9*a)),
    trim({strip,band,waist}){
      const edge=y=>3.16*(y-1.30)
      strip(1.056,1.445,edge,.117,0x302a2b,.014)
      strip(1.308,1.445,y=>-edge(y),.082,0x302a2b,.013)
      band(waist-.026,.103,madder)
      band(waist+.046,.013,0xc6773b,.013)
    }
  }
}
