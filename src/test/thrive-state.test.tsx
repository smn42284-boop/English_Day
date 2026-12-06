import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ThriveProvider, useThrive } from '@/components/thrive/provider';
import type { ContentInput } from '@/types/thrive';
import { applyContentInput, preparePublication } from '@/services/publishing';
import { demoPosts } from '@/services/thrive-api';
vi.mock('sonner', () => ({ toast: { success: vi.fn() } }));
const input: ContentInput = { content: 'Clarity', category: 'WOD', pronunciation: '', partOfSpeech: 'Noun', definition: 'Clear understanding.', example: 'Clarity makes a difference.', date: '2026-12-05', status: 'Published' };
describe('THRIVE entry relationships', () => {
  it('creates distinct IDs without overwriting words published on the same date', async () => {
    const { result } = renderHook(useThrive, { wrapper: ThriveProvider });
    const initial = result.current.posts.length;
    let first = '', second = '';
    await act(async () => { first = await result.current.saveContent(input); });
    await act(async () => { second = await result.current.saveContent({ ...input, content: 'Curiosity' }); });
    expect(first).not.toBe(second);
    expect(result.current.posts.length).toBe(initial + 2);
    expect(result.current.posts.find(p => p.id === first)?.content).toBe('Clarity');
    expect(result.current.posts.find(p => p.id === second)?.content).toBe('Curiosity');
  });
  it('creates distinct IDs without overwriting phrases published on the same date', async () => {
    const { result } = renderHook(useThrive, { wrapper: ThriveProvider });
    const initial = result.current.posts.length;
    await act(async () => { await result.current.saveContent({ ...input, category: 'POD', content: 'Keep going' }); });
    await act(async () => { await result.current.saveContent({ ...input, category: 'POD', content: 'A fresh start' }); });
    expect(result.current.posts.length).toBe(initial + 2);
    expect(result.current.posts.filter(p => p.category === 'POD' && p.date === input.date).map(p => p.content).sort()).toEqual(['A fresh start', 'Keep going']);
  });
  it('keeps each submitted comment associated only with its own entry ID', async () => {
    const { result } = renderHook(useThrive, { wrapper: ThriveProvider });
    await act(async () => { await result.current.addComment('w1', 'That is a plausible plan.'); });
    const comment = result.current.comments.find(c => c.text === 'That is a plausible plan.');
    expect(comment?.postId).toBe('w1');
    expect(result.current.comments.filter(c => c.postId === 'p1').some(c => c.id === comment?.id)).toBe(false);
  });
  it('does not append invalid comments as successful submissions', async () => {
    const { result } = renderHook(useThrive, { wrapper: ThriveProvider });
    const count = result.current.comments.length;
    await act(async () => { await expect(result.current.addComment('w1', 'Hello team')).rejects.toThrow("Your sentence doesn't include the word or phrase. Please try again."); });
    expect(result.current.comments.length).toBe(count);
  });
  it('clears the previous scheduled time when changing an entry to Publish Now', () => {
    const first = demoPosts[0]; if (!first) throw new Error('Missing fixture');
    const old = { ...first, status: 'Scheduled' as const, scheduledAt: '2027-01-10T08:30:00.000Z' };
    const updated = applyContentInput(old, preparePublication(old, 'now', '', false, new Date('2026-12-05T03:00:00Z')));
    expect(updated.status).toBe('Published'); expect(updated.scheduledAt).toBeUndefined(); expect(updated.publishedAt).toBe('2026-12-05T03:00:00.000Z');
  });
});