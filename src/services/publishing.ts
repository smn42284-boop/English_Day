import type { ContentInput, LearningContent } from '@/types/thrive';

export const PUBLISHING_TIME_ZONE = 'Asia/Yangon';
export type PublishingMode = 'now' | 'later';

export function yangonDateTime(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: PUBLISHING_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now);
  const part = (name: string) => parts.find(p => p.type === name)?.value ?? '';
  return { date: `${part('year')}-${part('month')}-${part('day')}`, time: `${part('hour')}:${part('minute')}` };
}

export function scheduledInstant(date: string, time: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return null;
  const instant = new Date(`${date}T${time}:00+06:30`);
  if (!Number.isFinite(instant.getTime())) return null;
  const local = yangonDateTime(instant);
  return local.date === date && local.time === time ? instant.toISOString() : null;
}

export function preparePublication(input: ContentInput, mode: PublishingMode, time: string, draft = false, now = new Date()): ContentInput {
  const { scheduledAt: _scheduledAt, publishedAt: _publishedAt, ...base } = input;
  if (mode === 'now') {
    return { ...base, date: yangonDateTime(now).date, status: draft ? 'Draft' : 'Published', ...(!draft ? { publishedAt: now.toISOString() } : {}) };
  }
  const scheduledAt = scheduledInstant(input.date, time);
  if (!scheduledAt) throw new Error('Choose a valid publication date and time.');
  if (!draft && new Date(scheduledAt).getTime() <= now.getTime()) throw new Error('Choose a future date and time in Myanmar time.');
  return { ...base, scheduledAt, status: draft ? 'Draft' : 'Scheduled' };
}

export function applyContentInput(post: LearningContent, input: ContentInput): LearningContent {
  const { scheduledAt: _scheduledAt, publishedAt: _publishedAt, ...base } = post;
  return { ...base, ...input };
}

// Existing-entry edits never publish drafts, archive content, or create new events.
export function prepareContentEdit(post: LearningContent, input: ContentInput, time: string, now = new Date()): ContentInput {
  if (post.status === 'Scheduled') return preparePublication(input, 'later', time, false, now);
  return { ...input, status: post.status, date: post.date, ...(post.publishedAt ? { publishedAt: post.publishedAt } : {}) };
}

// The backend owns this transition and notification outbox. Never call on a browser timer.
export function publicationNotificationEvent(post: LearningContent, previousStatus: LearningContent['status']) {
  if (post.status !== 'Published' || previousStatus === 'Published' || !post.publishedAt) return null;
  return { type: 'content.published' as const, contentId: post.id, publishedAt: post.publishedAt, idempotencyKey: `publication:${post.id}:${post.publishedAt}` };
}