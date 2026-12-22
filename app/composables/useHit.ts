const HIT_MS = 450

/** True for a moment whenever the damage grows. */
export function useHit(damage: () => number) {
  const struck = ref(false)
  let recover: ReturnType<typeof setTimeout> | undefined
  watch(damage, (now, before) => {
    if (now <= before) return
    struck.value = true
    clearTimeout(recover)
    recover = setTimeout(() => (struck.value = false), HIT_MS)
  })
  onBeforeUnmount(() => clearTimeout(recover))
  return struck
}
