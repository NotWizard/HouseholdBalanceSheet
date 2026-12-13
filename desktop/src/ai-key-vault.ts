import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

type Encryption = {
  isEncryptionAvailable: () => boolean;
  encryptString: (value: string) => Buffer;
  decryptString: (value: Buffer) => string;
  getSelectedStorageBackend?: () => string;
};

type StoredKey = { key: string; scope: string };

export function createAIKeyVault(path: string, encryption: Encryption) {
  const memory = new Map<string, StoredKey>();
  const decryptedCache = new Map<string, StoredKey>();
  let lastDiskContents: string | undefined;
  const validateId = (id: string) => {
    if (!/^[a-f0-9-]{36}$/i.test(id)) throw new Error('AI配置ID无效');
  };
  const read = (): Record<string, string> => {
    try {
      const contents = existsSync(path) ? readFileSync(path, 'utf8') : '{}';
      const data = JSON.parse(contents) as Record<string, string>;
      if (contents !== lastDiskContents) {
        decryptedCache.clear();
        lastDiskContents = contents;
      }
      return data;
    } catch {
      decryptedCache.clear();
      throw new Error('密钥存储文件损坏，请重新配置');
    }
  };
  const write = (data: Record<string, string>) => {
    const contents = JSON.stringify(data);
    mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
    writeFileSync(`${path}.tmp`, contents, { mode: 0o600 });
    renameSync(`${path}.tmp`, path);
    lastDiskContents = contents;
  };
  const encrypted = () => {
    const available = encryption.isEncryptionAvailable() && encryption.getSelectedStorageBackend?.() !== 'basic_text';
    if (!available) decryptedCache.clear();
    return available;
  };
  return {
    save(id: string, key: string, scope: string) {
      validateId(id);
      if (!key.trim() || key.length > 8192 || /[\r\n]/.test(key)) throw new Error('API Key格式无效');
      if (!encrypted()) {
        memory.set(id, { key: key.trim(), scope });
        return { configured: true, storage: 'session' };
      }
      const data = read();
      const previousCipher = data[id];
      data[id] = encryption.encryptString(JSON.stringify({ key: key.trim(), scope })).toString('base64');
      write(data);
      decryptedCache.delete(previousCipher);
      memory.delete(id);
      return { configured: true, storage: 'encrypted' };
    },
    get(id: string, scope: string): string {
      validateId(id);
      const sessionKey = memory.get(id);
      if (sessionKey) {
        if (sessionKey.scope !== scope) throw new Error('服务地址/协议已变化，请重新填写密钥');
        return sessionKey.key;
      }
      const cipher = read()[id];
      if (!cipher || !encrypted()) throw new Error('未保存可用密钥，请重新填写');
      let stored = decryptedCache.get(cipher);
      if (!stored) {
        try {
          stored = JSON.parse(encryption.decryptString(Buffer.from(cipher, 'base64'))) as StoredKey;
        } catch {
          throw new Error('保存的密钥不可解密，请重新填写');
        }
        if (typeof stored?.key !== 'string' || typeof stored.scope !== 'string') {
          throw new Error('保存的密钥不可解密，请重新填写');
        }
        decryptedCache.set(cipher, stored);
      }
      if (stored.scope !== scope) throw new Error('服务地址/协议已变化，请重新填写密钥');
      return stored.key;
    },
    status(id: string, scope: string) {
      validateId(id);
      try { this.get(id, scope); return { configured: true, storage: memory.has(id) ? 'session' : 'encrypted' }; }
      catch { return { configured: false, storage: 'none' }; }
    },
    remove(id: string) {
      validateId(id);
      const data = read();
      const cipher = data[id];
      delete data[id];
      write(data);
      decryptedCache.delete(cipher);
      memory.delete(id);
      return { configured: false };
    },
  };
}

export function resolveLegacyUserData(appData: string, current: string, exists = existsSync): string {
  const candidates = [current, join(appData, 'HouseholdBalanceSheet'), join(appData, 'com.householdbalancesheet.desktop')];
  return candidates.find(path => exists(join(path, 'data', 'app.db'))) ?? join(appData, 'HouseholdBalanceSheet');
}
