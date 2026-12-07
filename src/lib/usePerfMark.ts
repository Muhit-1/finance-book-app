import { useEffect } from 'react'
import { begin, end, type BudgetId } from './perf'

/** Times how long a screen takes from opening to having its data on screen (the first time it opens only). */
export function usePerfMark(id: BudgetId, ready: boolean) {
  useEffect(() => {
    begin(id)
  }, [id])
  useEffect(() => {
    if (ready) end(id)
  }, [id, ready])
}
