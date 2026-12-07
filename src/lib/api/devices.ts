import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from './client'

export interface Device {
  id: string
  platform: string | null
  deviceName: string | null
  notifyOverdue: boolean
  notifyShared: boolean
  createdAt: string
  lastSeenAt: string
}

export function registerDevice(input: { token: string; platform?: string; deviceName?: string }) {
  return api.post<Device>('/devices', input)
}

export function removeDevice(token: string) {
  return api.delete<{ removed: number }>('/devices', { token })
}

export function useDevices(enabled = true) {
  return useQuery({ queryKey: ['devices'], queryFn: () => api.get<Device[]>('/devices'), enabled })
}

export function useUpdateDevice() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...input }: { id: string; notifyOverdue?: boolean; notifyShared?: boolean }) => api.patch<Device>(`/devices/${id}`, input),
    onSuccess: (device) => queryClient.setQueryData<Device[]>(['devices'], (list) => (list ?? []).map((d) => (d.id === device.id ? device : d))),
  })
}
