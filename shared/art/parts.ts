import { type Layer, lerp, MIDDLE, type Point, ROLE, SIZE } from './layer'

const { hair, white, black, red, steel, skinLine, accent, gold } = ROLE
type Curve = (t: number) => number
const arc: Curve = t => Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2))

/** `width` is half the torso from shoulder to waist, `stance` how far each leg is from the middle. */
export interface Build { width: Curve; arm: number; leg: number; stance: number; abs?: boolean }
const BUILD: Record<string, Build> = {
  jacked: { width: t => (t < 0.12 ? lerp(9, 13, t / 0.12) : lerp(13, 7.5, (t - 0.2) / 0.7)), arm: 6, leg: 6.4, stance: 5.2, abs: true },
  tank: { width: t => (t < 0.12 ? lerp(10, 13.5, t / 0.12) : lerp(13.5, 12.5, t)), arm: 6.6, leg: 7, stance: 6.4 },
  lean: { width: t => (t < 0.1 ? 7.5 : lerp(9, 6.5, t)), arm: 3.6, leg: 4.2, stance: 3.8, abs: true },
  average: { width: t => (t < 0.1 ? 8 : lerp(10, 8.5, t)), arm: 4.6, leg: 5.2, stance: 4.6 },
  dad: { width: t => (t < 0.1 ? 8 : t < 0.4 ? 10 : 10 + 2.5 * Math.sin((t - 0.4) / 0.6 * 2.6)), arm: 4.8, leg: 5, stance: 5.4 },
  topheavy: { width: t => (t < 0.12 ? lerp(10, 15, t / 0.12) : lerp(15.5, 5.5, (t - 0.24) / 0.66)), arm: 8, leg: 1.9, stance: 3.4, abs: true },
}

const HEAD: Record<string, Curve> = {
  square: t => (t < 0.1 ? 6.5 : t < 0.8 ? 7.6 : lerp(7.6, 6, (t - 0.8) / 0.2)),
  round: t => 8 * arc(lerp(0.12, 0.93, t)),
  long: t => 6.8 * arc(lerp(0.14, 0.92, t)) + 0.3,
  chin: t => (t < 0.55 ? 6.6 * arc(lerp(0.16, 0.55, t / 0.55)) : lerp(6.6, 8, (t - 0.55) / 0.25)),
}
/** Where the head is, so that hair, hats and beards fit every face shape. */
export interface HeadShape { layer?: Layer; top: number; half: (row: number) => number }

type Face = (l: Layer, y: number) => unknown
const pair = (rows: string[], gap = 2): Face => (l, y) => l.art(rows, 32 - gap - rows[0]!.length, y).mirror()
const EYES: Record<string, Face> = {
  calm: pair(['222', '...', '454']),
  angry: pair(['22..', '.222', '4454']),
  sleepy: pair(['222', '888', '454']),
  wide: pair(['222', '444', '454', '444']),
  squint: pair(['2222', '4554']),
  shades: (l, y) => l.centred(['5555555555555555', '.555455..555455.', '..5555....5555..'], y),
  wink: (l, y) => l.art(['222', '...', '454'], 27, y).art(['222', '...', '555'], 34, y),
}
const MOUTH: Record<string, Face> = {
  grin: (l, y) => l.centred(['55555555', '.444444.'], y),
  smirk: (l, y) => l.centred(['......5', '.55555.'], y),
  grit: (l, y) => l.centred(['55555555', '54545454', '55555555'], y - 1),
  flat: (l, y) => l.centred(['555555'], y),
  shout: (l, y) => l.centred(['.5555.', '555555', '566665', '.5555.'], y - 1),
  fangs: (l, y) => l.centred(['55555555', '.44..44.', '.4....4.'], y),
}
export const DEFEATED_EYES = pair(['5..5', '.55.', '.55.', '5..5'], 1)
export const DEFEATED_MOUTH: Face = (l, y) => l.centred(['555555', '..66..', '..66..'], y)

