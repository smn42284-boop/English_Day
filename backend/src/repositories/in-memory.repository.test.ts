import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, it } from 'node:test';
import { InMemoryRepository } from './in-memory.repository.js';

const directories:string[] = [];
after(() => {
  for (const directory of directories) rmSync(directory, { recursive:true, force:true });
});

it('persists display configuration across repository instances', async () => {
  const directory = mkdtempSync(join(tmpdir(),'thrive-display-'));
  directories.push(directory);
  const file = join(directory,'state.json');
  const first = new InMemoryRepository(file);
  await first.saveDisplayConfiguration(
    '2026-12-14',
    { mode:'manual', contentId:'w2' },
    { mode:'automatic' },
    { employeeId:'admin:test', displayName:'Admin', department:'People', roles:['admin'] },
  );

  const restarted = new InMemoryRepository(file);
  const admin = await restarted.getAdminDisplay('2026-12-14');
  assert.equal(admin.configuration.wordSelection.mode, 'manual');
  assert.equal(admin.configuration.wordSelection.contentId, 'w2');
  assert.equal(admin.word?.id, 'w2');
});
