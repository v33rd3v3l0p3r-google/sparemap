// A tiny, fixed grid keeps the illustrations sharp at every display density.
const ink = '#27243d'
const light = '#fffdf7'
const cache = new Map()
export const devices = ['Laptop', 'External drive', 'USB stick', 'Folder']

export function art(type) {
  if (cache.has(type)) return cache.get(type)
  const canvas = document.createElement('canvas')
  canvas.width = 84
  canvas.height = 68
  const ctx = canvas.getContext('2d')
  const box = (c, x, y, w, h) => {
    ctx.fillStyle = c
    ctx.fillRect(x, y, w, h)
  }
  const dot = (c, x, y, r = 1) => box(c, x, y, r, r)
  function poly(c, ...points) {
    for (let y = 0; y < 68; y++) {
      const xx = []
      for (let i = 0; i < points.length; i += 2) {
        const j = (i + 2) % points.length
        const y1 = points[i+1], y2 = points[j+1]
        if ((y1 <= y) !== (y2 <= y)) {
          xx.push(Math.round(points[i] + (points[j] - points[i]) * (y - y1) / (y2 - y1)))
        }
      }
      xx.sort((a,b) => a-b)
      for (let i = 0; i < xx.length; i += 2) box(c, xx[i], y, xx[i+1]-xx[i], 1)
    }
  }
  function plus(c, x, y, r = 3) {
    box(c, x-r, y, 2*r+1, 1)
    box(c, x, y-r, 1, 2*r+1)
    if (r > 2) box(c, x-1, y-1, 3, 3)
  }
  function shade(c,x,y,w) {
    box(c,x,y,w,3)
    box(c,x+6,y-1,w-12,5)
  }
  if (type === 0) {
    shade('#cec5f1',5,59,72)
    const lilac = '#a89ee7'
    box(ink,13,8,58,39)
    box(ink,15,6,54,42)
    box(lilac,15,9,54,36)
    box(light,16,8,52,1)
    box(ink,17,10,50,33)
    box(ink,40,8,4,1)
    const bands = ['#5343d5','#6450f9','#7960f6','#9971fd','#c480fa','#fa98d5','#ffb6a0','#ffdd96']
    bands.forEach((c,i) => box(c,18,11+i*3,48,3))
    // Sunset, ridgeline and water on the screen.
    box('#ffeb9c',46,21,8,11)
    box('#fff398',44,23,12,8)
    box('#fffbc9',45,22,10,6)
    poly('#7753cc',18,27,26,22,36,33,43,28,49,33,58,24,66,28,66,37,18,37)
    poly('#352978',18,32,29,25,39,34,46,35,57,30,61,26,66,30,66,40,18,40)
    box('#aa79ff',18,35,48,6)
    box('#6042bb',18,39,48,2)
    box('#ffe0bb',43,35,12,1); box('#ffb0d1',46,37,7,1); box('#f990d3',42,39,9,1)
    poly('#292158',18,30,21,30,24,34,37,38,33,41,18,41)
    poly('#292158',55,41,60,37,66,34,66,41)
    plus(light,29,17,2); dot(light,23,21); dot(light,44,16); dot(light,55,19); dot(light,60,14)
    poly(ink,13,45,71,45,79,55,79,59,76,61,8,61,5,59,5,55)
    poly('#dbd7fc',14,47,70,47,76,55,8,55)
    box('#8e82cd',7,56,70,3); box('#c4b9ff',8,56,67,1)
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < 11; i++) box('#554c80', 21 + 4*i-row, 48+2*row, 3, 1)
    }
    box(lilac,35,53,14,2); box(ink,33,56,18,2)
    box('#65ffc7',69,57,4,1)
    plus('#9173ed',6,21); plus('#9173ed',76,33,2); dot('#9173ed',77,13,2)
  } else if (type === 1) {
    shade('#addbd0',6,56,66)
    // Coiled lead and connector.
    for (const [c,t] of [[ink,0],['#817f9f',2]]) {
      const wire = (x,y,w,h) => box(c,x+t,y+t,w-2*t,h-2*t)
      wire(45,5,23,6); wire(64,7,7,20); wire(68,23,12,6)
      wire(42,7,7,15); wire(75,15,6,13)
    }
    box(ink,72,9,11,11); box('#b8bed4',74,10,7,5); box(ink,75,11,2,2);box(ink,78,11,2,2)
    box('#5a5379',74,15,7,3)
    poly(ink,7,34,35,12,43,12,72,27,72,40,46,61,39,61,7,46)
    poly('#388d89',9,33,42,43,42,59,9,44)
    poly('#227373',42,44,70,27,70,39,45,59,42,59)
    poly(ink,8,33,36,12,44,12,72,27,72,31,44,52,40,52,8,37)
    poly('#8df2ce',9,34,37,14,43,14,70,28,70,30,44,50,40,50,9,36)
    poly('#46ceaa',10,35,40,14,69,29,42,49)
    poly('#c5ffe0',11,34,38,14,42,14,15,35)
    poly('#6ee7c3',18,36,45,17,64,27,38,46)
    poly('#44c79e',25,34,41,22,57,30,41,42)
    poly(ink,31,33,41,25,51,30,41,38)
    poly('#efffe8',34,32,41,27,48,30,41,35)
    poly('#26756b',38,32,42,29,45,30,41,33)
    for (let i=0;i<4;i++) box(ink,53+i*4,47-3*i,2,3)
    for (let i=0;i<3;i++) box('#fbffbd',14+i*3,42+i,2,2)
    poly(ink,27,47,37,52,37,55,27,50)
    plus('#36ab90',13,16); dot('#36ab90',5,24,2); plus('#36ab90',76,48,2)
  } else if (type === 2) {
    shade('#ecd5a4',7,55,67)
    poly(ink,42,22,60,8,78,17,78,28,55,46,42,36)
    poly('#a6a5bc',54,35,76,18,76,27,54,44)
    poly('#e5e6ef',43,24,60,10,76,18,58,32)
    poly('#fff',46,23,60,11,64,13,49,25)
    poly(ink,52,19,56,16,60,18,56,21)
    poly(ink,61,23,65,20,69,22,65,25)
    poly(ink,8,39,39,15,43,15,67,27,67,39,37,62,30,62,8,51,6,48,6,42)
    poly('#ef8225',8,41,33,53,34,60,31,60,8,49)
    poly('#ca5e25',34,50,65,28,65,38,36,60,34,60)
    poly(ink,7,41,40,16,65,27,65,31,35,54,30,54)
    poly('#ffda57',8,41,40,17,43,17,65,28,65,29,35,52,30,52,8,42)
    poly('#fff4ab',9,41,40,18,45,19,14,43)
    poly('#ffaf29',17,44,47,21,62,29,34,51,30,51)
    poly('#ffca3e',18,44,48,22,59,28,29,50)
    poly(ink,15,40,21,35,32,41,26,46)
    poly('#d4792b',19,40,22,38,28,41,25,43)
    poly(ink,33,30,40,24,48,28,41,34)
    poly('#fff2aa',36,30,40,26,45,28,41,32)
    for(let i=0;i<3;i++) box('#633931',49+i*4,44-3*i,2,3)
    plus('#e7a124',17,17); plus('#e7a124',72,49,3); dot('#e7a124',25,11,2)
  } else {
    shade('#d1c3ed',4,55,74)
    poly(ink,10,13,33,13,39,19,71,19,71,56,10,56)
    poly('#926ee9',12,15,32,15,38,21,69,21,69,53,12,53)
    box(ink,17,24,49,20); box(light,19,26,45,15)
    poly(ink,7,30,77,30,71,58,12,58)
    poly('#b698fc',10,32,74,32,69,56,14,56)
    box('#fef6ff',31,40,20,5)
    plus('#9776f2',57,11)
  }
  const url = canvas.toDataURL()
  cache.set(type, url)
  return url
}