const jaw = (l: Layer, h: HeadShape, rows: number, half: (row: number) => number) => {
  for (let j = 8; j < rows; j++) {
    const k = half(j)
    for (let x = Math.ceil(MIDDLE - k); x <= MIDDLE + k; x++) {
      const d = Math.abs(x - MIDDLE)
      if (j > 10 ? !(d < 4 && j > 11 && j < 14) : d > k - 1.6) l.set(x, h.top + j, hair)
    }
  }
}
const BEARD: Record<string, (l: Layer, h: HeadShape) => unknown> = {
  none() {},
  stubble(l, h) {
    for (let j = 10; j < 15; j++) for (let x = 0; x < SIZE; x++) if (h.layer!.get(x, h.top + j) && (x + j) % 2) l.set(x, h.top + j, skinLine)
  },
  moustache: (l, h) => l.centred(['.22222222.', '222....222'], h.top + 11),
  goatee: (l, h) => l.centred(['2......2', '22....22', '.222222.', '..2222..'], h.top + 12),
  full: (l, h) => jaw(l, h, 17, j => h.half(Math.min(j, 13)) + (j < 15 ? 0.4 : -1.5)),
  long: (l, h) => jaw(l, h, 27, j => (j < 14 ? h.half(j) + 0.4 : lerp(7.5, 1.5, (j - 14) / 13))),
}

const crown = (front: Layer, h: HeadShape, up: number, sides = 6, grow = 0.6) => {
  for (let j = -up; j < 4; j++) front.row(h.top + j, h.half(Math.max(0, j)) + (j < 0 ? grow + j * 0.5 : grow), hair)
  for (let j = 4; j <= sides; j++) for (const side of [-1, 1]) front.set(MIDDLE + side * (h.half(j) + 0.5), h.top + j, hair)
}
/** `behind` is drawn behind the body. */
const HAIR: Record<string, (front: Layer, behind: Layer, h: HeadShape) => unknown> = {
  bald() {},
  buzz: (f, _, h) => crown(f, h, 0, 6, 0.1),
  crew: (f, _, h) => crown(f, h, 2),
  flattop(f, _, h) { crown(f, h, 0); f.rect(24, h.top - 3, 16, 6, hair) },
  quiff(f, _, h) { crown(f, h, 2); f.ellipse(28, h.top - 2, 5, 3, hair).ellipse(34, h.top - 3, 5, 3, hair) },
  mohawk(f, _, h) { for (let j = -6; j < 4; j++) f.rect(j % 2 ? 30 : 29, h.top + j, j % 2 ? 4 : 6, 1, hair) },
  mullet(f, behind, h) { crown(f, h, 2, 8); behind.profile(h.top + 4, 17, t => lerp(8.5, 10.5, t), hair) },
  curls(f, _, h) {
    for (const [x, y] of [[24, 3], [26, -1], [31, -3], [36, -1], [39, 3], [22.5, 6], [40.5, 6], [29, 1], [34, 1]] as Point[]) f.ellipse(x + 0.5, h.top + y, 2.9, 2.7, hair)
  },
  bun(f, _, h) { crown(f, h, 0, 7); f.ellipse(MIDDLE, h.top - 3, 3.4, 3, hair) },
  ponytail(f, behind, h) { crown(f, h, 1, 7); behind.line([[36, h.top + 1], [43, h.top + 3], [44, h.top + 13]], 4.4, hair) },
  long(f, behind, h) { crown(f, h, 1, 9); behind.profile(h.top + 3, 20, t => lerp(9, 9.8, t), hair) },
  peak(f, _, h) {
    for (let j = -2; j < 8; j++) {
      const k = h.half(Math.max(0, j)) + 0.6 + (j < 0 ? j * 0.6 : 0)
      for (let x = Math.ceil(MIDDLE - k); x <= MIDDLE + k; x++) {
        const d = Math.abs(x - MIDDLE)
        if (j < 2 || d > k - 1.6 || (j < 6 && d < 4.5 - (j - 1) * 1.1)) f.set(x, h.top + j, hair)
      }
    }
  },
}

