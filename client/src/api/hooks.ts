import { useEffect, useRef } from 'react';
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';
import { api, PROFILE_STORAGE_KEY } from './client';
import type {
  AddDriveFolderPayload,
  AddFolderPayload,
  AnalyticsResponse,
  BookmarkNoteDto,
  BrowseResponse,
  CourseDetail,
  CourseFilters,
  CourseSummary,
  CreateNotePayload,
  CreateProfilePayload,
  CustomPlaylistDto,
  DriveDisconnectResponse,
  DriveFolderBrowseResponse,
  DriveSyncTriggerResponse,
  DurationBackfillResponse,
  GoogleDriveAccountDto,
  GoogleDriveConfigDto,
  HealthResponse,
  HistoryResponse,
  HomeResponse,
  NoteWithContext,
  NotesFilters,
  OptimizeVideoResponse,
  PlaylistDetail,
  PlaylistFilters,
  PlaylistSummary,
  ProfileDto,
  ProfileImportResponse,
  RescanResponse,
  RootFolder,
  SearchResponse,
  SyncStatus,
  ToggleCompleteResponse,
  UpdateCoursePayload,
  UpdateFolderPayload,
  UpdateNotePayload,
  UpdatePlaylistPayload,
  UpdateProfilePayload,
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
    refetchInterval: (query) =>
      query.state.data?.isScanning || query.state.data?.isDriveSyncing ? 1_000 : 3_000,
    staleTime: 0,
  });
}

/** Invalidates library queries once a background scan finishes. */
export function useSyncCompletionInvalidation() {
  const queryClient = useQueryClient();
  const syncQuery = useSyncStatus();
  const wasScanning = useRef(false);
  const isScanning = Boolean(syncQuery.data?.isScanning || syncQuery.data?.isDriveSyncing);

  useEffect(() => {
    if (wasScanning.current && !isScanning) {
      void queryClient.invalidateQueries({ queryKey: ['folders'] });
      void queryClient.invalidateQueries({ queryKey: ['playlists'] });
      void queryClient.invalidateQueries({ queryKey: ['playlist'] });
      void queryClient.invalidateQueries({ queryKey: ['courses'] });
      void queryClient.invalidateQueries({ queryKey: ['video'] });
      void queryClient.invalidateQueries({ queryKey: ['home'] });
      void queryClient.invalidateQueries({ queryKey: ['health'] });
      void queryClient.invalidateQueries({ queryKey: ['gdrive-accounts'] });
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
      void queryClient.invalidateQueries({ queryKey: ['courses'] });
      void queryClient.invalidateQueries({ queryKey: ['health'] });
      void queryClient.invalidateQueries({ queryKey: ['sync-status'] });
    },
  });
}

export function useUpdateFolder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { id: string; payload: UpdateFolderPayload }) =>
      api.patch<RootFolder>(`/api/folders/${encodeURIComponent(input.id)}`, input.payload),
    onSuccess: (data) => {
      queryClient.setQueryData<RootFolder[]>(['folders'], (previous) => {
        if (!previous) return previous;
        return previous.map((folder) => (folder.id === data.id ? data : folder));
      });
      void queryClient.invalidateQueries({ queryKey: ['folders'] });
      void queryClient.invalidateQueries({ queryKey: ['playlists'] });
      void queryClient.invalidateQueries({ queryKey: ['playlist'] });
      void queryClient.invalidateQueries({ queryKey: ['courses'] });
      void queryClient.invalidateQueries({ queryKey: ['video'] });
      void queryClient.invalidateQueries({ queryKey: ['home'] });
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
      void queryClient.invalidateQueries({ queryKey: ['playlist'] });
      void queryClient.invalidateQueries({ queryKey: ['courses'] });
      void queryClient.invalidateQueries({ queryKey: ['video'] });
      void queryClient.invalidateQueries({ queryKey: ['home'] });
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
      void queryClient.invalidateQueries({ queryKey: ['courses'] });
    },
  });
}

