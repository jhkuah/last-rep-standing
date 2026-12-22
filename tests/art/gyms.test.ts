import { describe, expect, it } from 'vitest'
import { buildBuddy, buildFoe, buildOwner, distance, EXCLUSIVE, OWNER_PRIZE, toRgb } from '../../shared/art/look'
import { GEAR_SLOTS, PARTS, SLOTS } from '../../shared/art/parts'
import { renderFigure, SIZE } from '../../shared/art/render'
import { FLOORS, renderRoom, ROOM } from '../../shared/art/rooms'
import { GYMS } from '../../shared/game/gyms'

const ALL = GYMS.map((_, i) => i)
const OWNED = ALL.slice(1)
const channel = (v: number) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)
const light = ([r, g, b]: number[]) => 0.2126 * channel(r!) + 0.7152 * channel(g!) + 0.0722 * channel(b!)
const contrast = (a: number[], b: number[]) => {
  const [high, low] = [light(a), light(b)].sort((x, y) => y - x)
  return (high! + 0.05) / (low! + 0.05)
}

describe('rooms', () => {
  const rooms = ALL.map(renderRoom)
  it('are seven different places, the same every time', () => {
    for (const room of rooms) expect(room).toHaveLength(ROOM.width * ROOM.height * 4)
    expect(new Set(rooms.map(r => r.join())).size).toBe(7)
    expect(renderRoom(3)).toEqual(rooms[3])
  })
  it('keep the dark words on their walls readable, wherever they stand', () => {
    const ink = toRgb('#1d1412')
    rooms.forEach((room, gym) => {
      const colours = new Set<string>()
      for (let i = 0; i < room.length; i += 4) {
        expect(room[i + 3]).toBe(255)
        colours.add([room[i], room[i + 1], room[i + 2]].join())
      }
      for (const c of colours) expect(contrast(c.split(',').map(Number), ink), `${GYMS[gym]!.name} ${c}`).toBeGreaterThanOrEqual(4.5)
      expect(colours.size).toBeGreaterThan(5)
    })
  })
  it('keep the white name on their floors readable', () => {
    expect(FLOORS).toHaveLength(7)
    for (const floor of FLOORS) expect(contrast(toRgb(floor), [255, 255, 255])).toBeGreaterThanOrEqual(4.5)
  })
})

describe('owners', () => {
  it.each(OWNED)('of gym %i wear a prize of their own, in clothes that are easy to tell apart', (gym) => {
    const { parts, colours, gear } = buildOwner(gym)
    const [slot, part] = OWNER_PRIZE[gym]!
    expect(GEAR_SLOTS).toContain(slot)
    expect(parts[slot]).toBe(part)
    expect(EXCLUSIVE[slot]).toContain(part)
    for (const s of SLOTS) expect(Object.keys(PARTS[s]), s).toContain(parts[s])
    for (const c of Object.values(colours)) expect(c).toMatch(/^#[0-9a-f]{6}$/)
    expect(Math.min(distance(colours.top, colours.skin), distance(colours.bottoms, colours.top), distance(colours.accent, colours.top))).toBeGreaterThan(130)
    expect(gear).toEqual({})
  })
  it('each leave something for another place on the body', () => expect(new Set(OWNED.map(g => OWNER_PRIZE[g]![0])).size).toBe(6))
  it('fit the picture in every pose, and look different', () => {
    for (const gym of OWNED) for (const [pose, frame] of [['ready', 0], ['ready', 1], ['hit', 0], ['defeated', 0]] as const) {
      const px = renderFigure(buildOwner(gym), pose, frame)
      for (let k = 0; k < SIZE; k++) for (const i of [k, (SIZE - 1) * SIZE + k, k * SIZE, k * SIZE + SIZE - 1]) expect(px[i * 4 + 3], `${gym} ${pose}`).toBe(0)
    }
    expect(new Set(OWNED.map(g => renderFigure(buildOwner(g), 'ready', 0).join())).size).toBe(6)
  })
  it('take the place of the boss they fight like', () => {
    expect(buildFoe({ bossId: 'dodger', seed: 5, owner: 1 })).toEqual(buildOwner(1))
    expect(buildFoe({ bossId: 'dodger', seed: 5, owner: null }).parts.bottoms).toBe('split')
  })
})

describe('the crowd', () => {
  it('in the garage is anyone', () => expect(buildBuddy(77, 0)).toEqual(buildBuddy(77)))
  it.each(ALL)('of gym %i never wears what a boss, an owner or a dare gives', (gym) => {
    for (let seed = 0; seed < 300; seed++) {
      const { parts } = buildBuddy(seed, gym)
      for (const slot of SLOTS) expect(EXCLUSIVE[slot] ?? []).not.toContain(parts[slot])
      expect(['bells', 'bar']).not.toContain(parts.arms)
      expect(parts.bottoms).not.toBe('split')
    }
  })
  it('dresses for its gym', () => {
    const worn = (gym: number, slot: 'hat' | 'shoes' | 'top') => new Set(Array.from({ length: 200 }, (_, seed) => buildBuddy(seed, gym).parts[slot]))
    expect(worn(2, 'shoes')).toEqual(new Set(['slides']))
    expect(worn(1, 'top')).toEqual(new Set(['hoodie', 'longsleeve']))
    expect(worn(5, 'top')).toEqual(new Set(['none', 'tank']))
  })
})