const dome = (l: Layer, h: HeadShape, up: number) => {
  for (let j = -up; j < 5; j++) l.row(h.top + j, (h.half(Math.max(1, j)) + 1.1) * (j < 0 ? Math.sqrt(1 - (j / (up + 1)) ** 2) : 1), accent)
}
const HAT: Record<string, (l: Layer, h: HeadShape) => unknown> = {
  none() {},
  headband(l, h) { for (let j = 3; j < 6; j++) l.row(h.top + j, h.half(j) + 0.7, accent) },
  cap(l, h) {
    dome(l, h, 3)
    l.rect(23, h.top + 4, 18, 2, accent).rect(24, h.top + 4, 16, 1, black).rect(30, h.top, 4, 2, white)
  },
  backcap(l, h) {
    dome(l, h, 3)
    l.centred(['..5555..', '.511115.'], h.top + 3).rect(39, h.top + 4, 5, 2, accent)
  },
  beanie(l, h) {
    dome(l, h, 4)
    for (let j = 2; j < 6; j++) l.row(h.top + j, h.half(j) + 1.6, accent)
    for (let x = 22; x < 43; x += 2) if (l.get(x, h.top + 4)) l.rect(x, h.top + 3, 1, 2, black)
  },
  phones(l, h) {
    const k = h.half(7)
    for (let a = 0; a <= 60; a++) {
      const t = Math.PI * a / 60
      l.rect(MIDDLE + Math.cos(t) * (k + 1.4) - 0.5, h.top + 6 - Math.sin(t) * 8.6, 2, 2, black)
    }
    l.ellipse(MIDDLE - k - 1.5, h.top + 8, 2, 3.2, accent).ellipse(MIDDLE + k + 1.5, h.top + 8, 2, 3.2, accent)
  },
  nightcap(l, h) {
    for (let j = 0; j < 8; j++) l.rect(22 + j * 2, h.top + 2 - j, Math.max(4, 20 - j * 1.7), 1, accent)
    l.line([[40, h.top - 4], [45, h.top], [45, h.top + 5]], 3.4, accent).ellipse(45, h.top + 8, 2.6, 2.6, white).rect(22, h.top + 2, 20, 3, white)
  },
  platypus(l, h) {
    dome(l, h, 4)
    l.ellipse(27, h.top - 2, 2, 2, white).ellipse(36, h.top - 2, 2, 2, white).rect(27, h.top - 2, 1, 2, black).rect(36, h.top - 2, 1, 2, black)
    l.ellipse(MIDDLE, h.top + 4, 11, 2.3, gold).rect(28, h.top + 3, 2, 1, black).rect(34, h.top + 3, 2, 1, black)
  },
  crown(l, h) {
    l.rect(23, h.top - 1, 18, 4, gold).rect(23, h.top + 1, 18, 1, red)
    for (const x of [23, 27, 31, 35, 39]) l.rect(x, h.top - 4, 2, 3, gold)
    l.rect(31, h.top - 5, 2, 1, gold)
  },
  shades: (l, h) => l.centred(['aaaaaaaaaaaaaaaaaa', 'a554555aaaa554555a', 'a545555a..a545555a', '.555555....555555.', '..5555......5555..'], h.top + 5),
  torch(l, h) {
    for (let j = 1; j < 4; j++) l.row(h.top + j, h.half(j) + 0.8, accent)
    l.rect(28, h.top - 2, 8, 7, black).rect(29, h.top - 1, 6, 5, gold).rect(30, h.top, 3, 3, white)
  },
  shower(l, h) {
    for (let j = -5; j < 3; j++) l.row(h.top + j, (h.half(Math.max(1, j)) + 2.4) * (j < 0 ? Math.sqrt(1 - (j / 6) ** 2) : 1), accent)
    for (const [x, y] of [[25, 0], [29, -3], [33, 0], [37, -2], [40, 1]] as Point[]) l.rect(x, h.top + y, 2, 2, white)
    for (let x = 22; x < 42; x++) l.rect(x, h.top + 3 + x % 2, 1, 1, white)
  },
}
/** Hats that cover the crown, so hair above the brim is not drawn. */
export const DOMED = ['cap', 'backcap', 'beanie', 'nightcap', 'platypus', 'shower']
/** The one thing for the head that is meant to cover the eyes. */
export const GLASSES = 'shades'