export function buildPlaylistQueryString(filters: PlaylistFilters): string {
  const params = new URLSearchParams();
  if (filters.examTag) params.set('examTag', filters.examTag);
  if (filters.subject) params.set('subject', filters.subject);
  if (filters.teacher) params.set('teacher', filters.teacher);
  if (filters.sourceType) params.set('sourceType', filters.sourceType);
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

export function buildCourseQueryString(filters: CourseFilters): string {
  const params = new URLSearchParams();
  if (filters.examTag) params.set('examTag', filters.examTag);
  if (filters.subject) params.set('subject', filters.subject);
  if (filters.teacher) params.set('teacher', filters.teacher);
  if (filters.sourceType) params.set('sourceType', filters.sourceType);
  if (filters.search) params.set('search', filters.search);
  if (filters.sort) params.set('sort', filters.sort);
  const query = params.toString();
  return query ? `?${query}` : '';
}

export function useCourses(filters: CourseFilters = {}) {
  const query = buildCourseQueryString(filters);
  return useQuery({
    queryKey: ['courses', query],
    queryFn: () => api.get<CourseSummary[]>(`/api/courses${query}`),
    refetchInterval: 15_000,
  });
}

export function useCourse(courseKey: string | undefined) {
  return useQuery({
    queryKey: ['courses', 'detail', courseKey],
    queryFn: () => api.get<CourseDetail>(`/api/courses/${encodeURIComponent(courseKey ?? '')}`),
    enabled: Boolean(courseKey),
  });
}

export function useUpdateCourse() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { courseKey: string; payload: UpdateCoursePayload }) =>
      api.patch<CourseSummary>(
        `/api/courses/${encodeURIComponent(input.courseKey)}`,
        input.payload,
      ),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: ['courses'] });
      void queryClient.invalidateQueries({ queryKey: ['playlists'] });
      void queryClient.invalidateQueries({ queryKey: ['home'] });
      void queryClient.invalidateQueries({ queryKey: ['video'] });
    },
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
      void queryClient.invalidateQueries({ queryKey: ['courses'] });
      void queryClient.invalidateQueries({ queryKey: ['home'] });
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
      void queryClient.invalidateQueries({ queryKey: ['notes'] });
      void queryClient.invalidateQueries({ queryKey: ['home'] });
    },
  });
}

function buildNotesQuery(filters: NotesFilters): string {
  const params = new URLSearchParams();
  if (filters.videoId) params.set('videoId', filters.videoId);
  if (filters.playlistId) params.set('playlistId', filters.playlistId);
  if (filters.subject) params.set('subject', filters.subject);
  if (filters.examTag) params.set('examTag', filters.examTag);
  if (filters.tag) params.set('tag', filters.tag);
  if (filters.search) params.set('search', filters.search);
  if (filters.limit !== undefined) params.set('limit', String(filters.limit));
  if (filters.offset !== undefined) params.set('offset', String(filters.offset));
  const query = params.toString();
  return query ? `?${query}` : '';
}

export function useNotes(filters: NotesFilters = {}) {
  const query = buildNotesQuery(filters);
  return useQuery({
    queryKey: ['notes', query],
    queryFn: () => api.get<NoteWithContext[]>(`/api/notes${query}`),
  });
}

export function useInfiniteNotes(filters: NotesFilters = {}) {
  const { offset: _ignoredOffset, ...baseFilters } = filters;
  const pageSize = baseFilters.limit ?? 50;
  return useInfiniteQuery({
    queryKey: ['notes', 'infinite', buildNotesQuery(baseFilters)],
    queryFn: ({ pageParam }) =>
      api.get<NoteWithContext[]>(
        `/api/notes${buildNotesQuery({ ...baseFilters, limit: pageSize, offset: pageParam })}`,
      ),
    initialPageParam: 0,
    getNextPageParam: (lastPage, _allPages, lastPageParam) =>
      lastPage.length >= pageSize ? lastPageParam + lastPage.length : undefined,
  });
}

export function useUpdateNote() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { id: string; payload: UpdateNotePayload }) =>
      api.patch<NoteWithContext>(`/api/notes/${encodeURIComponent(input.id)}`, input.payload),
    onSuccess: (data) => {
      void queryClient.invalidateQueries({ queryKey: ['notes'] });
      void queryClient.invalidateQueries({ queryKey: ['video', data.videoId] });
      void queryClient.invalidateQueries({ queryKey: ['search'] });
    },
  });
}

