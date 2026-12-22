import { randomFrom } from './look'

/** The wall behind a fight. The floor is a plain band below it. */
export const ROOM = { width: 160, height: 112 }
const { width: W, height: H } = ROOM

/** By gym, like everything here. */
export const FLOORS = ['#3a3d40', '#333a30', '#5a2436', '#2a2d30', '#4d3524', '#6b4a2c', '#2b2440']
/** One plain colour for each wall, for small pictures and while a room is not painted yet. */
export const WALLS = ['#d3d9dc', '#cdd3c4', '#ead9c0', '#dfe4ea', '#cac6c0', '#cbe9f3', '#ddd5eb']

class Wall {
  readonly pixels = new Uint8ClampedArray(W * H * 4)
  constructor(colour: string) { this.rect(0, 0, W, H, colour) }
  rect(x: number, y: number, width: number, height: number, colour: string) {
    const [r, g, b] = [1, 3, 5].map(i => Number.parseInt(colour.slice(i, i + 2), 16)) as [number, number, number]
    for (let j = Math.max(0, Math.round(y)); j < Math.min(H, Math.round(y + height)); j++) {
      for (let i = Math.max(0, Math.round(x)); i < Math.min(W, Math.round(x + width)); i++) this.pixels.set([r, g, b, 255], (j * W + i) * 4)
    }
    return this
  }
  disc(cx: number, cy: number, radius: number, colour: string) {
    for (let y = -radius; y <= radius; y++) {
      const half = Math.sqrt(radius * radius - y * y)
      this.rect(cx - half, cy + y, half * 2, 1, colour)
    }
    return this
  }
  /** Rows of text, one character for each colour in `key`. Dots are left out. */
  art(x: number, y: number, rows: string[], key: Record<string, string>, size = 1) {
    rows.forEach((row, j) => [...row].forEach((c, i) => key[c] && this.rect(x + i * size, y + j * size, size, size, key[c])))
    return this
  }
}

function garage(w: Wall) {
  // the rolling door, with the car's space on it
  w.rect(20, 14, 120, 98, '#c3cbcf')
  for (let y = 14; y < H; y += 7) w.rect(20, y, 120, 5, '#d9dfe2').rect(20, y, 120, 1, '#e6eaec')
  w.rect(18, 12, 124, 3, '#aab4b9').rect(18, 12, 3, 100, '#aab4b9').rect(139, 12, 3, 100, '#aab4b9').rect(74, 103, 12, 3, '#98a3a9')
  // tools on their hooks
  w.rect(2, 48, 14, 34, '#d8c6a4')
  w.rect(5, 52, 2, 14, '#a9835a').rect(3, 52, 6, 4, '#96a0a6').rect(11, 54, 2, 16, '#96a0a6').rect(10, 52, 4, 3, '#96a0a6').rect(5, 72, 8, 2, '#c98a4a')
  // paint tins on a shelf
  w.rect(144, 66, 16, 2, '#a9835a')
  w.rect(146, 58, 6, 8, '#9fb6c4').rect(146, 60, 6, 3, '#d9745f').rect(153, 59, 6, 7, '#9fb6c4').rect(153, 61, 6, 3, '#e2b74c')
  w.rect(60, 0, 40, 3, '#aab4b9').rect(64, 3, 32, 3, '#fbf6dc')
}

function basement(w: Wall) {
  for (let y = 0; y < H; y += 8) {
    w.rect(0, y + 7, W, 1, '#b9c0b0')
    for (let x = (y / 8) % 2 ? 0 : 9; x < W; x += 18) w.rect(x, y, 1, 7, '#b9c0b0')
  }
  for (const [x, y] of [[18, 16], [90, 40], [126, 72], [36, 88], [72, 64], [144, 24]] as const) w.rect(x + (y / 8 % 2 ? 1 : 10), y, 17, 7, '#c2c8b6')
  // the only window, at street level
  w.rect(98, 4, 36, 16, '#98a090').rect(100, 6, 32, 12, '#eef7e4').rect(115, 6, 2, 12, '#98a090').rect(104, 13, 6, 5, '#a3bf86').rect(122, 14, 8, 4, '#a3bf86')
  // pipes, and where they drip
  w.rect(0, 26, W, 5, '#c08d6a').rect(0, 27, W, 1, '#dcb294').rect(52, 26, 5, 86, '#c08d6a').rect(53, 31, 1, 81, '#dcb294')
  for (const x of [20, 86, 140]) w.rect(x, 25, 4, 7, '#a8795a')
  w.rect(51, 60, 7, 4, '#a8795a').rect(76, 34, 2, 3, '#86b6c4').rect(76, 48, 2, 3, '#86b6c4').rect(76, 70, 2, 3, '#86b6c4')
  w.rect(66, 96, 24, 16, '#c0c8b6').rect(70, 90, 14, 6, '#c0c8b6')
  // a boiler
  w.rect(4, 70, 26, 42, '#aeb6b8').rect(6, 72, 22, 2, '#c9d0d1').rect(10, 80, 14, 10, '#98a2a5').rect(12, 82, 10, 6, '#e8b45c')
}

