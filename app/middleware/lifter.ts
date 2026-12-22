import type { GameView } from '#shared/game/view'

/** Loads the game before a lifter's page opens. Strangers go to the connect page. */
export default defineNuxtRouteMiddleware(async () => {
  const game = useState<GameView | null>('game', () => null)
  if (game.value) return
  try { game.value = await useRequestFetch()<GameView>('/api/game') }
  catch (error) {
    if ((error as { statusCode?: number }).statusCode === 401) return navigateTo('/connect')
    throw error
  }
})
