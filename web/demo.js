import { createSnapshot } from '../src/core.js'
import { fingerprint } from '../src/scan.js'

// L = laptop, D = backup drive, U = USB. Each row is one distinct file body.
const trip = [
  ['L', 'Mountain sunset.png'],
  ['L', 'Piano sketch.wav'],
  ['L', 'Trip budget.csv', 'Item,Planned,Spent\nTrain,80,76\nCabin,120,120\nFood,45,38\nBoat,20,14'],
  ['L', 'Postcards/Train window.png'],
  ['L', 'Journal/Last morning.txt', 'We watched the sun climb over the ridge while the kettle boiled. The last boat was already leaving.'],
  ['L', 'Notes/Hikes.csv', 'Trail,Distance (km),Ascent (m)\nRidge,6,240\nOld mill,3,80\nLake walk,4,30'],
  ['L', 'Music/Arrangement.txt', 'Open with the piano sketch. Bring in the second voice after eight bars. Leave the last chord ringing.'],

  ['D', 'Old album/Blue ridge.png'],
  ['D', 'Music/Cabin lullaby.wav'],
  ['D', 'Archive/Campsites.csv', 'Camp,Tents,Nights\nNorth shore,2,1\nPine grove,2,3'],
  ['D', 'Archive/First hike.txt', 'A red squirrel beat us to the summit. The way back took half as long.'],
  ['U', 'Postcards/Twilight.png'],
  ['U', 'Music/Hillside.wav'],

  ['LD', 'Postcards/West shore.png'],
  ['LD', 'Postcards/High pass.png'],
  ['LD', 'Postcards/Summer light.png'],
  ['LD', 'Postcards/By the pines.png'],
  ['LD', 'Music/Morning bells.wav'],
  ['LD', 'Music/Across the water.wav'],
  ['LD', 'Journal/At the lake.txt', 'At dusk the lake turned pink and all the little boats looked like paper cutouts.'],
  ['LD', 'Notes/Print order.txt', 'Two large prints of the west shore. Six small postcards for the cousins.'],
  ['LD', 'Notes/Train times.csv', 'Station,Arrival,Departure\nMeadow,08:15,08:20\nPines,09:10,09:15\nLake,10:00,10:05'],
  ['LD', 'Notes/Weather.csv', 'Day,Low C,High C\nFriday,8,19\nSaturday,9,20\nSunday,10,22'],
  ['LU', 'Postcards/Hill station.png'],
  ['LU', 'Music/Train song.wav'],
  ['LU', 'Notes/Photo ideas.txt', 'Frame the sunrise between two pines. Try a low angle for the reflection.'],
  ['LU', 'Music/Set list.csv', 'Track,Title\n1,Train song\n2,Across the water\n3,Evening light'],
  ['DU', 'Postcards/Autumn lake.png'],
  ['DU', 'Postcards/Long shadows.png'],
  ['DU', 'Music/Evening light.wav'],
  ['DU', 'Journal/Rain.txt', 'We drew mountains on the foggy cabin windows. By lunch the clouds had lifted.'],
  ['DU', 'Archive/Album cover.txt', 'Use Autumn lake for the cover and a small crop of the ripples on the back.'],

  ['LDU', 'Postcards/First light.png'],
  ['LDU', 'Postcards/Daybreak.png'],
  ['LDU', 'Postcards/Misty hills.png'],
  ['LDU', 'Music/The journey home.wav'],
  ['LDU', 'Notes/Packing list.txt', 'Camera\nChargers\nRain jackets\nWater bottles\nSketchbook\nPencils'],
  ['LDU', 'Notes/Itinerary.txt', 'Friday — train to the lake\nSaturday — walk the ridge\nSunday — picnic and train home'],
  ['LDU', 'Notes/Picnic.txt', 'Pack sandwiches, peaches and a flask of tea. Bring a blanket for the shore.'],
  ['LDU', 'Notes/Distances.csv', 'From,To,Kilometers\nCabin,Lake,2.5\nLake,Station,4\nStation,Cabin,3']
]

