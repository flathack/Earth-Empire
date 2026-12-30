import {cavalryGear} from './cavalry-tack.js'
import {heroes} from './warriors.js'
import {arrowGeometry} from './arrow.js'
// Wearable and hand-held profiles in metres. Weapon shafts point towards
// local +Y. The rig rotates them into the hands after solving the elbows.
const leather=0x613b21, brass=0xc19653, iron=0x586069, edge=0xb3b6ae, dark=0x282e2d
const firearms=new Set(['musket','rifle','laser','cannon','mortar','launcher','machinegun','flame'])
export function outfit(gear,unit,team){
  const ranged=firearms.has(gear)||gear==='crossbow', early=['club','stone','log'].includes(gear)||unit==='barbarian'
  const futuristic=gear==='laser', plated=['sword','axe','pike','halberd'].includes(gear)
  const period=ranged&&(gear==='musket'||gear==='cannon'||['sharpshooter','partisan'].includes(unit))
  const suit=unit==='dragoon'?0x30483e:unit==='carabineer'?0x793d2b:unit==='elite-guard'?0x733727:unit==='sharpshooter'?0x475137:futuristic?(unit==='watchman'?0xb8b8b2:unit==='guardian'?0x48576a:0x303d46):
    period?(unit==='arquebus'?0x865435:0x4b4d57):
    unit==='doughboy'?0x817455:unit==='marine'?0x58664e:0x5c5a41
  return {ranged,period,early,plated,futuristic,
    coat:unit==='gilgamesh'?0x912f23:ranged?suit:early?0x997552:plated?0x454246:0x704d33,
    pants:period?0xc2b7a3:ranged?suit:0x604733,
    sleeve:ranged?suit:early?0x9b7856:plated?iron:team,
    boots:futuristic?dark:leather}
}

