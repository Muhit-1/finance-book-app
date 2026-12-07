import type { QueryClient } from '@tanstack/react-query'

/** Everything a saved entry, row or invoice can change on screen. */
export function invalidateData(queryClient: QueryClient) {
  for (const key of ['home', 'cashbook', 'offline-entries', 'combined', 'accounts', 'entry', 'table-rows', 'table-summary', 'tables', 'statement', 'monthly', 'reports', 'invoices', 'posting-config']) {
    void queryClient.invalidateQueries({ queryKey: [key] })
  }
}
