import crypto from 'node:crypto';

function getEncryptionKeyBuffer(): Buffer {
  const raw =
    process.env.ENCRYPTION_KEY?.trim() ||
    (process.env.NODE_ENV !== 'production'
      ? 'sm_sports_local_dev_enc_key_32chars!'
      : '');
  if (!raw || raw.length < 16) {
    throw new Error('ENCRYPTION_KEY (min 16 characters) is required for encryption.');
  }
  return crypto.createHash('sha256').update(raw).digest();
}

export function encryptSensitiveValue(plainText: string): string {
  const key = getEncryptionKeyBuffer();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `enc:v1:${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptSensitiveValue(cipherText: string): string {
  if (!cipherText.startsWith('enc:v1:')) {
    // Backwards compatibility only for legacy unencrypted dev records during transition
    return cipherText;
  }
  const parts = cipherText.split(':');
  if (parts.length !== 5) {
    throw new Error('Malformed encrypted payload');
  }
  const iv = Buffer.from(parts[2]!, 'hex');
  const tag = Buffer.from(parts[3]!, 'hex');
  const encrypted = Buffer.from(parts[4]!, 'hex');
  const key = getEncryptionKeyBuffer();
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
}
