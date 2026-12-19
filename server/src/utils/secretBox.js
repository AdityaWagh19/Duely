const crypto = require('crypto');

const VERSION = 'v1';
const IV_BYTES = 12;
const ALGORITHM = 'aes-256-gcm';

function deriveKey(secret) {
  if (!secret) throw new Error('Encryption secret is required');
  return crypto.createHash('sha256').update(String(secret)).digest();
}

/**
 * Encrypts a secret string with AES-256-GCM.
 * Output format: `v1:<iv base64>:<auth tag base64>:<ciphertext base64>`.
 */
function encryptSecret(plainText, secret) {
  if (typeof plainText !== 'string' || plainText.length === 0) {
    throw new Error('A non-empty string is required to encrypt');
  }
  const key = deriveKey(secret);
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const ciphertext = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [VERSION, iv.toString('base64'), tag.toString('base64'), ciphertext.toString('base64')].join(':');
}

/** Decrypts a value produced by encryptSecret. Throws on tampering or wrong secret. */
function decryptSecret(payload, secret) {
  if (typeof payload !== 'string') throw new Error('Invalid encrypted payload');
  const parts = payload.split(':');
  if (parts.length !== 4 || parts[0] !== VERSION) throw new Error('Invalid encrypted payload');
  const key = deriveKey(secret);
  const iv = Buffer.from(parts[1], 'base64');
  const tag = Buffer.from(parts[2], 'base64');
  const ciphertext = Buffer.from(parts[3], 'base64');
  if (iv.length !== IV_BYTES || tag.length !== 16) throw new Error('Invalid encrypted payload');
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
}

module.exports = { encryptSecret, decryptSecret };
