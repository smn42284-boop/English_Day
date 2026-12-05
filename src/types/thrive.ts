export type Category = 'WOD' | 'POD';
export type ContentStatus = 'Draft' | 'Scheduled' | 'Published' | 'Archived';
export interface LearningContent { id: string; content: string; category: Category; pronunciation: string; partOfSpeech: string; definition: string; example: string; date: string; status: ContentStatus; scheduledAt?: string; publishedAt?: string; likes: number; liked: boolean; favorite: boolean; }
export interface CommunityComment { id: string; postId: string; name: string; department: string; initials: string; text: string; date: string; likes: number; liked: boolean; hidden: boolean; }
export type ActivityType = 'Comments' | 'Likes Given' | 'Favorites Added';
export interface Activity { id: string; postId: string; type: ActivityType; date: string; text: string; }
export type ContentInput = Omit<LearningContent, 'id' | 'likes' | 'liked' | 'favorite'>;
export interface ContentFilters { search: string; category: string; status: string; start: string; end: string; }
