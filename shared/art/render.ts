import { Layer, lerp, MIDDLE, type Point, ROLE, SIZE } from './layer'
import { type Colours, type Figure, mix, type Rgb, toRgb } from './look'
import { DEFEATED_EYES, DEFEATED_MOUTH, DOMED, type GearSlot, PARTS, type Slot } from './parts'

export { SIZE } from './layer'
export type Pose = 'ready' | 'hit' | 'defeated'

const { skin, top: cloth, white, black, steel, skinLine, bottoms, accent, topLine } = ROLE
const TORSO = 18
const FLOWER = ['.x......', 'xxx.....', '.x......']

/** The first `share` of a path. */
function part(path: Point[], share: number): Point[] {
  const lengths = path.slice(1).map((q, i) => Math.hypot(q[0] - path[i]![0], q[1] - path[i]![1]))
  let left = lengths.reduce((a, b) => a + b) * share
  const out: Point[] = [path[0]!]
  for (let i = 0; i < lengths.length && left > 0; i++) {
    const k = Math.min(1, left / lengths[i]!)
    out.push([lerp(path[i]![0], path[i + 1]![0], k), lerp(path[i]![1], path[i + 1]![1], k)])
    left -= lengths[i]!
  }
  return out
}

/** Every part as its own layer, back to front. */
export function drawLayers({ parts: s }: Pick<Figure, 'parts'>, bob: 0 | 1 = 0, defeated = false): (Layer & { slot: Slot })[] {
  const layers: Layer[] = []
  const add = (slot: Slot, outlined = true) => {
    const layer = new Layer(slot, outlined)
    layers.push(layer)
    return layer
  }
  const build = PARTS.build[s.build]!
  const arms = PARTS.arms[s.arms]!
  const top = PARTS.top[s.top]!
  const chest = 25 + bob
  const face = PARTS.head[s.head]!
  const head = { top: 8 + bob, half: (row: number) => face(Math.min(1, row / 14)) }
  const shoulder = build.width(0.25)

  const extraBehind = add('extra')
  const hairBehind = add('hair')
  const bar = add('arms')
  if (arms.barbell) {
    bar.rect(2, chest, 60, 2, steel)
    for (const x of [3, 57]) bar.rect(x, chest - 7, 4, 16, accent)
    for (const x of [8, 54]) bar.rect(x, chest - 5, 2, 12, black)
  }

  const hip = MIDDLE - build.stance
  const legs = add('bottoms')
  const pants = add('bottoms')
  const shoes = add('shoes')
  const wear = PARTS.bottoms[s.bottoms]!
  const leg: Point[] = [[hip, 42], [hip - 1, 56]]
  if (s.bottoms === 'wisp') pants.profile(41, 18, t => lerp(build.width(1), 2.5, t) + Math.sin(t * 11) * 1.2, bottoms)
  else {
    legs.line(leg, build.leg, skin)
    if (build.leg > 4) legs.ellipse(hip - 1.2, 51, build.leg / 2 + 0.3, 3.2, skin)
    legs.mirror()
    pants.rect(32 - build.width(1), 40, build.width(1) * 2, 4, bottoms)
    if (wear.tights) pants.line(part(leg, 0.98), build.leg + 0.6, black)
    pants.line(part(leg, wear.length), Math.max(4.4, build.leg + 1.6), bottoms)
    if (wear.cuff) pants.rect(hip - 4, 54, 6, 2, accent)
    if (wear.warmers) for (let y = 48; y < 55; y++) pants.rect(hip - build.leg / 2 - 2, y, build.leg + 3, 1, y % 3 ? accent : white)
    pants.mirror()
    if (wear.flowers) for (let y = 41; y < 58; y++) for (let x = 0; x < SIZE; x++) if (pants.get(x, y) && FLOWER[y % 6]?.[(x + (y % 12 < 6 ? 0 : 4)) % 8] === 'x') pants.set(x, y, y % 6 === 1 && (x + (y % 12 < 6 ? 0 : 4)) % 8 === 1 ? accent : white)
    if (wear.stripes) for (let y = 42; y < 58; y++) for (let x = 0; x < SIZE; x += 3) if (pants.get(x, y)) pants.set(x, y, white)
    PARTS.shoes[s.shoes]!(shoes, Math.round(hip - 1))
    shoes.mirror()
  }

  const torso = add('top')
  torso.rect(28, chest - 4, 8, 6, skin).profile(chest, TORSO, build.width, skin)
  for (let d = 1; d < shoulder - 4; d++) for (const side of [-1, 1]) torso.set(MIDDLE + side * (d - 0.5), chest + 7 - (d > shoulder - 6 ? 1 : 0), skinLine)
  torso.rect(31, chest + 4, 2, 4, skinLine)
  if (build.abs) {
    for (let y = 9; y < 16; y++) torso.set(31 + (y % 2), chest + y, skinLine)
    for (const y of [10, 13]) torso.rect(28, chest + y, 8, 1, skinLine)
  }
  else torso.rect(31, chest + 13, 2, 1, skinLine)
  for (let y = 0; y < TORSO; y++) for (let x = 0; x < SIZE; x++) {
    if (!torso.get(x, chest + y)) continue
    const d = Math.abs(x - MIDDLE)
    const t = y / (TORSO - 1)
    const k = build.width(t)
    if (top.covers(d, t, k)) torso.set(x, chest + y, cloth)
    if (s.top === 'fur' && (y * 2 + (x % 4 < 2 ? x % 4 : 4 - x % 4)) % 6 < 3.4 && d < k - 1) torso.set(x, chest + y, ROLE.hair)
  }
  const print = PARTS.print[s.print]!
  const printAt = (x: number, y: number) => torso.get(x, y) === cloth && torso.set(x, y, accent)
  if (print === 'stripe') for (let y = 8; y < 11; y++) for (let x = 0; x < SIZE; x++) printAt(x, chest + y)
  else print?.forEach((row, j) => [...row].forEach((c, i) => c !== '.' && printAt(Math.round(32 - row.length / 2) + i, chest + 7 + j)))
  if (s.top === 'hoodie') {
    torso.rect(26, chest + 12, 12, 1, topLine).rect(25, chest + 13, 1, 3, topLine).rect(38, chest + 13, 1, 3, topLine)
      .rect(29, chest + 1, 1, 5, white).rect(34, chest + 1, 1, 5, white)
  }
  if (s.top === 'robe') {
    torso.profile(chest + TORSO, 9, t => build.width(1) + 0.5 + t * 2, cloth)
    for (let y = 0; y < 11; y++) for (const side of [-1, 1]) torso.set(MIDDLE + side * Math.max(0.5, 4.9 - y * 0.42), chest + y, white)
    torso.rect(32, chest + 14, 1, 13, topLine).rect(MIDDLE - build.width(0.7), chest + 12, build.width(0.7) * 2 + 1, 2, accent).rect(34, chest + 14, 2, 5, accent)
  }
  const extraFront = add('extra')

  for (const side of ['left', 'right'] as const) {
    const l = add('arms')
    const x = 33 - shoulder
    const y = chest + 3
    const path = ((side === 'right' && arms.right) || arms.left)(x, y, build.arm)
    const [handX, handY] = path.at(-1)!
    l.ellipse(x, y, build.arm * 0.6, build.arm * 0.6, skin).line(path.slice(0, 2), build.arm, skin).line(path.slice(1), Math.max(2.4, build.arm * 0.76), skin)
    if (arms.flexed) l.ellipse(x - 4, y - 1.2, build.arm * 0.62, build.arm * 0.55, skin)
    if (top.sleeve) l.ellipse(x, y, build.arm * 0.6 + 0.5, build.arm * 0.6 + 0.5, cloth).line(part(path, top.sleeve), build.arm + 0.8, cloth)
    else if (s.top === 'cutoff') l.ellipse(x + 1.5, y - 1, build.arm * 0.5, build.arm * 0.5, cloth)
    if (arms.item && (side === 'left' || arms.bothHold)) arms.item(l, Math.round(handX), Math.round(handY + (arms.bothHold ? 2 : 0)))
    l.ellipse(handX, handY + (arms.bothHold ? 1.5 : 0), 2.5, 2.3, skin)
    if (side === 'right') l.flip()
  }
  if (s.top === 'hoodie') add('top').ellipse(MIDDLE, chest - 1, 9.5, 3.4, cloth)

  const skull = add('head')
  for (const side of [-1, 1]) skull.ellipse(MIDDLE + side * (head.half(7) + 0.8), head.top + 8, 1.6, 2, skin)
  for (let row = 0; row < 15; row++) skull.row(head.top + row, head.half(row), skin)
  PARTS.beard[s.beard]!(add('beard', s.beard === 'long'), { ...head, layer: skull })
  ;(defeated ? DEFEATED_MOUTH : PARTS.mouth[s.mouth]!)(add('mouth', false), head.top + 12)
  ;(defeated ? DEFEATED_EYES : PARTS.eyes[s.eyes]!)(add('eyes', false), head.top + 6)
  const hair = add('hair')
  PARTS.hair[s.hair]!(hair, hairBehind, head)
  if (DOMED.includes(s.hat)) hair.pixels.fill(0, 0, (head.top + 3) * SIZE)
  PARTS.hat[s.hat]!(add('hat'), head)
  PARTS.extra[s.extra]!(extraBehind, extraFront, { top: chest, build, shoulder, torso })
  return layers as (Layer & { slot: Slot })[]
}