// Draw on a 180 × 108 pixel grid, matching the little laptop screen.
function postcard(seed) {
  const canvas = document.createElement('canvas')
  canvas.width = 720
  canvas.height = 432
  const ctx = canvas.getContext('2d')
  ctx.scale(4, 4)
  const box = (color, x, y, w, h) => {
    ctx.fillStyle = color
    ctx.fillRect(x, y, w, h)
  }
  const hue = [250, 212, 201, 275, 195, 263, 225][seed % 7]
  const tone = (shift, light) => `hsl(${hue + shift} 64% ${light}%)`
  const sun = 52 + (seed * 29 + 56) % 77
  for (let y = 0; y < 72; y += 3) box(tone(y * 1.9, 54 + y / 2), 0, y, 180, 3)
  for (let i = 0; i < 28; i++) box('#fff7d1', (i * 71 + seed) % 180, i * i % 31, 1, 1)
  for (let y = -15; y <= 15; y++) {
    const r = Math.round(Math.sqrt(225 - y * y))
    box('#fff5ae', sun - r, 39 + y, r * 2 + 1, 1)
  }
  box(tone(7, 64), 0, 72, 180, 36)
  for (let i = 0; i < 150; i++) {
    const y = 73 + (i * 17) % 35
    const x = (i * 47 + y * y + seed) % 180
    box(Math.abs(x - sun) < 16 ? '#ffd991' : tone(5, 56), x, y, 3 + i % 7, 1)
  }
  for (let x = 0; x < 180; x++) {
    const far = Math.round(49 + 11 * Math.sin(x / 12 + seed) + 3 * Math.sin(x / 3))
    const near = Math.round(60 + 8 * Math.cos(x / 14 + seed) + 2 * Math.sin(x / 2))
    box(tone(16, 55), x, far, 1, 72 - far)
    box(tone(-5, 35), x, near, 1, 72 - near)
    const shore = Math.round(77 + Math.min(x, 179 - x) * 0.62 + Math.sin(x / 5 + seed))
    const ink = tone(-9, 19)
    if (shore < 108) box(ink, x, shore, 1, 108 - shore)
    if (shore < 95 && x % 7 === 0) {
      const height = 14 + (x + seed * 7) % 23
      for (let y = 0; y < height; y++) {
        const r = Math.floor(y / 5)
        box(ink, x - r, shore - height + y + 4, 2 * r + 1, 1)
      }
    }
  }
  return new Promise((resolve, reject) => canvas.toBlob(blob =>
    blob ? resolve(blob) : reject(new Error('Could not draw the demo postcard.')), 'image/png'))
}

// Eight notes, mono 16-bit PCM. Generate the samples only when the demo opens.
function melody(seed) {
  const rate = 32000
  const notes = [0, 7, 12, 16, 14, 7, 4, 0]
  const samples = rate * 5
  const bytes = new Uint8Array(44 + samples * 2)
  const view = new DataView(bytes.buffer)
  const ascii = new TextEncoder()
  bytes.set(ascii.encode('RIFF'))
  bytes.set(ascii.encode('WAVEfmt '), 8)
  bytes.set(ascii.encode('data'), 36)
  const u32 = (at, value) => view.setUint32(at, value, true)
  u32(4, bytes.length - 8)
  u32(16, 16)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  u32(24, rate)
  u32(28, rate * 2)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  u32(40, samples * 2)
  const length = samples / notes.length
  for (let i = 0; i < notes.length; i++) {
    const pitch = notes[(i + seed) % notes.length] + seed - 3
    const step = 2 * Math.PI * 261.63 * 2 ** (pitch / 12) / rate
    for (let j = 0; j < length; j++) {
      const envelope = Math.min(1, j / 200) * (1 - j / length) ** 2
      const wave = Math.sin(j * step) + 0.22 * Math.sin(j * step * 2)
      view.setInt16(44 + 2 * (i * length + j), 15500 * wave * envelope, true)
    }
  }
  return new Blob([bytes], { type: 'audio/wav' })
}

export async function makeDemo() {
  let art = 0, song = 0
  const library = await Promise.all(trip.map(async ([where, path, text]) => {
    let blob
    if (path.endsWith('.png')) blob = await postcard(art++)
    else if (path.endsWith('.wav')) blob = melody(song++)
    else blob = new Blob([text + '\n'], { type: path.endsWith('.csv') ? 'text/csv' : 'text/plain' })
    return { where, path, blob, sha256: await fingerprint(blob) }
  }))
  const devices = [['L', 'laptop', 'My laptop'], ['D', 'drive', 'Backup drive'], ['U', 'usb', 'USB stick']]
  return devices.map(([key, id, name], type) => {
    const handles = new Map()
    const files = []
    for (const { where, path, blob, sha256 } of library) {
      if (!where.includes(key)) continue
      const paths = [path]
      if (path === 'Postcards/First light.png') {
        if (id === 'drive') paths.push('Favorites/First light.png')
        if (id === 'usb') paths[0] = 'Sunrise print.png'
      }
      for (const copy of paths) {
        handles.set(copy, new File([blob], copy.split('/').at(-1), { type: blob.type }))
        files.push({ path: copy, size: blob.size, sha256 })
      }
    }
    return { snapshot: createSnapshot(name, files, { id }), handles, type }
  })
}
