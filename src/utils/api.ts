import type { Scenario } from '../types/scenario';

export interface SafeJsonResult<T = any> {
  ok: boolean;
  status: number;
  data: T | null;
  error?: string;
  isHtmlFallback?: boolean;
}

/**
 * Safely parses JSON responses and prevents crashes like
 * "Unexpected token '<', \"<html> <he\"... is not valid JSON"
 * when static hosting (e.g. GitHub Pages) or an auth/proxy redirect returns HTML.
 */
export async function safeFetchJson<T = any>(
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<SafeJsonResult<T>> {
  const res = await fetch(input, init);
  const rawText = await res.text();
  const trimmed = rawText.trim();
  const contentType = res.headers.get('content-type') || '';

  const looksLikeHtml =
    trimmed.startsWith('<') ||
    contentType.toLowerCase().includes('text/html');

  if (looksLikeHtml) {
    return {
      ok: false,
      status: res.status,
      data: null,
      isHtmlFallback: true,
      error:
        'Live hosting API is unavailable on this static host (the server returned an HTML page instead of JSON).',
    };
  }

  if (!trimmed) {
    return {
      ok: res.ok,
      status: res.status,
      data: null,
      error: res.ok ? undefined : `Request failed (${res.status})`,
    };
  }

  try {
    const parsed = JSON.parse(trimmed) as T & { error?: string };
    return {
      ok: res.ok,
      status: res.status,
      data: parsed,
      error: res.ok ? undefined : parsed?.error || `Request failed (${res.status})`,
    };
  } catch {
    return {
      ok: false,
      status: res.status,
      data: null,
      error: `Invalid response from server (${res.status}).`,
    };
  }
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(str: string): Uint8Array {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function compressDeflateRaw(bytes: Uint8Array): Promise<Uint8Array | null> {
  if (typeof CompressionStream === 'undefined') return null;
  try {
    const cs = new CompressionStream('deflate-raw');
    const writer = cs.writable.getWriter();
    await writer.write(new Uint8Array(bytes));
    await writer.close();
    const buffer = await new Response(cs.readable).arrayBuffer();
    return new Uint8Array(buffer);
  } catch {
    return null;
  }
}

async function decompressDeflateRaw(bytes: Uint8Array): Promise<Uint8Array | null> {
  if (typeof DecompressionStream === 'undefined') return null;
  try {
    const ds = new DecompressionStream('deflate-raw');
    const writer = ds.writable.getWriter();
    await writer.write(new Uint8Array(bytes));
    await writer.close();
    const buffer = await new Response(ds.readable).arrayBuffer();
    return new Uint8Array(buffer);
  } catch {
    return null;
  }
}

/**
 * Encodes a lightweight copy of a scenario into a URL-safe string for static/offline share links
 * (e.g. when deployed on GitHub Pages without a backend server). Uses deflate-raw compression.
 */
export async function encodeScenarioForStaticShare(scenario: Scenario): Promise<{
  encoded: string | null;
  strippedCustomMedia: boolean;
}> {
  try {
    const cleanCopy: Scenario = JSON.parse(JSON.stringify(scenario));
    let strippedCustomMedia = false;

    const stripAvatarUploads = (av: any) => {
      if (!av) return;
      if (av.customImageUrl?.startsWith('data:')) {
        delete av.customImageUrl;
        strippedCustomMedia = true;
      }
      if (av.expressionImages) {
        delete av.expressionImages;
        strippedCustomMedia = true;
      }
    };

    stripAvatarUploads(cleanCopy.playerCharacter);
    cleanCopy.npcs.forEach((n) => stripAvatarUploads(n.avatar));
    Object.values(cleanCopy.nodes).forEach((node) => {
      if (node.customBackdropUrl?.startsWith('data:')) {
        delete node.customBackdropUrl;
        strippedCustomMedia = true;
      }
    });
    if (cleanCopy.certificate?.templateImageUrl?.startsWith('data:')) {
      delete cleanCopy.certificate.templateImageUrl;
      strippedCustomMedia = true;
    }

    const json = JSON.stringify(cleanCopy);
    const bytes = new TextEncoder().encode(json);
    const compressed = await compressDeflateRaw(bytes);
    if (compressed && compressed.length < bytes.length) {
      return {
        encoded: `z_${bytesToBase64Url(compressed)}`,
        strippedCustomMedia,
      };
    }

    return {
      encoded: bytesToBase64Url(bytes),
      strippedCustomMedia,
    };
  } catch {
    return { encoded: null, strippedCustomMedia: false };
  }
}

export async function decodeScenarioFromStaticShare(encoded: string): Promise<Scenario | null> {
  try {
    let bytes: Uint8Array;
    if (encoded.startsWith('z_')) {
      const compressedBytes = base64UrlToBytes(encoded.slice(2));
      const decompressed = await decompressDeflateRaw(compressedBytes);
      if (!decompressed) return null;
      bytes = decompressed;
    } else {
      bytes = base64UrlToBytes(encoded);
    }
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json);
    if (parsed && parsed.nodes && parsed.startNodeId) {
      return parsed as Scenario;
    }
    return null;
  } catch {
    return null;
  }
}
