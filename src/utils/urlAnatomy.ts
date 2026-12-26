import type { UrlAnatomyResult } from '../types';

const SUSPICIOUS_TLDS = new Set([
  'top',
  'xyz',
  'click',
  'zip',
  'mov',
  'buzz',
  'gq',
  'tk',
  'ml',
  'cf',
  'ga',
  'rest',
  'work',
  'support',
  'loan',
  'surf',
  'icu',
]);

const KNOWN_BRANDS = [
  'paypal',
  'google',
  'apple',
  'microsoft',
  'amazon',
  'netflix',
  'stripe',
  'chase',
  'citibank',
  'hdfc',
  'icici',
  'sbi',
  'whatsapp',
  'instagram',
  'linkedin',
  'dhl',
  'fedex',
  'ups',
  'usps',
  'coinbase',
  'binance',
];

const REDIRECT_KEYS = new Set(['redirect', 'next', 'url', 'return', 'returnto', 'continue', 'goto', 'target', 'dest']);

function isIpAddress(host: string): boolean {
  const ipv4 = /^(?:\d{1,3}\.){3}\d{1,3}$/;
  const ipv6 = /^\[.*\]$/;
  return ipv4.test(host) || ipv6.test(host);
}

function getRegisteredDomain(hostname: string): { subdomain: string; registeredDomain: string; tld: string } {
  if (isIpAddress(hostname)) {
    return { subdomain: '', registeredDomain: hostname, tld: 'IP literal' };
  }
  const parts = hostname.split('.').filter(Boolean);
  if (parts.length <= 2) {
    return {
      subdomain: '',
      registeredDomain: hostname,
      tld: parts[parts.length - 1] ?? '',
    };
  }

  const lastTwo = parts.slice(-2).join('.');
  const multiPartTlds = new Set(['co.uk', 'org.uk', 'gov.uk', 'co.in', 'gov.in', 'ac.in', 'com.au', 'co.jp']);
  if (multiPartTlds.has(lastTwo) && parts.length >= 3) {
    return {
      subdomain: parts.slice(0, -3).join('.'),
      registeredDomain: parts.slice(-3).join('.'),
      tld: lastTwo,
    };
  }

  return {
    subdomain: parts.slice(0, -2).join('.'),
    registeredDomain: lastTwo,
    tld: parts[parts.length - 1] ?? '',
  };
}

