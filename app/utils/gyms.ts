import { FLOORS, WALLS } from '#shared/art/rooms'

/** The wall and floor colours of a gym, for anything drawn with `--wall` and `--floor`. */
export const gymStyle = (gym: number) => ({ '--wall': WALLS[gym], '--floor': FLOORS[gym] })