/** `covers` says if cloth covers a spot: `d` from the middle, `t` down the torso, `k` its half width. */
interface Top { covers: (d: number, t: number, k: number) => boolean; sleeve: number }
const TOP: Record<string, Top> = {
  none: { covers: () => false, sleeve: 0 },
  stringer: { covers: (d, t, k) => (t < 0.45 ? d > 2.6 && d < 4.6 : d < Math.min(k, lerp(4.6, 12, (t - 0.45) / 0.3))), sleeve: 0 },
  tank: { covers: (d, t, k) => (t < 0.25 ? d > 3 && d < 7.2 : d < k - (t < 0.5 ? 1.6 : -1)), sleeve: 0 },
  cutoff: { covers: (d, t) => t > 0.08 || d > 3.6, sleeve: 0 },
  tee: { covers: (d, t) => t > 0.08 || d > 3.6, sleeve: 0.42 },
  hoodie: { covers: () => true, sleeve: 0.93 },
  longsleeve: { covers: (d, t) => t > 0.04 || d > 3.6, sleeve: 0.95 },
  fur: { covers: () => false, sleeve: 0 },
  robe: { covers: (d, t) => d > 4.4 - t * 7, sleeve: 0.93 },
}
const PRINT: Record<string, string[] | 'stripe' | null> = {
  plain: null,
  gym: ['aaa.a.a.a...a', 'a...a.a.aa.aa', 'a.a..a..a.a.a', 'a.a..a..a...a', 'aaa..a..a...a'],
  bolt: ['...aa', '..aa.', '.aaaa', '..aa.', '.aa..', '.a...'],
  bell: ['aa....aa', 'aaaaaaaa', 'aaaaaaaa', 'aa....aa'],
  stripe: 'stripe',
}
/** `length` is how far down the leg the cloth goes. */
interface Bottoms { length: number; cuff?: boolean; tights?: boolean; stripes?: boolean; flowers?: boolean; warmers?: boolean }
const BOTTOMS: Record<string, Bottoms> = {
  shorts: { length: 0.46 }, long: { length: 0.68 }, split: { length: 0.2 }, joggers: { length: 0.96, cuff: true },
  tights: { length: 0.36, tights: true }, pyjama: { length: 1, stripes: true }, wisp: { length: 0 },
  board: { length: 0.66, flowers: true }, warmers: { length: 0.3, warmers: true },
}
const SHOES: Record<string, (l: Layer, x: number) => unknown> = {
  runners: (l, x) => l.rect(x - 4, 55, 8, 4, accent).rect(x - 4, 58, 8, 2, white).rect(x - 1, 55, 2, 1, white),
  flats: (l, x) => l.rect(x - 3, 56, 7, 4, accent).rect(x - 3, 59, 7, 1, black),
  hightops: (l, x) => l.rect(x - 3, 52, 6, 7, accent).rect(x - 4, 56, 7, 3, accent).rect(x - 4, 59, 7, 1, white).rect(x - 1, 53, 2, 3, white),
  slides: (l, x) => l.rect(x - 2, 49, 5, 8, white).rect(x - 2, 51, 5, 1, accent).rect(x - 4, 57, 8, 2, white).rect(x - 4, 58, 8, 2, black).rect(x - 3, 56, 6, 2, accent),
  furboots(l, x) {
    l.rect(x - 4, 53, 8, 7, hair)
    for (let i = 0; i < 4; i++) l.rect(x - 5 + i * 2.6, 51 + i % 2, 2, 2, hair)
  },
  wellies: (l, x) => l.rect(x - 4, 47, 8, 11, accent).rect(x - 5, 55, 9, 4, accent).rect(x - 4, 47, 8, 2, white).rect(x - 5, 58, 9, 2, black),
  bunny: (l, x) => l.rect(x - 5, 54, 9, 6, white).rect(x - 4, 49, 2, 5, white).rect(x, 49, 2, 5, white).rect(x - 4, 50, 1, 3, accent).rect(x, 50, 1, 3, accent)
    .rect(x - 4, 55, 1, 2, black).rect(x, 55, 1, 2, black).rect(x - 2, 57, 2, 1, accent),
  flippers: (l, x) => l.rect(x - 3, 54, 6, 4, accent).rect(x - 8, 57, 11, 3, accent).rect(x - 12, 58, 5, 2, accent).rect(x - 11, 58, 7, 1, white).rect(x - 3, 55, 6, 1, black),
}

