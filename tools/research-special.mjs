// One emblem per hospital or temple discipline. Keep y >= 54 for the rank.
const path=(d,metal='brass')=>`<path fill="url(#${metal})" d="${d}"/>`
const line=(d,stroke='#522e1d',width=1.5)=>
  `<path d="${d}" stroke="${stroke}" stroke-width="${width}" fill="none"/>`
const disc=(x,y,r,metal='brass')=>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#${metal})"/>`
const oval=(x,y,rx,ry,metal='brass')=>
  `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="url(#${metal})"/>`
const repeat=(n,draw)=>Array.from({length:n},(_,i)=>draw(i)).join('')
const glow='#ffebae'
const sun=(x,y,r)=>repeat(12,i=>
  `<g transform="rotate(${i*30} ${x} ${y})">${line(`M${x} ${y-r-2}v-4`,glow,2)}</g>`
)+disc(x,y,r)
const sword=path('M6 5L16 9 44 37 39 42 10 14Z','iron')+
  line('M10 9L40 39','#fff9ec')+
  path('M39 42L44 37 54 47 49 52Z','wood')+path('M31 44L45 30 48 33 34 47Z')+disc(52,49,3)
const column=x=>`<g transform="translate(${x} 0)">${path('M0 25H8L9 46H-1Z','paper')+
  line('M2 27L1 44M6 27L7 44','#845627')+path('M-2 22H10V26H-2ZM-2 45H10V49H-2Z')}</g>`

