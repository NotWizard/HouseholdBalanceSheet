import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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

test('reuses decryption across get and status while checking scope and encryption availability', (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'hf-vault-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const id = '00000000-0000-4000-a000-000000000000';
  let available = true;
  let backend = 'keychain';
  const decryptString = t.mock.fn((data: Buffer) => data.toString());
  const vault = createAIKeyVault(join(folder, 'keys.json'), {
    isEncryptionAvailable: () => available,
    getSelectedStorageBackend: () => backend,
    encryptString: (value) => Buffer.from(value),
    decryptString,
  });

  vault.save(id, 'first-test-key', 'original-scope');
  assert.equal(vault.get(id, 'original-scope'), 'first-test-key');
  assert.deepEqual(vault.status(id, 'original-scope'), { configured: true, storage: 'encrypted' });
  assert.equal(vault.get(id, 'original-scope'), 'first-test-key');
  assert.throws(() => vault.get(id, 'wrong-scope'), /服务地址\/协议已变化/);
  assert.equal(decryptString.mock.callCount(), 1);

  available = false;
  assert.deepEqual(vault.status(id, 'original-scope'), { configured: false, storage: 'none' });
  available = true;
  backend = 'basic_text';
  assert.throws(() => vault.get(id, 'original-scope'), /未保存可用密钥/);
  assert.equal(decryptString.mock.callCount(), 1);
  backend = 'keychain';
  assert.equal(vault.get(id, 'original-scope'), 'first-test-key');
  assert.equal(decryptString.mock.callCount(), 2);
});

test('re-decrypts after saving, replacing the ciphertext on disk, and removing a key', (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'hf-vault-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const path = join(folder, 'keys.json');
  const id = '00000000-0000-4000-a000-000000000000';
  const decryptString = t.mock.fn((data: Buffer) => data.toString());
  const vault = createAIKeyVault(path, {
    isEncryptionAvailable: () => true,
    encryptString: (value) => Buffer.from(value),
    decryptString,
  });

  vault.save(id, 'first-test-key', 'original-scope');
  assert.equal(vault.get(id, 'original-scope'), 'first-test-key');
  // The test encryption is deterministic, so saving the same value exercises explicit invalidation.
  vault.save(id, 'first-test-key', 'original-scope');
  assert.equal(vault.get(id, 'original-scope'), 'first-test-key');
  assert.equal(decryptString.mock.callCount(), 2);

  vault.save(id, 'rotated-test-key', 'original-scope');
  assert.equal(vault.get(id, 'original-scope'), 'rotated-test-key');
  assert.equal(decryptString.mock.callCount(), 3);

  const replacementCipher = Buffer.from(JSON.stringify({ key: 'external-test-key', scope: 'new-scope' })).toString('base64');
  const replacement = JSON.stringify({ [id]: replacementCipher });
  writeFileSync(path, replacement);
  assert.equal(vault.get(id, 'new-scope'), 'external-test-key');
  assert.throws(() => vault.get(id, 'original-scope'), /服务地址\/协议已变化/);
  assert.equal(decryptString.mock.callCount(), 4);

  vault.remove(id);
  assert.deepEqual(vault.status(id, 'new-scope'), { configured: false, storage: 'none' });
  writeFileSync(path, replacement);
  assert.equal(vault.get(id, 'new-scope'), 'external-test-key');
  assert.equal(decryptString.mock.callCount(), 5);
});
