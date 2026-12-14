import { z } from 'zod';
import type { CommunityComment, LearningContent } from '@/types/thrive';

const postSchema = z.object({ id: z.string(), content: z.string(), category: z.enum(['WOD', 'POD']), pronunciation: z.string(), partOfSpeech: z.string(), definition: z.string(), example: z.string(), date: z.string(), status: z.enum(['Draft', 'Scheduled', 'Published', 'Archived']), scheduledAt: z.string().optional(), publishedAt: z.string().optional(), likes: z.number().nonnegative(), liked: z.boolean(), favorite: z.boolean() });
const commentSchema = z.object({ id: z.string(), postId: z.string(), name: z.string(), department: z.string(), initials: z.string(), text: z.string(), date: z.string(), likes: z.number().nonnegative(), liked: z.boolean(), hidden: z.boolean() });
const statsSchema = z.object({ participants: z.number().int().nonnegative(), expressions: z.number().int().nonnegative(), reactions: z.number().int().nonnegative() });
export interface DisplayPayload { posts: LearningContent[]; comments: CommunityComment[]; stats: z.infer<typeof statsSchema>; updatedAt: string; source: 'demo' | 'live'; }
export interface DisplaySelection { mode:'automatic'|'manual'; contentId?:string }
export interface LiveDisplayResponse {
  displayDate:string;
  word:LearningContent|null;
  phrase:LearningContent|null;
  wordSelection:DisplaySelection;
  phraseSelection:DisplaySelection;
  comments:CommunityComment[];
  statistics:{ participants:number; sharedExpressions:number; reactions:number };
  updatedAt:string;
}
export function demoDisplay(posts: LearningContent[], comments: CommunityComment[]): DisplayPayload {
  const published = posts.filter(p => p.status === 'Published');
  const approved = comments.filter(c => !c.hidden && published.some(p => p.id === c.postId));
  return { posts: published, comments: approved, stats: { participants: new Set(approved.map(c => `${c.name}|${c.department}`)).size, expressions: approved.length, reactions: published.reduce((sum, p) => sum + p.likes, 0) + approved.reduce((sum, c) => sum + c.likes, 0) }, updatedAt: new Date().toISOString(), source: 'demo' };
}
export function parseDisplayPayload(value: unknown): DisplayPayload {
  const parsed = z.object({ posts: z.array(postSchema), comments: z.array(commentSchema), stats: statsSchema, updatedAt: z.string().datetime() }).parse(value);
  // Reconstruct optional keys to satisfy exactOptionalPropertyTypes.
  const posts: LearningContent[] = parsed.posts.filter(p => p.status === 'Published').map(p => {
    const { scheduledAt, publishedAt, ...base } = p;
    return { ...base, ...(scheduledAt ? { scheduledAt } : {}), ...(publishedAt ? { publishedAt } : {}) };
  });
  return { ...parsed, posts, comments: parsed.comments.filter(c => !c.hidden && posts.some(p => p.id === c.postId)), source: 'live' };
}
export async function refreshDisplayPayload(endpoint: string, posts: LearningContent[], comments: CommunityComment[]): Promise<DisplayPayload> {
  if (!endpoint) return demoDisplay(posts, comments);
  const url = new URL(endpoint, window.location.origin);
  const loopbackHosts = new Set(['localhost', '127.0.0.1', '[::1]']);
  if (url.protocol !== 'https:' && !(import.meta.env.DEV && loopbackHosts.has(url.hostname.toLowerCase()))) {
    throw new Error('The display API must use HTTPS outside local development.');
  }
  let response: Response;
  try {
    response = await fetch(url, { signal: AbortSignal.timeout(10000), credentials: 'omit', cache: 'no-store' });
  } catch (error) {
    const reason = error instanceof Error ? error.message : 'Network request failed.';
    throw new Error(`Unable to reach the Display API at ${url.origin}: ${reason}`);
  }
  if (!response.ok) {
    throw new Error(`Display API request failed with ${response.status} ${response.statusText || 'HTTP error'} at ${url.pathname}.`);
  }
  const live = await response.json() as LiveDisplayResponse;
  const postsLive = [live.word, live.phrase].filter((post):post is LearningContent => post !== null).filter(post => post.status === 'Published');
  const commentsLive = (live.comments ?? []).filter(comment => !comment.hidden && postsLive.some(post => post.id === comment.postId)).map(comment => ({ ...comment, liked:false }));
  return {
    posts:postsLive,
    comments:commentsLive,
    stats:{
      participants:live.statistics.participants,
      expressions:live.statistics.sharedExpressions,
      reactions:live.statistics.reactions,
    },
    updatedAt:live.updatedAt,
    source:'live',
  };
}