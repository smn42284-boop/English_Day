export type Category = 'WOD' | 'POD';
export type ContentStatus = 'Draft' | 'Scheduled' | 'Published' | 'Archived';
export type ActivityType = 'Comments' | 'Likes Given' | 'Favorites Added';

export interface LearningContent {
  id: string;
  content: string;
  category: Category;
  pronunciation: string;
  partOfSpeech: string;
  definition: string;
  example: string;
  date: string;
  status: ContentStatus;
  scheduledAt?: string;
  publishedAt?: string;
  likes: number;
  liked: boolean;
  favorite: boolean;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export interface CommunityComment {
  id: string;
  postId: string;
  name: string;
  department: string;
  initials: string;
  text: string;
  date: string;
  likes: number;
  liked: boolean;
  hidden: boolean;
}

export interface Activity {
  id: string;
  postId: string;
  type: ActivityType;
  date: string;
  text: string;
}

export interface EmployeeIdentity {
  employeeId: string;
  displayName: string;
  department: string;
  roles: string[];
}

export interface DisplaySelection {
  mode: 'automatic' | 'manual';
  contentId?: string;
  fallback?: boolean;
}

export interface DisplayConfiguration {
  id: string;
  displayDate: string;
  wordSelection: DisplaySelection;
  phraseSelection: DisplaySelection;
  updatedBy?: string;
  updatedAt: string;
}

export interface DisplayComment extends CommunityComment {
  contentId: string;
}

export interface DisplayResponse {
  displayDate: string;
  word: LearningContent | null;
  phrase: LearningContent | null;
  wordSelection: DisplaySelection;
  phraseSelection: DisplaySelection;
  comments: DisplayComment[];
  statistics: {
    participants: number;
    sharedExpressions: number;
    reactions: number;
  };
  updatedAt: string;
}
