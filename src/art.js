'use strict'
const strokes={
  locate:'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M12 1v5m0 12v5M1 12h5m12 0h5M14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  down:'m6 9 6 6 6-6',
  plans:'M3 6h2m4 0h12M3 12h2m4 0h12M3 18h2m4 0h12',
  pin:'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0 M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  heart:'M12 21 4 13C-2 6 6-1 12 6c6-7 14 0 8 7Z',
  search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0M16 16l5 5',
  share:'M12 15V2m-5 5 5-5 5 5M5 11H4a1.5 1.5 0 0 0-1.5 1.5V19A2 2 0 0 0 5 21h14a2 2 0 0 0 2-2v-6a2 2 0 0 0-2-2h-1',
  grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  eats:'M4 3v5q0 3 3 3t3-3V3M7 3v18m12 0V3c-4 3-5 7-5 11h5',
  cafe:'M3 8h14v5a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6zM17 9h2a3 3 0 1 1 0 6h-2M6 2v2m4-2v2m4-2v2M3 22h15',
  fun:'M7 5h10c3 0 4 4 5 11 .5 5-3 5-5 2l-2-2H9l-2 2c-2 3-5.5 3-5-2C3 9 4 5 7 5zM6 11h4m-2-2v4m7-2h.1m2.4-2h.1',
  sight:'M2 8q0-2 2-2h3l2-3h6l2 3h3q2 0 2 2v10q0 2-2 2H4q-2 0-2-2z M16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  plus:'M12 4v16M4 12h16',minus:'M4 12h16',x:'m6 6 12 12M6 18 18 6',right:'m9 5 7 7-7 7',left:'m15 5-7 7 7 7',
  fit:'M3 8V4q0-1 1-1h4m8 0h4q1 0 1 1v4m0 8v4q0 1-1 1h-4M8 21H4q-1 0-1-1v-4M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  route:'M8 18a3 3 0 1 1-6 0 3 3 0 1 1 6 0m14-12a3 3 0 1 1-6 0 3 3 0 1 1 6 0M16 6H7a3 3 0 1 0 0 6h10a3 3 0 0 1 0 6H8',
  edit:'m4 16 12-12q1.5-1.5 3 0l1 1q1.5 1.5 0 3L8 20l-5 1zM14 6l4 4',
  cal:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2zM7 2v6m10-6v6M3 11h18M8 15h.2m3.8 0h.2m3.8 0h.2M8 18h.2m3.8 0h.2',
  walk:'M15 4a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0M5 13l2-4 5-2 3 4 4 1m-7-5-2 7 5 3 1 5m-6-8-2 5-4 3',
  car:'m3 10 2-5q.5-1 2-1h10q1.5 0 2 1l2 5M3 10q-1 0-1 2v5q0 1 1 1h18q1 0 1-1v-5q0-2-1-2zM5 14h2m10 0h2M4 18v2m16-2v2M3 9 1 8m20 1 2-1',
  train:'M5 6q0-3 3-3h8q3 0 3 3v9q0 3-3 3H8q-3 0-3-3zM5 11h14M8 18l-3 4m11-4 3 4M9 14.5h.1m5.9 0h.1M12 3v8',
  bike:'M9 16a4 4 0 1 1-8 0 4 4 0 1 1 8 0m14 0a4 4 0 1 1-8 0 4 4 0 1 1 8 0M5 16l4-8h7l-4 8H5m7 0L8 5H5m14 11-4-12h3',
  note:'M3 5q0-2 2-2h14q2 0 2 2v10l-6 6H5q-2 0-2-2zM15 21v-6h6M7 8h10M7 12h6',
  clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 6v6l4 2',
  check:'m4 12 5 5L20 6',copy:'M8 10q0-2 2-2h9q2 0 2 2v9q0 2-2 2h-9q-2 0-2-2zM15 5V4q0-1-2-1H5q-2 0-2 2v8q0 2 2 2h.5',
  arrow:'M3 12h18m-7-7 7 7-7 7',back:'M21 12H3m7-7-7 7 7 7'
}
const I=(k,w=17,fill=false)=>`<svg class="ico" aria-hidden="true" width="${w}" height="${w}" viewBox="0 0 24 24" fill="${fill?'currentColor':'none'}" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="${strokes[k]}"/></svg>`
const repeat=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join('')
const box=(x,y,w,h,c,rx=0)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${c}"/>`
const circ=(x,y,r,c)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`
const path=(d,c)=>`<path d="${d}" fill="${c}"/>`
const line=(d,c,w=1)=>`<path d="${d}" stroke="${c}" fill="none" stroke-width="${w}" stroke-linecap="round"/>`
function pearl(x,y,k){
  return `<g transform="translate(${x} ${y}) scale(${k})">`+
    line('M-18 0 -4-32 0-74 4-32 18 0 M0-32V0','#516595',4)+line('M0-65v-50','#566488',1.8)+line('M0-72v-33','#d94a63',2.7)+
    box(-6,-73,12,44,'#c3d1e7')+box(-5,-73,3,44,'#ffffff')+box(2,-73,2,44,'#788aca')+
    repeat(4,i=>box(-7,-42-i*7,14,3,'#7b8ac0',1))+
    [[-27,15],[-73,11],[-93,4]].map(([h,r])=>circ(0,h,r+1,'#793966')+circ(0,h-1,r,'#bd496f')+circ(-r*.19,h-r*.21,r*.76,'#f5677b')+circ(-r*.46,h-r*.53,r*.23,'#ffcbaf')+box(-r-1,h-1,r*2+2,2,'#ffe2c2',1)).join('')+'</g>'
}
function tower(){
  return `<svg class="monument" width="82" height="97" viewBox="0 0 110 126" aria-hidden="true">`+
    '<ellipse cx="53" cy="115" rx="50" ry="9" fill="#6ea584" opacity=".42"/>'+
    path('M54 111V30L74 24V111Z','#88a9e2')+path('M74 24L82 33V111H74Z','#5f7dc3')+
    path('M59 36L70 33V43H59Z','#eaf8ff')+box(57,48,5,57,'#c4e6ff')+
    path('M78 110Q73 60 90 48L99 53Q90 72 101 110Z','#73a0d4')+
    repeat(8,i=>line('M79 '+(65+i*6)+'l17 -5','#add5f3',2))+
    box(16,69,13,42,'#7994ce')+box(12,76,10,37,'#b9d9fa')+pearl(43,114,.95)+
    repeat(11,i=>circ(8+9*i,112+Math.cos(i)*2,5+i%3,['#74c692','#4fa37c','#99cf7c'][i%3]))+'</svg>'
}
function wheel(){
  return '<svg class="monument" width="62" height="61" viewBox="0 0 90 90" aria-hidden="true">'+
  '<ellipse cx="45" cy="81" rx="37" ry="6" fill="#8daaca" opacity=".35"/><circle cx="45" cy="38" r="32" fill="#ffffff70" stroke="#7d8fc1" stroke-width="3"/>'+
  repeat(12,i=>`<g transform="rotate(${i*30} 45 38)">`+line('M45 6V38','#91a2ce',1.8)+circ(45,6,5,['#ff7975','#ffa543','#547bea','#67bcaf'][i%4])+circ(44,5,2,'#edf8ff')+'</g>')+
  line('M31 79 45 38 60 79','#5472b4',5)+circ(45,38,6,'#ef655c')+circ(45,38,3,'#fff2a5')+box(22,75,48,7,'#858ada',2)+
  repeat(3,i=>circ(12+i*8,79-i%2*3,6,['#72be82','#479f7f','#92c875'][i]))+'</svg>'
}
function postcards(k){
  const cloud=path('M-5 21q8-7 14-6 8-14 20 1 9 0 13 6H-5M61 32q6-8 12-6 6-10 16-2l5 1v7','#fff9ea')
  const leaf=(x,y,c)=>circ(x,y,10,c)+circ(x+8,y+4,8,c)+circ(x-5,y+6,8,c)
  let s=''
  if(k==='museum'){
    s=box(0,0,100,100,'#8cc9f7')+cloud+box(0,73,100,27,'#d8c4ab')+
      box(14,42,72,43,'#8a6a5b')+box(25,22,7,17,'#b5825d',2)+box(66,22,7,17,'#805538',2)+
      path('M10 36Q48 17 90 36V49H10Z','#d9ab7b')+box(7,37,86,7,'#f2d398',3)+
      box(7,45,86,4,'#a17955')+box(14,52,72,30,'#514849')+box(9,51,82,4,'#e6c79c')+
      repeat(10,i=>box(13+i*8,54,4,27,'#f5d6a7')+box(17+i*8,54,2,27,'#b29272'))+
      box(33,64,34,18,'#443a37')+path('M30 80H70L89 100H11Z','#e1cab1')+
      repeat(5,i=>box(29-i*3,82+i*4,42+i*6,1.5,'#a4866e'))+
      leaf(5,66,'#508768')+leaf(96,67,'#4ca175')+leaf(3,83,'#7cb54b')+leaf(92,85,'#94ba50')
  }else if(k==='shen'||k==='bun'||k==='xiaolong'){
    s=box(0,0,100,100,'#f5bf81')+circ(51,60,54,'#b45832')+circ(51,55,52,'#ffdd9e')+circ(51,55,46,'#bc7139')+
    repeat(9,i=>box(4,17+i*10,94,3,'#f6c279',2))
    for(const [x,y,col] of [[44,29,'#fff6d8'],[75,43,'#ffdb91'],[21,56,'#f9be68'],[54,59,'#fff0be'],[77,81,'#fff8e2'],[34,85,'#fff2bf']]){
      s+=`<g transform="translate(${x} ${y})">`+circ(0,3,17,'#a75626')+circ(0,0,17,'#e59a49')+circ(-1,-2,16,col)+circ(-4,-6,10,'#fff9db')+
      repeat(8,i=>`<g transform="rotate(${i*45} 0 -5)">`+line('M0-5 Q-4-8 0-14','#ebb66c',1.6)+'</g>')+circ(0,-5,4,'#c38045')+box(-6,-10,5,3,'#427d44',1)+box(2,-3,4,3,'#75a434',1)+'</g>'
    }
    s+=line('M55 43 108 0M58 51l52-36','#9d4825',5)+line('M55 42 108-1M58 50l52-36','#642f22',2)
  }else if(k==='yu'){
    s=box(0,0,100,100,'#a9ddd8')+cloud+leaf(13,40,'#6ca44f')+leaf(90,35,'#579458')+leaf(22,50,'#36664c')+leaf(76,53,'#608251')
    for(let i=0;i<3;i++){
      const x=50,y=12+21*i,w=21+8*i
      s+=box(x-w+9,y+10,w*2-18,23,'#9d4325')+repeat(5,j=>box(x-w+12+j*(w-11)*.4,y+15,(w-13)*.31,10,'#fdd18a'))+
       path(`M${x-w-7} ${y+6}q8 6 ${w+7}-10Q${x+w-4} ${y+11} ${x+w+7} ${y+6}l-6 8H${x-w}Z`,'#263e44')+
       box(x-w,y+13,2*w,3,'#cb4e23')+circ(x-w+6,y+20,3,'#ee3f1b')+circ(x+w-6,y+20,3,'#ee3f1b')
    }
    s+=box(0,83,100,17,'#529b90')+leaf(6,77,'#437745')+leaf(98,71,'#2a6450')+path('M4 96Q45 60 98 93L98 100Q45 76 4 102Z','#ffe2ae')+line('M4 94Q45 58 98 91','#b44523',3)
  }else if(k==='aquarium'){
    s=box(0,0,100,100,'#62c9e2')+path('M0 20Q45 30 100 10V100H0Z','#2e97c7')+path('M-8 72Q61 59 106 20V103H0Z','#235b9b')+
      repeat(7,i=>circ(11+i*12,15+Math.sin(i*2)*9,1+i%3,'#bafaff'))+
      path('M15 47Q23 34 44 31L59 20L58 33Q70 37 79 45L95 33L91 47L96 60L79 50Q60 64 41 58L28 63L31 55Q20 54 15 47Z','#a0e4f6')+
      path('M15 47Q21 53 37 52L45 66L54 54L79 48Q59 62 42 58Q20 57 15 47Z','#d4faff')+
      circ(29,43,3,'#113956')+line('M21 49l6 1','#38638b',1.5)+
      repeat(5,i=>line('M'+(6+i*5)+' 100q-9 -8 0 -'+(14+i%3*7),['#34b397','#6eda9a'][i%2],5))+
      path('M96 100Q77 93 80 66Q85 82 91 77L99 68L96 88L106 81V100Z','#fa8765')+circ(66,77,6,'#ffa63e')+path('M70 77L79 71V83Z','#fe9740')
  }else if(['manner','coffee','latte','coast','star','lounge','tea','bundtea','costa','riverside'].includes(k)){
    s=box(0,0,100,100,'#d9af84')+path('M0 0H85L0 96Z','#f3d9ad')+circ(48,56,39,'#a57243')+circ(48,50,39,'#fcf2dc')+circ(48,50,31,'#eed7b6')+
      line('M64 66l14 14','#fff8eb',13)+circ(47,50,28,'#a5704e')+circ(46,47,28,'#fff8eb')+circ(46,47,24,'#bb7136')+
      path('M47 64Q21 44 31 35Q41 30 47 43Q53 29 62 35Q72 43 47 64Z','#ffebb6')+
      line('M46 58Q38 55 33 45M49 58Q57 55 61 45','#dca15c',2)+line('M51 60L39 40','#fef6d9',2)+
      leaf(7,6,'#558252')+leaf(2,15,'#96ad59')+leaf(96,94,'#3c815a')
  }else if(k==='tower'){
    s=box(0,0,100,100,'#87bef2')+cloud+box(0,84,100,16,'#5872a3')+
    path('M6 91V35L24 29V91Z','#617ea7')+path('M25 91V29L34 35V91Z','#406596')+box(11,40,8,9,'#a1daf7')+
    path('M34 96Q60 45 49 9L68 4Q87 52 82 96Z','#365992')+
    path('M34 96Q60 45 49 9L62 12Q73 37 57 96Z','#75b6d7')+
    repeat(14,i=>line('M'+(53-Math.pow(i/3.3,2))+' '+(14+i*6)+'l'+(17+i*2)+' -6','#b7eafa',1.4))+
    box(86,42,13,50,'#507696')+leaf(6,95,'#56925a')+leaf(97,96,'#599954')
  }else if(k==='bund'||k==='pearl'||k==='boat'){
    s=box(0,0,100,100,'#a694ce')+box(0,19,100,65,'#efa29a')+box(0,36,100,47,'#ffbd82')+circ(70,42,19,'#ffe7a0')+
     repeat(14,i=>{let h=13+Math.sin(i*132)*10;return box(i*8,73-h,8,h+2,'#685589')})+
     path('M50 75V32L62 28V75M70 75L72 19L78 16L83 75','#444271')+box(54,34,5,6,'#ffa886')+pearl(32,74,.59)+box(0,74,100,26,'#536aa9')+
     repeat(15,i=>box(15+Math.sin(i*6.1)*12+45*(i%2),77+i*1.6,Math.abs(Math.sin(i))*18+4,1.9,i%2?'#ffb771':'#e0b2be',1))+
     path('M-2 93L23 84H55L-2 105Z','#383559')
  }
  return s?'<svg aria-hidden="true" viewBox="0 0 100 100">'+s+'</svg>':''
}
