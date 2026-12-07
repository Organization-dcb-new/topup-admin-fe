import { useEffect, useState } from 'react'

export function useDebounce<T>(value: T, delay = 200): T {
  const [debouncedValue, setDebouncedValue] = useState(value)

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedValue(value)
    }, delay)

    return () => clearTimeout(timer)
  }, [value, delay])

  return debouncedValue
}

/** `useDebounce` plus `flush`, which settles on the current value at once (e.g. when Enter is pressed). */
export function useFlushableDebounce<T>(value: T, delay = 200): [T, () => void] {
  const [debouncedValue, setDebouncedValue] = useState(value)

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedValue(value)
    }, delay)

    return () => clearTimeout(timer)
  }, [value, delay])

  return [debouncedValue, () => setDebouncedValue(value)]
}
