export const CUSTOM_SHARE_URL_STORAGE_KEY = 'pharmacy_custom_share_url_v1';

export function isAiStudioUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    const host = parsed.hostname.toLowerCase();
    return (
      host === 'aistudio.google.com' ||
      host.endsWith('.aistudio.google.com') ||
      host === 'makersuite.google.com'
    );
  } catch {
    return /aistudio\.google\.com|makersuite\.google\.com/i.test(rawUrl);
  }
}

export function isAiStudioPreviewHost(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    return host.startsWith('ais-dev-') || host.startsWith('ais-pre-');
  } catch {
    return /(?:^|\/\/)(?:ais-dev|ais-pre)-/i.test(trimmed);
  }
}

export function toStandaloneAppUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (isAiStudioUrl(parsed.toString())) {
      return '';
    }
    if (parsed.hostname.startsWith('ais-dev-')) {
      parsed.hostname = `ais-pre-${parsed.hostname.slice('ais-dev-'.length)}`;
    }
    return parsed.origin;
  } catch {
    return '';
  }
}

export function loadCustomShareUrl(): string {
  try {
    const saved = localStorage.getItem(CUSTOM_SHARE_URL_STORAGE_KEY) || '';
    if (!saved) return '';
    return toStandaloneAppUrl(saved);
  } catch {
    return '';
  }
}

export function saveCustomShareUrl(rawUrl: string): { ok: boolean; normalized: string; error?: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    try {
      localStorage.removeItem(CUSTOM_SHARE_URL_STORAGE_KEY);
    } catch {
      // Ignore storage error
    }
    return { ok: true, normalized: '' };
  }

  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  if (isAiStudioUrl(withProtocol)) {
    return {
      ok: false,
      normalized: '',
      error: 'هذا رابط تطبيق جوجل استوديو — استخدم رابط الصفحة المستقلة ليفتح في متصفح كروم مباشرة.',
    };
  }

  const normalized = toStandaloneAppUrl(withProtocol);
  if (!normalized) {
    return {
      ok: false,
      normalized: '',
      error: 'يرجى إدخال رابط موقع صحيح يبدأ بـ https://',
    };
  }

  try {
    localStorage.setItem(CUSTOM_SHARE_URL_STORAGE_KEY, normalized);
  } catch {
    // Ignore storage error
  }
  return { ok: true, normalized };
}

export function getInitialStandaloneUrl(): string {
  const custom = loadCustomShareUrl();
  if (custom) return custom;
  if (typeof window !== 'undefined') {
    const fromWindow = toStandaloneAppUrl(window.location.origin);
    if (fromWindow) return fromWindow;
    return window.location.origin;
  }
  return '';
}

export async function fetchResolvedStandaloneUrl(): Promise<string> {
  const custom = loadCustomShareUrl();
  if (custom) return custom;

  try {
    const res = await fetch('/api/app-share-url');
    if (res.ok) {
      const data = (await res.json()) as { shareUrl?: string };
      const cleaned = data.shareUrl ? toStandaloneAppUrl(data.shareUrl) : '';
      if (cleaned) return cleaned;
    }
  } catch {
    // Ignore transient fetch failure
  }

  return getInitialStandaloneUrl();
}

export function buildStandalonePageUrl(baseUrl: string, productId?: string | null): string {
  const cleanBase = toStandaloneAppUrl(baseUrl) || getInitialStandaloneUrl();
  if (!cleanBase) return '';
  try {
    const url = new URL(cleanBase);
    if (productId && productId.trim()) {
      url.searchParams.set('product', productId.trim());
    }
    return url.toString();
  } catch {
    return cleanBase;
  }
}

export function isAndroidBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Android/i.test(navigator.userAgent || '');
}

export function buildChromeLaunchHref(targetUrl: string): string {
  const clean = targetUrl.trim();
  if (!clean) return '#';
  if (isAndroidBrowser()) {
    try {
      const parsed = new URL(clean);
      const scheme = parsed.protocol.replace(':', '') || 'https';
      const hostAndPath = `${parsed.host}${parsed.pathname}${parsed.search}${parsed.hash}`;
      return `intent://${hostAndPath}#Intent;scheme=${scheme};package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(
        clean
      )};end`;
    } catch {
      return clean;
    }
  }
  return clean;
}

export function buildWhatsAppShareHref(title: string, targetUrl: string): string {
  const text = `${title}\nافتح صفحة الصيدلية مباشرة في المتصفح:\n${targetUrl}`;
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (!text) return false;
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to legacy textarea copy
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}
