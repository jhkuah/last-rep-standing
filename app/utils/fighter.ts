import { type LootPart, partName } from '#shared/game/rewards'

/** Describes the fighter for people who cannot see the picture. */
export function fighterLabel({ loot }: { loot: (LootPart & { worn: boolean })[] }): string {
  const worn = loot.filter(l => l.worn).map(l => partName(l.slot, l.part))
  return worn.length ? `Your fighter, wearing ${new Intl.ListFormat('en-GB').format(worn)}` : 'Your fighter'
}