export function useDeleteNote() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (noteId: string) =>
      api.delete<{ success: boolean; id: string; videoId: string }>(
        `/api/notes/${encodeURIComponent(noteId)}`,
      ),
    onSuccess: (data) => {
      void queryClient.invalidateQueries({ queryKey: ['notes'] });
      void queryClient.invalidateQueries({ queryKey: ['video', data.videoId] });
      void queryClient.invalidateQueries({ queryKey: ['playlist'] });
      void queryClient.invalidateQueries({ queryKey: ['playlists'] });
      void queryClient.invalidateQueries({ queryKey: ['search'] });
    },
  });
}

export function useToggleComplete() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { videoId: string; isCompleted?: boolean }) =>
      api.patch<ToggleCompleteResponse>(
        `/api/progress/${encodeURIComponent(input.videoId)}/complete`,
        input.isCompleted === undefined ? {} : { isCompleted: input.isCompleted },
      ),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: ['video', variables.videoId] });
      void queryClient.invalidateQueries({ queryKey: ['playlist'] });
      void queryClient.invalidateQueries({ queryKey: ['playlists'] });
      void queryClient.invalidateQueries({ queryKey: ['courses'] });
      void queryClient.invalidateQueries({ queryKey: ['home'] });
      void queryClient.invalidateQueries({ queryKey: ['history'] });
      void queryClient.invalidateQueries({ queryKey: ['analytics'] });
      void queryClient.invalidateQueries({ queryKey: ['custom-playlists'] });
    },
  });
}

export function useHome() {
  return useQuery({
    queryKey: ['home'],
    queryFn: () => api.get<HomeResponse>('/api/home'),
    refetchInterval: 30_000,
  });
}

export function useHistory(search: string, subject: string) {
  return useInfiniteQuery({
    queryKey: ['history', search, subject],
    queryFn: ({ pageParam }) => {
      const params = new URLSearchParams();
      params.set('limit', '20');
      if (pageParam) params.set('cursor', pageParam);
      if (search.trim()) params.set('search', search.trim());
      if (subject) params.set('subject', subject);
      return api.get<HistoryResponse>(`/api/history?${params.toString()}`);
    },
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) =>
      lastPage.hasMore && lastPage.nextCursor ? lastPage.nextCursor : undefined,
  });
}

export function useDeleteHistoryItem() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (historyId: string) =>
      api.delete<{ success: boolean; id: string }>(
        `/api/history/${encodeURIComponent(historyId)}`,
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['history'] });
      void queryClient.invalidateQueries({ queryKey: ['home'] });
    },
  });
}

export function useClearHistory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      api.delete<{ success: boolean; deleted: number }>('/api/history'),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['history'] });
      void queryClient.invalidateQueries({ queryKey: ['home'] });
    },
  });
}

export function useCustomPlaylists() {
  return useQuery({
    queryKey: ['custom-playlists'],
    queryFn: () => api.get<CustomPlaylistDto[]>('/api/custom-playlists'),
  });
}

export function useCreateCustomPlaylist() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: { title: string; description?: string }) =>
      api.post<CustomPlaylistDto>('/api/custom-playlists', payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['custom-playlists'] });
    },
  });
}

export function useUpdateCustomPlaylist() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      id: string;
      payload: { title?: string; description?: string };
    }) =>
      api.patch<CustomPlaylistDto>(
        `/api/custom-playlists/${encodeURIComponent(input.id)}`,
        input.payload,
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['custom-playlists'] });
    },
  });
}

export function useDeleteCustomPlaylist() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (playlistId: string) =>
      api.delete<{ success: boolean; id: string }>(
        `/api/custom-playlists/${encodeURIComponent(playlistId)}`,
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['custom-playlists'] });
    },
  });
}

export function useAddToCustomPlaylist() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { playlistId: string; videoId: string }) =>
      api.post<{ added: boolean; itemId: string; playlistId: string }>(
        `/api/custom-playlists/${encodeURIComponent(input.playlistId)}/items`,
        { videoId: input.videoId },
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['custom-playlists'] });
    },
  });
}

export function useRemoveFromCustomPlaylist() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { playlistId: string; videoId: string }) =>
      api.delete<{ success: boolean }>(
        `/api/custom-playlists/${encodeURIComponent(input.playlistId)}/items/${encodeURIComponent(input.videoId)}`,
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['custom-playlists'] });
    },
  });
}

