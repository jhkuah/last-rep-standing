import type { FighterLook } from '#shared/game/rewards'
import type { MuscleGroup } from '#shared/game/types'
import type { GameView } from '#shared/game/view'

const RETRY_MS = 3000

/** The signed-in lifter's game. Pages that use it need the `lifter` middleware. */
export function useGame() {
  const game = useState<GameView | null>('game', () => null)
  const problem = ref('')
  let latest = 0

  /** Every change answers with the whole game. An answer that was overtaken by a newer request is ignored. */
  async function send(path: string, method: 'POST' | 'PATCH', body?: Record<string, unknown>): Promise<boolean> {
    const mine = ++latest
    try {
      const answer = await $fetch<GameView>(path, { method, body })
      if (mine === latest) game.value = answer
      problem.value = ''
      return true
    }
    catch (error) {
      if ((error as { statusCode?: number }).statusCode === 401) {
        game.value = null
        await navigateTo('/connect')
      }
      else {
        problem.value = 'That didn’t work. Check your connection and try again.'
      }
      return false
    }
  }

  const refresh = () => send('/api/sync', 'POST')
  return {
    game, problem, refresh,
    swap: () => send('/api/fight/swap', 'POST'),
    setRecovery: (on: boolean) => send('/api/fight/recovery', 'POST', { on }),
    wear: (weekStart: string, worn: boolean) => send('/api/fighter', 'PATCH', { weekStart, worn }),
    setLook: (look: FighterLook) => send('/api/fighter', 'PATCH', { look }),
    setSettings: (settings: { unit?: 'kg' | 'lb'; excluded?: MuscleGroup[] }) => send('/api/settings', 'PATCH', settings),
  }
}

/** Looks for new workouts when the page opens and whenever someone comes back to it. */
export function useFreshGame() {
  const { game, refresh } = useGame()
  let timer: ReturnType<typeof setTimeout> | undefined
  let open = true

  async function look() {
    clearTimeout(timer)
    // failing quietly is fine here: the page says how old its data is
    try { game.value = await $fetch<GameView>('/api/sync', { method: 'POST' }) }
    catch (error) { if ((error as { statusCode?: number }).statusCode === 401) return void refresh() }
    if (open && game.value?.status === 'loading') timer = setTimeout(look, RETRY_MS)
  }
  const comeBack = () => { if (document.visibilityState === 'visible') void look() }

  onMounted(() => {
    void look()
    window.addEventListener('focus', comeBack)
    document.addEventListener('visibilitychange', comeBack)
  })
  onBeforeUnmount(() => {
    open = false
    clearTimeout(timer)
    window.removeEventListener('focus', comeBack)
    document.removeEventListener('visibilitychange', comeBack)
  })
  return game
}
