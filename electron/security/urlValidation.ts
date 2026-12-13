export interface UrlValidationResult {
  valid: boolean;
  normalizedUrl?: string;
  domain?: string;
  error?: string;
}

/**
 * Only allow normal web navigation (HTTP/HTTPS). This is used for the
 * isolated WebContentsView, external-browser handoff, and browser redirects.
 */
export function validateWebUrl(rawUrl: string): UrlValidationResult {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: false, error: 'Please enter a website URL.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: 'Invalid URL format. Include http:// or https://' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { valid: false, error: 'Only HTTP and HTTPS URLs are supported.' };
  }

  if (!parsed.hostname) {
    return { valid: false, error: 'URL must include a valid website domain.' };
  }

  return {
    valid: true,
    normalizedUrl: parsed.toString(),
    domain: parsed.hostname,
  };
}
