import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from './client'
import { invalidateData } from './invalidate'
import type { Category, CategoryType } from './types'

export interface CategoryInput {
  name: string
  type: CategoryType
  /** empty / null clears the group */
  groupName?: string | null
}

function useRefresh(businessId: string | undefined) {
  const queryClient = useQueryClient()
  return () => {
    void queryClient.invalidateQueries({ queryKey: ['categories', businessId] })
    // entries show their category name and the statement groups by it
    invalidateData(queryClient)
  }
}

export function useCreateCategory(businessId: string | undefined) {
  const refresh = useRefresh(businessId)
  return useMutation({
    mutationFn: (input: CategoryInput) => api.post<Category>(`/businesses/${businessId}/categories`, input),
    onSuccess: refresh,
  })
}

export function useUpdateCategory(businessId: string | undefined) {
  const refresh = useRefresh(businessId)
  return useMutation({
    mutationFn: ({ id, ...input }: Partial<CategoryInput> & { id: string }) => api.patch<Category>(`/businesses/${businessId}/categories/${id}`, input),
    onSuccess: refresh,
  })
}

export function useDeleteCategory(businessId: string | undefined) {
  const refresh = useRefresh(businessId)
  return useMutation({
    mutationFn: (id: string) => api.delete(`/businesses/${businessId}/categories/${id}`),
    onSuccess: refresh,
  })
}
