// Tool and industry reliefs. All coordinates are local to the 64-unit tile.
const paint = color => color.startsWith('#') || color==='none' ? color : 'url(#'+color+')'
const path = (d,color='brass') => '<path d="'+d+'" fill="'+paint(color)+'"/>'
const line = (d,color='#392719',width=1.6) => '<path d="'+d+'" fill="none" stroke="'+color+'" stroke-width="'+width+'"/>'
const oval = (x,y,rx,ry,color='brass') => '<ellipse cx="'+x+'" cy="'+y+'" rx="'+rx+'" ry="'+ry+'" fill="'+paint(color)+'"/>'
const group = (transform,art) => '<g transform="'+transform+'">'+art+'</g>'
const repeat = (count,fn) => Array.from({length:count},(_,i)=>fn(i)).join('')
const wheel = (x,y,r) => group('translate('+x+' '+y+') scale('+r/16+')',
  oval(0,0,16,16,'iron')+oval(0,0,13,13,'#2c3435')+
  repeat(4,i=>group('rotate('+45*i+')',line('M0 -12V12','#cf9b51',2.4)))+oval(0,0,5,5)+oval(0,0,2,2,'iron'))
const seedling = path('M31 33Q11 35 8 12Q30 12 31 33M32 29Q30 8 56 5Q52 28 32 29','leaf')+
  line('M32 46V29L47 14M32 34L17 20','#d2d88e',2.5)
const flame = path('M13 54C2 45 14 31 9 23L21 33Q16 16 31 5Q28 24 41 28L46 16Q63 43 45 54Z','red')+
  path('M21 54Q13 47 20 39L25 44L31 24Q49 43 38 54Z','brass')