/** Arm paths start at the left shoulder. The right arm is drawn the same way, then flipped. */
type ArmPath = (x: number, y: number, arm: number) => Point[]
interface Arms { left: ArmPath; right?: ArmPath; flexed?: boolean; bothHold?: boolean; barbell?: boolean; item?: (l: Layer, x: number, y: number) => unknown }
const hanging: ArmPath = (x, y, arm) => [[x, y], [x - 2.5 - arm * 0.2, y + 8], [x - 1.5 - arm * 0.2, y + 15]]
const ARMS: Record<string, Arms> = {
  flex: { left: (x, y) => [[x, y], [x - 7, y + 2], [x - 5.5, y - 9]], flexed: true },
  hang: { left: hanging },
  hips: { left: (x, y) => [[x, y], [x - 6, y + 8], [x + 1, y + 14]] },
  bells: {
    left: hanging, bothHold: true,
    item: (l, x, y) => l.rect(x - 6, y - 1, 12, 2, steel).rect(x - 8, y - 4, 3, 8, black).rect(x + 5, y - 4, 3, 8, black).rect(x - 6, y - 3, 1, 6, accent).rect(x + 5, y - 3, 1, 6, accent),
  },
  shaker: {
    left: (x, y) => [[x, y], [x - 4, y + 8], [x - 1, y + 3]], right: hanging,
    item: (l, x, y) => l.rect(x - 3, y - 8, 6, 9, white).rect(x - 3, y - 4, 6, 4, accent).rect(x - 3, y - 10, 6, 2, black).rect(x, y - 12, 3, 2, black),
  },
  phone: {
    left: (x, y) => [[x, y], [x - 7, y + 3], [x - 7, y - 7]], right: hanging,
    item: (l, x, y) => l.rect(x - 3, y - 9, 6, 9, black).rect(x - 2, y - 8, 4, 6, accent),
  },
  bar: { left: (x, y) => [[x, y], [x - 5, y + 6], [x - 6, y - 3]], barbell: true },
  clipboard: {
    left: (x, y) => [[x, y], [x - 5, y + 8], [x - 2, y + 4]], right: hanging,
    item: (l, x, y) => l.rect(x - 6, y - 11, 11, 14, black).rect(x - 5, y - 9, 9, 11, white).rect(x - 3, y - 12, 5, 3, steel)
      .rect(x - 4, y - 7, 6, 1, steel).rect(x - 4, y - 5, 7, 1, steel).rect(x - 4, y - 3, 5, 1, accent),
  },
  finger: {
    left: (x, y) => [[x, y], [x - 6, y + 2], [x - 5, y - 5]], right: hanging,
    item: (l, x, y) => l.rect(x - 5, y - 8, 10, 9, accent).rect(x - 2, y - 17, 4, 9, accent).rect(x + 5, y - 6, 2, 5, accent).rect(x - 1, y - 6, 2, 5, white).rect(x - 2, y - 5, 1, 1, white),
  },
  bucket: {
    left: hanging, right: hanging,
    item: (l, x, y) => l.line([[x - 5, y + 4], [x - 4, y - 1], [x + 3, y - 1], [x + 4, y + 4]], 1, black).rect(x - 6, y + 3, 12, 2, accent).rect(x - 5, y + 5, 10, 4, steel).rect(x - 4, y + 9, 8, 3, steel),
  },
  can: {
    left: (x, y) => [[x, y], [x - 4, y + 8], [x - 1, y + 3]], right: hanging,
    item: (l, x, y) => l.rect(x - 4, y - 12, 8, 13, accent).rect(x - 3, y - 14, 6, 2, steel).rect(x - 4, y - 11, 8, 1, white).rect(x, y - 9, 2, 3, gold).rect(x - 2, y - 7, 3, 2, gold).rect(x - 2, y - 5, 2, 3, gold),
  },
  kettle: {
    left: hanging, right: hanging,
    item: (l, x, y) => l.line([[x - 3, y + 3], [x - 3, y - 2], [x + 3, y - 2], [x + 3, y + 3]], 1.9, steel).ellipse(x, y + 7, 5.4, 4.8, black).rect(x - 5, y + 6, 11, 2, accent),
  },
  cup: {
    left: (x, y) => [[x, y], [x - 6, y + 2], [x - 5, y - 5]], right: hanging,
    item: (l, x, y) => l.rect(x - 4, y - 14, 8, 6, gold).rect(x - 3, y - 8, 6, 2, gold).rect(x - 6, y - 13, 2, 4, gold).rect(x + 4, y - 13, 2, 4, gold).rect(x - 1, y - 6, 2, 3, gold).rect(x - 3, y - 3, 6, 2, black).rect(x - 2, y - 13, 1, 4, white),
  },
}

/** Arm poses that hold something, which can be won. The others are just poses. */
export const HELD = ['bells', 'shaker', 'phone', 'bar', 'clipboard', 'finger', 'bucket', 'can', 'kettle', 'cup']

