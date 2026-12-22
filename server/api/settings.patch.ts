import type { MuscleGroup } from '../../shared/game/types'
import { setExcluded, setUnit } from '../lib/fights'
import { badRequest, jsonBody, respondWithGame } from '../lib/respond'
import { signedIn } from '../lib/session'

const MUSCLES: MuscleGroup[] = ['legs', 'back', 'chest', 'shoulders', 'arms', 'core']

export default defineEventHandler(async (event) => {
  const { deps, id } = await signedIn(event)
  const { unit, excluded } = await jsonBody(event)
  if (unit === undefined && excluded === undefined) throw badRequest('Nothing to change')
  if (unit !== undefined && unit !== 'kg' && unit !== 'lb') throw badRequest('Unknown unit')
  if (excluded !== undefined && !(Array.isArray(excluded) && excluded.every(m => MUSCLES.includes(m)))) throw badRequest('Unknown muscle')
  if (unit) await setUnit(deps, id, unit)
  if (excluded) await setExcluded(deps, id, MUSCLES.filter(m => (excluded as MuscleGroup[]).includes(m)), new Date())
  return respondWithGame(event, deps, id)
})