export function uniform(shape,style,gear,unit,team){
  const {early,ranged,period,plated,futuristic,coat}=style
  if(Object.hasOwn(cavalryGear,unit)){
    riderArmour(shape,unit,team)
    return
  }
  if(unit==='gilgamesh'){
    // Pleated lapis mantle, bronze bands and a bound beard. All dimensions in metres.
    shape(0x244155,[[.68,.254,.187,0,-.045],[1.02,.198,.144,0,-.032],
      [1.32,.236,.154],[1.376,.267,.146],[1.433,.174,.104],[1.45,.089,.092]],28,.085)
    for(const [y,w,d,z] of [[.69,.258,.191,-.045],[1.03,.203,.15,-.032],[1.33,.25,.159,0]]){
      shape(brass,[[y,w,d,0,z],[y+.021,w,d,0,z]],28,.06)
    }
    shape(team,[[1.353,.264,.157],[1.393,.258,.146],[1.433,.182,.113]],28,.06)
    shape(0x30231c,[[1.63,.117,.138],[1.72,.109,.123],[1.767,.076,.084],[1.786,0,0]],28,.08)
    shape(brass,[[1.626,.127,.148],[1.677,.123,.142],[1.69,.113,.132]],24)
    shape(0x244155,[[1.644,.128,.15],[1.658,.128,.148]],24)
    for(let i=-2;i<=2;i++){
      const x=i*.025,z=.134-.008*Math.abs(i)
      shape(0x30231c,[[1.383+.012*Math.abs(i),.006,.009,x,z],[1.427,.016,.018,x,z],
        [1.495,.019,.024,x,z-.029],[1.54,.014,.014,x*1.25,z-.043]],10,.1)
      shape(brass,[[1.425,.017,.019,x,z],[1.436,.017,.019,x,z]],8)
    }
    return
  }
  const officer=heroes.find(w=>w.id===unit)
  if(officer){
    // Gilt shoulder clasps and contrasting trim follow the animated torso.
    const facing=officer.strategist?0x176060:[0x752f37,0x972d26,0x8d3c21,0x173f65,0x344c39,0x1e3045,
      0x952423,0x404c32,0x265455,0x183a62,0x502e64,0x195352][officer.from-4]
    shape(facing,[[1.31,.24,.174],[1.381,.267,.155],[1.42,.206,.127],[1.46,.092,.089]],24,.04)
    shape(brass,[[1.312,.247,.179],[1.337,.252,.175]],24)
    for(const side of [-1,1])shape(brass,[[1.362,.045,.052,side*.195,.08],
      [1.404,.049,.048,side*.191,.07],[1.423,.025,.031,side*.181,.06]],12)
    if(officer.from<=8)shape(facing,[[1.75,.023,.091,0,-.02],[1.828,.027,.12,0,-.047],[1.855,.011,.1,0,-.055]],12)
  }
  if(early){
    shape(leather,[[1.04,.023,.012,-.11,.099],[1.24,.026,.015,.021,.141],[1.41,.03,.021,.14,.08]],8)
    shape(team,[[1.622,.112,.128],[1.646,.114,.13]],20)
    return
  }
  if(!ranged){
    const metal=plated?iron:0x9c6d3c, rim=plated?edge:brass
    const high=gear==='pike'||gear==='halberd'
    shape(metal,[[1.62,.116,.13],[1.68,.108,.13],[1.72,.097,.113],[1.752,.071,.084],
      [high?1.849:1.795,.012,.014]],20)
    shape(rim,[[1.61,high?.154:.122,high?.169:.138],[1.634,.119,.136]],20)
    for(const s of [-1,1]){
      shape(metal,[[1.49,.008,.015,.083*s,.063],[1.521,.012,.029,.092*s,.061],[1.564,.017,.041,.096*s,.052],
        [1.626,.019,.043,.099*s,.033]],8)
    }
    if(['phalanx','shortsword'].includes(unit))
      shape(team,[[1.755,.019,.122,0,-.045],[1.842,.023,.143,0,-.062],[1.874,.009,.097,0,-.054]])
    if(plated){
      shape(iron,[[1.04,.182,.139],[1.141,.186,.155],[1.301,.224,.167],
        [1.372,.218,.14],[1.43,.146,.1]],24)
      shape(edge,[[1.038,.191,.144],[1.068,.183,.141]],20)
      shape(team,[[1.405,.162,.126],[1.449,.113,.091]],20)
    }else{
      for(let i=0;i<5;i++){
        const y=1.04+.062*i,w=.181+.009*i
        shape(i%2?0x805431:0x6a462e,[[y,w+.01,.153],[y+.062,w,.148]],18)
      }
    }
    return
  }
  if(period){
    const shako=unit==='grenadier'||unit==='elite-guard'
    const morion=unit==='arquebus'||gear==='cannon'
    const top=shako?1.94:morion?1.825:1.808
    const hat=morion?iron:0x362d25
    shape(hat,[[1.638,.121,.135],[1.66,.111,.137],[top-.012,shako?.139:.101,.118],[top,0,0]],20)
    shape(hat,[[1.633,.17,.182,0,.014],[1.657,.16,.169,0,.011]],18)
    shape(brass,[[1.653,.125,.141],[1.669,.123,.139]],18)
    for(const s of [-1,1]){
      shape(0xdac6a0,[[1.03,.024,.014,-.141*s,.073],[1.22,.029,.012,0,.147],
        [1.36,.027,.014,.117*s,.121],[1.415,.028,.021,.167*s,.077]],8)
    }
    shape(team,[[1.405,.176,.108],[1.455,.1,.086]],16)
    return
  }
  const armour=futuristic?coat:gear==='launcher'&&unit==='stinger'?0x667052:0x494b36
  const brim=unit==='doughboy'||gear==='mortar'
  shape(armour,[[1.615,.127,.144],[1.684,.125,.145],[1.748,.101,.122],[1.795,.046,.057],[1.8,0,0]],20)
  if(brim)shape(armour,[[1.621,.173,.181],[1.651,.131,.148]],20)
  shape(futuristic?team:0x353628,[[1.634,.13,.149],[1.658,.129,.15]],20)
  shape(armour,[[1.056,.199,.151],[1.282,.223,.171],[1.388,.22,.141],[1.44,.137,.099]],22)
  for(const s of [-1,1]){
    shape(dark,[[1.019,.082,.043,.093*s,.14],[1.15,.079,.049,.093*s,.155]],8)
    shape(armour,[[1.103,.084,.051,.093*s,.156],[1.158,.076,.044,.093*s,.15]],8)
    const tank=gear==='flame'||gear==='mortar'
    shape(tank?0x565641:armour,[[.965,.059,.046,.082*s,-.174],
      [1.02,.079,.081,.082*s,-.194],[1.378,.079,.082,.082*s,-.194],
      [tank?1.458:1.408,.043,.044,.082*s,-.194]],10)
    if(tank)shape(iron,[[1.17,.085,.087,.082*s,-.194],[1.196,.085,.087,.082*s,-.194]],10)
  }
  if(futuristic){
    shape(dark,[[1.473,.072,.089,0,.035],[1.552,.115,.126,0,.016],[1.645,.124,.144]],20)
    shape(0x78cad6,[[1.579,.102,.049,0,.095],[1.628,.118,.053,0,.095]],18)
    shape(team,[[1.243,.113,.024,0,.154],[1.268,.139,.026,0,.151]],12)
  }
}

