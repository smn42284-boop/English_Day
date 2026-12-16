import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import type { AddressInfo } from 'node:net';
import { createApp } from '../app.js';
import { InMemoryRepository } from '../repositories/in-memory.repository.js';

describe('THRIVE in-memory API', () => {
  let server: ReturnType<ReturnType<typeof createApp>['listen']>;
  let baseUrl: string;

  before(async () => {
    server = createApp(new InMemoryRepository()).listen(0);
    await new Promise<void>(resolve => server.once('listening', resolve));
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1`;
  });

  after(async () => {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  });

  it('returns published WOD/POD content and hides drafts from employees', async () => {
    const response = await fetch(`${baseUrl}/content`);
    assert.equal(response.status, 200);
    const page = await response.json() as { items:Array<{category:string;status:string}> };
    assert.ok(page.items.some(item => item.category === 'WOD'));
    assert.ok(page.items.some(item => item.category === 'POD'));
    assert.ok(page.items.every(item => item.status === 'Published'));
  });

  it('validates comment sentences and supports comment creation', async () => {
    const missing = await fetch(`${baseUrl}/content/w1/comments`, { method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify({ text:'This is not using the target.' }) });
    assert.equal(missing.status, 422);
    const created = await fetch(`${baseUrl}/content/w1/comments`, { method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify({ text:'Plausible ideas improve our work.' }) });
    assert.equal(created.status, 201);

    const wordResponse = await fetch(`${baseUrl}/admin/content`, {
      method:'POST',
      headers:{'content-type':'application/json'},
      body:JSON.stringify({ content:'think', category:'WOD', partOfSpeech:'Verb', definition:'To use your mind.', example:'Think before you act.', date:'2026-12-16', action:'publishNow' }),
    });
    assert.equal(wordResponse.status, 201);
    const word = await wordResponse.json() as { content:{ id:string } };
    try {
      const originalSentence = 'I thought about something.';
      const variation = await fetch(`${baseUrl}/content/${word.content.id}/comments`, {
        method:'POST',
        headers:{'content-type':'application/json'},
        body:JSON.stringify({ text:originalSentence }),
      });
      assert.equal(variation.status, 201);
      const saved = await variation.json() as { comment:{ text:string } };
      assert.equal(saved.comment.text, originalSentence);

      const paddedSentence = '  I thought about something.  ';
      const paddedVariation = await fetch(`${baseUrl}/content/${word.content.id}/comments`, {
        method:'POST',
        headers:{'content-type':'application/json'},
        body:JSON.stringify({ text:paddedSentence }),
      });
      assert.equal(paddedVariation.status, 201);
      assert.equal((await paddedVariation.json() as { comment:{ text:string } }).comment.text, paddedSentence);

      const rejected = await fetch(`${baseUrl}/content/${word.content.id}/comments`, {
        method:'POST',
        headers:{'content-type':'application/json'},
        body:JSON.stringify({ text:'I enjoyed the meeting.' }),
      });
      assert.equal(rejected.status, 422);
      const rejection = await rejected.json() as { error:{ code:string; message:string } };
      assert.equal(rejection.error.code, 'COMMENT_TARGET_MISSING');
      assert.ok(rejection.error.message.includes('“think”, “thinks”, “thinking”, or “thought”'));
    } finally {
      await fetch(`${baseUrl}/admin/content/${word.content.id}`, { method:'DELETE' });
    }
  });

  it('returns an empty comment page for published content and 404 for unavailable content', async () => {
    const empty = await fetch(`${baseUrl}/content/w4/comments?sort=newest&limit=10`);
    assert.equal(empty.status, 200);
    assert.deepEqual(await empty.json(), { items:[], nextCursor:null });

    const scheduled = await fetch(`${baseUrl}/content/w5/comments?sort=relevant&limit=100`);
    assert.equal(scheduled.status, 404);
    const unknown = await fetch(`${baseUrl}/content/unknown/comments?sort=relevant&limit=100`);
    assert.equal(unknown.status, 404);
  });

  it('supports duplicate-safe post likes and unlikes', async () => {
    const liked = await fetch(`${baseUrl}/content/w1/like`, { method:'PUT' });
    assert.equal(liked.status, 200);
    const likedAgain = await fetch(`${baseUrl}/content/w1/like`, { method:'PUT' });
    assert.equal(likedAgain.status, 200);
    assert.deepEqual(await likedAgain.json(), await liked.json());
    const unliked = await fetch(`${baseUrl}/content/w1/like`, { method:'DELETE' });
    assert.equal(unliked.status, 200);
  });

  it('supports favorites and comments likes', async () => {
    const favorite = await fetch(`${baseUrl}/favorites/w1`, { method:'PUT' });
    assert.equal(favorite.status, 200);
    assert.equal((await favorite.json() as { favorite:boolean }).favorite, true);
    const list = await fetch(`${baseUrl}/favorites`);
    assert.equal(list.status, 200);
    const commentLike = await fetch(`${baseUrl}/comments/c4/like`, { method:'PUT' });
    assert.equal(commentLike.status, 200);
  });

  it('allows dev-admin content creation and moderation', async () => {
    const created = await fetch(`${baseUrl}/admin/content`, { method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify({ content:'Curious', category:'WOD', pronunciation:'/ˈkjʊər.iəs/', partOfSpeech:'Adjective', definition:'Eager to know.', example:'Be curious about the idea.', date:'2026-12-11', action:'draft' }) });
    assert.equal(created.status, 201);
    const body = await created.json() as { content:{ id:string } };
    const moderated = await fetch(`${baseUrl}/admin/comments/c1/moderation`, { method:'PATCH', headers:{'content-type':'application/json'}, body:JSON.stringify({ hidden:true }) });
    assert.equal(moderated.status, 200);
    const deletedContent = await fetch(`${baseUrl}/admin/content/${body.content.id}`, { method:'DELETE' });
    assert.equal(deletedContent.status, 204);
  });

  it('returns public display and actual dashboard data', async () => {
    const display = await fetch(`${baseUrl}/display`);
    assert.equal(display.status, 200);
    const payload = await display.json() as { word:{status:string}|null; phrase:{status:string}|null; statistics:Record<string,number>; comments:Array<{postId:string}> };
    if (payload.word) assert.equal(payload.word.status, 'Published');
    if (payload.phrase) assert.equal(payload.phrase.status, 'Published');
    assert.ok(Object.values(payload.statistics).every(value => value >= 0));
    assert.ok(payload.comments.every(comment => typeof comment.postId === 'string'));
    const dashboard = await fetch(`${baseUrl}/admin/dashboard`);
    assert.equal(dashboard.status, 200);
  });

  it('uses automatic latest WOD/POD and filters Community Wall comments', async () => {
    const display = await fetch(`${baseUrl}/display?displayDate=2026-12-15`);
    assert.equal(display.status, 200);
    const payload = await display.json() as { word:{id:string}|null; phrase:{id:string}|null; comments:Array<{postId:string}> };
    assert.equal(payload.word?.id, 'w1');
    assert.equal(payload.phrase?.id, 'p1');
    assert.ok(payload.comments.every(comment => comment.postId === 'w1' || comment.postId === 'p1'));
  });

  it('supports independent manual WOD/POD selections and automatic resets', async () => {
    const date = '2026-12-14';
    const saved = await fetch(`${baseUrl}/admin/display`, {
      method:'PUT',
      headers:{ 'content-type':'application/json' },
      body:JSON.stringify({
        displayDate:date,
        wordSelection:{ mode:'manual', contentId:'w2' },
        phraseSelection:{ mode:'manual', contentId:'p2' },
      }),
    });
    assert.equal(saved.status, 200);
    const display = await fetch(`${baseUrl}/display?displayDate=${date}`);
    const payload = await display.json() as { word:{id:string}|null; phrase:{id:string}|null; comments:Array<{postId:string}> };
    assert.equal(payload.word?.id, 'w2');
    assert.equal(payload.phrase?.id, 'p2');
    assert.ok(payload.comments.every(comment => comment.postId === 'w2' || comment.postId === 'p2'));

    const resetWord = await fetch(`${baseUrl}/admin/display`, {
      method:'PUT',
      headers:{ 'content-type':'application/json' },
      body:JSON.stringify({
        displayDate:date,
        wordSelection:{ mode:'automatic' },
        phraseSelection:{ mode:'manual', contentId:'p2' },
      }),
    });
    assert.equal(resetWord.status, 200);
    const resetPayload = await (await fetch(`${baseUrl}/display?displayDate=${date}`)).json() as { word:{id:string}|null; phrase:{id:string}|null };
    assert.equal(resetPayload.word?.id, 'w1');
    assert.equal(resetPayload.phrase?.id, 'p2');
  });
});