export interface Body { top: number; build: Build; shoulder: number; torso: Layer }
/** Drawn partly `behind` the body and partly in `front` of it. */
const EXTRA: Record<string, (behind: Layer, front: Layer, body: Body) => unknown> = {
  none() {},
  belt(_, f, { top, torso }) {
    for (let y = top + 14; y < top + 18; y++) for (let x = 0; x < SIZE; x++) if (torso.get(x, y)) f.set(x, y, black)
    f.rect(29, top + 14, 6, 4, steel).rect(31, top + 15, 2, 2, black)
  },
  chain: (_, f, { top }) => f.line([[26, top], [28, top + 5], [32, top + 7]], 1, gold).mirror().rect(30, top + 7, 4, 3, gold),
  medal: (_, f, { top }) => f.line([[26, top], [30, top + 7]], 1.9, red).mirror().ellipse(MIDDLE, top + 10, 2.6, 2.6, gold),
  towel: (_, f, { top }) => f.rect(22, top - 1, 5, 14, white).rect(22, top + 10, 5, 1, accent),
  bag: (_, f, { top }) => f.line([[25, top], [41, top + 14]], 2, black).rect(38, top + 13, 14, 8, accent).rect(38, top + 15, 14, 1, black).rect(42, top + 17, 6, 2, white),
  knees(_, f, { build }) { for (const side of [-1, 1]) f.ellipse(MIDDLE + side * (build.stance + 0.5), 49, build.leg / 2 + 1, 2.6, black) },
  cape(b, f, { top, shoulder }) {
    for (let y = top; y < 59; y++) {
      const k = shoulder + 2 + (y - top) * 0.18
      for (let x = Math.ceil(MIDDLE - k); x <= MIDDLE + k; x++) if (y < 57 || x % 4 < 2) b.set(x, y, accent)
    }
    b.line([[23, top + 2], [19, top - 7]], 3.4, accent).mirror()
    f.rect(30, top, 4, 3, gold)
  },
  tail: b => b.line([[36, 41], [46, 46]], 4, accent).ellipse(50, 43, 5, 7, accent),
  watch: (_, f, { top }) => f.line([[26, top], [31, top + 7]], 1, black).mirror().ellipse(MIDDLE, top + 11, 4.2, 4.2, white)
    .rect(31, top + 6, 2, 1, black).rect(31, top + 8, 1, 4, black).rect(31, top + 11, 3, 1, red),
  chains(_, f, { top }) {
    f.line([[24, top + 1], [31.5, top + 8], [25, top + 16]], 2.6, steel).mirror()
    for (let y = top; y < top + 18; y++) for (let x = 0; x < SIZE; x++) if (f.get(x, y) && (y - top) % 4 === 0) f.set(x, y, black)
  },
  apron: (_, f, { top }) => f.line([[27, top], [27, top + 5]], 1.2, black).mirror().rect(26, top + 4, 12, 9, accent).rect(23, top + 12, 18, 13, accent)
    .rect(23, top + 12, 18, 1, black).rect(28, top + 16, 8, 1, black).rect(28, top + 17, 8, 4, white),
  ring: (_, f, { top }) => f.ellipse(MIDDLE, top + 17, 15.5, 4.6, gold).ellipse(MIDDLE, top + 15.4, 10, 2.2, white).ellipse(MIDDLE, top + 11, 4.6, 4.4, gold)
    .rect(29, top + 9, 1, 2, black).rect(34, top + 9, 1, 2, black).rect(30, top + 12, 4, 2, red),
  goldbelt(_, f, { top, torso }) {
    for (let y = top + 13; y < top + 17; y++) for (let x = 0; x < SIZE; x++) if (torso.get(x, y)) f.set(x, y, black)
    f.ellipse(MIDDLE, top + 14.6, 6, 4.4, gold).rect(30, top + 13, 4, 4, red).rect(31, top + 14, 1, 1, white).rect(22, top + 13, 3, 4, gold).rect(39, top + 13, 3, 4, gold)
  },
}

export const PARTS = {
  build: BUILD, head: HEAD, hair: HAIR, hat: HAT, eyes: EYES, mouth: MOUTH, beard: BEARD,
  top: TOP, print: PRINT, bottoms: BOTTOMS, shoes: SHOES, arms: ARMS, extra: EXTRA,
}
export type Slot = keyof typeof PARTS
export const SLOTS = Object.keys(PARTS) as Slot[]
export const GEAR_SLOTS = ['hat', 'top', 'bottoms', 'shoes', 'arms', 'extra'] as const
export type GearSlot = (typeof GEAR_SLOTS)[number]