// Forward is +Z. The two open cheek guards frame the face and the
// chamfered lip of the helmet clears the nose on every detail level.
function riderArmour(shape,unit,team){
  if(unit==='persian-cavalry'){
    // Soft felt tiara, folded neck flaps and a patterned wool waist sash.
    shape(0xcbb087,[[1.618,.126,.142],[1.743,.112,.129],[1.826,.08,.096,0,-.038],
      [1.841,.057,.077,0,-.096],[1.844,.006,.012,0,-.191]],22,.045)
    for(const s of [-1,1]){
      shape(0xb09671,[[1.399,.031,.067,s*.083,-.048],[1.501,.032,.097,s*.093,-.059],
        [1.648,.031,.089,s*.093,-.04]],12,.05)
    }
    for(const [y,w,d] of [[1.63,.133,.146],[1.035,.199,.15]]){
      shape(team,[[y,w,d],[y+.062,w-.005,d-.005]],24,.04)
      for(const h of [0,.054])shape(brass,[[y+h,w+.005,d+.005],[y+h+.006,w+.005,d+.005]],24)
    }
    for(let i=0;i<5;i++){
      const y=1.1+.055*i,w=.196+i*.01
      shape(i%2?0x885c31:0x9f7542,[[y,w+.005,.161],[y+.054,w,.149]],24,.024)
    }
    shape(team,[[1.363,.247,.155],[1.412,.2,.125],[1.454,.104,.109]],24,.04)
    return
  }
  if(unit==='carabineer'||unit==='dragoon'){
    const dragoon=unit==='dragoon'
    // Broad-brimmed felt cap for the early rider. A brass-crested cavalry
    // helmet with a swept horsehair tail distinguishes the later regiment.
    if(dragoon){
      shape(iron,[[1.626,.127,.148],[1.716,.114,.132],[1.778,.073,.087],[1.79,0,0]],24)
      shape(leather,[[1.618,.13,.109,0,.074],[1.636,.119,.092,0,.072]],18)
      shape(brass,[[1.63,.13,.146],[1.682,.127,.14]],22)
      shape(brass,[[1.678,.019,.139],[1.77,.026,.13,0,-.021],[1.856,.021,.095,0,-.055]],12)
      shape(0x282320,[[1.409,.014,.026,0,-.187],[1.62,.052,.04,0,-.172],
        [1.79,.042,.063,0,-.154],[1.864,.036,.091,0,-.079],[1.89,.001,.006,0,-.044]],14)
    }else{
      shape(0x393126,[[1.628,.209,.204],[1.651,.208,.204],[1.656,.116,.135],
        [1.769,.104,.114],[1.785,.083,.093],[1.795,0,0]],24,.036)
      shape(team,[[1.657,.121,.137],[1.699,.117,.13]],24)
      shape(0xdac6a0,[[1.675,.019,.037,-.107],[1.796,.025,.089,-.135,-.054],
        [1.873,.011,.061,-.136,-.185],[1.892,0,0,-.151,-.232]],12,.12)
    }
    for(const s of [-1,1]){
      shape(0xdac6a0,[[1.02,.024,.016,-.14*s,.078],[1.219,.031,.014,0,.151],
        [1.365,.029,.017,.127*s,.121],[1.424,.031,.026,.166*s,.068]],8)
      shape(team,[[1.36,.063,.098,.199*s],[1.406,.066,.094,.199*s],[1.44,.032,.054,.184*s]],14)
    }
    shape(team,[[1.407,.126,.112],[1.462,.099,.093]],18)
    shape(brass,[[1.181,.038,.019,0,.151],[1.251,.038,.019,0,.151]],8)
    return
  }
  const ancient=['horseman','spear-cavalry','war-elephant'].includes(unit)
  const knight=unit==='knight',late=unit?.endsWith('cuirassier')
  const imperial=unit==='imperial-cuirassier'
  const metal=ancient?0xa47642:late?0x757b80:iron
  const rim=ancient||late?brass:edge
  const high=unit==='cataphract'||unit==='horseman'
  shape(metal,[[1.624,.122,.14],[1.703,.115,.132],[1.764,.089,.092],
    [high?1.86:1.805,.009,.014]],22)
  shape(rim,[[1.612,.125,.15],[1.633,.124,.147]],22)
  if(knight){
    // Slotted visor, bevor and a short crest on the crown.
    shape(iron,[[1.482,.111,.117,0,.017],[1.541,.137,.159,0,.02],
      [1.587,.133,.145,0,.01]],18)
    shape(dark,[[1.586,.124,.153,0,.011],[1.615,.123,.149,0,.011]],18)
    shape(edge,[[1.61,.14,.164],[1.631,.131,.156]],20)
    for(const x of [-.045,-.022,0,.022,.045])
      shape(dark,[[1.525,.005,.006,x,.171-x*x*5],[1.57,.005,.006,x,.166-x*x*5]],6)
  }else if(!late){
    for(const s of [-1,1])shape(metal,[[1.484,.012,.021,s*.085,.084],
      [1.537,.019,.04,s*.099,.057],[1.633,.022,.065,s*.102,.036]],8)
  }else{
    shape(metal,[[1.616,.121,.11,0,.074],[1.633,.117,.091,0,.071]],18)
    shape(rim,[[1.632,.016,.143],[1.782,.021,.118,0,-.013],[1.829,.017,.089,0,-.041]],12)
    shape(imperial?0x272221:0x8e3932,[[1.459,.034,.033,0,-.18],[1.673,.044,.061,0,-.165],
      [1.798,.046,.128,0,-.105],[1.855,.032,.109,0,-.072]],14)
  }
  if(knight||unit==='spear-cavalry'||imperial)
    shape(team,[[1.759,.021,.064],[1.852,.037,.092,0,-.025],[1.961,.018,.062,0,-.092],[1.974,0,0,0,-.136]],14)
  if(ancient||unit==='cataphract'){
    for(let i=0;i<6;i++){
      const y=1.032+i*.059,w=.185+i*.009
      shape(unit==='horseman'?leather:metal,[[y,w+.01,.166],[y+.062,w,.152]],20)
      shape(rim,[[y,w+.011,.167],[y+.009,w+.009,.165]],20)
    }
  }else{
    shape(metal,[[1.026,.191,.144],[1.151,.194,.154],[1.298,.228,.178],[1.369,.221,.151],[1.43,.148,.106]],24)
    shape(rim,[[1.034,.2,.153],[1.056,.196,.152]],20)
  }
  shape(team,[[1.392,.216,.139],[1.428,.157,.117],[1.457,.114,.09]],20)
  for(const s of [-1,1])shape(rim,[[1.371,.025,.02,s*.156,.11],[1.417,.031,.023,s*.151,.105]],10)
}