export const specialArt={
  citizenCombat:sword+`<g transform="translate(64 0) scale(-1 1)">${sword}</g>`+
    path('M14 15L32 10 50 15Q51 40 32 52Q13 40 14 15Z')+
    path('M18 18L32 14 46 18Q46 38 32 47Q18 38 18 18Z','red')+
    line('M32 15V46',glow,3)+disc(32,29,8)+disc(32,29,5,'iron')+
    line('M29 28Q30 26 33 26','#fff'),
  healing:path('M27 29Q23 10 6 8Q6 28 27 29ZM26 27Q17 12 32 5Q39 20 26 27Z','leaf')+
    line('M11 13L27 29 31 10','#dbdd92')+
    path('M28 32L47 8Q51 3 56 8Q60 12 54 16L35 35Z','stone')+
    line('M37 24L49 10',glow,2)+path('M20 45H44L49 52H15Z')+
    path('M8 28Q9 49 32 48Q55 49 56 28Z','stone')+
    path('M7 25Q32 29 57 25L56 32Q32 36 8 32Z')+
    line('M15 36Q20 43 29 43','#fff3d4',2),
  citizenSpeed:path('M13 6L34 8 30 24Q35 35 54 38Q60 40 58 47L35 49 20 43 18 47H6V35L13 26Z','wood')+
    path('M7 40L23 38 39 45 58 43V49L37 52 21 46 19 51H6Z','iron')+
    path('M11 5L36 7 34 14 10 12ZM9 26L30 21 33 27 8 33Z')+
    path('M20 24L27 22 29 28 22 30Z','iron')+
    line('M16 15L15 22M30 32L36 29M35 36L41 33M43 40L49 38',glow,2),
  population:path('M5 31Q9 49 24 48V52H41V48Q55 46 59 31Z','iron')+
    oval(32,31,27,7)+oval(32,31,23,4,'blue')+
    path('M32 5C29 13 21 17 23 24A9 9 0 0 0 41 22C40 16 34 12 32 5Z','blue')+
    line('M31 14Q24 22 28 25M12 39Q27 46 49 41','#ecffff',2.4)+
    line('M47 10V21M42 16H52M14 18V24M11 21H17',glow,2.4),
  prophetHp:sun(32,20,9)+path('M6 47L19 28 26 40 46 19 58 47Z','stone')+
    path('M22 46L27 17 32 10 37 17 42 46Z','paper')+
    path('M32 11L37 17 42 46H32Z','wood')+path('M26 18L32 10 38 18Z')+
    path('M18 44H46V48H51V52H13V48H18Z')+line('M28 22L26 40',glow,2),
  prophetSpeed:path('M5 37L21 9 31 24 41 5 59 37Z','stone')+
    path('M13 23L21 9 29 21 22 18 19 22ZM32 22L41 5 51 21 42 16 39 20Z','paper')+
    path('M5 36Q21 27 32 32Q45 26 59 34V51H5Z','leaf')+
    path('M16 52Q14 42 39 39Q50 37 28 32L33 30Q65 38 41 42Q28 44 36 52Z','paper')+
    line('M9 33L9 45M11 32V44','#5a371e',2)+path('M6 31V25H18L23 28 18 31Z','wood'),
  prophetRange:repeat(7,i=>`<g transform="rotate(${i*20-60} 32 32)">${line('M32 13V6',glow,2.7)}</g>`)+
    path('M5 32Q31 3 59 32Q32 59 5 32Z')+
    path('M10 32Q32 12 54 32Q32 51 10 32Z','paper')+
    disc(32,32,12,'blue')+disc(32,32,6,'wood')+
    line('M28 28L30 27','#fff',4)+line('M24 47L32 52 40 47',glow,2),
  templeWard:path('M9 23H55V48H9Z','wood')+
    path('M5 22L32 5 59 22Z')+path('M16 19L32 10 48 19Z','red')+
    column(12)+column(44)+path('M6 47H58V52H6Z','stone')+
    path('M21 29L32 25 43 29Q43 43 32 49Q21 43 21 29Z','blue')+
    line('M26 33Q26 40 32 43M32 29V38M28 33H36',glow,2),
  priestHp:path('M13 34C4 20 13 9 27 9C43 5 57 15 50 34Z','paper')+
    line('M24 11L18 22M34 10L28 21M43 13L38 23','#8e522c',3)+
    oval(32,32,27,6,'wood')+oval(32,33,23,4,'blue')+
    path('M5 32Q32 41 59 32Q55 47 41 48V52H23V48Q9 47 5 32Z','red')+
    line('M9 37Q32 44 55 37M23 48H41',glow,2),
  priestSpeed:path('M10 52L16 19H21L15 52Z','wood')+
    path('M15 25C8 19 10 5 22 5C36 5 30 21 23 18L20 14Q26 14 24 10Q14 8 20 23Z')+
    line('M19 26L15 48',glow)+
    path('M24 33Q38 7 50 11L56 35 50 36 46 17Q39 18 30 35Z','paper')+
    path('M21 29L55 26 58 49 24 52Z','wood')+
    path('M21 28L55 25 56 36 39 42 22 39Z','red')+
    line('M25 37L40 39 53 34','#f2d89b')+path('M35 35H43V46H35Z'),
  conversionRange:path('M7 43Q29 36 39 9L58 29Q36 29 12 50Z')+
    line('M11 44Q31 36 40 22',glow,2)+
    `<g transform="rotate(-43 47 19)">${oval(47,19,10,17)+oval(47,19,6,13,'wood')}</g>`+
    path('M5 42L10 39 16 49 11 52Z','iron')+
    line('M15 14L23 22M12 26L20 29M26 7L29 16',glow,3),
  conversionTarget:sun(32,18,7)+path('M6 25Q19 23 32 30Q45 23 58 25V51Q42 47 32 52Q22 47 6 51Z','red')+
    path('M8 22Q20 19 32 28Q44 19 56 22V46Q42 43 32 50Q22 43 8 46Z','paper')+
    line('M32 28V49M12 29L25 32M12 34L25 37M12 39L25 42M39 32L52 29M39 37L52 34M39 42L52 39','#785029',2)+
    path('M40 25L46 23V52L43 48 40 52Z','red'),
  spaceDockRepair:`<ellipse cx="32" cy="30" rx="25" ry="9" fill="none" stroke="#ffdc84" stroke-width="2.5" transform="rotate(-18 32 30)"/>`+
    disc(32,29,13,'blue')+
    path('M22 25L30 18 40 21 38 28 31 27 28 35 21 32Z','leaf')+
    line('M23 17Q32 10 42 16','#ecffff',2)+
    path('M8 42H26V48H8ZM10 39H24V42H10Z','iron')+
    path('M26 45H40V48H26Z','wood')+
    line('M31 38H43M37 32V44',glow,3)+disc(37,38,5,'brass'),
  conversionCooldown:path('M12 8H18V49H12ZM46 8H52V49H46Z','wood')+
    path('M19 10H45C45 24 35 24 35 29C35 34 45 34 45 47H19C19 34 29 34 29 29C29 24 19 24 19 10Z','blue')+
    path('M22 16H42L32 28ZM21 45L32 37 43 45Z','paper')+
    line('M32 27V39',glow,2)+path('M8 5H56V11H8ZM8 46H56V52H8Z')+
    line('M14 15V41M48 15V41',glow),
}
