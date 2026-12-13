import { describe, it, expect } from 'vitest';
import { validateWebUrl } from '../electron/security/urlValidation';
import {
  parseLrcLyrics,
  formatDuration,
  formatBytes,
  getAudioStreamUrl,
} from '../src/utils/format';

describe('Web Player URL validation', () => {
  it('validates HTTP and HTTPS URLs and extracts domain', () => {
    const res = validateWebUrl('https://vimeo.com/123456');
    expect(res.valid).toBe(true);
    expect(res.domain).toBe('vimeo.com');
    expect(res.normalizedUrl).toBe('https://vimeo.com/123456');

    const httpRes = validateWebUrl('http://example.org/media.mp4');
    expect(httpRes.valid).toBe(true);
    expect(httpRes.domain).toBe('example.org');
  });

  it('rejects non-HTTP(S) and malformed URLs', () => {
    expect(validateWebUrl('').valid).toBe(false);
    expect(validateWebUrl('not a url').valid).toBe(false);
    expect(validateWebUrl('ftp://example.com/file.mp4').valid).toBe(false);
    expect(validateWebUrl('javascript:alert(1)').valid).toBe(false);
    expect(validateWebUrl('file:///C:/Windows/win.ini').valid).toBe(false);
  });
});

describe('Lyrics, Duration, Byte & media URL formatting utilities', () => {
  it('parses synced LRC timestamps', () => {
    const lines = parseLrcLyrics('[00:05.50]First line\n[01:10.00]Second line');
    expect(lines.length).toBe(2);
    expect(lines[0]).toEqual({ time: 5.5, text: 'First line' });
    expect(lines[1]).toEqual({ time: 70, text: 'Second line' });
  });

  it('formats durations cleanly', () => {
    expect(formatDuration(0)).toBe('0:00');
    expect(formatDuration(65)).toBe('1:05');
    expect(formatDuration(3661)).toBe('1:01:01');
  });

  it('formats byte sizes cleanly', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(1024)).toBe('1.0 KB');
    expect(formatBytes(1048576)).toBe('1.0 MB');
  });

  it('encodes local media paths for the privileged streaming protocol', () => {
    expect(getAudioStreamUrl('C:\\Music\\A B.mp3')).toBe(
      'sonora-media://local?path=C%3A%5CMusic%5CA%20B.mp3'
    );
    expect(getAudioStreamUrl(null)).toBeNull();
  });
});
