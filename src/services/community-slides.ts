import type { CommunityComment } from '@/types/thrive';

export interface CommentSlide { comment: CommunityComment; text: string; part: number; parts: number; }
export interface WallFrame { slides: CommentSlide[]; duration: number; }
export function readingDuration(text: string) {
  const words = text.trim().split(/\s+/u).filter(Boolean).length;
  return words <= 25 ? 8000 : words <= 50 ? 11000 : Math.min(30000, Math.max(15000, Math.ceil(words / 3) * 1000));
}

// The caller measures available rendered space. Never mutate the original record.
export function communityFrames(comments: CommunityComment[], fits: (text: string, columns: number) => boolean): WallFrame[] {
  const frames: WallFrame[] = [];
  let pending: CommentSlide[] = [];
  let capacity = 3;
  const flush = () => {
    if (!pending.length) return;
    frames.push({ slides: pending, duration: Math.max(...pending.map(s => readingDuration(s.text))) });
    pending = [];
  };
  for (const comment of comments) {
    if (comment.hidden) continue;
    const columns = fits(comment.text, 3) ? 3 : fits(comment.text, 2) ? 2 : 1;
    if (columns > 1) {
      if (pending.length && capacity !== columns) flush();
      capacity = columns;
      pending.push({ comment, text: comment.text, part: 1, parts: 1 });
      if (pending.length === capacity) flush();
      continue;
    }
    flush();
    if (fits(comment.text, 1)) {
      frames.push({ slides: [{ comment, text: comment.text, part: 1, parts: 1 }], duration: readingDuration(comment.text) });
      continue;
    }
    const chunks: string[] = [];
    let chunk = '';
    // Keep whitespace and whole words so concatenating slides reproduces exact text.
    for (const token of comment.text.match(/\S+\s*|\s+/gu) ?? []) {
      if (chunk && !fits(chunk + token, 1)) { chunks.push(chunk); chunk = ''; }
      chunk += token;
    }
    if (chunk) chunks.push(chunk);
    chunks.forEach((text, index) => frames.push({ slides: [{ comment, text, part: index + 1, parts: chunks.length }], duration: readingDuration(text) }));
  }
  flush();
  return frames;
}