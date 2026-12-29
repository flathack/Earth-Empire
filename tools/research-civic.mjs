// Die Motive sind für die kleine Befehlsleiste gezeichnet. Helle Kanten
// trennen die einzelnen Werkstoffe auch bei geringer Auflösung.
const paint=c=>c.startsWith('#')||c==='none'?c:'url(#'+c+')'
const path=(d,c='brass')=>'<path fill="'+paint(c)+'" d="'+d+'"/>'
const line=(d,c='#291f18',w=1.5)=>'<path fill="none" stroke="'+c+'" stroke-width="'+w+'" d="'+d+'"/>'
const oval=(x,y,r,s,c='brass')=>'<ellipse cx="'+x+'" cy="'+y+'" rx="'+r+'" ry="'+s+'" fill="'+paint(c)+'"/>'
const disc=(x,y,r,c)=>oval(x,y,r,r,c)
const repeat=(n,draw)=>Array.from({length:n},(_,i)=>draw(i)).join('')
const flame=path('M45 31Q35 25 46 7Q46 15 52 20Q58 29 49 32Z','#ff9623')+
  path('M47 31Q43 27 47 20Q55 30 47 31','#fff9bd')
const water=path('M5 46Q12 41 18 46T31 46T45 46T59 46V55Q52 60 45 55T31 55T18 55T5 55Z','blue')+
  line('M6 48Q12 44 18 48T31 48T45 48T58 48','#c2e9ed',2)
const shield=path('M8 11Q23 12 32 5Q41 12 56 11L54 33Q52 48 32 59Q12 48 10 33Z')+
  path('M13 16Q25 16 32 10Q39 16 51 16L49 32Q47 45 32 53Q17 45 15 32Z','leaf')
const book=path('M5 16L32 20L59 16V52L33 58L5 52Z','red')+
  path('M8 11Q21 8 32 16Q43 8 56 11V48Q44 46 32 54Q20 46 8 48Z','paper')+
  line('M32 17V52M12 42L26 45M52 42L38 45','#795232')
const branch=path('M31 55L29 37L15 25L30 32L34 16L35 35L48 25L36 42L39 55Z','wood')
const peak=path('M7 39L23 10L32 26L39 16L56 40Z','stone')+
  path('M17 22L23 10L30 23L24 20L21 23L20 20Z','#e7eee6')
const wheel=(x,y,r)=>disc(x,y,r,'wood')+disc(x,y,r-3,'iron')+disc(x,y,3)
const pan=x=>line('M'+x+' 21l-9 19h18Z','#e8c283',1.8)+
  path('M'+(x-10)+' 39h20q-2 8-10 8t-10-8')
const leaf=(x,y)=>'<g transform="translate('+x+' '+y+')">'+
  path('M0 0Q-16 -4 -16 -18Q2 -17 0 0','leaf')+line('M-12 -14L0 0','#e3da83')+'</g>'

