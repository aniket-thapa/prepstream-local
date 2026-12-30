import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './client';
import type {
  AddFolderPayload,
  BrowseResponse,
  HealthResponse,
  RootFolder,
} from './types';

export function useHealth() {
  return useQuery({
    queryKey: ['health'],
    queryFn: () => api.get<HealthResponse>('/api/health'),
    refetchInterval: 30_000,
    staleTime: 15_000,
  });
}

export function useFolders() {
  return useQuery({
    queryKey: ['folders'],
    queryFn: () => api.get<RootFolder[]>('/api/folders'),
  });
}

export function useAddFolder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: AddFolderPayload) => api.post<RootFolder>('/api/folders', payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['folders'] });
      void queryClient.invalidateQueries({ queryKey: ['health'] });
    },
  });
}

export function useDeleteFolder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (folderId: string) => api.delete<{ success: boolean; id: string }>(`/api/folders/${encodeURIComponent(folderId)}`),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['folders'] });
    },
  });
}

export function useBrowse(path: string | null, enabled: boolean) {
  return useQuery({
    queryKey: ['fs-browse', path],
    queryFn: () => {
      const query = path ? `?path=${encodeURIComponent(path)}` : '';
      return api.get<BrowseResponse>(`/api/fs/browse${query}`);
    },
    enabled,
    retry: false,
    staleTime: 5_000,
  });
}
