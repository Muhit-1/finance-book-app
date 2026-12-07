import { useQuery } from '@tanstack/react-query'
import { api } from './client'
import type { CategoryType, FundStatement, MonthlyView } from './types'

export interface ReportTotals {
  totalIncome: number
  totalExpense: number
  balance: number
}
export interface ReportCategoryRow {
  categoryId: string | null
  categoryName: string
  type: CategoryType
  total: number
}
export interface ReportTransaction {
  id: string
  date: string
  memo: string | null
  counterparty: string | null
  amount: number
  type: CategoryType
  categoryName: string | null
}
export interface BusinessReport {
  business: { id: string; name: string; currency: string }
  account: { id: string; name: string } | null
  period: { from: string; to: string }
  totals: ReportTotals
  byCategory: ReportCategoryRow[]
  transactions: ReportTransaction[]
}
export interface CombinedReport {
  period: { from: string; to: string }
  businesses: { business: { id: string; name: string; currency: string }; totals: ReportTotals; byCategory: ReportCategoryRow[] }[]
  combinedTotals: ReportTotals
  byCurrency: { currency: string; totalIncome: number; totalExpense: number; balance: number }[]
  mixedCurrencies: boolean
}

export interface ReportRange {
  from: string
  to: string
  accountId?: string
}

export function reportQuery({ from, to, accountId }: ReportRange): string {
  const params = new URLSearchParams({ from, to })
  if (accountId) params.set('accountId', accountId)
  return params.toString()
}

export function useReport(businessId: string | undefined, range: ReportRange) {
  return useQuery({
    queryKey: ['reports', businessId, range],
    queryFn: () => api.get<BusinessReport>(`/businesses/${businessId}/reports?${reportQuery(range)}`),
    enabled: Boolean(businessId),
  })
}

export function useCombinedReport(range: ReportRange, enabled = true) {
  return useQuery({
    queryKey: ['reports', 'combined', range],
    queryFn: () => api.get<CombinedReport>(`/reports?${reportQuery({ from: range.from, to: range.to })}`),
    enabled,
  })
}

export interface StatementRange {
  accountId?: string
  from?: string
  to?: string
}

function query(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') search.set(key, String(value))
  }
  const text = search.toString()
  return text ? `?${text}` : ''
}

export function useFundStatement(businessId: string | undefined, range: StatementRange) {
  return useQuery({
    queryKey: ['statement', businessId, range],
    queryFn: () => api.get<FundStatement>(`/businesses/${businessId}/fund-statement${query({ ...range })}`),
    enabled: Boolean(businessId),
  })
}

export interface MonthlyRange {
  accountId?: string
  start: string // 'YYYY-MM'
  months: number
}

export function useMonthly(businessId: string | undefined, range: MonthlyRange) {
  return useQuery({
    queryKey: ['monthly', businessId, range],
    queryFn: () => api.get<MonthlyView>(`/businesses/${businessId}/monthly${query({ ...range })}`),
    enabled: Boolean(businessId),
  })
}
