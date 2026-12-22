import type { Figure } from '#shared/art/look'
import { buildFoe } from '#shared/art/look'
import { type Pose, renderFigure, SIZE } from '#shared/art/render'
import { FLOORS, renderRoom, ROOM } from '#shared/art/rooms'
import { GYMS } from '#shared/game/gyms'
import { shortName, type Unit } from '#shared/game/lines'
import { critText, type PastFight } from '#shared/game/view'
import { dayLabel } from '../utils/dates'

/** Lifters write weights in the names of workouts and exercises too: "100kg day", "5x100 kg". */
const WRITTEN_WEIGHT = /(\d+\s*[x×]\s*)?\d+([.,]\d+)?(\s*[-–]\s*\d+([.,]\d+)?)?\s*(kg|kilo|lb|pound)s?\b/gi
const withoutWeights = (text: string) => text.replace(WRITTEN_WEIGHT, '').replace(/\s+/g, ' ').trim()

/** The words on the picture. The first line is the headline. */
export function sharePictureText({ bossId, name, weekStart, won, replayed, finisherTitle, finisher, gym, owner, clears }: PastFight, title: string, { weights, unit, buddies = 0 }: { weights: boolean; unit: Unit; buddies?: number }): string[] {
  const clean = weights ? (text: string) => text : withoutWeights
  // the lifter is the one speaking here
  const me = bossId === 'past' && owner === null
  const boss = me ? 'Past Me' : clean(name)
  const week = `Week of ${dayLabel(weekStart)}${replayed ? ', replayed' : ''}`
  const fallen = `${buddies === 1 ? 'one' : buddies} of ${me ? 'my' : 'his'} gym buddies`
  if (!won) return [`${boss} got away`, ...(buddies ? [`But I beat ${fallen}`] : []), week, 'There is always another Monday.']
  const workout = clean(finisherTitle ?? '')
  const crit = finisher && (weights ? critText(finisher, unit) : withoutWeights(shortName(finisher.title)))
  return [`I beat ${boss}`, ...(clears ? [`Cleared the ${GYMS[gym]!.name}`] : []), ...(buddies ? [`And ${fallen}`] : []), week, ...(workout ? [`Finished with ${workout}`] : []), ...(crit ? [`Critical hit: ${crit}`] : []), `Title: ${title}`]
}

export const PICTURE = { width: 1080, height: 1350 }
const { width: W, height: H } = PICTURE
const MARGIN = 72
const FLOOR_TOP = 1070

type Context = CanvasRenderingContext2D
const heading = (size: number) => `700 ${size}px "Pixelify Sans"`
const BODY = '500 40px "DM Sans"'

function wrap(c: Context, text: string, width: number): string[] {
  const lines: string[] = []
  for (const word of text.split(' ')) {
    const longer = lines.length ? `${lines.at(-1)} ${word}` : word
    if (lines.length && c.measureText(longer).width <= width) lines[lines.length - 1] = longer
    else lines.push(word)
  }
  return lines
}
function cut(c: Context, text: string, width: number): string {
  let shown = text
  while (c.measureText(shown).width > width) shown = `${shown.replace(/…$/, '').slice(0, -1).trimEnd()}…`
  return shown
}

/** The gym's wall, filled from the floor up. */
function drawRoom(c: Context, gym: number, top: number, bottom: number) {
  const room = document.createElement('canvas')
  room.width = ROOM.width
  room.height = ROOM.height
  room.getContext('2d')!.putImageData(new ImageData(renderRoom(gym), ROOM.width, ROOM.height), 0, 0)
  const scale = Math.max(W / ROOM.width, (bottom - top) / ROOM.height)
  const [width, height] = [W / scale, (bottom - top) / scale]
  c.drawImage(room, (ROOM.width - width) / 2, ROOM.height - height, width, height, 0, top, W, bottom - top)
}

function drawFigure(c: Context, figure: Figure, pose: Pose, x: number, bottom: number, size: number) {
  const sprite = document.createElement('canvas')
  sprite.width = sprite.height = SIZE
  sprite.getContext('2d')!.putImageData(new ImageData(renderFigure(figure, pose, 0), SIZE, SIZE), 0, 0)
  c.save()
  c.translate(x + size / 2, bottom - size / 2)
  if (pose === 'defeated') {
    c.translate(0, size * 0.2)
    c.rotate(Math.PI / 2)
  }
  c.drawImage(sprite, -size / 2, -size / 2, size, size)
  c.restore()
}

/** Paints the picture and returns it as a PNG. The fighter appears only on wins. */
export async function drawSharePicture(canvas: HTMLCanvasElement, fight: PastFight, fighter: Figure, [headline = '', ...details]: string[]): Promise<Blob> {
  await Promise.all([document.fonts.load(heading(96)), document.fonts.load(BODY)])
  canvas.width = W
  canvas.height = H
  const c = canvas.getContext('2d')!
  c.imageSmoothingEnabled = false
  const width = W - 2 * MARGIN

  c.fillStyle = '#b8321f'
  c.fillRect(0, 0, W, H)
  c.fillStyle = '#fff'
  c.textBaseline = 'top'
  // any spacing stops the font from drawing "fi" as one sign that reads like an A
  c.letterSpacing = '0.5px'
  let size = 100
  let lines: string[]
  do {
    size -= 4
    c.font = heading(size)
    lines = wrap(c, headline, width)
  } while (size > 40 && (lines.length > 2 || lines.some(l => c.measureText(l).width > width)))
  let y = MARGIN
  for (const line of lines.slice(0, 3)) {
    c.fillText(cut(c, line, width), MARGIN, y)
    y += size
  }
  c.letterSpacing = '0px'
  c.font = BODY
  y += 20
  for (const line of details) {
    c.fillText(cut(c, line, width), MARGIN, y)
    y += 54
  }

  const wallTop = y + 36
  drawRoom(c, fight.gym, wallTop, FLOOR_TOP)
  c.fillStyle = FLOORS[fight.gym]!
  c.fillRect(0, FLOOR_TOP, W, H - FLOOR_TOP)

  // whoever stands is as tall as the words above leave room for, in whole steps so that all pixels stay the same size
  const stand = (figure: Figure, middle: number, bottom: number, tallest: number) => {
    const size = Math.min(tallest, Math.floor((bottom - y) / SIZE) * SIZE)
    drawFigure(c, figure, 'ready', middle - size / 2, bottom, size)
  }
  const boss = buildFoe(fight)
  if (fight.won) {
    drawFigure(c, boss, 'defeated', 424, 1140, 640)
    stand(fighter, 252, 1160, 704)
  }
  else {
    stand(boss, W / 2, 1150, 768)
  }

  c.fillStyle = '#fff'
  c.font = heading(44)
  c.fillText('Last Rep Standing', MARGIN, H - 72)
  c.font = '500 32px "DM Sans"'
  c.textAlign = 'right'
  c.fillText(location.host, W - MARGIN, H - 64)
  c.textAlign = 'left'
  return new Promise((done, fail) => canvas.toBlob(blob => (blob ? done(blob) : fail(new Error('The browser could not make the picture'))), 'image/png'))
}
