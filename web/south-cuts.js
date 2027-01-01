// Original textiles. See docs/suedgewaender.md for sources and period limits.
const ink=0x392c27, rust=0x93452f, indigo=0x304c67, garnet=0x842f30
const flax=0xdec99d, brass=0xb38950

// A small convex fastening in front of the garment, sized in metres.
function stud(shape,finish,x,y,z,r,color){
  shape(color,[[y-r,0,0,x,z],[y,r,r*.56,x,z],[y+r,0,0,x,z]],8,0,finish)
}

export const southCuts={
  38:{ // Haudenosaunee
    palette:[0x425369,0x44655b,0x5c4950],
    hem:.601,flare:.236,pleat:.003,
    color:(y,a,c)=>y<.981?0x815438:c,
    trim({band,strip,cream,dark,waist,level}){
      const sash=y=>3.16*(y-1.182)
      strip(.92,1.428,sash,.194,garnet)
      for(const s of [-1,1])strip(.921,1.428,y=>sash(y)+s*.121,.018,cream,.014)
      band(waist,.065,dark,.017)
      band(.659,.014,flax)
      if(level===0)band(.693,.008,flax)
    },
    accessories({shape,level,finishes}){
      if(level===2)return
      stud(shape,finishes.metal,.095,1.343,.149,.019,0xc0b89f)
      if(level===0)for(let i=0;i<5;i++){
        const y=1.09+i*.046,a=3.16*(y-1.182)
        stud(shape,finishes.cloth,.204*Math.sin(a),y,.163*Math.cos(a),.006,flax)
      }
    }
  },
  39:{ // Muisca
    palette:[0xc89763,0xcaad7b,0xaa7454],
    hem:.459,flare:.257,pleat:.004,
    drape:(y,a)=>.018*Math.exp(-((y-1.21)**2)/.032)*(1+.25*Math.cos(8*a)),
    color(y,a,c){
      if(y<.94)return 0x865039
      if(y>1.085&&y<1.225&&Math.abs(y-1.155)<.061*Math.abs(Math.cos(8*a)))return ink
      return c
    },
    trim({band,strip,cream}){
      for(const y of [.544,.608,1.05,1.233])band(y,.022,ink)
      band(.942,.063,cream)
      strip(.487,.93,()=>.56,.069,flax)
    }
  },
  40:{ // Samoan siapo as one Polynesian textile reference
    palette:[0xd6ac76,0xc9895e,0xe2c499],
    hem:.565,flare:.253,pleat:.003,
    color(y,a,c){
      if(y<.714||y>1.277){
        const edge=y<.714?.647:1.352
        return y-edge>.056*Math.cos(12*a)?rust:ink
      }
      return Math.cos(a*8)*Math.cos(y*26)>.48?0x975331:c
    },
    trim({band,waist}){
      band(.716,.014,ink)
      band(1.256,.014,ink)
      band(waist,.078,0x70342a)
    },
    accessories({shape,linen,finishes}){
      // A soft gathered end at the hip rather than a metal buckle.
      shape(linen,[[.876,.017,.007,-.131,.125],[.893,.034,.013,-.127,.128],
        [.989,.019,.016,-.116,.122],[1.025,.036,.03,-.112,.121],
        [1.052,.011,.014,-.11,.112]],10,.13,finishes.cloth)
    }
  },
  41:{ // Swahili coast
    palette:[0xe2d6bc,0xcacabb,0xd1c4a3],
    hem:.471,flare:.239,pleat:.005,
    color(y,a,c){
      if(y>1.008)return c
      return Math.cos(16*a+1.6*y)>.22?0x54748c:indigo
    },
    trim({band,strip,cream,waist}){
      band(waist,.068,indigo)
      band(.55,.026,cream)
      strip(.497,waist,y=>-.51+.32*(y-waist),.041,cream)
      strip(1.222,1.423,()=>0,.051,indigo)
      band(1.409,.018,indigo)
    }
  },
  42:{ // Mali
    palette:[0x926946,0x6a5340,0x805038],
    hem:.418,flare:.277,pleat:.006,
    drape:(y,a)=>.018*Math.sin(a)**2*Math.exp(-((y-1.12)**2)/.032),
    color:(y,a,c)=>Math.cos(a*10)>.56?0x48352a:c,
    trim({band,strip,cream,dark,level}){
      for(const s of [-1,1]){
        const edge=y=>s*(.23+Math.max(0,y-1.306)*1.6)
        strip(1.071,1.434,edge,.077,cream)
        if(level===0)strip(1.071,1.434,edge,.019,dark,.013)
      }
      for(const y of [.487,.551])band(y,.018,cream)
      strip(1.067,1.099,()=>0,.286,cream)
    }
  },
  43:{ // Bengal
    palette:[0xe1d7bc,0xc9c5b4,0xe6cbaa],
    hem:.437,flare:.248,pleat:.005,
    drape:(y,a)=>.013*Math.sin(13*a+5*y)**2*Math.max(0,1.07-y),
    color:(y,a,c)=>Math.cos(12*a)*Math.cos(39*y)>.77?0xb27156:c,
    trim({band,strip,cream,gold}){
      const border=y=>2.51*(1.076-y)
      strip(.674,1.408,border,.186,garnet)
      strip(.674,1.408,border,.097,cream,.014)
      strip(.674,1.408,border,.024,gold,.019)
      band(.508,.041,garnet)
      band(.572,.011,gold)
    }
  },
  44:{ // Portuguese doublet
    palette:[0x833e37,0x53655b,0x574761],
    hem:.664,flare:.227,pleat:.003,
    color:(y,a,c)=>y<.955?0x423b33:c,
    drape:(y,a)=>.011*Math.cos(a)**2*Math.exp(-((y-1.25)**2)/.021),
    trim({band,strip,cream,dark,waist}){
      strip(.98,1.417,()=>0,.072,dark)
      band(waist,.046,dark,.013)
      band(1.407,.028,cream)
    },
    accessories({shape,level,finishes}){
      shape(flax,[[1.428,.103,.096],[1.448,.084,.085],[1.479,.081,.081],
        [1.484,.075,.078]],18,.035,finishes.cloth)
      if(level===2)return
      for(const [y,z] of [[1.077,.158],[1.147,.167],[1.217,.176],[1.287,.172],[1.357,.156]])
        stud(shape,finishes.metal,0,y,z,.009,brass)
    }
  },
  45:{ // Castilian wool doublet with a short flared skirt and linen collar
    palette:[0x512d35,0x353c46,0x664335],
    hem:.756,flare:.243,pleat:.004,
    color:(y,a,c)=>y<.959?ink:c,
    drape:(y,a)=>.012*Math.cos(a)**2*Math.exp(-((y-1.17)**2)/.025),
    trim({band,strip,cream,dark,waist,level}){
      band(waist,.056,dark,.015)
      band(.783,.016,rust)
      strip(1.01,1.419,()=>0,.102,ink)
      for(const side of [-1,1]){
        strip(1.014,1.402,y=>side*(.143+.66*(y-1.01)),.055,dark,.014)
        if(level===0)strip(1.013,1.405,()=>side*.048,.01,flax,.015)
      }
      band(1.414,.021,cream)
    },
    accessories({shape,level,finishes}){
      shape(flax,[[1.433,.09,.09],[1.458,.13,.115],[1.47,.123,.114],
        [1.476,.077,.081]],24,.047,finishes.cloth)
      if(level===2)return
      for(const [y,z] of [[1.05,.168],[1.12,.174],[1.19,.18],[1.26,.179],[1.33,.17],[1.39,.151]])
        stud(shape,finishes.metal,0,y,z,.008,brass)
    }
  }
}