export function inspectUrlSafely(rawInput: string): UrlAnatomyResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      raw: '',
      valid: false,
      error: 'Enter a URL to dissect safely without visiting it.',
      scheme: '',
      hostname: '',
      registeredDomain: '',
      tld: '',
      pathname: '',
      searchParams: [],
      findings: [],
      overallRisk: 'low',
    };
  }

  const candidate = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed) ? trimmed : `https://${trimmed}`;

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return {
      raw: trimmed,
      valid: false,
      error: 'This string is not a valid URL format. Check for missing slashes or stray spaces.',
      scheme: '',
      hostname: '',
      registeredDomain: '',
      tld: '',
      pathname: '',
      searchParams: [],
      findings: [],
      overallRisk: 'medium',
    };
  }

  const scheme = parsed.protocol.replace(':', '');
  const userinfo = parsed.username || parsed.password ? `${parsed.username}${parsed.password ? `:${parsed.password}` : ''}` : undefined;
  const hostname = parsed.hostname.toLowerCase();
  const { subdomain, registeredDomain, tld } = getRegisteredDomain(hostname);

  const findings: UrlAnatomyResult['findings'] = [];

  if (scheme !== 'https' && scheme !== 'http') {
    findings.push({
      severity: 'high',
      title: `Non-web scheme (${scheme}:)`,
      detail: 'Links using unexpected schemes such as javascript:, data:, or file: should never be opened from an untrusted message.',
    });
  } else if (scheme === 'http') {
    findings.push({
      severity: 'medium',
      title: 'Unencrypted HTTP connection',
      detail: 'Traffic is not encrypted with TLS. Never submit passwords, card numbers, or personal IDs over plain HTTP.',
    });
  }

  if (userinfo) {
    findings.push({
      severity: 'high',
      title: 'Deceptive "@" user-info prefix',
      detail: `Everything before "@" ("${userinfo}") is ignored as a login hint. Your browser actually connects to "${hostname}".`,
    });
  }

  if (isIpAddress(hostname)) {
    findings.push({
      severity: 'high',
      title: 'Raw IP address instead of a domain name',
      detail: 'Reputable banks, employers, and stores almost never send customers to bare IP addresses.',
    });
  }

  if (hostname.includes('xn--')) {
    findings.push({
      severity: 'high',
      title: 'Punycode / internationalized lookalike characters',
      detail: 'This domain uses encoded non-ASCII characters (xn--), a common trick for mimicking trusted brands visually.',
    });
  }

  if (parsed.port && parsed.port !== '443' && parsed.port !== '80') {
    findings.push({
      severity: 'medium',
      title: `Unusual network port (${parsed.port})`,
      detail: 'Consumer login and payment portals normally serve traffic on standard ports 443 or 80.',
    });
  }

  const lowerSub = subdomain.toLowerCase();
  const matchedBrandInSub = KNOWN_BRANDS.find(
    (b) => lowerSub.includes(b) && !registeredDomain.toLowerCase().startsWith(`${b}.`)
  );
  if (matchedBrandInSub) {
    findings.push({
      severity: 'high',
      title: `Brand name "${matchedBrandInSub}" placed in the subdomain`,
      detail: `The true owner of this link is "${registeredDomain}", not "${matchedBrandInSub}". Attackers place trusted names to the left of the real domain to mislead quick readers.`,
    });
  }

  const subParts = subdomain ? subdomain.split('.') : [];
  if (subParts.length >= 3) {
    findings.push({
      severity: 'medium',
      title: 'Deeply nested subdomain chain',
      detail: 'Multiple dot-separated labels before the real domain are often used to push the true domain out of view on mobile screens.',
    });
  }

  if (SUSPICIOUS_TLDS.has(tld.toLowerCase())) {
    findings.push({
      severity: 'medium',
      title: `High-abuse top-level domain (.${tld})`,
      detail: `Low-cost domains ending in .${tld} are frequently registered for short-lived phishing campaigns. Verify independently.`,
    });
  }

  if ((registeredDomain.match(/-/g) ?? []).length >= 2) {
    findings.push({
      severity: 'medium',
      title: 'Multiple hyphens in registered domain',
      detail: 'Hyphen-stuffed domain names (e.g. brand-verify-security) commonly mimic official portals.',
    });
  }

  const searchParams: UrlAnatomyResult['searchParams'] = [];
  parsed.searchParams.forEach((value, key) => {
    const lk = key.toLowerCase();
    const looksRedirect = REDIRECT_KEYS.has(lk) || /^https?:\/\//i.test(value) || value.includes('%2F%2F');
    if (looksRedirect) {
      findings.push({
        severity: 'medium',
        title: `Redirect parameter "${key}" detected`,
        detail: 'This link passes another URL inside its query string, which can bounce visitors to a different website after landing.',
      });
    }
    searchParams.push({
      key,
      value,
      suspicious: looksRedirect,
      reason: looksRedirect ? 'Contains an embedded destination or redirect parameter.' : undefined,
    });
  });

  if (findings.length === 0) {
    findings.push({
      severity: 'info',
      title: 'No structural red flags spotted',
      detail: 'The URL uses HTTPS and a straightforward domain layout. Still confirm that the registered domain matches the organization you expect.',
    });
  }

  const highCount = findings.filter((f) => f.severity === 'high').length;
  const medCount = findings.filter((f) => f.severity === 'medium').length;
  const overallRisk: UrlAnatomyResult['overallRisk'] =
    highCount > 0 ? 'high' : medCount > 0 ? 'medium' : 'low';

  return {
    raw: trimmed,
    valid: true,
    scheme,
    userinfo,
    hostname,
    subdomain: subdomain || undefined,
    registeredDomain,
    tld,
    port: parsed.port || undefined,
    pathname: parsed.pathname || '/',
    searchParams,
    hash: parsed.hash || undefined,
    findings,
    overallRisk,
  };
}
