import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

type Encryption = {
  isEncryptionAvailable: () => boolean;
  encryptString: (value: string) => Buffer;
  decryptString: (value: Buffer) => string;
  getSelectedStorageBackend?: () => string;
};

export function createAIKeyVault(path: string, encryption: Encryption) {
  const memory = new Map<string, { key: string; scope: string }>();
  const validateId = (id: string) => {
    if (!/^[a-f0-9-]{36}$/i.test(id)) throw new Error('AI配置ID无效');
  };
  const read = (): Record<string, string> => {
    if (!existsSync(path)) return {};
    try { return JSON.parse(readFileSync(path, 'utf8')) as Record<string, string>; }
    catch { throw new Error('密钥存储文件损坏，请重新配置'); }
  };
  const write = (data: Record<string, string>) => {
    mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
    writeFileSync(`${path}.tmp`, JSON.stringify(data), { mode: 0o600 });
    renameSync(`${path}.tmp`, path);
  };
  const encrypted = () => encryption.isEncryptionAvailable() && encryption.getSelectedStorageBackend?.() !== 'basic_text';
  return {
    save(id: string, key: string, scope: string) {
      validateId(id);
      if (!key.trim() || key.length > 8192 || /[\r\n]/.test(key)) throw new Error('API Key格式无效');
      if (!encrypted()) {
        memory.set(id, { key: key.trim(), scope });
        return { configured: true, storage: 'session' };
      }
      const data = read();
      data[id] = encryption.encryptString(JSON.stringify({ key: key.trim(), scope })).toString('base64');
      write(data);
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
      let stored: { key: string; scope: string };
      try { stored = JSON.parse(encryption.decryptString(Buffer.from(cipher, 'base64'))) as { key: string; scope: string }; }
      catch { throw new Error('保存的密钥不可解密，请重新填写'); }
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
      delete data[id];
      memory.delete(id);
      write(data);
      return { configured: false };
    },
  };
}

export function resolveLegacyUserData(appData: string, current: string, exists = existsSync): string {
  const candidates = [current, join(appData, 'HouseholdBalanceSheet'), join(appData, 'com.householdbalancesheet.desktop')];
  return candidates.find(path => exists(join(path, 'data', 'app.db'))) ?? join(appData, 'HouseholdBalanceSheet');
}