export function useReorderCustomPlaylist() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { playlistId: string; videoIds: string[] }) =>
      api.patch<CustomPlaylistDto>(
        `/api/custom-playlists/${encodeURIComponent(input.playlistId)}/reorder`,
        { videoIds: input.videoIds },
      ),
    onSuccess: (data) => {
      queryClient.setQueryData<CustomPlaylistDto[]>(['custom-playlists'], (previous) => {
        if (!previous) return previous;
        return previous.map((playlist) => (playlist.id === data.id ? data : playlist));
      });
      void queryClient.invalidateQueries({ queryKey: ['custom-playlists'] });
    },
  });
}

export function useAnalytics() {
  return useQuery({
    queryKey: ['analytics'],
    queryFn: () => api.get<AnalyticsResponse>('/api/analytics'),
    refetchInterval: 60_000,
  });
}

export function useSearch(query: string) {
  const trimmed = query.trim();
  return useQuery({
    queryKey: ['search', trimmed],
    queryFn: () =>
      api.get<SearchResponse>(`/api/search?q=${encodeURIComponent(trimmed)}`),
    enabled: trimmed.length > 0,
    staleTime: 5_000,
  });
}

export function invalidateMediaProgressQueries(queryClient: QueryClient) {
  void queryClient.invalidateQueries({ queryKey: ['video'] });
  void queryClient.invalidateQueries({ queryKey: ['playlist'] });
  void queryClient.invalidateQueries({ queryKey: ['playlists'] });
  void queryClient.invalidateQueries({ queryKey: ['courses'] });
  void queryClient.invalidateQueries({ queryKey: ['home'] });
  void queryClient.invalidateQueries({ queryKey: ['history'] });
  void queryClient.invalidateQueries({ queryKey: ['analytics'] });
  void queryClient.invalidateQueries({ queryKey: ['custom-playlists'] });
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

export function useProfiles() {
  return useQuery({
    queryKey: ['profiles'],
    queryFn: () => api.get<ProfileDto[]>('/api/profiles'),
  });
}

export function useCreateProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateProfilePayload) =>
      api.post<ProfileDto>('/api/profiles', payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['profiles'] });
    },
  });
}

export function useUpdateProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { id: string; payload: UpdateProfilePayload }) =>
      api.patch<ProfileDto>(`/api/profiles/${encodeURIComponent(input.id)}`, input.payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['profiles'] });
      void queryClient.invalidateQueries({ queryKey: ['health'] });
      void queryClient.invalidateQueries({ queryKey: ['home'] });
      void queryClient.invalidateQueries({ queryKey: ['analytics'] });
    },
  });
}

export function useImportProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (backup: unknown) =>
      api.post<ProfileImportResponse>('/api/profiles/import', backup),
    onSuccess: () => {
      void queryClient.invalidateQueries();
    },
  });
}

/** Stores the active profile id and resets cached queries so profile data stays isolated. */
export function useActivateProfile() {
  const queryClient = useQueryClient();
  return (profileId: string) => {
    window.localStorage.setItem(PROFILE_STORAGE_KEY, profileId);
    void queryClient.resetQueries();
  };
}

function invalidateDriveLibrary(queryClient: QueryClient) {
  void queryClient.invalidateQueries({ queryKey: ['folders'] });
  void queryClient.invalidateQueries({ queryKey: ['playlists'] });
  void queryClient.invalidateQueries({ queryKey: ['playlist'] });
  void queryClient.invalidateQueries({ queryKey: ['courses'] });
  void queryClient.invalidateQueries({ queryKey: ['video'] });
  void queryClient.invalidateQueries({ queryKey: ['home'] });
  void queryClient.invalidateQueries({ queryKey: ['health'] });
  void queryClient.invalidateQueries({ queryKey: ['gdrive-accounts'] });
  void queryClient.invalidateQueries({ queryKey: ['sync-status'] });
}

export function useGdriveConfig() {
  return useQuery({
    queryKey: ['gdrive-config'],
    queryFn: () => api.get<GoogleDriveConfigDto>('/api/gdrive/config'),
    retry: false,
  });
}