function hotel(w: Wall) {
  for (let x = 0; x < W; x += 12) w.rect(x, 0, 6, 76, '#e2ceaf').rect(x + 8, 0, 1, 76, '#f1e4d0')
  w.rect(0, 74, W, 38, '#d3b692').rect(0, 72, W, 3, '#b08457').rect(0, 73, W, 1, '#cda377')
  for (let x = 4; x < W; x += 26) w.rect(x, 82, 20, 24, '#c7a77f').rect(x + 1, 83, 18, 22, '#d9bf9d')
  // a painting nobody chose
  w.rect(60, 22, 42, 30, '#b08a3f').rect(63, 25, 36, 24, '#bfe0ee').rect(63, 41, 36, 8, '#9ab878')
  for (let i = 0; i < 12; i++) w.rect(74 - i / 1.6, 30 + i, 2 + i * 1.3, 1, '#a59cb8')
  w.disc(92, 31, 3, '#f6e08c')
  // lamps
  for (const x of [38, 118]) w.rect(x + 3, 40, 2, 8, '#b08457').rect(x, 30, 8, 3, '#f6e6b4').rect(x - 1, 33, 10, 7, '#f3dc98')
  // the plant that came with the room
  w.rect(142, 94, 12, 18, '#b9785a').rect(141, 92, 14, 3, '#c98a6c')
  for (const [x, y, h] of [[146, 70, 22], [142, 76, 16], [151, 74, 18], [138, 82, 10], [155, 82, 10]] as const) w.rect(x, y, 3, h, '#7fa06a')
}

function chain(w: Wall) {
  for (let y = 0; y < H; y += 10) w.rect(0, y, W, 1, '#cbd2da')
  for (let x = 0; x < W; x += 10) w.rect(x, 0, 1, H, '#cbd2da')
  w.rect(0, 60, W, 7, '#b7a0e6').rect(0, 67, W, 3, '#f0cf5a')
  // mirrors
  for (const x of [6, 116]) w.rect(x, 74, 38, 38, '#a3b2bd').rect(x + 2, 76, 34, 36, '#c9dde6').rect(x + 8, 76, 3, 36, '#dcebf1').rect(x + 14, 76, 1, 36, '#dcebf1')
  // open all night
  w.rect(56, 28, 50, 24, '#c6b8ee').rect(58, 30, 46, 20, '#efeafc')
  w.art(62, 34, ['aaa.a.a...a....', '..a.a.a...a....', 'aaa.aaa...aaa..', 'a.....a...a.a..', 'aaa...a...a.a..'], { a: '#c85fb0' }, 2.5)
  // a clock that nobody looks at
  w.disc(134, 38, 9, '#98a4b0').disc(134, 38, 7, '#fbfcfd').rect(133, 33, 2, 6, '#8f8f9c').rect(134, 37, 5, 2, '#8f8f9c')
  w.rect(60, 90, 40, 22, '#b9c3cc').rect(62, 92, 36, 9, '#dce3e8').rect(62, 103, 36, 9, '#dce3e8')
}

function iron(w: Wall) {
  for (let x = 0; x < W; x += 40) {
    w.rect(x, 0, 2, H, '#b2ada6').rect(x + 2, 0, 1, H, '#d9d5cf')
    for (const y of [4, 50, 98]) w.rect(x + 6, y, 2, 2, '#a39d95').rect(x + 34, y, 2, 2, '#a39d95')
  }
  w.rect(0, 54, W, 1, '#b2ada6')
  // a beam with a chain on it
  w.rect(0, 18, W, 8, '#b98f78').rect(0, 18, W, 2, '#cda792').rect(0, 25, W, 1, '#a57c66')
  for (let x = 5; x < W; x += 12) w.rect(x, 21, 2, 2, '#a07a66')
  for (let y = 26; y < 58; y += 4) w.rect(96, y, 3, 3, '#92929a').rect(97, y + 1, 1, 1, '#cac6c0')
  w.rect(94, 58, 7, 3, '#92929a')
  // plates on the wall, and what was lifted there
  for (const [x, y, r] of [[18, 84, 13], [48, 88, 10], [72, 92, 7]] as const) w.disc(x, y, r, '#8e8e96').disc(x, y, r - 2, '#a2a2aa').disc(x, y, r / 3, '#cac6c0')
  w.rect(112, 66, 40, 26, '#8d9a8f').rect(114, 68, 36, 22, '#9aa89c')
  for (const [x, y] of [[118, 71], [130, 71], [118, 80]] as const) for (let i = 0; i < 4; i++) w.rect(x + i * 2, y, 1, 6, '#f1f3ee')
  w.rect(117, 74, 9, 1, '#f1f3ee').rect(129, 74, 9, 1, '#f1f3ee')
}