export function shield(shape,gear,team,detailed=false) {
  if(!['mace','spear','sword','axe','pike','halberd'].includes(gear))return false
  const r=gear==='pike'||gear==='halberd'?.225:.32
  shape(leather,[[-.038,r,r],[.019,r,r],[.037,r-.028,r-.028]],24)
  shape(gear==='spear'?brass:iron,[[.019,r+.006,r+.006],[.041,r+.004,r+.004],[.045,r-.019,r-.019]],24)
  if(!detailed)shape(team,[[.034,r-.018,r-.018],[.05,.076,.076]],24)
  else{
    shape(brass,[[.051,.095,.095],[.057,.091,.091],[.06,.076,.076]],24)
    for(let i=0;i<10;i++){
      const a=PI2*i/10,x=.088*Math.sin(a),z=.088*Math.cos(a)
      shape(iron,[[.056,.006,.006,x,z],[.063,.004,.004,x,z],[.065,0,0,x,z]],6)
    }
  }
  shape(iron,[[.048,.084,.084],[.092,.056,.056],[.108,0,0]])
  for(let i=0;i<8;i++){
    const a=PI2*i/8,x=(r-.039)*Math.sin(a),z=(r-.039)*Math.cos(a)
    shape(brass,[[.036,.01,.01,x,z],[.052,.008,.008,x,z],[.056,0,0,x,z]],6)
  }
  return true
}
const PI2=2*Math.PI

