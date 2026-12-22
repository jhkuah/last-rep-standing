export const SIZE = 64
export const MIDDLE = 31.5

/** What a pixel is made of. Real colours are filled in when a figure is painted. */
export const ROLE = {
  skin: 1, hair: 2, top: 3, white: 4, black: 5, red: 6, steel: 7, skinLine: 8, bottoms: 9, accent: 10, topLine: 11, gold: 12,
} as const
export type Role = (typeof ROLE)[keyof typeof ROLE] | 0
export type Point = [x: number, y: number]

/** One part of a figure: a grid of roles. In text drawings each character is a role in hexadecimal. */
export class Layer {
  readonly pixels = new Uint8Array(SIZE * SIZE)
  constructor(readonly slot: string, readonly outlined = true) {}

  set(x: number, y: number, role: Role) {
    const i = Math.round(x)
    const j = Math.round(y)
    if (i >= 0 && j >= 0 && i < SIZE && j < SIZE) this.pixels[j * SIZE + i] = role
  }
  get(x: number, y: number) {
    return x >= 0 && y >= 0 && x < SIZE && y < SIZE ? this.pixels[y * SIZE + x]! : 0
  }
  /** A line across the middle, `half` pixels to each side. */
  row(y: number, half: number, role: Role) {
    for (let x = Math.ceil(MIDDLE - half); x <= MIDDLE + half; x++) this.set(x, y, role)
    return this
  }
  /** Rows whose half width follows a curve from 0 to 1. */
  profile(top: number, height: number, half: (t: number) => number, role: Role) {
    for (let y = 0; y < height; y++) this.row(top + y, half(y / (height - 1)), role)
    return this
  }
  ellipse(cx: number, cy: number, a: number, b: number, role: Role) {
    for (let y = Math.floor(cy - b); y <= cy + b; y++)
      for (let x = Math.floor(cx - a); x <= cx + a; x++) if (((x - cx) / a) ** 2 + ((y - cy) / b) ** 2 <= 1.05) this.set(x, y, role)
    return this
  }
  rect(x: number, y: number, width: number, height: number, role: Role) {
    for (let j = 0; j < height; j++) for (let i = 0; i < width; i++) this.set(Math.round(x) + i, Math.round(y) + j, role)
    return this
  }
  line(points: Point[], thickness: number, role: Role) {
    for (let i = 1; i < points.length; i++) {
      const [ax, ay] = points[i - 1]!
      const [bx, by] = points[i]!
      const steps = Math.ceil(Math.hypot(bx - ax, by - ay) * 2) || 1
      for (let k = 0; k <= steps; k++) {
        const x = ax + (bx - ax) * k / steps
        const y = ay + (by - ay) * k / steps
        if (thickness < 2) this.set(x, y, role)
        else this.ellipse(x, y, thickness / 2, thickness / 2, role)
      }
    }
    return this
  }
  art(rows: string[], x: number, y: number) {
    rows.forEach((row, j) => [...row].forEach((c, i) => c !== '.' && this.set(x + i, y + j, Number.parseInt(c, 16) as Role)))
    return this
  }
  centred(rows: string[], y: number) {
    return this.art(rows, 32 - rows[0]!.length / 2, y)
  }
  /** Copies the left half onto the right half. */
  mirror() {
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE / 2; x++) {
      const role = this.pixels[y * SIZE + x]!
      if (role) this.pixels[y * SIZE + SIZE - 1 - x] = role
    }
    return this
  }
  flip() {
    const before = this.pixels.slice()
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) this.pixels[y * SIZE + x] = before[y * SIZE + SIZE - 1 - x]!
    return this
  }
}

export const lerp = (a: number, b: number, t: number) => a + (b - a) * Math.max(0, Math.min(1, t))
