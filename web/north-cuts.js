// Original wool garments and fasteners. References in docs/nordgewaender.md.
const bronze=0xb18746,silver=0xb5b6ab,madder=0x8c3928,woad=0x344c61,moss=0x49543e
const both=[-1,1]

// Convex metal bosses are compressed along the depth axis of the chest.
function boss({shape,finishes,level},x,y,z,rx,ry,color=bronze,stone){
  if(level===2)return
  const rows=[]
  for(let i=0;i<=6;i++){
    const a=Math.PI*i/6
    rows.push([y-ry*Math.cos(a),rx*Math.sin(a),rx*.48*Math.sin(a),x,z])
  }
  shape(color,rows,10,0,finishes.metal)
  if(stone&&level===0)boss({shape,finishes,level},x,y,z+rx*.39,rx*.59,ry*.59,stone)
}

export const northCuts={
  22:{ // Hallstatt checks, lower half in plain wool
    palette:[0x88473c,0x6a543c,0x597465],hem:.568,flare:.243,pleat:.004,
    color:(y,a,c)=>{
      if(y<1.028)return c
      const warp=Math.cos(12*a)>.23,weft=Math.cos(44*y)>.26
      return warp&&weft?0x2d3932:warp||weft?0x61573d:c
    },
    trim({band,waist,dark}){
      band(waist,.05,dark)
      band(.637,.031,0x363e32)
      band(1.394,.028,0x363e32)
    },
    accessories(p){boss(p,.107,1.343,.13,.024,.024,bronze,madder)}
  },
  23:{ // Eura apron with a line of small bronze fittings
    palette:[0x485a49,0x695a4c,0x35505d],hem:.452,flare:.267,pleat:.006,
    trim({band,strip,waist}){
      strip(.512,waist,()=>0,.642,0x77776a)
      for(const s of both)strip(.512,waist,()=>s*.612,.03,bronze,.015)
      strip(.54,.56,()=>0,.61,bronze,.015)
      band(waist,.057,madder,.016)
    },
    accessories(p){
      if(p.level!==0)return
      for(let i=-5;i<=5;i++){
        const a=i*.102
        boss(p,.256*Math.sin(a),.592,.195*Math.cos(a),.008,.011)
      }
    }
  },
  24:{ // Folded shoulder mantle with a ribbed pin
    palette:[0x64553c,0x675249,0x62715b],hem:.59,flare:.234,pleat:.003,
    color:(y,a,c)=>y>1.196+.108*Math.sin(a)?woad:c,
    drape:(y,a)=>.017*Math.exp(-((y-1.265)**2)/.009)*(.8+.2*Math.cos(8*a)),
    trim({band,strip,waist,dark}){
      strip(1.084,1.307,y=>10*(y-1.196),.092,bronze,.014)
      band(waist,.049,dark)
      band(.673,.017,woad)
    },
    accessories(p){
      boss(p,.097,1.316,.15,.029,.03,bronze,woad)
      for(const s of both)boss(p,.097+s*.012,1.296,.158,.008,.01)
    }
  },
  25:{ // Paired oval fasteners and broad shoulder straps
    palette:[0x743c30,0x455b52,0x436272],hem:.484,flare:.261,pleat:.005,
    color:(y,a,c)=>y>1.286?0xb7a17c:c,
    trim({band,strip,waist,dark}){
      for(const s of both)strip(1.248,1.422,()=>s*.54,.117,0x534733)
      band(1.267,.034,dark,.015)
      band(waist,.028,dark)
    },
    accessories(p){
      for(const s of both)boss(p,s*.107,1.327,.139,.022,.038,bronze,0x836036)
    }
  },
  26:{ // Contrasting neck border and inset glass disks
    palette:[0x655677,0x854c3b,0x5c4c51],hem:.528,flare:.251,pleat:.006,
    trim({band,strip,waist,cream,dark}){
      band(1.385,.033,cream)
      strip(1.123,1.392,()=>0,.097,cream)
      band(waist,.054,dark)
      band(.575,.023,cream)
    },
    accessories(p){
      for(const s of both)boss(p,s*.133,1.365,.112,.026,.026,bronze,s<0?madder:0x32654e)
    }
  },
  27:{ // Woven front placket and a short necklace
    palette:[0xc3ac86,0xb7a88f,0x968a6d],hem:.564,flare:.255,pleat:.005,
    trim({band,strip,waist}){
      band(1.39,.026,madder)
      strip(1.183,1.406,()=>-.31,.078,madder)
      band(waist,.056,madder)
      for(const y of [.61,.651])band(y,.015,madder)
    },
    accessories(p){
      if(p.level!==0)return
      for(let i=-7;i<=7;i++){
        const t=i/7
        boss(p,.116*t,1.311+.065*t*t,.157-.041*t*t,.008,.009,[silver,woad,0xb25c34][Math.abs(i)%3])
      }
    }
  },
  28:{ // Neck ring with expanded ends
    palette:[0x49584b,0x68653e,0x3f5255],hem:.61,flare:.243,pleat:.004,
    trim({band,strip,waist,dark}){
      band(.658,.036,0x383c32)
      strip(.712,1.383,y=>2.06*(y-1.032),.12,0x705038)
      band(waist,.05,dark,.016)
    },
    accessories(p){
      p.shape(bronze,[[1.443,.099,.085],[1.45,.103,.091],[1.461,.095,.086],[1.467,.081,.072]],18,0,p.finishes.metal)
      for(const s of both)boss(p,s*.023,1.449,.088,.016,.016)
    }
  },
  29:{ // Round brooch over gathered cloth
    palette:[0x5d5062,0x4a6172,0x815341],hem:.545,flare:.245,pleat:.005,
    color:(y,a,c)=>y>1.244-.083*Math.sin(a)?moss:c,
    drape:(y,a)=>.018*Math.exp(-((y-1.296)**2)/.005)*(.86+.14*Math.cos(11*a)),
    trim({band,waist,dark}){
      band(waist,.041,dark)
      band(.606,.053,moss)
      band(1.394,.021,dark)
    },
    accessories(p){boss(p,0,1.331,.165,.032,.032,bronze,0x73543c)}
  }
}