const SHADE: Rgb = [24, 16, 24]
const LIGHT: Rgb = [255, 250, 235]
const OUTLINE: Rgb = [32, 22, 32]
const MIST: Rgb = [186, 222, 242]
const FLASH: Rgb = [255, 255, 255]

function palette(slot: Slot, { colours, gear }: Figure): Record<number, Rgb> {
  const from = (s: Slot): Colours => gear[s as GearSlot] ?? colours
  const bare = toRgb(colours.skin)
  const shirt = toRgb(from('top').top)
  return {
    [ROLE.skin]: bare, [ROLE.hair]: toRgb(from(slot).hair), [ROLE.top]: shirt, [ROLE.white]: [244, 241, 232], [ROLE.black]: [38, 34, 42],
    [ROLE.red]: [206, 58, 60], [ROLE.steel]: [168, 176, 184], [ROLE.skinLine]: mix(bare, [60, 20, 20], 0.34), [ROLE.bottoms]: toRgb(from('bottoms').bottoms),
    [ROLE.accent]: toRgb(from(slot).accent), [ROLE.topLine]: mix(shirt, SHADE, 0.4), [ROLE.gold]: [240, 184, 48],
  }
}

/** Paints a figure as 64 by 64 RGBA pixels, with outline, light and shadow worked out from its colours. */
export function renderFigure(figure: Figure, pose: Pose, frame: 0 | 1): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(SIZE * SIZE * 4)
  const defeated = pose === 'defeated'
  const tail = figure.parts.bottoms === 'wisp'
  for (const l of drawLayers(figure, pose === 'ready' ? frame : 0, defeated)) {
    // most parts fill a few rows, so skip the empty ones
    const firstRow = Math.floor(l.pixels.findIndex(Boolean) / SIZE)
    if (firstRow < 0) continue
    const from = Math.max(0, firstRow - 1)
    const to = Math.min(SIZE - 1, Math.floor(l.pixels.findLastIndex(Boolean) / SIZE) + 1)
    const colour = palette(l.slot, figure)
    // the Ghost is see-through all over; a fighter who won his tail only from the waist down
    const ghostly = tail && (!figure.gear.bottoms || l.slot === 'bottoms')
    const put = (i: number, base: Rgb) => {
      let v = ghostly ? mix(base, MIST, 0.36) : base
      if (defeated) {
        const grey = (v[0] * 2 + v[1] * 4 + v[2]) / 7
        v = mix(v, [grey, grey, grey], 0.65)
      }
      if (pose === 'hit') v = mix(v, FLASH, 0.55)
      out.set([...v, ghostly ? 232 : 255], i * 4)
    }
    for (let y = from; y <= to; y++) for (let x = 0; x < SIZE; x++) {
      if (l.outlined && !l.get(x, y) && (l.get(x - 1, y) || l.get(x + 1, y) || l.get(x, y - 1) || l.get(x, y + 1))) put(y * SIZE + x, OUTLINE)
    }
    for (let y = from; y <= to; y++) for (let x = 0; x < SIZE; x++) {
      const role = l.get(x, y)
      if (!role) continue
      let v = colour[role]!
      if (l.outlined && role !== skinLine && role !== topLine) {
        const lit = !l.get(x, y - 1) || !l.get(x - 1, y)
        const shaded = !l.get(x, y + 1) || !l.get(x + 1, y)
        if (lit && !shaded) v = mix(v, LIGHT, 0.28)
        else if (shaded || !l.get(x + 2, y) || !l.get(x, y + 2)) v = mix(v, SHADE, 0.26)
      }
      put(y * SIZE + x, v)
    }
  }
  return out
}
