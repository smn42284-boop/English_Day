import { describe, expect, it } from 'vitest';
import { communityFrames, readingDuration } from '@/services/community-slides';
import { demoComments } from '@/services/thrive-api';
const first = demoComments[0];
if (!first) throw new Error('Missing fixture');
const comment = first;
describe('TV presentation rules', () => {
  it('keeps full long messages in consecutive slides without splitting words', () => {
    const text = 'A plausible idea.  ' + 'Together we grow. '.repeat(80);
    const frames = communityFrames([{ ...comment, text }, { ...comment, id: 'next', text: 'Next.' }], (value, columns) => value.length <= 120 / columns);
    const parts = frames.flatMap(f => f.slides).filter(s => s.comment.id === comment.id);
    expect(parts.length).toBeGreaterThan(1);
    expect(parts.map(s => s.text).join('')).toBe(text);
    expect(parts.slice(0, -1).every(s => /\s$/u.test(s.text))).toBe(true);
    expect(frames.at(-1)?.slides[0]?.comment.id).toBe('next');
    expect(parts.every(s => s.comment.text === text)).toBe(true);
  });
  it('shows three short comments together when they fit', () => { expect(communityFrames([comment, { ...comment, id: '2' }, { ...comment, id: '3' }], () => true)[0]?.slides.length).toBe(3); });
  it('excludes hidden comments from all slides', () => { expect(communityFrames([{ ...comment, hidden: true }], () => true)).toEqual([]); });
  it('gives short messages eight seconds', () => { expect(readingDuration('A plausible idea.')).toBe(8000); });
  it('gives medium messages eleven seconds', () => { expect(readingDuration('word '.repeat(35))).toBe(11000); });
  it('gives long messages at least fifteen seconds', () => { expect(readingDuration('word '.repeat(51))).toBe(17000); });
});