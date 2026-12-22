import { partName } from '#shared/game/rewards'
import type { GameView } from '#shared/game/view'

/** Describes the fighter for people who cannot see the picture. */
export function fighterLabel({ loot }: GameView['fighter']): string {
  const worn = loot.filter(l => l.worn).map(l => partName(l.slot, l.part))
  return worn.length ? `Your fighter, wearing ${new Intl.ListFormat('en-GB').format(worn)}` : 'Your fighter'
}
