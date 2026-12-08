import { describe, expect, it } from 'vitest';
import { preparePublication, prepareContentEdit, scheduledInstant, yangonDateTime, publicationNotificationEvent } from '@/services/publishing';
import { demoPosts, validateContent, thriveApi } from '@/services/thrive-api';
import { learningEntryUrl, renderOutlookNotification } from '@/services/outlook-template';
import type { ContentInput } from '@/types/thrive';
const input: ContentInput = { content: 'Confidence', category: 'WOD', pronunciation: '/test/', partOfSpeech: 'Noun', definition: 'Belief in your ability.', example: 'Confidence grows with practice.', date: '2026-12-06', status: 'Draft' };
const now = new Date('2026-12-05T03:00:00Z');
describe('Myanmar publication workflow', () => {
  it('saves edits to drafts without publishing or changing their date', () => { const first = demoPosts[0]; if (!first) throw new Error('Missing fixture'); const draft = { ...first, status: 'Draft' as const }; expect(prepareContentEdit(draft, { ...input, content: 'Edited' }, '', now)).toMatchObject({ status: 'Draft', date: draft.date, content: 'Edited' }); });
  it('keeps archived entries archived when saved', () => { const first = demoPosts[0]; if (!first) throw new Error('Missing fixture'); expect(prepareContentEdit({ ...first, status: 'Archived' }, input, '', now).status).toBe('Archived'); });
  it('updates an existing schedule without publishing it', () => { const first = demoPosts[0]; if (!first) throw new Error('Missing fixture'); expect(prepareContentEdit({ ...first, status: 'Scheduled' }, input, '16:00', now)).toMatchObject({ status: 'Scheduled', scheduledAt: '2026-12-06T09:30:00.000Z' }); });
  it('converts 3 December 2026 at 3 PM Myanmar time to UTC', () => { expect(scheduledInstant('2026-12-03', '15:00')).toBe('2026-12-03T08:30:00.000Z'); });
  it('uses Myanmar date when UTC is still the previous day', () => { expect(yangonDateTime(new Date('2026-12-04T20:00:00Z'))).toEqual({ date: '2026-12-05', time: '02:30' }); });
  it('publishes now immediately instead of using the previously selected date', () => { expect(preparePublication(input, 'now', '', false, now)).toMatchObject({ status: 'Published', date: '2026-12-05', publishedAt: '2026-12-05T03:00:00.000Z' }); });
  it('retains a future schedule as Scheduled, not Published', () => { expect(preparePublication(input, 'later', '15:00', false, now)).toMatchObject({ status: 'Scheduled', scheduledAt: '2026-12-06T08:30:00.000Z' }); });
  it('allows multiple schedules on the same date', () => { expect(validateContent(preparePublication(input, 'later', '15:00', false, now), [{ ...input, id: 'existing', status: 'Scheduled', likes: 0, liked: false, favorite: false }])).toBeNull(); });
  it('rejects scheduling at a past instant', () => { expect(() => preparePublication({ ...input, date: '2026-12-05' }, 'later', '09:00', false, now)).toThrow('future date and time in Myanmar time'); });
  it('rejects invalid dates and times', () => { expect(scheduledInstant('2026-02-30', '15:00')).toBeNull(); expect(scheduledInstant('2026-12-06', '25:00')).toBeNull(); });
  it('saves drafts without publication events', () => { expect(preparePublication(input, 'later', '15:00', true, now).status).toBe('Draft'); });
  it('does not create an Outlook event for scheduled content', () => { const first = demoPosts[0]; if (!first) throw new Error('Missing fixture'); expect(publicationNotificationEvent({ ...first, status: 'Scheduled' }, 'Draft')).toBeNull(); });
  it('creates an idempotent event only on actual publication', () => { const first = demoPosts[0]; if (!first) throw new Error('Missing fixture'); const published = { ...first, publishedAt: now.toISOString() }; expect(publicationNotificationEvent(published, 'Scheduled')).toEqual({ type: 'content.published', contentId: 'w1', publishedAt: now.toISOString(), idempotencyKey: 'publication:w1:2026-12-05T03:00:00.000Z' }); expect(publicationNotificationEvent(published, 'Published')).toBeNull(); });
  it('keeps backend validation rejection out of successful comment results', async () => { await expect(thriveApi.addComment('Hello everyone', 'Confidence')).rejects.toThrow("Your sentence doesn't include the word or phrase. Please try again."); });
});
describe('Outlook publication template', () => {
  const palette = { background: '#F8F6F2', card: '#FFFFFF', ink: '#080808', red: '#F3261E', mint: '#55D6B5', orange: '#FF9800' };
  it('deep-links to the original unique content ID', () => { expect(learningEntryUrl('https://thrive.example.org', 'w1')).toBe('https://thrive.example.org/posts/w1'); });
  it('includes WOD pronunciation but excludes it for phrases', () => { const first = demoPosts[0]; if (!first) throw new Error('Missing fixture'); expect(renderOutlookNotification(first, 'https://thrive.example.org', palette).text).toContain(first.pronunciation); expect(renderOutlookNotification({ ...first, category: 'POD' }, 'https://thrive.example.org', palette).text).not.toContain(first.pronunciation); });
});