// Keep the grip, bending limbs, string halves and nocked arrow on the
// existing skinned rig so instanced riders can be at different draw phases.
export function bowParts(grip,unit,makeParts){
  const half=unit==='longbow'?.87:unit==='composite-bow'?.56:.69
  const rows=Array.from({length:21},(_,i)=>{
    const t=i/10-1,r=.023-.014*Math.abs(t)
    return [t*half,r,r,0,-.235*t*t+(unit==='composite-bow'?.065*t**8:0)]
  })
  const stave=makeParts()
  stave.profile(0x986537,rows,9)
  const wood=stave.finish()
  const brace=-rows[0][4]
  grip.userData={half,brace}
  grip.add(wood)
  for(const sign of [-1,1]){
    const thread=makeParts()
    thread.profile(0xe4dbba,[[0,.003,.003],[half,.003,.003]],5)
    const string=thread.finish()
    string.position.z=-brace
    string.rotation.x=sign<0?Math.PI:0
    grip.add(string)
  }
  const shaft=makeParts()
  shaft.add(arrowGeometry(),[.72,0,0])
  const arrow=shaft.finish()
  arrow.position.z=-brace
  arrow.rotation.x=Math.PI/2
  grip.add(arrow)
}

export function weapon(shape,gear,unit,team){
  if(unit==='persian-cavalry'){
    // Balanced throwing spear with a leather grip and leaf-shaped point.
    shape(0x925f35,[[-.753,.016,.016],[.761,.014,.014]],9)
    shape(leather,[[-.093,.02,.02],[.103,.019,.019]],9)
    shape(brass,[[-.758,.018,.018],[-.719,.018,.018]],9)
    shape(edge,[[.731,.017,.017],[.781,.018,.015],[.81,.036,.009],[.943,0,0]],6)
  }else if(gear==='bow'){
    shape(leather,[[-.073,.028,.029],[.073,.028,.029]])
  }else if(gear==='crossbow'){
    shape(0x80502f,[[-.22,.034,.054],[.38,.026,.034],[.59,.024,.021]],8)
    for(const sign of [-1,1]){
      shape(iron,[[.32,.011,.014,sign*.388],[.42,.054,.019,sign*.272],[.5,.038,.023,sign*.036],[.52,.012,.017,0]],8)
      shape(0xdac6a0,[[.04,.004,.004],[.32,.004,.004,sign*.388]],5)
    }
  }else if(gear==='sling'){
    for(const sign of [-1,1])shape(leather,[[0,.007,.007],[.43,.007,.007,sign*.04]],6)
    shape(0x756453,[[.41,.03,.035],[.46,.052,.044],[.50,.017,.021]],8)
  }else if(gear==='stone'){
    shape(0x77705e,[[-.054,.031,.042],[-.021,.067,.072],[.049,.052,.059],[.079,.024,.032]],7,.14)
  }else if(['club','mace','log','axe'].includes(gear)){
    const beam=gear==='log'
    shape(leather,[[-.146,.028,.028],[.045,.019,.02],[.41,.038,.036],
      [beam?.86:.558,beam?.082:.045,beam?.082:.046]],9,.045)
    if(gear==='mace')shape(0x87623c,[[.41,.037,.039],[.464,.093,.092],[.537,.084,.084],[.573,.018,.019]],8,.18)
    if(gear==='axe')shape(iron,[[.366,.007,.024,0,-.138],[.426,.023,.122,0,-.071],
      [.514,.026,.129,0,-.081],[.545,.008,.046,0,-.15]],8)
    if(gear==='club')shape(0x79502c,[[.26,.029,.031],[.477,.059,.068],[.56,.063,.071],[.59,.041,.046]],9,.11)
  }else if(gear==='sword'){
    shape(leather,[[-.142,.022,.021],[.079,.018,.019]],8)
    shape(brass,[[.067,.037,.117],[.096,.036,.106]],10)
    const blade=unit==='shortsword'?.61:unit==='horseman'?.77:unit?.endsWith('cuirassier')?1.045:.91
    if(unit?.endsWith('cuirassier'))shape(brass,[[-.143,.015,.013,0,.013],[-.111,.014,.013,0,.074],
      [.024,.014,.013,0,.091],[.083,.015,.014,0,.083]],8)
    shape(unit==='shortsword'?brass:edge,[[.094,.013,.043],[blade-.116,.009,.029],[blade,0,0]],4)
    shape(brass,[[-.173,.029,.03],[-.13,.027,.033]],8)
  }else if(!firearms.has(gear)){
    const length=unit==='war-elephant'?2.41:unit==='knight'?2.08:unit==='spear-cavalry'?1.69:gear==='pike'?1.76:1.17
    shape(leather,[[-1.035,.019,.019],[length,.016,.016]],8)
    shape(gear==='spear'?brass:edge,[[length-.02,.022,.021],[length+.055,.044,.016],[length+.255,0,0]],8)
    if(unit==='knight'){
      shape(iron,[[.068,.082,.084],[.162,.041,.039],[.219,.018,.019]],14)
      shape(team,[[1.707,.008,.181,0,-.169],[1.936,.009,.144,0,-.134]],8)
    }
    if(gear==='halberd')shape(iron,[[.926,.004,.021,0,-.165],[1.03,.017,.127,0,-.088],
      [1.157,.022,.156,0,-.055],[1.213,.004,.016,0,-.169]],8)
  }else{
    // The trigger hand is the origin. Negative local Z points up when aimed.
    const tube=['launcher','mortar','cannon'].includes(gear)
    const long=gear==='musket'||unit==='sniper'||unit==='sharpshooter'
    const length=unit==='carabineer'?.703:unit==='dragoon'?.826:unit==='stinger'?.93:unit==='heavy-mortar'?.809:unit==='grenade-launcher'?.458:long?1.01:tube?.67:.566
    const finish=gear==='laser'?0x677886:gear==='musket'?leather:dark
    const radius=unit==='heavy-mortar'?.078:unit==='grenade-launcher'?.043:tube?.063:gear==='laser'?.042:.014
    if(!tube){
      shape(finish,[[-.26,.036,.066,0,-.046],[-.225,.032,.063,0,-.049],
        [-.06,.023,.028,0,-.064],[.063,.033,.036,0,-.063],
        [length*.68,.03,.028,0,-.057],[length*.736,.018,.019,0,-.061]],8)
      shape(finish,[[-.035,.023,.058,0,-.012],[.009,.026,.055,0,-.014]],8)
    }
    shape(gear==='cannon'?brass:iron,[[tube?-.365:-.046,radius,radius,0,-.094],
      [length,radius,radius,0,-.094]],12)
    shape(dark,[[length-.048,radius+.009,radius+.009,0,-.094],
      [length+.006,radius+.009,radius+.009,0,-.094],[length+.006,0,0,0,-.094]],12)
    if(unit==='carabineer'||unit==='dragoon'){
      // Fore-end bands, side lock, cock and ramrod.
      for(const y of [.196,length*.642])shape(brass,[[y,.032,.042,0,-.069],[y+.016,.032,.042,0,-.069]],12)
      shape(iron,[[-.052,.008,.021,.03,-.065],[.081,.008,.021,.03,-.065]],8)
      shape(iron,[[-.014,.012,.014,.034,-.077],[.004,.012,.023,.034,-.121],[.037,.012,.013,.034,-.131]],8)
      shape(edge,[[.1,.006,.006,0,-.029],[length-.044,.006,.006,0,-.065]],6)
    }
    if(tube){
      shape(gear==='cannon'?leather:0x5b603e,[[-.249,radius+.011,radius+.011,0,-.094],[.363,radius+.011,radius+.011,0,-.094]])
      for(const y of [-.244,.031,.33])shape(dark,[[y,radius+.016,radius+.016,0,-.094],[y+.021,radius+.016,radius+.016,0,-.094]])
      if(unit==='stinger')shape(dark,[[-.061,.026,.031,0,-.192],[.105,.026,.031,0,-.192]],8)
    }else if(gear==='machinegun'){
      shape(0x444633,[[.061,.068,.087,0,.012],[.187,.068,.087,0,.012]],8)
      for(let i=0;i<6;i++)shape(iron,[[.237+i*.039,.034,.033,0,-.082],[.253+i*.039,.034,.033,0,-.082]],10)
    }else if(gear==='laser'){
      shape(team,[[.163,.041,.039,0,-.095],[.318,.042,.039,0,-.095]],10)
      shape(0x89d7dd,[[length,.022,.022,0,-.094],[length+.012,.022,.022,0,-.094]],10)
    }else if(unit==='sniper'){
      shape(dark,[[-.083,.022,.022,0,-.132],[.149,.016,.016,0,-.132],[.179,.029,.029,0,-.132]])
    }else if(gear==='flame'){
      shape(brass,[[.434,.023,.023,0,-.095],[.553,.046,.046,0,-.095]])
    }
  }
}