export const civicArt={
  fortification:
    path('M7 25H14V30H21V25H43V30H50V25H57V51H7Z','stone')+
    line('M7 35H57M7 43H57M13 35V43M51 35V43M17 43V51M47 43V51','#5a5248')+
    path('M16 5H23V12H29V5H35V12H41V5H48V21L44 25L47 51H17L20 25L16 21Z','stone')+
    path('M16 18H48V23H16Z')+
    line('M21 31H43M20 39H44M20 46H44M26 23V31M38 23V31','#625442')+
    path('M26 51V40A6 6 0 0 1 38 40V51Z','#1d282c')+
    line('M32 25V29','#28231f',3),
  commercialLaw:
    path('M30 7H35V48L47 53V57H17V53L30 48Z','iron')+
    path('M12 19L32 13L52 19V23L32 19L12 23Z')+disc(32,16,5)+pan(15)+pan(49)+
    line('M17 36H24M46 36H53','#ffd475',3),
  oilLamp:
    flame+line('M19 48C-3 45 5 17 20 38','#291f18',8)+
    line('M19 48C-3 45 5 17 20 38','#d59753',4)+
    path('M14 39Q27 29 43 33L55 29L59 34L46 48Q32 61 19 52Z','wood')+
    path('M14 39Q26 29 43 33L55 29L59 34L43 41Q25 48 14 39')+
    oval(28,37,8,3,'#392420')+line('M21 47Q31 52 41 46','#f7ba77',2),
  lantern:
    line('M23 18V12A10 7 0 0 1 43 12V18','#b9ac8e',4)+
    path('M14 21L23 14H43L51 21V54H14Z','iron')+
    path('M11 23L23 15H42L53 23Z')+path('M11 52H53V58H11Z')+
    disc(32,38,16)+disc(32,38,12,'#e68d32')+disc(32,38,8,'#fff5b3')+
    line('M24 37Q26 30 33 30','#fff',3),
  gasLamp:
    path('M28 34H36V52L44 55V59H20V55L28 52Z','iron')+
    path('M13 18H51L43 42H21Z','#ffd16b')+
    path('M21 18H43L38 40H26Z','#fff8c8')+
    path('M9 19L32 7L55 19Z','iron')+disc(32,8,4)+
    path('M18 40H46L39 46H25Z')+line('M32 39V30M27 29L32 34L37 29','#96662a',3),
  pulley:
    line('M11 53V23A19 18 0 1 1 49 23V45','#724a23',6)+
    line('M11 53V23A19 18 0 1 1 49 23V45','#ffd788',3)+
    wheel(30,23,16)+path('M25 14Q30 8 35 14V42H25Z')+disc(30,23,4,'iron')+
    line('M30 44V49C30 62 47 58 42 48','#31251d',8)+
    line('M30 44V49C30 62 47 58 42 48','#b8c2c2',4),
  concrete:
    path('M6 34L39 21L58 29V47L25 59L6 51Z','stone')+
    path('M6 34L39 21L58 29L25 42Z','#cccec0')+line('M25 42V58')+
    path('M12 35L24 20L43 26Z','iron')+
    line('M32 26L35 16L48 10','#3f3733',5)+line('M39 15L54 8','#37221e',10)+
    line('M39 15L54 8','#c37543',6)+line('M11 42L13 43M16 49L18 48M32 46L34 46M48 44L50 42','#545353',2),
  buildingCodes:
    path('M6 12L49 6L56 51L14 58Z','blue')+
    line('M14 19L41 15L45 40L18 44ZM28 17L31 42M16 31L23 30M30 29L43 27','#f4e9c7',2)+
    path('M8 56L48 10L58 51Z')+path('M26 48L44 28L48 46Z','blue')+
    line('M39 20L43 24M34 26L37 29M29 32L32 35M24 38L27 41'),
  flintTools:
    path('M7 8L24 11L38 22L44 35L34 43L20 37L10 22Z','stone')+
    path('M7 8L25 16L38 34L21 28Z','iron')+
    path('M10 22L21 28L34 43L20 37Z','#736555')+
    path('M30 41L41 31L58 50Q61 56 51 59Z','wood')+
    line('M31 42L42 32M35 46L46 36M39 50L50 40','#e6cb91',3),
  falconry:
    path('M9 56Q24 38 12 29Q20 1 43 10L52 18L47 32L39 40L47 57Z','stone')+
    path('M12 29Q19 3 42 10L53 19L36 18L30 24L21 25L20 34Z','iron')+
    path('M45 18Q63 22 56 35L51 28L40 30Z')+
    path('M26 23L40 19L33 29L34 44L27 34Z','#35291f')+
    disc(36,21,5)+disc(37,21,2,'#121315')+
    line('M15 54L23 45M25 55L29 49M37 53L38 47','#704c31',3),
  landCare:
    path('M5 51Q18 38 37 47L59 54L48 59H12Z','leaf')+
    branch+leaf(29,31)+leaf(39,23)+
    path('M35 38Q33 20 55 18Q55 36 35 38','leaf')+
    line('M35 38L50 23','#e3da83',2),
  habitatLaw:
    shield+path('M32 16L21 31H26L17 40H29V47H35V40H47L38 31H43Z','paper')+
    line('M32 23V39','#947031',2),
  selfSupply:
    path('M8 33L56 33L49 56L15 56Z','wood')+
    repeat(4,i=>line('M'+(13+i*12)+' 35l'+(5-i*3)+' 19','#dca961',2))+
    line('M12 42H52M14 50H50','#ffd78c',2)+
    path('M15 33Q6 10 21 9Q32 9 33 33Z','brass')+
    line('M12 18L20 15M14 25L24 21','#825027',3)+
    disc(40,26,10,'red')+leaf(39,18)+path('M6 32H58V37H6Z'),
  cofferdam:
    peak+repeat(6,i=>path('M'+(7+i*8)+' '+(32-i*2)+'l4 -4 4 2v25h-8Z','wood'))+
    path('M5 35L57 22V29L5 42Z')+water,
  dryDock:
    path('M5 20L14 16L22 48H43L50 16L59 20V58H5Z','stone')+
    line('M6 28H13M6 36H15M6 44H17M58 28H51M58 36H49M58 44H47','#f7e6bc',2)+
    path('M13 12L32 6L51 12L46 29L32 43L18 29Z','wood')+
    path('M13 12L32 17L51 12L49 19L32 24L15 19Z','iron')+
    line('M32 15V41','#f5bd6b',3)+path('M23 46H41V53H23Z','wood'),
  divingGear:
    path('M12 40V26A20 20 0 0 1 52 26V43L59 50L50 57H13L5 50Z')+
    path('M8 19H15V37H8ZM49 19H56V37H49Z','iron')+
    disc(32,28,16,'iron')+disc(32,28,12,'blue')+
    line('M27 18V38M37 18V38M21 24H43M21 32H43','#ecc67b',2)+
    path('M11 43Q32 52 53 43L56 49Q32 58 8 49Z','iron')+disc(32,51,3),
  philosophy:
    path('M14 57L21 44L16 34L12 21L20 9L34 5L46 11L48 22L55 32L49 34L47 44L35 46L33 57Z','stone')+
    path('M13 25L9 16L15 9L25 6L34 9L27 16L27 25L22 22L20 32Z','iron')+
    path('M26 30Q36 38 44 33L50 37L46 53L37 59L28 51Z','paper')+
    line('M37 20L45 19M40 23L44 23M37 39H45M30 39L34 48M40 46L39 53','#57493b',2),
  lawSchools:
    book+path('M12 24L32 12L52 24Z','stone')+
    repeat(3,i=>path('M'+(17+i*12)+' 24h6v17h-6Z','iron'))+
    path('M13 40H51V45H13Z')+disc(32,19,3),
  scientificMethod:
    path('M22 6H42V12H38V26L56 52Q58 58 49 58H15Q6 58 8 52L26 26V12H22Z','iron')+
    path('M22 37Q30 41 42 37L52 53H12Z','blue')+
    disc(28,46,3,'paper')+disc(39,42,2,'paper')+disc(32,29,3,'blue')+
    line('M23 33L14 47M29 14V25','#fff',2),
  civilLiberty:
    path('M23 32L28 58H36L41 32Z','wood')+
    path('M19 27Q10 19 22 10L25 18L35 4L37 18L47 10Q54 29 36 33Z','red')+
    path('M23 30L23 21L29 24L34 14L37 25L44 21L40 32Z','#ffdf77')+
    path('M14 28H50L39 39H25Z')+path('M23 38H41V43H23Z','iron')+line('M28 48H36M29 54H35','#fad382',2),
  digitalLibrary:
    path('M5 8H59V47H5Z','iron')+path('M9 12H55V42H9Z','#173b4c')+
    path('M27 47H37L40 54H49V58H15V54H24Z','iron')+
    path('M14 17Q25 15 32 21Q39 15 50 17V35Q39 33 32 39Q25 33 14 35Z','paper')+
    line('M32 21V38M18 23L27 25M18 29L27 31M37 25L46 23M37 31L46 29','#47718b',2)
}