function beach(w: Wall) {
  const sky = ['#bfe4f1', '#c9e8f3', '#d5edf4', '#e2f3f3', '#eff7ee']
  sky.forEach((colour, i) => w.rect(0, i * 15, W, 15, colour))
  w.disc(120, 40, 11, '#fbe58a').disc(120, 40, 8, '#fdf0b4')
  for (const [x, y, size] of [[26, 14, 22], [84, 24, 16]] as const) w.rect(x, y, size, 4, '#f7fcfd').rect(x + 4, y - 3, size - 10, 3, '#f7fcfd')
  w.rect(0, 74, W, 20, '#76c3d6').rect(0, 74, W, 1, '#a7dce8')
  const random = randomFrom(5)
  for (let i = 0; i < 26; i++) w.rect(random() * W, 77 + random() * 15, 4 + random() * 8, 1, '#b4e3ec')
  w.rect(0, 93, W, 2, '#f7fcfd').rect(0, 95, W, 17, '#ecd6a2')
  for (let i = 0; i < 40; i++) w.rect(random() * W, 97 + random() * 14, 2, 1, '#dcc186')
  // a sail, and a palm for the shade
  w.rect(60, 66, 1, 11, '#a08a70').rect(61, 67, 5, 7, '#f59b8b').rect(56, 77, 11, 2, '#b98a68')
  for (let y = 0; y < 62; y++) w.rect(12 + Math.sin(y / 26) * 7, 44 + y, 5, 1, y % 5 ? '#b98f62' : '#a57c52')
  for (const [dx, dy] of [[-1, 0.5], [1, 0.45], [-0.8, -0.35], [0.85, -0.4], [0.1, -0.9]] as const) for (let i = 0; i < 20; i++) w.rect(13 + dx * i, 43 + dy * i + i * i * 0.028, 4, 4 - i / 7, '#79a865')
  w.disc(12, 48, 2, '#a57c52').disc(17, 48, 2, '#a57c52')
}

function arena(w: Wall) {
  // lights from above
  for (const [top, slope] of [[24, 0.5], [70, 0.12], [92, -0.12], [138, -0.5]] as const) for (let y = 6; y < 70; y++) w.rect(top + slope * y - y * 0.13, y, 3 + y * 0.26, 1, '#eee8f8')
  w.rect(0, 0, W, 4, '#a99cc6')
  for (const x of [20, 68, 90, 136]) w.rect(x, 3, 9, 5, '#a99cc6').rect(x + 2, 8, 5, 2, '#fff4c2')
  // flags
  const flags = ['#eeb14d', '#e58f86', '#8dbfd6']
  for (let i = 0; i < 16; i++) for (let j = 0; j < 6; j++) w.rect(i * 10 + 1 + j * 0.7, 14 + Math.sin(i / 2.4) * 3 + j, 8 - j * 1.4, 1, flags[i % 3]!)
  // the crowd, row by row
  const random = randomFrom(9)
  const shirts = ['#c79ab0', '#9fb0d4', '#d8b47e', '#9dbfa8', '#b8a6d8', '#d99c8c']
  const faces = ['#f0cdb4', '#d9a57f', '#b9875f', '#a8795a']
  for (let row = 0; row < 4; row++) {
    const y = 60 + row * 13
    w.rect(0, y + 4, W, 13, ['#c3b6dc', '#b8aad4', '#ada0cb', '#a295c1'][row]!)
    for (let x = row % 2 ? -3 : 1; x < W; x += 8) {
      const up = random() < 0.3 ? 2 : 0
      w.rect(x, y + 5 - up, 6, 8 + up, shirts[Math.floor(random() * shirts.length)]!).rect(x + 1, y - up, 4, 5, faces[Math.floor(random() * faces.length)]!)
      if (up) w.rect(x - 1, y - 3, 1, 8, faces[0]!).rect(x + 6, y - 3, 1, 8, faces[0]!)
    }
  }
}

const PAINT = [garage, basement, hotel, chain, iron, beach, arena]
/** Paints a gym's wall as RGBA pixels. */
export function renderRoom(gym: number): Uint8ClampedArray<ArrayBuffer> {
  const wall = new Wall(WALLS[gym]!)
  PAINT[gym]!(wall)
  return wall.pixels
}
