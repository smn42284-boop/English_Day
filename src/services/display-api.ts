import { z } from 'zod';
import type { CommunityComment, LearningContent } from '@/types/thrive';

const postSchema = z.object({ id: z.string(), content: z.string(), category: z.enum(['WOD', 'POD']), pronunciation: z.string(), partOfSpeech: z.string(), definition: z.string(), example: z.string(), date: z.string(), status: z.enum(['Draft', 'Scheduled', 'Published', 'Archived']), scheduledAt: z.string().optional(), publishedAt: z.string().optional(), likes: z.number().nonnegative(), liked: z.boolean(), favorite: z.boolean() });
const commentSchema = z.object({ id: z.string(), postId: z.string(), name: z.string(), department: z.string(), initials: z.string(), text: z.string(), date: z.string(), likes: z.number().nonnegative(), liked: z.boolean(), hidden: z.boolean() });
const statsSchema = z.object({ participants: z.number().int().nonnegative(), expressions: z.number().int().nonnegative(), reactions: z.number().int().nonnegative() });
export interface DisplayPayload { posts: LearningContent[]; comments: CommunityComment[]; stats: z.infer<typeof statsSchema>; updatedAt: string; source: 'demo' | 'live'; }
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
  if (url.protocol !== 'https:' && url.origin !== window.location.origin) throw new Error('The display API must use HTTPS.');
  const response = await fetch(url, { signal: AbortSignal.timeout(10000), credentials: 'omit', cache: 'no-store' });
  if (!response.ok) throw new Error('Display data is temporarily unavailable.');
  return parseDisplayPayload(await response.json());
}