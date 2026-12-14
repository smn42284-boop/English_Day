import { describe, expect, it } from 'vitest';
import { demoDisplay, parseDisplayPayload, refreshDisplayPayload } from '@/services/display-api';
import { demoPosts, demoComments } from '@/services/thrive-api';
describe('TV statistics boundary', () => {
  it('counts distinct sample participants and approved comments', () => { const data = demoDisplay(demoPosts, demoComments); expect(data.stats.participants).toBe(4); expect(data.stats.expressions).toBe(5); expect(data.source).toBe('demo'); });
  it('counts reactions from published posts and visible comments only', () => { const data = demoDisplay(demoPosts, demoComments); expect(data.stats.reactions).toBe(339); });
  it('uses live database statistics exactly rather than sample defaults', () => { const data = parseDisplayPayload({ posts: demoPosts, comments: demoComments, stats: { participants: 1234, expressions: 987, reactions: 4567 }, updatedAt: '2026-12-07T02:00:00.000Z' }); expect(data.stats).toEqual({ participants: 1234, expressions: 987, reactions: 4567 }); expect(data.source).toBe('live'); expect(data.posts.every(p => p.status === 'Published')).toBe(true); });
  it('rejects invalid live data without substituting sample statistics', () => { expect(() => parseDisplayPayload({ stats: { participants: -1 } })).toThrow(); });
  it('rejects insecure external display endpoints', async () => { await expect(refreshDisplayPayload('http://external.example/display', [], [])).rejects.toThrow('HTTPS'); });
  it('allows localhost HTTP for the live display API in development', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok:true,
      json:async () => ({
        word:null,
        phrase:null,
        comments:[],
        statistics:{ participants:0, sharedExpressions:0, reactions:0 },
        updatedAt:'2026-12-07T02:00:00.000Z',
      }),
    }));
    try {
      await expect(refreshDisplayPayload('http://localhost:4000/api/v1/display', [], [])).resolves.toMatchObject({ source:'live', posts:[], comments:[] });
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it('requires HTTPS for localhost outside development', async () => {
    vi.stubEnv('DEV', false);
    try {
      await expect(refreshDisplayPayload('http://localhost:4000/api/v1/display', [], [])).rejects.toThrow('HTTPS');
    } finally {
      vi.unstubAllEnvs();
    }
  });
  it('reports the HTTP status when the display API responds with an error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok:false, status:503, statusText:'Service Unavailable' }));
    try {
      await expect(refreshDisplayPayload('https://api.example.test/api/v1/display', [], [])).rejects.toThrow('503 Service Unavailable');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});