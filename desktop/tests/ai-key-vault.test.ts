import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { test } from 'node:test';
import { createAIKeyVault, resolveLegacyUserData } from '../src/ai-key-vault.ts';

test('keys encrypt on disk, never expose a get operation through the bridge', () => {
  const folder = mkdtempSync(join(tmpdir(), 'hf-vault-'));
  const path = join(folder, 'keys.json');
  const id = '00000000-0000-4000-a000-000000000000';
  try {
    const encryption = { isEncryptionAvailable: () => true,
      encryptString: (key: string) => Buffer.from(key).reverse(), decryptString: (data: Buffer) => Buffer.from(data).reverse().toString() };
    const vault = createAIKeyVault(path, encryption);
    assert.equal(vault.save(id, 'synthetic-secret', 'original-scope').storage, 'encrypted');
    assert.equal(readFileSync(path, 'utf8').includes('synthetic-secret'), false);
    assert.equal(vault.get(id, 'original-scope'), 'synthetic-secret');
    assert.throws(() => vault.get(id, 'different-endpoint'));
    vault.remove(id);
    assert.throws(() => vault.get(id, 'original-scope'));
    const insecure = createAIKeyVault(path, { ...encryption, getSelectedStorageBackend: () => 'basic_text' });
    assert.equal(insecure.save(id, 'session-secret', 'original-scope').storage, 'session');
    assert.equal(readFileSync(path, 'utf8').includes('session-secret'), false);
    assert.throws(() => vault.save('../../../../../etc', 'invalid', 'original-scope'));
    assert.equal(resolveLegacyUserData('/data', '/data/NewBrand', path => path === '/data/HouseholdBalanceSheet/data/app.db'), '/data/HouseholdBalanceSheet');
  } finally { rmSync(folder, {recursive:true,force:true}); }
});