export function useSaveGdriveConfig() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: { clientId: string; clientSecret: string }) =>
      api.put<GoogleDriveConfigDto>('/api/gdrive/config', payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['gdrive-config'] });
    },
  });
}

export function useGdriveAuthUrl() {
  return useMutation({
    mutationFn: () => api.get<{ url: string }>('/api/gdrive/auth-url'),
  });
}

export function useGdriveAccounts() {
  return useQuery({
    queryKey: ['gdrive-accounts'],
    queryFn: () => api.get<GoogleDriveAccountDto[]>('/api/gdrive/accounts'),
    refetchInterval: 60_000,
  });
}

export function useDisconnectGdriveAccount() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { accountId: string; removeRoots?: boolean }) =>
      api.delete<DriveDisconnectResponse>(
        `/api/gdrive/accounts/${encodeURIComponent(input.accountId)}${
          input.removeRoots ? '?removeRoots=true' : ''
        }`,
      ),
    onSuccess: () => {
      invalidateDriveLibrary(queryClient);
    },
  });
}

export function useDriveFolderBrowse(
  accountId: string | null,
  params: { mode: 'mydrive' | 'shared'; parentId?: string; search?: string },
  enabled = true,
) {
  const search = params.search?.trim() ?? '';
  return useInfiniteQuery({
    queryKey: [
      'gdrive-browse',
      accountId,
      params.mode,
      params.parentId ?? 'root',
      search,
    ],
    queryFn: ({ pageParam }) => {
      const query = new URLSearchParams();
      query.set('mode', params.mode);
      if (params.parentId) query.set('parentId', params.parentId);
      if (search) query.set('search', search);
      if (pageParam) query.set('pageToken', pageParam);
      return api.get<DriveFolderBrowseResponse>(
        `/api/gdrive/accounts/${encodeURIComponent(accountId ?? '')}/browse?${query.toString()}`,
      );
    },
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextPageToken ?? undefined,
    enabled: Boolean(accountId) && enabled,
    retry: false,
    staleTime: 5_000,
  });
}

export function useAddDriveFolder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: AddDriveFolderPayload) =>
      api.post<RootFolder>('/api/gdrive/folders', payload),
    onSuccess: () => {
      invalidateDriveLibrary(queryClient);
      void queryClient.invalidateQueries({ queryKey: ['gdrive-browse'] });
    },
  });
}

export function useUpdateDriveFolder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { rootId: string; autoSyncIntervalMins: number }) =>
      api.patch<RootFolder>(
        `/api/gdrive/folders/${encodeURIComponent(input.rootId)}`,
        { autoSyncIntervalMins: input.autoSyncIntervalMins },
      ),
    onSuccess: (data) => {
      queryClient.setQueryData<RootFolder[]>(['folders'], (previous) => {
        if (!previous) return previous;
        return previous.map((folder) => (folder.id === data.id ? data : folder));
      });
      void queryClient.invalidateQueries({ queryKey: ['folders'] });
      void queryClient.invalidateQueries({ queryKey: ['gdrive-accounts'] });
    },
  });
}

export function useSyncDriveRoot() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (rootId: string) =>
      api.post<DriveSyncTriggerResponse>(
        `/api/gdrive/folders/${encodeURIComponent(rootId)}/sync`,
        {},
      ),
    onSuccess: () => {
      invalidateDriveLibrary(queryClient);
    },
  });
}

export function useSyncDrivePlaylist() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (playlistId: string) =>
      api.post<DriveSyncTriggerResponse>(
        `/api/playlists/${encodeURIComponent(playlistId)}/sync`,
        {},
      ),
    onSuccess: () => {
      invalidateDriveLibrary(queryClient);
    },
  });
}

export function useBackfillVideoDuration() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { videoId: string; durationSec: number }) =>
      api.patch<DurationBackfillResponse>(
        `/api/videos/${encodeURIComponent(input.videoId)}/duration`,
        { durationSec: input.durationSec },
      ),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: ['video', variables.videoId] });
      void queryClient.invalidateQueries({ queryKey: ['playlist'] });
      void queryClient.invalidateQueries({ queryKey: ['playlists'] });
      void queryClient.invalidateQueries({ queryKey: ['home'] });
    },
  });
}
