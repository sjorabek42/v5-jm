/**
 * Security utilities for Jora Messenger
 * Protects against XSS, unsafe URLs, malicious file uploads, and spam/flooding.
 */

const DANGEROUS_EXTENSIONS = new Set([
  'exe', 'bat', 'cmd', 'com', 'msi', 'scr', 'pif', 'vbs', 'vbe',
  'wsf', 'wsh', 'ps1', 'psm1', 'reg', 'inf', 'hta', 'cpl', 'jar',
  'sh', 'bash', 'zsh', 'dll', 'sys', 'drv',
]);

const SAFE_URL_PROTOCOLS = new Set(['http:', 'https:', 'mailto:', 'tel:', 'blob:']);

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Validates whether a string is a valid UUID v1-v5.
 */
export function isValidUUID(value) {
  return typeof value === 'string' && UUID_REGEX.test(value.trim());
}

/**
 * Sanitizes plain text input by stripping null bytes, bidirectional override characters,
 * and excessive control characters while preserving newlines and tabs.
 */
export function sanitizeText(input, maxLength = 8000) {
  if (typeof input !== 'string') return '';
  return input
    // Strip null bytes and invisible bidi/control spoofing characters
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u202A-\u202E\u2066-\u2069]/g, '')
    .slice(0, maxLength);
}

/**
 * Validates and sanitizes a URL to prevent javascript:, data:, vbscript: XSS vectors.
 * Returns null if the URL is unsafe or invalid.
 */
export function sanitizeUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  // Relative paths starting with / (not //) are safe
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed, window.location.origin);
    if (!SAFE_URL_PROTOCOLS.has(parsed.protocol)) {
      return null;
    }
    return parsed.href;
  } catch {
    return null;
  }
}

/**
 * Validates an uploaded/shared file for size and dangerous extensions.
 * Returns { valid: boolean, reason?: string }.
 */
export function validateUploadFile(file, maxSizeMB = 50) {
  if (!file || typeof file.size !== 'number') {
    return { valid: false, reason: 'invalid_file' };
  }

  const maxBytes = maxSizeMB * 1024 * 1024;
  if (file.size <= 0) {
    return { valid: false, reason: 'empty_file' };
  }
  if (file.size > maxBytes) {
    return { valid: false, reason: 'file_too_large', maxSizeMB };
  }

  const fileName = String(file.name || '').toLowerCase();
  const ext = fileName.includes('.') ? fileName.split('.').pop() : '';
  if (ext && DANGEROUS_EXTENSIONS.has(ext)) {
    return { valid: false, reason: 'unsafe_file_type', ext };
  }

  return { valid: true };
}

/**
 * Lightweight sliding-window client rate limiter to prevent spam/double-submits.
 */
const rateBuckets = new Map();

export function checkRateLimit(key, maxRequests = 15, windowMs = 5000) {
  const now = Date.now();
  const timestamps = rateBuckets.get(key) || [];
  const valid = timestamps.filter((t) => now - t < windowMs);

  if (valid.length >= maxRequests) {
    rateBuckets.set(key, valid);
    return false;
  }

  valid.push(now);
  rateBuckets.set(key, valid);
  return true;
}

/**
 * Sanitizes a filename before storage upload.
 */
export function sanitizeFileName(name) {
  if (typeof name !== 'string' || !name.trim()) return `file_${Date.now()}`;
  return name
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/_{2,}/g, '_')
    .slice(0, 120);
}
