import { decryptFile, encryptFile, fromBase64, toBase64, unwrapKey } from '@/features/dossiers/lib/file-crypto';
import { masterKey, sealKey } from '@/features/dossiers/server/dossier-files';

/**
 * Text kept encrypted in a column (ADR 0007's envelope, for a string): its own
 * AES-256-GCM key, wrapped by DOSSIER_FILES_KEY. Stored as
 * `v1.<wrapped key>.<iv>.<ciphertext>`, all base64. Server only.
 */
const VERSION = 'v1';

export async function sealText(plain: string): Promise<string> {
  const bytes = new TextEncoder().encode(plain);
  const { ciphertext, key, iv } = await encryptFile(bytes.buffer as ArrayBuffer);
  return [VERSION, await sealKey(key), iv, toBase64(new Uint8Array(ciphertext))].join('.');
}

/** Reverses `sealText`; throws when the value was tampered with or isn't sealed. */
export async function openText(sealed: string): Promise<string> {
  const [version, wrapped, iv, data] = sealed.split('.');
  if (version !== VERSION || !wrapped || !iv || !data) throw new Error('not_sealed');
  const plain = await decryptFile(fromBase64(data).buffer, await unwrapKey(wrapped, masterKey()), iv);
  return new TextDecoder().decode(plain);
}

/** Seals a JSON value. */
export const sealJson = (value: unknown): Promise<string> => sealText(JSON.stringify(value));

/** Opens a sealed JSON value and checks it; null when absent or unreadable. */
export async function openJson<T>(sealed: string | null, parse: (value: unknown) => T | null): Promise<T | null> {
  if (!sealed) return null;
  try {
    return parse(JSON.parse(await openText(sealed)));
  } catch {
    return null;
  }
}
