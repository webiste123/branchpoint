import type { Scenario } from '../types/scenario';

export interface SafeJsonResult<T = any> {
  ok: boolean;
  status: number;
  data: T | null;
  error?: string;
  isHtmlFallback?: boolean;
  isTimeout?: boolean;
  isNetworkError?: boolean;
  isAborted?: boolean;
}

export interface SafeFetchOptions extends RequestInit {
  timeoutMs?: number;
}

/**
 * Safely parses JSON responses with a connection timeout and prevents crashes like
 * "Unexpected token '<', \"<html> <he\"... is not valid JSON"
 * when static hosting (e.g. GitHub Pages) or an auth/proxy redirect returns HTML.
 */
export async function safeFetchJson<T = any>(
  input: RequestInfo | URL,
  init: SafeFetchOptions = {}
): Promise<SafeJsonResult<T>> {
  const { timeoutMs = 12000, signal: externalSignal, ...fetchInit } = init;
  const controller = new AbortController();
  let timedOut = false;

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      return { ok: false, status: 0, data: null, isAborted: true, error: 'Request cancelled.' };
    }
    externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }

  const timerId =
    timeoutMs > 0
      ? globalThis.setTimeout(() => {
          timedOut = true;
          controller.abort();
        }, timeoutMs)
      : null;

  try {
    const res = await fetch(input, { ...fetchInit, signal: controller.signal });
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
  } catch (err: any) {
    if (timedOut) {
      return {
        ok: false,
        status: 408,
        data: null,
        isTimeout: true,
        error: 'Connection to the game server timed out.',
      };
    }
    if (err?.name === 'AbortError' || externalSignal?.aborted) {
      return {
        ok: false,
        status: 0,
        data: null,
        isAborted: true,
        error: 'Request cancelled.',
      };
    }
    return {
      ok: false,
      status: 0,
      data: null,
      isNetworkError: true,
      error: err?.message || 'Unable to reach the game server.',
    };
  } finally {
    if (timerId !== null) globalThis.clearTimeout(timerId);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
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

async function runWithTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    return await Promise.race([
      promise,
      new Promise<null>((resolve) => {
        timer = globalThis.setTimeout(() => resolve(null), ms);
      }),
    ]);
  } finally {
    if (timer !== null) globalThis.clearTimeout(timer);
  }
}

async function compressDeflateRaw(bytes: Uint8Array): Promise<Uint8Array | null> {
  if (typeof CompressionStream === 'undefined' || typeof Blob === 'undefined') return null;
  try {
    const copy = new Uint8Array(bytes);
    const stream = new Blob([copy]).stream().pipeThrough(new CompressionStream('deflate-raw'));
    const buffer = await runWithTimeout(new Response(stream).arrayBuffer(), 2500);
    return buffer ? new Uint8Array(buffer) : null;
  } catch {
    return null;
  }
}

async function decompressDeflateRaw(bytes: Uint8Array): Promise<Uint8Array | null> {
  if (typeof DecompressionStream === 'undefined' || typeof Blob === 'undefined') return null;
  try {
    const copy = new Uint8Array(bytes);
    const stream = new Blob([copy]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    const buffer = await runWithTimeout(new Response(stream).arrayBuffer(), 2500);
    return buffer ? new Uint8Array(buffer) : null;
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
