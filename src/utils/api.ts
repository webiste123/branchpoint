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

/**
 * Encodes a lightweight copy of a scenario into a URL-safe string for static/offline QR links
 * (e.g. when deployed on GitHub Pages without a backend server).
 */
export function encodeScenarioForStaticShare(scenario: Scenario): {
  encoded: string | null;
  strippedCustomMedia: boolean;
} {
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
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    const base64Url = btoa(binary)
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');

    if (base64Url.length > 3600) {
      return { encoded: null, strippedCustomMedia };
    }
    return { encoded: base64Url, strippedCustomMedia };
  } catch {
    return { encoded: null, strippedCustomMedia: false };
  }
}

export function decodeScenarioFromStaticShare(encoded: string): Scenario | null {
  try {
    const padded = encoded.replace(/-/g, '+').replace(/_/g, '/');
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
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
