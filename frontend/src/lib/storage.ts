const memoryFallback = new Map<string, string>()

export const safeStorage = {
  get(key: string): string | null {
    try {
      if (typeof window !== 'undefined' && typeof window.localStorage?.getItem === 'function') {
        return window.localStorage.getItem(key)
      }
    } catch {
      // fall back to in-memory
    }
    return memoryFallback.get(key) ?? null
  },
  set(key: string, value: string): void {
    try {
      if (typeof window !== 'undefined' && typeof window.localStorage?.setItem === 'function') {
        window.localStorage.setItem(key, value)
        return
      }
    } catch {
      // fall back to in-memory
    }
    memoryFallback.set(key, value)
  },
  remove(key: string): void {
    try {
      if (typeof window !== 'undefined' && typeof window.localStorage?.removeItem === 'function') {
        window.localStorage.removeItem(key)
        return
      }
    } catch {
      // fall back to in-memory
    }
    memoryFallback.delete(key)
  },
}
