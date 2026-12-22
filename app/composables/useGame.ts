import { dress, fighterFigure, type FighterLook } from '#shared/game/rewards'
import type { MuscleGroup } from '#shared/game/types'
import type { GameView } from '#shared/game/view'

const RETRY_MS = 3000
/** For a page left open. Hevy tells the server about new workouts, so this reads only what is stored here. */
const CHECK_MS = 20_000
const status = (error: unknown) => (error as { statusCode?: number }).statusCode

// Used only in the browser, where there is one lifter.
/** Counts requests. Only the newest one's answer is shown, so a slow one cannot undo a later change. */
let newest = 0
/** Changes go one after the other, so the server ends with the last one. */
let queue: Promise<unknown> = Promise.resolve()
/** The game as the server last told it. A change that could not be saved goes back to this. */
let known: GameView | null = null

/** The signed-in lifter's game. Pages that use it need the `lifter` middleware. */
export function useGame() {
  const game = useState<GameView | null>('game', () => null)
  const problem = useState('game-problem', () => '')

  /** Returns whether the answer was shown. */
  async function ask(path: string, method: 'GET' | 'POST' | 'PATCH', body?: Record<string, unknown>): Promise<boolean> {
    const mine = ++newest
    const send = () => $fetch<GameView>(path, { method, body })
    // reading from Hevy can take seconds, and must not hold up changes
    const answer = path === '/api/sync' ? send() : queue.then(send)
    if (path !== '/api/sync') queue = answer.catch(() => {})
    try {
      const view = await answer
      // answers in the queue arrive in order, but a sync may have read the game before a change
      if (path !== '/api/sync' || mine === newest) known = view
      if (mine !== newest) return false
      game.value = view
      return true
    }
    catch (error) {
      if (status(error) === 401) {
        game.value = null
        await navigateTo('/connect')
      }
      throw error
    }
  }

  async function change(path: string, method: 'POST' | 'PATCH', body?: Record<string, unknown>): Promise<boolean> {
    try {
      await ask(path, method, body)
      problem.value = ''
      return true
    }
    catch (error) {
      if (status(error) !== 401) problem.value = 'That didn’t work. Check your connection and try again.'
      return false
    }
  }

  /** Shows a change at once, and takes it back if it could not be saved. */
  async function show(view: GameView, path: string, body: Record<string, unknown>) {
    known ??= toRaw(game.value)
    game.value = view
    const done = await change(path, 'PATCH', body)
    // when a later change is on screen already, its own answer decides
    if (!done && toRaw(game.value) === view) game.value = known
    return done
  }

  async function setLook(look: FighterLook) {
    if (!game.value) return false
    const { fighter } = game.value
    return show({ ...game.value, fighter: { ...fighter, look, figure: dress(fighterFigure(look), fighter.loot.filter(l => l.worn)) } }, '/api/fighter', { look })
  }

  const setSettings = async (settings: { unit?: 'kg' | 'lb'; excluded?: MuscleGroup[] }) =>
    !!game.value && show({ ...game.value, ...settings }, '/api/settings', settings)

  return {
    game, problem, ask, setLook, setSettings,
    swap: () => change('/api/fight/swap', 'POST'),
    swapDare: () => change('/api/fight/dare', 'POST'),
    setRecovery: (on: boolean) => change('/api/fight/recovery', 'POST', { on }),
    /** `buddy` is the number of the gym buddy who left the part, or 0 for the boss. */
    wear: (weekStart: string, worn: boolean, buddy = 0) => change('/api/fighter', 'PATCH', { weekStart, buddy, worn }),
  }
}

/** Looks for new workouts when the page opens, whenever someone comes back to it, and while it stays in view. */
export function useFreshGame() {
  const { game, problem, ask } = useGame()
  let timer: ReturnType<typeof setTimeout> | undefined
  let open = true

  async function look() {
    clearTimeout(timer)
    try {
      // a change made meanwhile was shown instead, so read what this sync found
      if (!await ask('/api/sync', 'POST') && open) await ask('/api/game', 'GET')
    }
    catch { /* the page keeps showing what it has, and says how old it is */ }
    plan()
  }
  async function check() {
    if (document.visibilityState === 'visible') {
      try { await ask('/api/game', 'GET') }
      catch { /* the next one may work */ }
    }
    plan()
  }
  function plan() {
    clearTimeout(timer)
    if (open) timer = game.value?.status === 'loading' ? setTimeout(look, RETRY_MS) : setTimeout(check, CHECK_MS)
  }
  const comeBack = () => { if (document.visibilityState === 'visible') void look() }

  onMounted(() => {
    problem.value = ''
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
