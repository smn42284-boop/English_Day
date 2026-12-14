import type { Activity, CommunityComment, LearningContent } from '@/types/thrive';

export const API_BASE_URL = (import.meta.env['VITE_THRIVE_API_URL'] as string | undefined)?.replace(/\/$/, '') ?? 'http://localhost:4000/api/v1';

interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

export class ApiError extends Error {
  constructor(public readonly status: number, message: string, public readonly code?: string) {
    super(message);
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      'content-type': 'application/json',
      ...(init.headers ?? {}),
    },
  });
  if (response.status === 204) return undefined as T;
  const body = await response.json().catch(() => null) as { error?: { code?: string; message?: string }; data?: T } | T | null;
  if (!response.ok) {
    const apiBody = body as { error?: { code?: string; message?: string } } | null;
    throw new ApiError(response.status, apiBody?.error?.message ?? 'Request failed.', apiBody?.error?.code);
  }
  return body as T;
}

export const thriveApiClient = {
  health: () => request<{ status:string; service:string; repository:string }>('/health'),
  getContent: (params: URLSearchParams = new URLSearchParams()) => request<Page<LearningContent>>(`/content${params.toString() ? `?${params}` : ''}`),
  getAdminContent: (params: URLSearchParams = new URLSearchParams()) => request<Page<LearningContent>>(`/admin/content${params.toString() ? `?${params}` : ''}`),
  getContentById: (id: string) => request<LearningContent>(`/content/${encodeURIComponent(id)}`),
  createContent: (body: Record<string, unknown>) => request<{ content: LearningContent }>('/admin/content', { method:'POST', body:JSON.stringify(body) }),
  updateContent: (id: string, body: Record<string, unknown>) => request<{ content: LearningContent }>(`/admin/content/${encodeURIComponent(id)}`, { method:'PATCH', body:JSON.stringify(body) }),
  publishContent: (id: string) => request<{ content: LearningContent }>(`/admin/content/${encodeURIComponent(id)}/publish`, { method:'POST' }),
  deleteContent: (id: string) => request<void>(`/admin/content/${encodeURIComponent(id)}`, { method:'DELETE' }),
  getComments: (id: string, sort: 'relevant' | 'newest' = 'relevant') => request<Page<CommunityComment>>(`/content/${encodeURIComponent(id)}/comments?sort=${sort}&limit=100`),
  addComment: (id: string, text: string) => request<{ comment: CommunityComment }>(`/content/${encodeURIComponent(id)}/comments`, { method:'POST', body:JSON.stringify({ text }) }),
  likePost: (id: string) => request<{ liked:boolean; likes:number }>(`/content/${encodeURIComponent(id)}/like`, { method:'PUT' }),
  unlikePost: (id: string) => request<{ liked:boolean; likes:number }>(`/content/${encodeURIComponent(id)}/like`, { method:'DELETE' }),
  likeComment: (id: string) => request<{ liked:boolean; likes:number }>(`/comments/${encodeURIComponent(id)}/like`, { method:'PUT' }),
  unlikeComment: (id: string) => request<{ liked:boolean; likes:number }>(`/comments/${encodeURIComponent(id)}/like`, { method:'DELETE' }),
  favorite: (id: string) => request<{ favorite:boolean }>(`/favorites/${encodeURIComponent(id)}`, { method:'PUT' }),
  unfavorite: (id: string) => request<{ favorite:boolean }>(`/favorites/${encodeURIComponent(id)}`, { method:'DELETE' }),
  getActivities: () => request<Page<Activity>>('/me/activities?limit=100'),
  moderateComment: (id: string, hidden: boolean, reason?: string) => request<{ comment: CommunityComment }>(`/admin/comments/${encodeURIComponent(id)}/moderation`, { method:'PATCH', body:JSON.stringify({ hidden, ...(reason ? { reason } : {}) }) }),
  deleteComment: (id: string) => request<void>(`/admin/comments/${encodeURIComponent(id)}/moderation`, { method:'DELETE' }),
  getDashboard: (from?: string, to?: string) => request<Record<string, unknown>>(`/admin/dashboard${from || to ? `?${new URLSearchParams({ ...(from ? {from}:{}), ...(to ? {to}:{}) })}` : ''}`),
  getDisplay: () => request<{ posts:LearningContent[]; comments:CommunityComment[]; stats:{ participants:number; expressions:number; reactions:number }; updatedAt:string }>('/display'),
  getAdminDisplay: (displayDate?: string) => request<{displayDate:string;configuration:{id:string;displayDate:string;wordSelection:{mode:'automatic'|'manual';contentId?:string;fallback?:boolean};phraseSelection:{mode:'automatic'|'manual';contentId?:string;fallback?:boolean};updatedAt:string};word:LearningContent|null;phrase:LearningContent|null}>(`/admin/display${displayDate ? `?displayDate=${encodeURIComponent(displayDate)}` : ''}`),
  getAvailableDisplayContent: (category:'WOD'|'POD', search='') => request<{items:LearningContent[]}>(`/admin/display/available-content?category=${category}${search ? `&search=${encodeURIComponent(search)}` : ''}`),
  saveDisplayConfiguration: (displayDate:string, wordSelection:{mode:'automatic'|'manual';contentId?:string}, phraseSelection:{mode:'automatic'|'manual';contentId?:string}) => request<{configuration:unknown}>('/admin/display',{method:'PUT',body:JSON.stringify({displayDate,wordSelection,phraseSelection})}),
};
