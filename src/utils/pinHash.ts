/**
 * Generates a salted SHA-256 hash for a 4-to-6 digit PIN using Web Crypto API.
 * Format: "<32-char salt hex>:<64-char sha256 hex>" (97 chars total)
 * Never stores plaintext PINs in the database.
 */
function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function sha256Hex(input: string): Promise<string> {
  const encoded = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return bytesToHex(new Uint8Array(digest));
}

export async function hashPin(pin: string): Promise<string> {
  const cleanPin = pin.trim();
  if (!/^\d{4,6}$/.test(cleanPin)) {
    throw new Error('PIN ४ ते ६ अंकी असावा.');
  }
  const saltBytes = new Uint8Array(16);
  crypto.getRandomValues(saltBytes);
  const saltHex = bytesToHex(saltBytes);
  const digestHex = await sha256Hex(`${saltHex}:${cleanPin}`);
  return `${saltHex}:${digestHex}`;
}

export async function verifyPin(pin: string, storedHash: string): Promise<boolean> {
  const cleanPin = pin.trim();
  if (!storedHash || !storedHash.includes(':')) return false;
  const [saltHex, expectedHash] = storedHash.split(':');
  if (!saltHex || !expectedHash) return false;
  const actualHash = await sha256Hex(`${saltHex}:${cleanPin}`);
  if (actualHash.length !== expectedHash.length) return false;
  // Constant-time comparison
  let diff = 0;
  for (let i = 0; i < actualHash.length; i += 1) {
    diff |= actualHash.charCodeAt(i) ^ expectedHash.charCodeAt(i);
  }
  return diff === 0;
}

export function isValidMobileNumber(mobile: string): boolean {
  return /^[0-9]{10}$/.test(mobile.trim());
}

export function makeSafeId(prefix: string): string {
  const rand = new Uint8Array(6);
  crypto.getRandomValues(rand);
  return `${prefix}_${Date.now().toString(36)}_${bytesToHex(rand)}`;
}
