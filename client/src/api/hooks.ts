import { useEffect, useRef } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './client';
import type {
  AddFolderPayload,
  BookmarkNoteDto,
  BrowseResponse,
  CreateNotePayload,
  HealthResponse,
  OptimizeVideoResponse,
  PlaylistDetail,
  PlaylistFilters,
  PlaylistSummary,
  RescanResponse,
  RootFolder,
  SyncStatus,
  UpdatePlaylistPayload,
  VideoDetail,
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

export function useSyncStatus() {
  return useQuery({
    queryKey: ['sync-status'],
    queryFn: () => api.get<SyncStatus>('/api/folders/sync-status'),
    refetchInterval: (query) => (query.state.data?.isScanning ? 1_000 : 3_000),
    staleTime: 0,
  });
}

/** Invalidates library queries once a background scan finishes. */
export function useSyncCompletionInvalidation() {
  const queryClient = useQueryClient();
  const syncQuery = useSyncStatus();
  const wasScanning = useRef(false);
  const isScanning = syncQuery.data?.isScanning ?? false;

  useEffect(() => {
    if (wasScanning.current && !isScanning) {
      void queryClient.invalidateQueries({ queryKey: ['folders'] });
      void queryClient.invalidateQueries({ queryKey: ['playlists'] });
      void queryClient.invalidateQueries({ queryKey: ['health'] });
    }
    wasScanning.current = isScanning;
  }, [isScanning, queryClient]);

  return syncQuery;
}

export function useAddFolder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: AddFolderPayload) => api.post<RootFolder>('/api/folders', payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['folders'] });
      void queryClient.invalidateQueries({ queryKey: ['playlists'] });
      void queryClient.invalidateQueries({ queryKey: ['health'] });
      void queryClient.invalidateQueries({ queryKey: ['sync-status'] });
    },
  });
}

export function useDeleteFolder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (folderId: string) =>
      api.delete<{ success: boolean; id: string }>(
        `/api/folders/${encodeURIComponent(folderId)}`,
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['folders'] });
      void queryClient.invalidateQueries({ queryKey: ['playlists'] });
    },
  });
}

export function useRescanFolders() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (folderId?: string) =>
      api.post<RescanResponse>('/api/folders/rescan', folderId ? { folderId } : {}),
    onSuccess: (data) => {
      queryClient.setQueryData<SyncStatus>(['sync-status'], data.status);
      void queryClient.invalidateQueries({ queryKey: ['folders'] });
      void queryClient.invalidateQueries({ queryKey: ['playlists'] });
    },
  });
}

export function buildPlaylistQueryString(filters: PlaylistFilters): string {
  const params = new URLSearchParams();
  if (filters.examTag) params.set('examTag', filters.examTag);
  if (filters.subject) params.set('subject', filters.subject);
  if (filters.teacher) params.set('teacher', filters.teacher);
  if (filters.search) params.set('search', filters.search);
  if (filters.sort) params.set('sort', filters.sort);
  const query = params.toString();
  return query ? `?${query}` : '';
}

export function usePlaylists(filters: PlaylistFilters = {}) {
  const query = buildPlaylistQueryString(filters);
  return useQuery({
    queryKey: ['playlists', query],
    queryFn: () => api.get<PlaylistSummary[]>(`/api/playlists${query}`),
    refetchInterval: 15_000,
  });
}

export function usePlaylist(playlistId: string | undefined) {
  return useQuery({
    queryKey: ['playlist', playlistId],
    queryFn: () => api.get<PlaylistDetail>(`/api/playlists/${encodeURIComponent(playlistId ?? '')}`),
    enabled: Boolean(playlistId),
  });
}

export function useUpdatePlaylist() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { id: string; payload: UpdatePlaylistPayload }) =>
      api.patch<PlaylistSummary>(
        `/api/playlists/${encodeURIComponent(input.id)}`,
        input.payload,
      ),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: ['playlists'] });
      void queryClient.invalidateQueries({ queryKey: ['playlist', variables.id] });
    },
  });
}

export function useVideo(videoId: string | undefined) {
  return useQuery({
    queryKey: ['video', videoId],
    queryFn: () => api.get<VideoDetail>(`/api/videos/${encodeURIComponent(videoId ?? '')}`),
    enabled: Boolean(videoId),
    refetchInterval: (query) =>
      query.state.data?.optimizationStatus === 'running' ? 2_000 : false,
  });
}

export function useOptimizeVideo() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (videoId: string) =>
      api.post<OptimizeVideoResponse>(
        `/api/videos/${encodeURIComponent(videoId)}/optimize`,
        {},
      ),
    onSuccess: (_data, videoId) => {
      void queryClient.invalidateQueries({ queryKey: ['video', videoId] });
    },
  });
}

export function useCreateNote() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateNotePayload) =>
      api.post<BookmarkNoteDto>('/api/notes', payload),
    onSuccess: (_data, payload) => {
      void queryClient.invalidateQueries({ queryKey: ['video', payload.videoId] });
      void queryClient.invalidateQueries({ queryKey: ['playlist'] });
      void queryClient.invalidateQueries({ queryKey: ['playlists'] });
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