export const economyArt={
  hafts:group('rotate(37 32 32)',
    repeat(3,i=>group('translate('+i*10+' 0)',path('M18 5L25 4L24 40L26 56L18 59L17 53Z','wood')+
      line('M20 8L19 44','#ffd791')+oval(21.5,5,3.5,2,'paper')))+
    path('M17 25L45 22V35L17 38Z','paper')+line('M17 29L45 26M17 33L45 30M19 26L44 34')),
  windlass:path('M4 54L12 21H19L25 54H18L15 34L11 54ZM33 54L39 21H45L52 54H45L42 34L40 54Z','wood')+
    oval(40,23,6,14,'iron')+path('M15 13H40Q46 23 40 33H15Z','paper')+
    repeat(6,i=>line('M'+(17+i*4)+' 14q5 7 0 18','#81501f',2))+
    line('M33 31V52','#f9d996',3)+path('M31 48H35L37 54Q33 62 26 54L28 52Q32 56 31 48','iron')+
    oval(14,23,8,15,'wood')+oval(14,23,4,5)+path('M41 20H48V6H59V11H53V26H41Z'),
  drills:group('rotate(30 32 32)',
    path('M13 15L17 5H47L51 15H43L41 11H23L21 15Z','iron')+
    path('M22 11H42V30L37 41H27L22 30Z')+path('M27 36H37V46H34V60L30 63V46H27Z','iron')+
    path('M21 19H43V26H21Z','red')+line('M26 30H38M28 34H36M29 41H35')+oval(32,22,3,3,'iron')),
  research:path('M6 54Q22 32 41 8L49 11Q29 36 13 60Z','wood')+
    line('M11 53L40 16','#ecb574',2)+path('M30 7L55 18L51 27L42 25Q32 30 25 36Q12 26 13 10Z','stone')+
    path('M13 10L20 12Q21 23 31 31L25 36Q11 26 13 10Z','iron')+
    path('M39 5L47 9L38 27L30 23Z','paper')+line('M38 10L44 13M36 15L42 18M33 19L39 22'),
  saw:path('M5 41L41 10L53 24L47 31L42 29L43 34L37 32L37 38L31 36L31 42L25 40L25 46L19 44L19 50L13 48L12 52Z','iron')+
    line('M10 41L39 17','#f5fbff',2)+path('M36 9L48 5Q62 12 58 26L52 34L45 30L47 26L36 16Z','wood')+
    path('M44 11Q56 10 54 23L51 24L43 15Z','#312417')+oval(40,14,2,2)+oval(48,27,2,2),
  forestry:repeat(3,i=>group(['translate(1 15) scale(.7)','translate(29 17) scale(.66)','translate(9 1)'][i],
    path('M19 42H26V58H19Z','wood')+
    path('M22 4L36 24L30 22L40 36L32 34L44 49L22 45L2 50L11 35L5 36L15 22L9 25Z','leaf')+
    line('M22 12L15 21M21 22L13 31M21 33L11 43','#d4d69a',2))),
  logging:path('M30 32L44 10Q54 1 59 13L44 41Z','iron')+
    line('M37 33L53 12','#34404a',3)+
    path('M8 34V22H27V31H20V27H13V34ZM26 38V23Q34 16 46 27V36H41V29Q36 24 31 27V38Z','iron')+
    path('M5 34H43L49 48L39 56H8Z','red')+path('M14 37H36V51H14Z')+
    line('M17 40H32M17 44H32M17 48H32')+oval(42,45,4,4,'iron'),
  irrigation:path('M6 21L31 6L58 17L45 36L52 52L22 59L5 44L17 32Z','leaf')+
    path('M27 8L19 20L30 34L15 51L27 57L39 35L28 19L34 7Z','blue')+
    line('M25 14L23 20L33 34L24 49','#c6efff',2.5)+
    line('M11 24L22 33M7 39L18 42M12 34L19 37M36 16L53 22M38 22L50 27M41 29L47 31M38 42L48 46M36 47L48 51','#e4c487',3),
  plow:path('M5 13L9 8L32 28L58 21V28L33 35L27 47L21 44L25 32Z','wood')+
    path('M10 21L29 37L24 41L5 24Z','wood')+path('M6 36Q18 47 32 38L37 48Q24 62 8 55Q17 51 6 36Z','iron')+
    line('M12 53Q22 55 31 47','#d6e5ec',2)+wheel(46,41,13),
  enclosure:repeat(2,i=>group('translate(0 '+i*15+')',path('M4 28L58 14V22L4 36Z','wood')+
    line('M7 29L56 16','#e0b374',2)))+
    repeat(3,i=>group('translate('+i*20+' '+(-i*5)+')',path('M7 22L12 15L17 19V55L7 58Z','wood')+
    line('M10 24V52','#e7b379',2)+oval(13,30,2,2,'iron')+oval(13,45,2,2,'iron'))),
  pesticides:group('translate(29 26) scale(.56)',seedling)+
    path('M9 29L15 25V17H28V25L34 30V53Q22 59 9 53Z','iron')+
    path('M8 34H35V48H8Z','red')+path('M10 10H35L40 16L35 20H11Z')+
    path('M17 6H26V11H17ZM35 13L46 15L45 21L35 18Z','iron')+
    line('M48 18L57 16M48 21L59 24M48 24L54 30','#d8f6fc',2.6),
  hydroponics:path('M6 35H58L53 54L45 58H15L9 54Z','blue')+
    line('M32 37L31 46L22 51M32 39L38 45L46 48M31 46L36 53','#fceabe',2.4)+
    seedling+path('M4 32H60V39H4Z','iron')+line('M12 44H20M43 52H51','#b3f3ff',2),
  metal:path('M5 31H58Q52 42 39 42Q37 49 51 51V57H10V52Q25 49 22 42H10Z','iron')+
    path('M17 25L50 5L54 11L23 31Z','wood')+path('M9 13L21 6L34 24L20 31Z','iron')+
    line('M13 14L21 26M11 35H50','#f1f8fe',2)+path('M33 25H47L50 31H30Z'),
  amalgam:path('M6 38Q7 56 32 59Q56 56 58 38Z','iron')+oval(32,38,26,10,'stone')+
    repeat(5,i=>oval(13+i*9,37+i%2*4,5,4))+
    path('M32 4C29 14 18 19 20 29C22 43 43 43 44 29C46 20 36 14 32 4Z','iron')+
    line('M29 17Q21 27 26 31','#fff',3),
  steam:path('M6 51H58V57H6ZM9 6H23L20 15V31H12L11 15Z','iron')+
    path('M7 25H40Q49 36 40 47H7Z')+oval(10,36,5,11,'iron')+path('M17 25H23V47H17Z','red')+
    wheel(43,38,16)+path('M10 40L42 34V41L10 45Z','iron')+oval(41,38,3,3),
  hydraulics:path('M7 54L18 41L18 33L9 30L15 25L7 16L13 7L24 15L33 41L43 50L59 54V59H6Z','stone')+
    path('M14 28L37 19L41 28L19 32L29 37L15 36L9 44L14 34L4 32Z','blue')+
    line('M13 30L36 24','#e4fbff',3)+
    path('M36 17L55 7L59 26L39 29Z','iron')+path('M43 29L39 16L44 14L49 28Z')+
    path('M48 28H54L57 50H46Z','wood')+oval(49,31,5,5),
  atoms:repeat(3,i=>group('rotate('+60*i+' 32 32)',
    '<ellipse cx="32" cy="32" rx="28" ry="11" stroke="#f1cc82" stroke-width="2.6" fill="none"/>'+
    oval(56,26,4,4,'iron')))+oval(32,32,8,8,'red')+oval(30,29,3,3,'paper'),
  chisel:path('M4 51L14 37L28 38L37 50L31 57L10 59Z','stone')+
    group('rotate(45 32 32)',path('M25 4H39V37L42 51L32 62L22 51L25 37Z','iron')+
      path('M24 13H40V36H24Z','wood')+path('M21 7H43V14H21ZM24 31H40V37H24Z')+
      line('M29 17V28M29 39L27 50L32 56','#fff4d0',2))+
    line('M8 32L4 25M15 30V23M27 51L34 53','#f5cd7a',2.4),
  shafts:path('M5 55L9 21L19 9L40 7L56 22L60 55Z','stone')+
    path('M13 54L17 23H47L51 54Z','#192125')+
    path('M9 53L13 20H21L17 53ZM43 20H51L55 53H47Z','wood')+
    path('M8 15H56V25H8Z','wood')+oval(16,20,2,2)+oval(48,20,2,2)+
    line('M20 46H44M16 53H48','#9c643b',4)+line('M28 37L15 59M36 37L49 59','#d6e5ec',3)+
    line('M32 24V31','#f3c076',2)+oval(32,32,4,5,'paper'),
  blasting:line('M37 24Q35 8 47 12L52 10','#e3c082',3)+
    line('M52 5V15M46 7L57 13M48 14L56 6','#ffdb79',2.7)+
    group('rotate(34 32 32)',repeat(3,i=>group('translate('+i*11+' 0)',
      path('M16 12H27V54Q22 59 16 54Z','red')+line('M19 18V51','#f49d6e',2)+oval(21.5,12,5.5,3,'paper')))+
      path('M15 21H50V27H15ZM15 42H50V48H15Z','iron')),
  furnace:group('translate(8 23) scale(.8 .61)',flame)+
    path('M16 10L45 7L57 25L49 47H36L26 32L10 28Z','iron')+
    path('M11 22L50 15L54 22L13 30ZM31 39L52 33L50 40L34 46Z')+
    oval(30,10,15,5,'stone')+oval(35,27,8,8,'iron')+oval(35,27,4,4)+
    path('M11 25Q2 35 6 55H13Q9 39 22 29Z','red')+line('M13 28Q5 40 10 54','#ffd26e',3),
  core:path('M6 46L18 39H45L58 46V54L45 59H18L6 54Z','stone')+
    oval(32,47,19,7,'#51281b')+oval(32,48,15,4,'red')+
    path('M19 5H45V27L32 53L19 27Z','iron')+
    repeat(4,i=>group('translate('+i*2+' '+i*9+') scale('+(1-i*.11)+' 1)',
      path('M17 12L45 5L47 10L19 18Z'))),
}
