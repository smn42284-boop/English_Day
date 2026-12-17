import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import type { AddressInfo } from 'node:net';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, type JWTVerifyGetKey } from 'jose';
import { createApp } from '../app.js';
import type { AuthEnvironment } from '../auth/auth.middleware.js';
import { env } from '../config/env.js';
import { InMemoryRepository } from '../repositories/in-memory.repository.js';

const mockAuthEnvironment: AuthEnvironment = {
  ...env,
  NODE_ENV: 'test',
  entraEnabled: false,
  devAuthEnabled: true,
  devAdmin: true,
};

describe('THRIVE in-memory API', () => {
  let server: ReturnType<ReturnType<typeof createApp>['listen']>;
  let baseUrl: string;

  before(async () => {
    server = createApp(new InMemoryRepository(), { authEnvironment:mockAuthEnvironment }).listen(0);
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

describe('Entra access-token authentication', () => {
  const tenantId = '11111111-2222-4333-8444-555555555555';
  const issuer = `https://login.microsoftonline.com/${tenantId}/v2.0`;
  const audience = 'api://thrive-test';
  const requiredScope = 'access_as_user';
  const adminRole = 'THRIVE.Admin';
  const entraAuthEnvironment: AuthEnvironment = {
    NODE_ENV: 'test',
    entraEnabled: true,
    entraTenantId: tenantId,
    entraApiAudience: audience,
    entraIssuer: issuer,
    entraRequiredScope: requiredScope,
    entraAdminRole: adminRole,
    devAuthEnabled: false,
    devEmployeeId: 'mock-employee',
    devEmployeeName: 'Mock Employee',
    devEmployeeDepartment: 'Test',
    devAdmin: true,
  };

  let server: ReturnType<ReturnType<typeof createApp>['listen']>;
  let baseUrl: string;
  let signingKey: CryptoKey;
  let otherSigningKey: CryptoKey;
  let keyResolver: JWTVerifyGetKey;

  before(async () => {
    const signingPair = await generateKeyPair('RS256');
    const otherPair = await generateKeyPair('RS256');
    signingKey = signingPair.privateKey;
    otherSigningKey = otherPair.privateKey;
    const publicJwk = await exportJWK(signingPair.publicKey);
    publicJwk.kid = 'test-key';
    publicJwk.alg = 'RS256';
    publicJwk.use = 'sig';
    keyResolver = createLocalJWKSet({ keys:[publicJwk] });

    server = createApp(new InMemoryRepository(), {
      authEnvironment:entraAuthEnvironment,
      keyResolver,
    }).listen(0);
    await new Promise<void>(resolve => server.once('listening', resolve));
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1`;
  });

  after(async () => {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  });

  async function makeToken(options: {
    audience?: string;
    issuer?: string;
    tenant?: string;
    expiration?: number;
    scope?: string;
    roles?: string[];
    signer?: CryptoKey;
  } = {}) {
    return new SignJWT({
      tid:options.tenant ?? tenantId,
      oid:'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',
      ...(options.scope !== undefined ? { scp:options.scope } : {}),
      ...(options.roles ? { roles:options.roles } : {}),
      name:'Trusted Test User',
      department:'Testing',
    })
      .setProtectedHeader({ alg:'RS256', kid:'test-key', typ:'JWT' })
      .setIssuer(options.issuer ?? issuer)
      .setAudience(options.audience ?? audience)
      .setIssuedAt()
      .setExpirationTime(options.expiration ?? Math.floor(Date.now() / 1000) + 300)
      .sign(options.signer ?? signingKey);
  }

  function get(path: string, token?: string) {
    return fetch(`${baseUrl}${path}`, token ? { headers:{ authorization:`Bearer ${token}` } } : undefined);
  }

  it('returns 401 for missing or malformed bearer tokens and keeps public endpoints public', async () => {
    assert.equal((await get('/me')).status, 401);
    assert.equal((await get('/admin/dashboard')).status, 401);
    assert.equal((await get('/me', 'not-a-jwt')).status, 401);
    assert.equal((await get('/health', 'not-a-jwt')).status, 200);
    assert.equal((await get('/display', 'not-a-jwt')).status, 200);
  });

  it('rejects invalid signatures, expired tokens, incorrect audiences, and incorrect issuers', async () => {
    const invalidSignature = await makeToken({ signer:otherSigningKey });
    const expired = await makeToken({ expiration:Math.floor(Date.now() / 1000) - 60 });
    const wrongAudience = await makeToken({ audience:'api://wrong-audience' });
    const wrongIssuer = await makeToken({ issuer:'https://login.microsoftonline.com/aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee/v2.0' });
    const wrongTenant = await makeToken({ tenant:'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee' });

    for (const token of [invalidSignature, expired, wrongAudience, wrongIssuer, wrongTenant]) {
      assert.equal((await get('/me', token)).status, 401);
    }
  });

  it('attaches identity from a valid employee token and denies administrator access', async () => {
    const token = await makeToken({ scope:requiredScope });
    const profileResponse = await get('/me', token);
    assert.equal(profileResponse.status, 200);
    assert.deepEqual(await profileResponse.json(), {
      employeeId:`${tenantId}:aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee`,
      displayName:'Trusted Test User',
      department:'Testing',
      roles:['employee'],
    });
    assert.equal((await get('/admin/dashboard', token)).status, 403);
  });

  it('requires the configured employee scope', async () => {
    const token = await makeToken();
    assert.equal((await get('/me', token)).status, 403);
  });

  it('authorizes a trusted administrator application role', async () => {
    const token = await makeToken({ scope:requiredScope, roles:[adminRole] });
    assert.equal((await get('/admin/dashboard', token)).status, 200);
  });

  it('does not attach mock identity in production even if explicitly requested', async () => {
    const productionMockEnvironment: AuthEnvironment = {
      ...mockAuthEnvironment,
      NODE_ENV:'production',
      devAuthEnabled:true,
    };
    const productionServer = createApp(new InMemoryRepository(), {
      authEnvironment:productionMockEnvironment,
    }).listen(0);
    await new Promise<void>(resolve => productionServer.once('listening', resolve));
    const productionBaseUrl = `http://127.0.0.1:${(productionServer.address() as AddressInfo).port}/api/v1`;
    try {
      assert.equal((await fetch(`${productionBaseUrl}/me`)).status, 401);
    } finally {
      await new Promise<void>((resolve, reject) => productionServer.close(error => error ? reject(error) : resolve()));
    }
  });

  it('does not treat DEV_ADMIN as authentication when development mock auth is disabled', async () => {
    const noMockServer = createApp(new InMemoryRepository(), {
      authEnvironment:{
        ...mockAuthEnvironment,
        NODE_ENV:'development',
        devAuthEnabled:false,
        devAdmin:true,
      },
    }).listen(0);
    await new Promise<void>(resolve => noMockServer.once('listening', resolve));
    const noMockBaseUrl = `http://127.0.0.1:${(noMockServer.address() as AddressInfo).port}/api/v1`;
    try {
      assert.equal((await fetch(`${noMockBaseUrl}/me`)).status, 401);
    } finally {
      await new Promise<void>((resolve, reject) => noMockServer.close(error => error ? reject(error) : resolve()));
    }
  });
});
