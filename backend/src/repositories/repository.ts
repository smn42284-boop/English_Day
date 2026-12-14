import type { Activity, CommunityComment, EmployeeIdentity, LearningContent, DisplayConfiguration, DisplayResponse } from '../domain/types.js';

export interface ContentFilters {
  status?: string;
  category?: string;
  search?: string;
  favorite?: boolean;
  start?: string;
  end?: string;
  limit: number;
  cursor?: string;
  employeeId?: string;
}

export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

export interface ThriveRepository {
  listContent(filters: ContentFilters): Promise<Page<LearningContent>>;
  getContent(id: string, employeeId?: string): Promise<LearningContent | null>;
  createContent(input: Omit<LearningContent, 'id' | 'likes' | 'liked' | 'favorite' | 'createdAt' | 'updatedAt'> & { scheduledAt?: string; publishedAt?: string }, actor: EmployeeIdentity): Promise<LearningContent>;
  updateContent(id: string, input: Partial<Omit<LearningContent, 'id' | 'likes' | 'liked' | 'favorite' | 'createdAt' | 'updatedAt'>>, actor: EmployeeIdentity): Promise<LearningContent | null>;
  publishContent(id: string, actor: EmployeeIdentity): Promise<LearningContent | null>;
  deleteContent(id: string, actor: EmployeeIdentity): Promise<boolean>;
  listComments(contentId: string, employeeId: string, sort: 'relevant' | 'newest', limit: number, cursor?: string): Promise<Page<CommunityComment>>;
  createComment(contentId: string, text: string, employee: EmployeeIdentity): Promise<CommunityComment | null>;
  moderateComment(id: string, hidden: boolean, reason: string | undefined, actor: EmployeeIdentity): Promise<CommunityComment | null>;
  deleteComment(id: string, actor: EmployeeIdentity): Promise<boolean>;
  setPostLike(contentId: string, employeeId: string, liked: boolean): Promise<{ liked: boolean; likes: number } | null>;
  setCommentLike(commentId: string, employeeId: string, liked: boolean): Promise<{ liked: boolean; likes: number } | null>;
  setFavorite(contentId: string, employeeId: string, favorite: boolean): Promise<{ favorite: boolean } | null>;
  listFavorites(employeeId: string, limit: number, cursor?: string): Promise<Page<LearningContent>>;
  listActivities(employeeId: string, type: string | undefined, limit: number, cursor?: string): Promise<Page<Activity>>;
  getDashboard(from?: string, to?: string): Promise<Record<string, unknown>>;
  getDisplay(): Promise<{ posts: LearningContent[]; comments: CommunityComment[]; stats: { participants: number; expressions: number; reactions: number }; updatedAt: string }>;
  getDisplayPayload(displayDate?: string): Promise<DisplayResponse>;
  getAdminDisplay(displayDate?: string): Promise<{ displayDate:string; configuration:DisplayConfiguration; word:LearningContent|null; phrase:LearningContent|null }>;
  saveDisplayConfiguration(displayDate: string, wordSelection: {mode:'automatic'|'manual'; contentId?:string}, phraseSelection: {mode:'automatic'|'manual'; contentId?:string}, actor: EmployeeIdentity): Promise<DisplayConfiguration>;
  getAvailableDisplayContent(category: 'WOD'|'POD', search?: string): Promise<LearningContent[]>;
}
