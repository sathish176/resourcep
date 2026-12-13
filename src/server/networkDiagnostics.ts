import crypto from 'crypto';
import dns from 'dns/promises';
import http from 'http';
import http2 from 'http2';
import https from 'https';
import net from 'net';
import type { TLSSocket } from 'tls';
import type {
  DiagnosticStatus,
  DnsFlowStage,
  DnsPerformanceResult,
  DnsRecordEntry,
  DnsRecordType,
  DnsResolutionResult,
  FirewallCheckItem,
  FirewallTestResult,
  InboundOutboundCheck,
  NetworkAdminConfig,
  NetworkAdminOverview,
  NetworkDashboardSummary,
  NetworkUserActivity,
  PortProbeResult,
  ResolverComparisonItem,
  SavedNetworkTest,
  SavedNetworkTestKind,
  SecurityConfigurationOverview,
  SecurityEventLog,
  SecurityHeaderCheck,
} from '../types/network.ts';
import { ALL_DNS_RECORD_TYPES } from '../types/network.ts';
import type { StudentUser } from '../types/index.ts';

export const ALLOWED_PORT_CATALOG: Record<number, string> = {
  21: 'FTP',
  22: 'SSH',
  25: 'SMTP',
  53: 'DNS',
  80: 'HTTP',
  110: 'POP3',
  143: 'IMAP',
  443: 'HTTPS',
  465: 'SMTPS',
  587: 'SMTP Submission',
  993: 'IMAPS',
  995: 'POP3S',
  3306: 'MySQL',
  5432: 'PostgreSQL',
  6379: 'Redis',
  8080: 'HTTP Alt',
  8443: 'HTTPS Alt',
};

interface ExecutionMetricEntry {
  id: string;
  kind: SavedNetworkTestKind;
  userEmail: string;
  userName: string;
  department: string;
  target: string;
  status: DiagnosticStatus;
  latencyMs: number | null;
  connectivityOk: boolean;
  createdAt: string;
}

interface DiagnosticsStore {
  config: NetworkAdminConfig;
  savedTests: SavedNetworkTest[];
  executions: ExecutionMetricEntry[];
  securityEvents: SecurityEventLog[];
}

function nowIso(): string {
  return new Date().toISOString();
}

function createDefaultStore(): DiagnosticsStore {
  return {
    config: {
      allowedPorts: [80, 443, 53, 22, 25, 587, 993, 8080, 8443],
      probeTimeoutMs: 4000,
      maxPortsPerTest: 5,
      rateLimitPerMinute: 24,
    },
    savedTests: [],
    executions: [],
    securityEvents: [],
  };
}

let store: DiagnosticsStore = createDefaultStore();

function persistStore() {
  // In-memory diagnostics buffer; saved history is persisted in Firestore on the client.
}

export function logSecurityEvent(params: {
  userEmail: string;
  target: string;
  eventType: SecurityEventLog['eventType'];
  severity: SecurityEventLog['severity'];
  detail: string;
}) {
  store.securityEvents = [
    {
      id: `sec-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      timestamp: nowIso(),
      userEmail: params.userEmail,
      target: params.target.slice(0, 120),
      eventType: params.eventType,
      severity: params.severity,
      detail: params.detail.slice(0, 300),
    },
    ...store.securityEvents,
  ].slice(0, 500);
  persistStore();
}

// --- Sliding-window Rate Limiter ---
const rateBuckets = new Map<string, number[]>();

export function checkProbeRateLimit(userEmail: string, target: string): { allowed: boolean; retryAfterSec?: number } {
  const key = userEmail.trim().toLowerCase();
  const now = Date.now();
  const windowMs = 60_000;
  const maxReqs = store.config.rateLimitPerMinute;
  const history = (rateBuckets.get(key) || []).filter((ts) => now - ts < windowMs);
  if (history.length >= maxReqs) {
    const oldest = history[0] || now;
    const retryAfterSec = Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000));
    logSecurityEvent({
      userEmail: key,
      target,
      eventType: 'RATE_LIMITED',
      severity: 'MEDIUM',
      detail: `Rate limit reached (${maxReqs} probes/min).`,
    });
    return { allowed: false, retryAfterSec };
  }
  history.push(now);
  rateBuckets.set(key, history);
  return { allowed: true };
}

// --- SSRF, Internal IP & DNS Rebinding Protection ---
function ipv4ToInt(ip: string): number | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  let num = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const oct = Number(part);
    if (oct < 0 || oct > 255) return null;
    num = (num << 8) | oct;
  }
  return num >>> 0;
}

function inCidr4(ipInt: number, base: string, prefix: number): boolean {
  const baseInt = ipv4ToInt(base);
  if (baseInt === null) return false;
  const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
  return (ipInt & mask) === (baseInt & mask);
}

export function isPrivateOrReservedIp(ipRaw: string): boolean {
  const clean = ipRaw.trim().toLowerCase().split('%')[0];
  const ipVersion = net.isIP(clean);
  if (ipVersion === 4) {
    const ipInt = ipv4ToInt(clean);
    if (ipInt === null) return true;
    const blockedRanges: Array<[string, number]> = [
      ['0.0.0.0', 8],
      ['10.0.0.0', 8],
      ['100.64.0.0', 10], // CGNAT
      ['127.0.0.0', 8], // Loopback
      ['169.254.0.0', 16], // Link-local / Cloud metadata
      ['172.16.0.0', 12],
      ['192.0.0.0', 24],
      ['192.0.2.0', 24], // TEST-NET-1
      ['192.88.99.0', 24],
      ['192.168.0.0', 16],
      ['198.18.0.0', 15], // Benchmarking
      ['198.51.100.0', 24], // TEST-NET-2
      ['203.0.113.0', 24], // TEST-NET-3
      ['224.0.0.0', 4], // Multicast
      ['240.0.0.0', 4], // Reserved
    ];
    return blockedRanges.some(([cidr, bits]) => inCidr4(ipInt, cidr, bits));
  }

  if (ipVersion === 6) {
    if (clean === '::' || clean === '::1') return true;
    // IPv4-mapped IPv6 e.g. ::ffff:127.0.0.1 or ::ffff:7f00:1
    if (clean.startsWith('::ffff:')) {
      const tail = clean.slice(7);
      if (net.isIPv4(tail)) {
        return isPrivateOrReservedIp(tail);
      }
      const hexParts = tail.split(':');
      if (hexParts.length === 2) {
        const hi = parseInt(hexParts[0], 16);
        const lo = parseInt(hexParts[1], 16);
        if (Number.isFinite(hi) && Number.isFinite(lo)) {
          const ipv4 = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
          return isPrivateOrReservedIp(ipv4);
        }
      }
      return true;
    }
    const expanded = expandIpv6(clean);
    if (!expanded) return true;
    const firstWord = parseInt(expanded.slice(0, 4), 16);
    if (expanded === '00000000000000000000000000000000' || expanded === '00000000000000000000000000000001') {
      return true;
    }
    // fc00::/7 (Unique Local Address)
    if ((firstWord & 0xfe00) === 0xfc00) return true;
    // fe80::/10 (Link-Local)
    if ((firstWord & 0xffc0) === 0xfe80) return true;
    // ff00::/8 (Multicast)
    if ((firstWord & 0xff00) === 0xff00) return true;
    // 2001:db8::/32 (Documentation)
    if (expanded.startsWith('20010db8')) return true;
    // 64:ff9b::/96 (NAT64)
    if (expanded.startsWith('0064ff9b0000000000000000')) return true;
    return false;
  }

  return true;
}

function expandIpv6(ip: string): string | null {
  try {
    const [head, tail] = ip.split('::');
    if (ip.split('::').length > 2) return null;
    const headParts = head ? head.split(':').filter(Boolean) : [];
    const tailParts = tail ? tail.split(':').filter(Boolean) : [];
    const missing = 8 - (headParts.length + tailParts.length);
    if (missing < 0) return null;
    const full = [...headParts, ...Array(missing).fill('0'), ...tailParts];
    if (full.length !== 8) return null;
    return full.map((g) => g.padStart(4, '0')).join('');
  } catch {
    return null;
  }
}

export class TargetSecurityError extends Error {
  code: 'INVALID_TARGET' | 'SSRF_BLOCKED';
  constructor(code: 'INVALID_TARGET' | 'SSRF_BLOCKED', message: string) {
    super(message);
    this.code = code;
  }
}

export function normalizeTargetHost(rawInput: string, allowRawIp = false): string {
  const raw = String(rawInput || '').trim();
  if (!raw || raw.length > 253) {
    throw new TargetSecurityError('INVALID_TARGET', 'Please enter a valid public domain or hostname.');
  }
  if (/[\s\u0000-\u001f<>'"\\]/.test(raw)) {
    throw new TargetSecurityError('INVALID_TARGET', 'Hostname contains unsupported characters.');
  }

  let candidate = raw;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(candidate)) {
    let parsed: URL;
    try {
      parsed = new URL(candidate);
    } catch {
      throw new TargetSecurityError('INVALID_TARGET', 'Invalid URL format. Enter a hostname like psgitech.ac.in.');
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new TargetSecurityError('SSRF_BLOCKED', `Blocked unsupported scheme (${parsed.protocol}).`);
    }
    if (parsed.username || parsed.password) {
      throw new TargetSecurityError('SSRF_BLOCKED', 'URLs containing embedded credentials are not permitted.');
    }
    candidate = parsed.hostname;
  } else {
    if (candidate.includes('@')) {
      throw new TargetSecurityError('SSRF_BLOCKED', 'Hostnames containing @ credentials are not permitted.');
    }
    candidate = candidate.split('/')[0].split('?')[0].split('#')[0];
    if (net.isIP(candidate) === 0 && candidate.includes(':')) {
      candidate = candidate.split(':')[0];
    }
  }

  candidate = candidate.replace(/\.+$/, '').toLowerCase();
  if (!candidate) {
    throw new TargetSecurityError('INVALID_TARGET', 'Hostname cannot be empty.');
  }

  const forbiddenNames = ['localhost', 'ip6-localhost', 'ip6-loopback', 'metadata.google.internal', 'metadata'];
  if (
    forbiddenNames.includes(candidate) ||
    candidate.endsWith('.local') ||
    candidate.endsWith('.internal') ||
    candidate.endsWith('.localhost') ||
    candidate.endsWith('.lan') ||
    candidate.endsWith('.home')
  ) {
    throw new TargetSecurityError(
      'SSRF_BLOCKED',
      `Blocked restricted internal/local target "${candidate}". Only authorized public targets are allowed.`
    );
  }

  const ipType = net.isIP(candidate);
  if (ipType !== 0) {
    if (isPrivateOrReservedIp(candidate)) {
      throw new TargetSecurityError(
        'SSRF_BLOCKED',
        `Blocked private, loopback, link-local, or reserved IP address "${candidate}".`
      );
    }
    if (!allowRawIp) {
      return candidate;
    }
    return candidate;
  }

  // Domain syntax check
  if (!candidate.includes('.') || candidate.length > 253) {
    throw new TargetSecurityError('INVALID_TARGET', 'Please enter a valid fully-qualified public domain name (e.g. psgitech.ac.in).');
  }
  const labels = candidate.split('.');
  for (const label of labels) {
    if (!label || label.length > 63 || !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)) {
      throw new TargetSecurityError('INVALID_TARGET', `Invalid domain label "${label}".`);
    }
  }
  const tld = labels[labels.length - 1];
  if (/^\d+$/.test(tld)) {
    throw new TargetSecurityError('INVALID_TARGET', 'Domain TLD cannot be purely numeric.');
  }

  return candidate;
}

async function resolveAndValidatePublicIps(
  host: string,
  userEmail: string
): Promise<Array<{ address: string; family: 4 | 6 }>> {
  const literalType = net.isIP(host);
  if (literalType === 4 || literalType === 6) {
    if (isPrivateOrReservedIp(host)) {
      logSecurityEvent({
        userEmail,
        target: host,
        eventType: 'SSRF_BLOCKED',
        severity: 'HIGH',
        detail: `Blocked probe targeting non-public IP ${host}.`,
      });
      throw new TargetSecurityError('SSRF_BLOCKED', `Target IP ${host} is in a blocked private or reserved network range.`);
    }
    return [{ address: host, family: literalType }];
  }

  let resolved: Array<{ address: string; family: number }>;
  try {
    resolved = await dns.lookup(host, { all: true });
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code || 'ENOTFOUND';
    throw new Error(`DNS resolution failed for ${host} (${code}).`);
  }

  if (!resolved || resolved.length === 0) {
    throw new Error(`No public IP addresses resolved for ${host}.`);
  }

  for (const rec of resolved) {
    if (isPrivateOrReservedIp(rec.address)) {
      logSecurityEvent({
        userEmail,
        target: host,
        eventType: 'SSRF_BLOCKED',
        severity: 'HIGH',
        detail: `DNS resolution for ${host} returned blocked non-public IP (${rec.address}).`,
      });
      throw new TargetSecurityError(
        'SSRF_BLOCKED',
        `Target ${host} resolved to a non-public IP address (${rec.address}) and was blocked by security policy.`
      );
    }
  }

  // Prefer IPv4 first when available for stable TCP/HTTP reachability inside cloud containers
  const sorted = [...resolved].sort((a, b) => a.family - b.family);
  return sorted.map((r) => ({ address: r.address, family: r.family === 6 ? 6 : 4 }));
}

function pinnedLookup(pinnedIp: string, pinnedFamily: 4 | 6) {
  return ((
    _hostname: string,
    options: { all?: boolean } | ((err: NodeJS.ErrnoException | null, address: string | Array<{ address: string; family: number }>, family?: number) => void),
    maybeCb?: (err: NodeJS.ErrnoException | null, address: string | Array<{ address: string; family: number }>, family?: number) => void
  ) => {
    const cb = typeof options === 'function' ? options : maybeCb;
    const opts = typeof options === 'function' ? {} : options || {};
    if (!cb) return;
    if (opts.all) {
      cb(null, [{ address: pinnedIp, family: pinnedFamily }]);
    } else {
      cb(null, pinnedIp, pinnedFamily);
    }
  }) as unknown as typeof import('dns').lookup;
}

// --- Safe TCP Port Reachability Check ---
async function probeTcpPort(
  pinnedIp: string,
  port: number,
  timeoutMs: number
): Promise<PortProbeResult> {
  const service = ALLOWED_PORT_CATALOG[port] || `Port ${port}`;
  const start = performance.now();

  return new Promise((resolve) => {
    const socket = net.createConnection({ host: pinnedIp, port, timeout: timeoutMs });
    let settled = false;

    const finish = (status: DiagnosticStatus, detail: string) => {
      if (settled) return;
      settled = true;
      const elapsed = Math.round(performance.now() - start);
      socket.destroy();
      resolve({ port, service, status, latencyMs: elapsed, detail });
    };

    socket.on('connect', () => {
      finish('PASS', `TCP handshake succeeded on ${service} (${port}).`);
    });

    socket.on('timeout', () => {
      finish('WARNING', `Connection timed out after ${timeoutMs}ms (filtered or high latency).`);
    });

    socket.on('error', (err: NodeJS.ErrnoException) => {
      if (err.code === 'ECONNREFUSED') {
        finish('BLOCKED', `Connection refused by host or firewall on port ${port}.`);
      } else if (err.code === 'EHOSTUNREACH' || err.code === 'ENETUNREACH') {
        finish('BLOCKED', `Network/host unreachable (${err.code}).`);
      } else {
        finish('WARNING', `Probe error: ${err.code || err.message}`);
      }
    });
  });
}

// --- Safe HTTP / HTTPS Probe (Pinned IP, No Redirect Following) ---
interface HttpProbeOutput {
  reachable: boolean;
  statusCode: number | null;
  statusMessage: string;
  latencyMs: number | null;
  redirectLocation: string | null;
  headers: Record<string, string>;
  tlsProtocol: string | null;
  tlsAuthorized: boolean | null;
  certSubject: string | null;
  certValidTo: string | null;
  error?: string;
}

async function probeHttpOrHttps(
  protocol: 'http:' | 'https:',
  host: string,
  pinnedIp: string,
  pinnedFamily: 4 | 6,
  timeoutMs: number
): Promise<HttpProbeOutput> {
  const start = performance.now();
  return new Promise((resolve) => {
    const client = protocol === 'https:' ? https : http;
    let settled = false;

    const req = client.request(
      {
        hostname: host,
        port: protocol === 'https:' ? 443 : 80,
        path: '/',
        method: 'HEAD',
        timeout: timeoutMs,
        servername: protocol === 'https:' && net.isIP(host) === 0 ? host : undefined,
        lookup: pinnedLookup(pinnedIp, pinnedFamily),
        headers: {
          'User-Agent': 'RE-SOURCE-Network-Diagnostics/1.0',
          Accept: '*/*',
        },
      },
      (res) => {
        if (settled) return;
        settled = true;
        const latencyMs = Math.round(performance.now() - start);
        const flatHeaders: Record<string, string> = {};
        for (const [k, v] of Object.entries(res.headers)) {
          if (typeof v === 'string') flatHeaders[k.toLowerCase()] = v;
          else if (Array.isArray(v)) flatHeaders[k.toLowerCase()] = v.join('; ');
        }

        let tlsProtocol: string | null = null;
        let tlsAuthorized: boolean | null = null;
        let certSubject: string | null = null;
        let certValidTo: string | null = null;

        if (protocol === 'https:') {
          const tlsSock = res.socket as TLSSocket;
          if (tlsSock && typeof tlsSock.getProtocol === 'function') {
            tlsProtocol = tlsSock.getProtocol() || null;
            tlsAuthorized = Boolean(tlsSock.authorized);
            const cert = tlsSock.getPeerCertificate();
            if (cert && cert.subject) {
              const rawCn = cert.subject.CN;
              certSubject = Array.isArray(rawCn) ? rawCn.join(', ') : rawCn || JSON.stringify(cert.subject);
            }
            if (cert && cert.valid_to) {
              certValidTo = cert.valid_to;
            }
          }
        }

        res.resume();
        resolve({
          reachable: true,
          statusCode: res.statusCode ?? null,
          statusMessage: res.statusMessage || '',
          latencyMs,
          redirectLocation: flatHeaders.location || null,
          headers: flatHeaders,
          tlsProtocol,
          tlsAuthorized,
          certSubject,
          certValidTo,
        });
      }
    );

    req.on('timeout', () => {
      if (settled) return;
      settled = true;
      req.destroy();
      resolve({
        reachable: false,
        statusCode: null,
        statusMessage: 'Timeout',
        latencyMs: Math.round(performance.now() - start),
        redirectLocation: null,
        headers: {},
        tlsProtocol: null,
        tlsAuthorized: null,
        certSubject: null,
        certValidTo: null,
        error: `Timed out after ${timeoutMs}ms`,
      });
    });

    req.on('error', (err: NodeJS.ErrnoException) => {
      if (settled) return;
      settled = true;
      resolve({
        reachable: false,
        statusCode: null,
        statusMessage: err.code || 'Error',
        latencyMs: Math.round(performance.now() - start),
        redirectLocation: null,
        headers: {},
        tlsProtocol: null,
        tlsAuthorized: null,
        certSubject: null,
        certValidTo: null,
        error: err.message,
      });
    });

    req.end();
  });
}

function recordExecutionMetric(entry: ExecutionMetricEntry) {
  store.executions = [entry, ...store.executions].slice(0, 1000);
  persistStore();
}

export async function runFirewallDiagnostic(params: {
  target: string;
  ports?: number[];
  user: StudentUser;
}): Promise<FirewallTestResult> {
  const { user } = params;
  const normalizedHost = normalizeTargetHost(params.target);

  // Sanitize ports strictly against Admin allowlist & cap maxPortsPerTest
  const allowedSet = new Set(store.config.allowedPorts);
  const requestedPorts = Array.isArray(params.ports) && params.ports.length > 0 ? params.ports : [443, 80];
  const filteredPorts = Array.from(
    new Set(
      requestedPorts
        .map((p) => Number(p))
        .filter((p) => Number.isInteger(p) && allowedSet.has(p))
    )
  ).slice(0, store.config.maxPortsPerTest);

  if (filteredPorts.length === 0) {
    filteredPorts.push(443, 80);
  }

  const timeoutMs = store.config.probeTimeoutMs;
  const startedAt = performance.now();
  const ips = await resolveAndValidatePublicIps(normalizedHost, user.email);
  const primary = ips[0];

  const [portResults, httpProbe, httpsProbe] = await Promise.all([
    Promise.all(filteredPorts.map((port) => probeTcpPort(primary.address, port, timeoutMs))),
    probeHttpOrHttps('http:', normalizedHost, primary.address, primary.family, timeoutMs),
    probeHttpOrHttps('https:', normalizedHost, primary.address, primary.family, timeoutMs),
  ]);

  const totalLatencyMs = Math.round(performance.now() - startedAt);
  const openPortsCount = portResults.filter((p) => p.status === 'PASS').length;
  const blockedPortsCount = portResults.filter((p) => p.status === 'BLOCKED').length;

  const httpsStatus: DiagnosticStatus = httpsProbe.reachable
    ? httpsProbe.tlsAuthorized === false
      ? 'WARNING'
      : 'PASS'
    : httpProbe.reachable
    ? 'WARNING'
    : 'BLOCKED';

  const httpStatus: DiagnosticStatus = httpProbe.reachable
    ? httpProbe.statusCode && httpProbe.statusCode >= 300 && httpProbe.statusCode < 400
      ? 'PASS'
      : 'WARNING'
    : 'BLOCKED';

  const connectivityStatus: DiagnosticStatus =
    httpsProbe.reachable || httpProbe.reachable || openPortsCount > 0
      ? 'PASS'
      : blockedPortsCount > 0
      ? 'BLOCKED'
      : 'WARNING';

  const maxObservedMs = Math.max(
    httpsProbe.latencyMs || 0,
    httpProbe.latencyMs || 0,
    ...portResults.map((p) => p.latencyMs || 0)
  );
  const timeoutTestStatus: DiagnosticStatus =
    maxObservedMs === 0
      ? 'WARNING'
      : maxObservedMs >= timeoutMs
      ? 'WARNING'
      : maxObservedMs < timeoutMs * 0.75
      ? 'PASS'
      : 'WARNING';

  const firewallStatus: DiagnosticStatus =
    httpsProbe.reachable || openPortsCount > 0
      ? blockedPortsCount > 0 && openPortsCount > 0
        ? 'WARNING'
        : 'PASS'
      : 'BLOCKED';

  const checks: FirewallCheckItem[] = [
    {
      id: 'fw-egress-policy',
      name: 'Authorized Target Policy Check',
      category: 'Rule',
      status: 'PASS',
      detail: `Target "${normalizedHost}" verified as public unicast (${ips.map((i) => i.address).join(', ')}). Private/internal ranges blocked.`,
      latencyMs: 1,
      endpoint: normalizedHost,
    },
    {
      id: 'fw-status',
      name: 'Firewall Status Checker',
      category: 'Firewall',
      status: firewallStatus,
      detail:
        firewallStatus === 'PASS'
          ? `Edge perimeter reachable on ${openPortsCount}/${portResults.length} tested service ports.`
          : firewallStatus === 'WARNING'
          ? `Partial filtering detected (${openPortsCount} reachable, ${blockedPortsCount} refused/filtered).`
          : 'Tested service ports did not accept outbound connections from diagnostics server.',
      latencyMs: httpsProbe.latencyMs ?? portResults[0]?.latencyMs ?? totalLatencyMs,
      endpoint: primary.address,
    },
    {
      id: 'fw-https',
      name: 'HTTPS & TLS Connectivity Test',
      category: 'HTTP/TLS',
      status: httpsStatus,
      detail: httpsProbe.reachable
        ? `HTTP ${httpsProbe.statusCode} · ${httpsProbe.tlsProtocol || 'TLS'} (${httpsProbe.tlsAuthorized ? 'Trusted Cert' : 'Cert Warning'})`
        : `HTTPS unreachable (${httpsProbe.error || 'Connection blocked'})`,
      latencyMs: httpsProbe.latencyMs,
      endpoint: `https://${normalizedHost}:443`,
    },
    {
      id: 'fw-http',
      name: 'HTTP (Port 80) Connectivity Test',
      category: 'HTTP/TLS',
      status: httpStatus,
      detail: httpProbe.reachable
        ? `HTTP ${httpProbe.statusCode}${httpProbe.redirectLocation ? ` → ${httpProbe.redirectLocation}` : ' (Cleartext HTTP active)'}`
        : `HTTP port 80 closed or blocked (${httpProbe.error || 'No response'})`,
      latencyMs: httpProbe.latencyMs,
      endpoint: `http://${normalizedHost}:80`,
    },
    {
      id: 'fw-accessibility',
      name: 'Network Accessibility Test',
      category: 'Connectivity',
      status: connectivityStatus,
      detail:
        connectivityStatus === 'PASS'
          ? `DNS + TCP/HTTP reachability confirmed to ${primary.address} in ${httpsProbe.latencyMs ?? portResults[0]?.latencyMs ?? totalLatencyMs}ms.`
          : `Unable to verify TCP/HTTP accessibility to ${primary.address}.`,
      latencyMs: httpsProbe.latencyMs ?? totalLatencyMs,
      endpoint: primary.address,
    },
    {
      id: 'fw-timeout',
      name: 'Connection Timeout Test',
      category: 'Timeout',
      status: timeoutTestStatus,
      detail: `Max probe response ${maxObservedMs}ms against ${timeoutMs}ms threshold.`,
      latencyMs: maxObservedMs,
    },
    {
      id: 'fw-host-rules',
      name: 'Target Host OS Firewall Rule Inspection',
      category: 'Rule',
      status: 'NOT TESTED',
      detail: 'External host OS/iptables/cloud firewall rule tables require authorized host-level access and cannot be inspected remotely.',
      latencyMs: null,
    },
  ];

  const inboundOutbound: InboundOutboundCheck[] = [
    {
      direction: 'Outbound',
      scope: 'Diagnostics Backend → Target Host (HTTPS/TCP)',
      status: connectivityStatus,
      detail:
        connectivityStatus === 'PASS'
          ? `Outbound packets reached ${normalizedHost} (${primary.address}) with valid response.`
          : `Outbound connection to ${normalizedHost} was refused or timed out.`,
      latencyMs: httpsProbe.latencyMs ?? totalLatencyMs,
    },
    {
      direction: 'Inbound',
      scope: 'Authenticated Client → Diagnostics Service',
      status: 'PASS',
      detail: 'Authenticated RE:SOURCE API connection active and responding normally.',
      latencyMs: 1,
    },
    {
      direction: 'Inbound',
      scope: 'Local Student Device Inbound Port Rules',
      status: 'NOT TESTED',
      detail: 'Web browsers cannot open listening ports or inspect local OS firewall rules for safety.',
      latencyMs: null,
    },
  ];

  const rawHeaders = httpsProbe.reachable ? httpsProbe.headers : httpProbe.headers;
  const headerDefs: Array<{ header: string; label: string; requiredForStrong: boolean }> = [
    { header: 'strict-transport-security', label: 'HSTS (Strict-Transport-Security)', requiredForStrong: true },
    { header: 'content-security-policy', label: 'CSP (Content-Security-Policy)', requiredForStrong: true },
    { header: 'x-frame-options', label: 'X-Frame-Options', requiredForStrong: false },
    { header: 'x-content-type-options', label: 'X-Content-Type-Options', requiredForStrong: false },
    { header: 'referrer-policy', label: 'Referrer-Policy', requiredForStrong: false },
  ];

  const headerChecks: SecurityHeaderCheck[] = headerDefs.map((def) => {
    if (!httpsProbe.reachable && !httpProbe.reachable) {
      return { name: def.label, status: 'NOT TESTED', value: 'Target HTTP(S) unreachable' };
    }
    const val = rawHeaders[def.header];
    if (val) {
      return { name: def.label, status: 'PASS', value: val.slice(0, 120) };
    }
    return {
      name: def.label,
      status: 'WARNING',
      value: 'Header not returned by target server',
    };
  });

  const securityOverview: SecurityConfigurationOverview = {
    httpsReachable: httpsProbe.reachable,
    tlsProtocol: httpsProbe.tlsProtocol,
    tlsAuthorized: httpsProbe.tlsAuthorized,
    certSubject: httpsProbe.certSubject,
    certValidTo: httpsProbe.certValidTo,
    headers: headerChecks,
  };

  const overallStatus: DiagnosticStatus =
    firewallStatus === 'BLOCKED'
      ? 'BLOCKED'
      : httpsStatus === 'WARNING' || firewallStatus === 'WARNING' || timeoutTestStatus === 'WARNING'
      ? 'WARNING'
      : 'PASS';

  const result: FirewallTestResult = {
    id: `fw-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    target: params.target.trim(),
    normalizedHost,
    resolvedIps: ips.map((i) => i.address),
    status: overallStatus,
    summary:
      overallStatus === 'PASS'
        ? `Connectivity and TLS verified for ${normalizedHost} (${openPortsCount}/${portResults.length} ports open).`
        : overallStatus === 'WARNING'
        ? `${normalizedHost} reachable with warnings (partial ports, missing HSTS/TLS notice, or elevated latency).`
        : `${normalizedHost} blocked or unreachable on tested ports.`,
    latencyMs: httpsProbe.latencyMs ?? totalLatencyMs,
    timestamp: nowIso(),
    checks,
    portResults,
    inboundOutbound,
    securityOverview,
  };

  logSecurityEvent({
    userEmail: user.email,
    target: normalizedHost,
    eventType: 'PROBE_EXECUTED',
    severity: 'INFO',
    detail: `Firewall connectivity test completed (${overallStatus}, ${result.latencyMs}ms).`,
  });

  recordExecutionMetric({
    id: result.id,
    kind: 'firewall',
    userEmail: user.email.toLowerCase(),
    userName: user.name,
    department: user.department,
    target: normalizedHost,
    status: overallStatus,
    latencyMs: result.latencyMs,
    connectivityOk: connectivityStatus === 'PASS',
    createdAt: result.timestamp,
  });

  return result;
}

// --- Pure TypeScript RFC 8484 DNS Wireformat Encoder/Decoder (for Quad9 + fallback) ---
const DNS_TYPE_NUM: Record<DnsRecordType, number> = {
  A: 1,
  NS: 2,
  CNAME: 5,
  SOA: 6,
  PTR: 12,
  MX: 15,
  TXT: 16,
  AAAA: 28,
};

function encodeDnsName(domain: string): Buffer {
  const clean = domain.replace(/\.+$/, '');
  if (!clean) return Buffer.from([0]);
  const parts = clean.split('.');
  const chunks: Buffer[] = [];
  for (const label of parts) {
    const buf = Buffer.from(label, 'utf8');
    chunks.push(Buffer.from([buf.length]), buf);
  }
  chunks.push(Buffer.from([0]));
  return Buffer.concat(chunks);
}

function buildDnsQueryPacket(domain: string, type: DnsRecordType): Buffer {
  const header = Buffer.alloc(12);
  header.writeUInt16BE(crypto.randomInt(1, 65535), 0); // ID
  header.writeUInt16BE(0x0100, 2); // Standard query with RD=1
  header.writeUInt16BE(1, 4); // QDCOUNT = 1
  const qname = encodeDnsName(domain);
  const qtail = Buffer.alloc(4);
  qtail.writeUInt16BE(DNS_TYPE_NUM[type], 0);
  qtail.writeUInt16BE(1, 2); // QCLASS = IN
  return Buffer.concat([header, qname, qtail]);
}

function readDnsName(buf: Buffer, offset: number, depth = 0): { name: string; nextOffset: number } {
  if (depth > 15 || offset >= buf.length) return { name: '', nextOffset: offset + 1 };
  const labels: string[] = [];
  let cursor = offset;
  let jumped = false;
  let returnOffset = offset;

  while (cursor < buf.length) {
    const len = buf[cursor];
    if (len === 0) {
      if (!jumped) returnOffset = cursor + 1;
      break;
    }
    if ((len & 0xc0) === 0xc0) {
      if (cursor + 1 >= buf.length) break;
      const ptr = ((len & 0x3f) << 8) | buf[cursor + 1];
      if (!jumped) returnOffset = cursor + 2;
      jumped = true;
      const target = readDnsName(buf, ptr, depth + 1);
      if (target.name) labels.push(target.name);
      break;
    }
    cursor += 1;
    if (cursor + len > buf.length) break;
    labels.push(buf.subarray(cursor, cursor + len).toString('utf8'));
    cursor += len;
    if (!jumped) returnOffset = cursor;
  }

  return { name: labels.join('.') || '.', nextOffset: returnOffset };
}

function parseDnsRdata(buf: Buffer, rtype: number, offset: number, rdlength: number): string {
  const end = Math.min(buf.length, offset + rdlength);
  if (rtype === 1 && rdlength === 4) {
    return `${buf[offset]}.${buf[offset + 1]}.${buf[offset + 2]}.${buf[offset + 3]}`;
  }
  if (rtype === 28 && rdlength === 16) {
    const groups: string[] = [];
    for (let i = 0; i < 16; i += 2) {
      groups.push(buf.readUInt16BE(offset + i).toString(16));
    }
    return groups.join(':').replace(/\b(?:0:)+0\b/, '::');
  }
  if (rtype === 2 || rtype === 5 || rtype === 12) {
    return readDnsName(buf, offset).name;
  }
  if (rtype === 15 && rdlength >= 3) {
    const pref = buf.readUInt16BE(offset);
    const exch = readDnsName(buf, offset + 2).name;
    return `${pref} ${exch}`;
  }
  if (rtype === 16) {
    const parts: string[] = [];
    let c = offset;
    while (c < end) {
      const l = buf[c++];
      const sliceEnd = Math.min(end, c + l);
      parts.push(buf.subarray(c, sliceEnd).toString('utf8'));
      c = sliceEnd;
    }
    return parts.join('');
  }
  if (rtype === 6) {
    const mname = readDnsName(buf, offset);
    const rname = readDnsName(buf, mname.nextOffset);
    let c = rname.nextOffset;
    if (c + 20 <= end) {
      const serial = buf.readUInt32BE(c);
      const refresh = buf.readUInt32BE(c + 4);
      const retry = buf.readUInt32BE(c + 8);
      const expire = buf.readUInt32BE(c + 12);
      const minimum = buf.readUInt32BE(c + 16);
      return `${mname.name} ${rname.name} (serial ${serial}, refresh ${refresh}s, retry ${retry}s, expire ${expire}s, min ${minimum}s)`;
    }
    return `${mname.name} ${rname.name}`;
  }
  return buf.subarray(offset, end).toString('hex');
}

interface ParsedDohResponse {
  rcode: number;
  ra: boolean;
  ad: boolean;
  answers: Array<{ type: number; ttl: number; data: string }>;
}

function decodeDnsWirePacket(buf: Buffer): ParsedDohResponse {
  if (buf.length < 12) {
    throw new Error('Malformed DNS wire response packet');
  }
  const flags = buf.readUInt16BE(2);
  const rcode = flags & 0x0f;
  const ra = Boolean(flags & 0x0080);
  const ad = Boolean(flags & 0x0020);
  const qdCount = buf.readUInt16BE(4);
  const anCount = buf.readUInt16BE(6);

  let cursor = 12;
  for (let i = 0; i < qdCount; i++) {
    const q = readDnsName(buf, cursor);
    cursor = q.nextOffset + 4;
  }

  const answers: Array<{ type: number; ttl: number; data: string }> = [];
  for (let i = 0; i < anCount && cursor + 10 <= buf.length; i++) {
    const nameRes = readDnsName(buf, cursor);
    cursor = nameRes.nextOffset;
    if (cursor + 10 > buf.length) break;
    const rtype = buf.readUInt16BE(cursor);
    const ttl = buf.readUInt32BE(cursor + 4);
    const rdlength = buf.readUInt16BE(cursor + 8);
    cursor += 10;
    const value = parseDnsRdata(buf, rtype, cursor, rdlength);
    answers.push({ type: rtype, ttl, data: value });
    cursor += rdlength;
  }

  return { rcode, ra, ad, answers };
}

function rcodeLabel(rcode: number, hasMatchingAnswers: boolean): string {
  switch (rcode) {
    case 0:
      return hasMatchingAnswers ? 'NOERROR (Resolved)' : 'NOERROR (NODATA)';
    case 1:
      return 'FORMERR (Format Error)';
    case 2:
      return 'SERVFAIL (Server Failure)';
    case 3:
      return 'NXDOMAIN (Non-Existent Domain)';
    case 5:
      return 'REFUSED';
    default:
      return `RCODE ${rcode}`;
  }
}

interface SingleDohResult {
  resolverId: 'google' | 'cloudflare' | 'quad9';
  resolverName: string;
  resolverIp: string;
  protocol: string;
  available: boolean;
  latencyMs: number | null;
  rcode: number | null;
  responseStatus: string;
  values: string[];
  ttl: number | null;
  cacheSignal: string;
  errorDetails?: string;
}

async function querySingleDohResolver(
  resolverId: 'google' | 'cloudflare' | 'quad9',
  queryName: string,
  type: DnsRecordType,
  timeoutMs: number
): Promise<SingleDohResult> {
  const meta = {
    google: { name: 'Google Public DNS', ip: '8.8.8.8', protocol: 'DoH JSON (dns.google)' },
    cloudflare: { name: 'Cloudflare DNS', ip: '1.1.1.1', protocol: 'DoH JSON (cloudflare-dns.com)' },
    quad9: { name: 'Quad9 DNS', ip: '9.9.9.9', protocol: 'DoH RFC 8484 (dns.quad9.net)' },
  }[resolverId];

  const start = performance.now();
  try {
    if (resolverId === 'google' || resolverId === 'cloudflare') {
      const url =
        resolverId === 'google'
          ? `https://dns.google/resolve?name=${encodeURIComponent(queryName)}&type=${type}`
          : `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(queryName)}&type=${type}`;

      const resp = await fetch(url, {
        headers: { Accept: 'application/dns-json' },
        signal: AbortSignal.timeout(timeoutMs),
      });
      const latencyMs = Math.round(performance.now() - start);
      if (!resp.ok) {
        return {
          resolverId,
          resolverName: meta.name,
          resolverIp: meta.ip,
          protocol: meta.protocol,
          available: false,
          latencyMs,
          rcode: null,
          responseStatus: `HTTP ${resp.status}`,
          values: [],
          ttl: null,
          cacheSignal: 'Resolver HTTP error',
          errorDetails: `HTTP ${resp.status} returned by ${meta.name}`,
        };
      }

      const json = (await resp.json()) as {
        Status?: number;
        AD?: boolean;
        RA?: boolean;
        Answer?: Array<{ type?: number; TTL?: number; data?: string }>;
        Comment?: string;
      };
      const rcode = typeof json.Status === 'number' ? json.Status : 0;
      const targetNum = DNS_TYPE_NUM[type];
      const matching = (json.Answer || []).filter((a) => !a.type || a.type === targetNum);
      const values = matching.map((a) => String(a.data || '').replace(/^"|"$/g, '')).filter(Boolean);
      const ttl = matching.length > 0 && typeof matching[0].TTL === 'number' ? matching[0].TTL : null;

      const cfCache = resp.headers.get('cf-cache-status');
      const ageHdr = resp.headers.get('age');
      const cacheSignal = cfCache
        ? `Edge header: ${cfCache}${ttl !== null ? ` · TTL ${ttl}s` : ''}`
        : ageHdr
        ? `Cache Age: ${ageHdr}s${ttl !== null ? ` · TTL ${ttl}s` : ''}`
        : ttl !== null
        ? `Remaining TTL ${ttl}s${json.AD ? ' · DNSSEC AD' : ''}`
        : 'Undetermined via JSON DoH';

      return {
        resolverId,
        resolverName: meta.name,
        resolverIp: meta.ip,
        protocol: meta.protocol,
        available: true,
        latencyMs,
        rcode,
        responseStatus: rcodeLabel(rcode, values.length > 0),
        values,
        ttl,
        cacheSignal,
        ...(rcode === 3 ? { errorDetails: `${queryName} returned NXDOMAIN (domain does not exist).` } : {}),
      };
    }

    // Quad9 via RFC 8484 DNS wireformat over HTTP/2
    const packet = buildDnsQueryPacket(queryName, type);
    const h2Res = await new Promise<{ status: number; body: Buffer }>((resolve, reject) => {
      const client = http2.connect('https://dns.quad9.net');
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        client.destroy();
        reject(new Error(`Quad9 timed out after ${timeoutMs}ms`));
      }, timeoutMs);

      client.on('error', (err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        client.destroy();
        reject(err);
      });

      const req = client.request({
        ':method': 'POST',
        ':path': '/dns-query',
        'content-type': 'application/dns-message',
        accept: 'application/dns-message',
        'content-length': packet.length,
      });

      const chunks: Buffer[] = [];
      let status = 0;

      req.on('response', (hdrs) => {
        status = Number(hdrs[':status']) || 0;
      });
      req.on('data', (chunk: Buffer) => {
        chunks.push(chunk);
      });
      req.on('error', (err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        client.destroy();
        reject(err);
      });
      req.on('end', () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        client.close();
        resolve({ status, body: Buffer.concat(chunks) });
      });

      req.end(packet);
    });

    const latencyMs = Math.round(performance.now() - start);
    if (h2Res.status < 200 || h2Res.status >= 300) {
      return {
        resolverId,
        resolverName: meta.name,
        resolverIp: meta.ip,
        protocol: meta.protocol,
        available: false,
        latencyMs,
        rcode: null,
        responseStatus: `HTTP ${h2Res.status}`,
        values: [],
        ttl: null,
        cacheSignal: 'Resolver HTTP error',
        errorDetails: `Quad9 returned HTTP ${h2Res.status}`,
      };
    }
    const decoded = decodeDnsWirePacket(h2Res.body);
    const targetNum = DNS_TYPE_NUM[type];
    const matching = decoded.answers.filter((a) => a.type === targetNum);
    const values = matching.map((a) => a.data).filter(Boolean);
    const ttl = matching.length > 0 ? matching[0].ttl : null;

    return {
      resolverId,
      resolverName: meta.name,
      resolverIp: meta.ip,
      protocol: meta.protocol,
      available: true,
      latencyMs,
      rcode: decoded.rcode,
      responseStatus: rcodeLabel(decoded.rcode, values.length > 0),
      values,
      ttl,
      cacheSignal:
        ttl !== null
          ? `Remaining TTL ${ttl}s${decoded.ad ? ' · DNSSEC AD' : ''}`
          : 'Undetermined via DoH wire response',
      ...(decoded.rcode === 3 ? { errorDetails: `${queryName} returned NXDOMAIN.` } : {}),
    };
  } catch (err) {
    const latencyMs = Math.round(performance.now() - start);
    const msg = err instanceof Error ? err.message : 'Resolver request failed';
    const isTimeout = /timeout|abort/i.test(msg);
    return {
      resolverId,
      resolverName: meta.name,
      resolverIp: meta.ip,
      protocol: meta.protocol,
      available: false,
      latencyMs,
      rcode: null,
      responseStatus: isTimeout ? 'TIMEOUT' : 'ERROR',
      values: [],
      ttl: null,
      cacheSignal: isTimeout ? 'Timed out before reply' : 'Connection error',
      errorDetails: msg,
    };
  }
}

function ipToReverseArpa(ip: string): string | null {
  if (net.isIPv4(ip)) {
    return `${ip.split('.').reverse().join('.')}.in-addr.arpa`;
  }
  if (net.isIPv6(ip)) {
    const exp = expandIpv6(ip.toLowerCase());
    if (!exp) return null;
    return `${exp.split('').reverse().join('.')}.ip6.arpa`;
  }
  return null;
}

export async function runDnsResolution(params: {
  domain: string;
  recordTypes?: DnsRecordType[];
  resolver?: 'cloudflare' | 'google' | 'quad9';
  user: StudentUser;
}): Promise<DnsResolutionResult> {
  const { user } = params;
  const host = normalizeTargetHost(params.domain, true);
  const resolverChoice = params.resolver || 'cloudflare';
  const timeoutMs = store.config.probeTimeoutMs;
  const requestedTypes: DnsRecordType[] =
    Array.isArray(params.recordTypes) && params.recordTypes.length > 0
      ? params.recordTypes.filter((t): t is DnsRecordType => ALL_DNS_RECORD_TYPES.includes(t))
      : ALL_DNS_RECORD_TYPES;

  const isRawIp = net.isIP(host) !== 0;
  const startedAt = performance.now();

  // Resolve target IP for PTR when user entered a domain name
  let ptrTargetName = host;
  if (requestedTypes.includes('PTR')) {
    if (isRawIp) {
      ptrTargetName = ipToReverseArpa(host) || host;
    } else {
      const aRes = await querySingleDohResolver(resolverChoice, host, 'A', timeoutMs);
      if (aRes.values.length > 0 && net.isIP(aRes.values[0])) {
        if (isPrivateOrReservedIp(aRes.values[0])) {
          throw new TargetSecurityError('SSRF_BLOCKED', `Resolved IP ${aRes.values[0]} is reserved and blocked.`);
        }
        ptrTargetName = ipToReverseArpa(aRes.values[0]) || host;
      }
    }
  }

  const queryPromises = requestedTypes.map(async (rtype) => {
    const qDomain = rtype === 'PTR' ? ptrTargetName : host;
    if (rtype === 'PTR' && !qDomain.endsWith('.arpa')) {
      return {
        domain: host,
        type: rtype,
        value: 'No public IPv4 A-record to reverse-lookup',
        resolver: resolverChoice === 'google' ? 'Google (8.8.8.8)' : resolverChoice === 'quad9' ? 'Quad9 (9.9.9.9)' : 'Cloudflare (1.1.1.1)',
        queryTimeMs: 0,
        status: 'WARNING' as DiagnosticStatus,
        responseStatus: 'NODATA (No Reverse Target)',
        ttl: null,
        errorDetails: 'Enter a public IPv4/IPv6 address or a domain with an A record for PTR lookup.',
      };
    }

    const res = await querySingleDohResolver(resolverChoice, qDomain, rtype, timeoutMs);
    let status: DiagnosticStatus = 'PASS';
    if (!res.available) {
      status = res.responseStatus === 'TIMEOUT' ? 'WARNING' : 'BLOCKED';
    } else if (res.rcode === 3) {
      status = 'BLOCKED';
    } else if (res.rcode !== 0) {
      status = 'BLOCKED';
    } else if (res.values.length === 0) {
      status = 'WARNING';
    }

    return {
      domain: qDomain,
      type: rtype,
      value: res.values.length > 0 ? res.values.join(' | ') : res.errorDetails || `No ${rtype} record present`,
      resolver: `${res.resolverName} (${res.resolverIp})`,
      queryTimeMs: res.latencyMs ?? 0,
      status,
      responseStatus: res.responseStatus,
      ttl: res.ttl,
      ...(res.errorDetails ? { errorDetails: res.errorDetails } : {}),
    } satisfies DnsRecordEntry;
  });

  const records = await Promise.all(queryPromises);

  // Extract authoritative NS for accurate flow visualization
  let authoritativeServers: string[] = [];
  const nsRec = records.find((r) => r.type === 'NS' && r.status === 'PASS');
  if (nsRec) {
    authoritativeServers = nsRec.value.split(' | ').map((s) => s.trim()).filter(Boolean);
  } else if (!isRawIp) {
    const nsProbe = await querySingleDohResolver(resolverChoice, host, 'NS', timeoutMs);
    authoritativeServers = nsProbe.values;
  }

  const totalTimeMs = Math.round(performance.now() - startedAt);
  const anyPass = records.some((r) => r.status === 'PASS');
  const allBlocked = records.every((r) => r.status === 'BLOCKED');
  const overallStatus: DiagnosticStatus = allBlocked ? 'BLOCKED' : anyPass ? 'PASS' : 'WARNING';

  const tldLabel = isRawIp ? 'in-addr.arpa.' : `.${host.split('.').slice(-1)[0]}.`;
  const resolverLabel =
    resolverChoice === 'google' ? '8.8.8.8 (dns.google)' : resolverChoice === 'quad9' ? '9.9.9.9 (dns.quad9.net)' : '1.1.1.1 (cloudflare-dns.com)';

  const flowStages: DnsFlowStage[] = [
    {
      id: 'stage-client',
      step: 1,
      node: 'Client',
      label: 'Client Stub Resolver',
      endpoint: user.email,
      status: 'PASS',
      latencyMs: 1,
      detail: `Submitted DNS query for ${host} (${requestedTypes.join(', ')}).`,
    },
    {
      id: 'stage-recursive',
      step: 2,
      node: 'Recursive Resolver',
      label: 'DoH Recursive Resolver',
      endpoint: resolverLabel,
      status: allBlocked ? 'BLOCKED' : 'PASS',
      latencyMs: records[0]?.queryTimeMs ?? totalTimeMs,
      detail: `Queried over encrypted HTTPS DoH via ${resolverLabel}.`,
    },
    {
      id: 'stage-root',
      step: 3,
      node: 'Root DNS',
      label: 'Root DNS Zone (.)',
      endpoint: 'a.root-servers.net (Referral)',
      status: overallStatus === 'BLOCKED' ? 'WARNING' : 'PASS',
      latencyMs: null,
      detail: `Root delegation path for "${tldLabel}" top-level registry.`,
    },
    {
      id: 'stage-tld',
      step: 4,
      node: 'TLD DNS',
      label: `TLD Registry (${tldLabel})`,
      endpoint: `${tldLabel} Nameservers`,
      status: records.some((r) => r.responseStatus.startsWith('NXDOMAIN')) ? 'BLOCKED' : 'PASS',
      latencyMs: null,
      detail: records.some((r) => r.responseStatus.startsWith('NXDOMAIN'))
        ? `TLD reported NXDOMAIN for ${host}.`
        : `Referred delegation toward domain authoritative nameservers.`,
    },
    {
      id: 'stage-auth',
      step: 5,
      node: 'Authoritative DNS',
      label: 'Authoritative Nameserver',
      endpoint: authoritativeServers[0] || `NS for ${host}`,
      status: authoritativeServers.length > 0 ? 'PASS' : overallStatus,
      latencyMs: nsRec?.queryTimeMs ?? null,
      detail:
        authoritativeServers.length > 0
          ? `Discovered NS: ${authoritativeServers.slice(0, 3).join(', ')}`
          : `Authoritative zone queried for ${host}.`,
    },
    {
      id: 'stage-response',
      step: 6,
      node: 'DNS Response',
      label: 'Final DNS Answer',
      endpoint: `${records.filter((r) => r.status === 'PASS').length}/${records.length} records resolved`,
      status: overallStatus,
      latencyMs: totalTimeMs,
      detail: `Completed in ${totalTimeMs}ms (${records[0]?.responseStatus || overallStatus}).`,
    },
  ];

  const result: DnsResolutionResult = {
    id: `dns-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    domain: host,
    queriedTypes: requestedTypes,
    primaryResolver: resolverLabel,
    totalTimeMs,
    status: overallStatus,
    records,
    flowStages,
    authoritativeServers,
    timestamp: nowIso(),
  };

  logSecurityEvent({
    userEmail: user.email,
    target: host,
    eventType: 'PROBE_EXECUTED',
    severity: 'INFO',
    detail: `DNS lookup (${requestedTypes.join(',')}) completed via ${resolverChoice} (${overallStatus}, ${totalTimeMs}ms).`,
  });

  recordExecutionMetric({
    id: result.id,
    kind: 'dns',
    userEmail: user.email.toLowerCase(),
    userName: user.name,
    department: user.department,
    target: host,
    status: overallStatus,
    latencyMs: totalTimeMs,
    connectivityOk: overallStatus !== 'BLOCKED',
    createdAt: result.timestamp,
  });

  return result;
}

export async function runDnsPerformance(params: {
  domain: string;
  recordType?: DnsRecordType;
  user: StudentUser;
}): Promise<DnsPerformanceResult> {
  const { user } = params;
  const host = normalizeTargetHost(params.domain, true);
  const rtype: DnsRecordType =
    params.recordType && ALL_DNS_RECORD_TYPES.includes(params.recordType) ? params.recordType : 'A';
  const timeoutMs = store.config.probeTimeoutMs;

  let queryTarget = host;
  if (rtype === 'PTR' && net.isIP(host)) {
    queryTarget = ipToReverseArpa(host) || host;
  }

  const rawResults = await Promise.all([
    querySingleDohResolver('google', queryTarget, rtype, timeoutMs),
    querySingleDohResolver('cloudflare', queryTarget, rtype, timeoutMs),
    querySingleDohResolver('quad9', queryTarget, rtype, timeoutMs),
  ]);

  const resolvers: ResolverComparisonItem[] = rawResults.map((r) => {
    let status: DiagnosticStatus = 'PASS';
    if (!r.available) {
      status = r.responseStatus === 'TIMEOUT' ? 'WARNING' : 'BLOCKED';
    } else if (r.rcode !== 0) {
      status = 'BLOCKED';
    } else if (r.values.length === 0) {
      status = 'WARNING';
    }
    return {
      resolverId: r.resolverId,
      resolverName: r.resolverName,
      resolverIp: r.resolverIp,
      protocol: r.protocol,
      status,
      available: r.available,
      latencyMs: r.latencyMs,
      answers: r.values,
      ttl: r.ttl,
      responseStatus: r.responseStatus,
      cacheSignal: r.cacheSignal,
      ...(r.errorDetails ? { errorDetails: r.errorDetails } : {}),
    };
  });

  const available = resolvers.filter((r) => r.available && r.latencyMs !== null);
  const avgLatencyMs =
    available.length > 0
      ? Math.round(available.reduce((acc, r) => acc + (r.latencyMs || 0), 0) / available.length)
      : null;

  const sortedBySpeed = [...available].sort((a, b) => (a.latencyMs || 99999) - (b.latencyMs || 99999));
  const fastestResolver = sortedBySpeed[0] ? `${sortedBySpeed[0].resolverName} (${sortedBySpeed[0].latencyMs}ms)` : null;
  const availabilityPercent = Math.round((available.length / resolvers.length) * 100);

  // Propagation consistency across available resolvers returning answers
  const answerSets = available.map((r) => [...r.answers].sort().join(','));
  const nonEmptySets = answerSets.filter(Boolean);
  let propagationStatus: DnsPerformanceResult['propagationStatus'] = 'Unavailable';
  let propagationSummary = 'No resolvers returned usable records to verify propagation.';

  if (available.length > 0 && nonEmptySets.length === 0) {
    propagationStatus = 'Partial';
    propagationSummary = `All ${available.length} reachable resolvers returned empty/NODATA or NXDOMAIN for ${rtype}.`;
  } else if (nonEmptySets.length > 0) {
    const distinct = new Set(nonEmptySets);
    if (distinct.size === 1 && nonEmptySets.length === resolvers.length) {
      propagationStatus = 'Consistent';
      propagationSummary = `All 3 global resolvers (Google, Cloudflare, Quad9) returned identical ${rtype} records.`;
    } else if (distinct.size === 1) {
      propagationStatus = 'Partial';
      propagationSummary = `${nonEmptySets.length}/3 resolvers returned matching ${rtype} records.`;
    } else {
      propagationStatus = 'Divergent';
      propagationSummary = `Resolvers returned different ${rtype} answers (geo-DNS load balancing or active propagation).`;
    }
  }

  const overallStatus: DiagnosticStatus =
    available.length === 0
      ? 'BLOCKED'
      : resolvers.every((r) => r.status === 'PASS')
      ? 'PASS'
      : 'WARNING';

  const result: DnsPerformanceResult = {
    id: `perf-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    domain: host,
    recordType: rtype,
    timestamp: nowIso(),
    status: overallStatus,
    avgLatencyMs,
    fastestResolver,
    availabilityPercent,
    propagationStatus,
    propagationSummary,
    cacheNote:
      'Cache hints reflect real TTL values and HTTP edge headers where exposed by DoH endpoints; recursive cache hit booleans are not universally exposed by public DoH.',
    resolvers,
  };

  logSecurityEvent({
    userEmail: user.email,
    target: host,
    eventType: 'PROBE_EXECUTED',
    severity: 'INFO',
    detail: `Multi-resolver DNS performance test (${rtype}) completed (${overallStatus}, avg ${avgLatencyMs ?? 'N/A'}ms).`,
  });

  recordExecutionMetric({
    id: result.id,
    kind: 'dns-performance',
    userEmail: user.email.toLowerCase(),
    userName: user.name,
    department: user.department,
    target: host,
    status: overallStatus,
    latencyMs: avgLatencyMs,
    connectivityOk: available.length > 0,
    createdAt: result.timestamp,
  });

  return result;
}

// --- History, Summary & Main Creator Admin Functions ---
export function getDashboardSummaryForUser(user: StudentUser): NetworkDashboardSummary {
  const email = user.email.trim().toLowerCase();
  const userExecs = store.executions.filter((e) => e.userEmail === email);
  const userHistory = store.savedTests.filter((t) => t.ownerEmail.toLowerCase() === email);

  const lastFw = userExecs.find((e) => e.kind === 'firewall');
  const lastDns = userExecs.find((e) => e.kind === 'dns' || e.kind === 'dns-performance');
  const lastAny = userExecs[0] || null;

  const successfulTests = userExecs.filter((e) => e.status === 'PASS').length;
  const failedTests = userExecs.filter((e) => e.status === 'BLOCKED').length;

  return {
    config: store.config,
    stats: {
      totalTests: userExecs.length,
      successfulTests,
      failedTests,
      lastTestTime: lastAny ? lastAny.createdAt : null,
      lastFirewallStatus: lastFw ? lastFw.status : 'NOT TESTED',
      lastDnsStatus: lastDns ? lastDns.status : 'NOT TESTED',
      lastDnsResponseMs: lastDns ? lastDns.latencyMs : null,
      lastConnectivityStatus: lastAny ? (lastAny.connectivityOk ? 'PASS' : 'BLOCKED') : 'NOT TESTED',
    },
    history: userHistory,
  };
}

export function saveUserTestHistory(params: {
  user: StudentUser;
  kind: SavedNetworkTestKind;
  target: string;
  overallStatus: DiagnosticStatus;
  summaryMetric: string;
  latencyMs: number | null;
  payload: FirewallTestResult | DnsResolutionResult | DnsPerformanceResult;
}): SavedNetworkTest {
  const { user, kind, target, overallStatus, summaryMetric, latencyMs, payload } = params;
  const email = user.email.trim().toLowerCase();

  // Deduplicate if same payload id was already saved
  const payloadId = (payload as { id?: string })?.id;
  if (payloadId) {
    const existing = store.savedTests.find((t) => t.ownerEmail.toLowerCase() === email && t.id === payloadId);
    if (existing) return existing;
  }

  const record: SavedNetworkTest = {
    id: payloadId || `hist-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    kind,
    ownerEmail: email,
    ownerName: user.name,
    ownerDept: user.department,
    target: target.slice(0, 200),
    overallStatus,
    summaryMetric: summaryMetric.slice(0, 240),
    latencyMs,
    createdAt: nowIso(),
    payload,
  };

  store.savedTests = [record, ...store.savedTests].slice(0, 600);
  persistStore();
  return record;
}

export function deleteUserTestHistory(id: string, user: StudentUser, isAdmin: boolean): boolean {
  const email = user.email.trim().toLowerCase();
  const target = store.savedTests.find((t) => t.id === id);
  if (!target) return false;
  if (!isAdmin && target.ownerEmail.toLowerCase() !== email) {
    return false;
  }
  store.savedTests = store.savedTests.filter((t) => t.id !== id);
  persistStore();
  return true;
}

export function getAdminOverview(): NetworkAdminOverview {
  const execs = store.executions;
  const userMap = new Map<string, NetworkUserActivity>();

  for (const e of execs) {
    const prev = userMap.get(e.userEmail) || {
      email: e.userEmail,
      name: e.userName,
      department: e.department,
      totalTests: 0,
      firewallTests: 0,
      dnsTests: 0,
      performanceTests: 0,
      lastTestedTarget: e.target,
      lastTestedAt: e.createdAt,
    };
    prev.totalTests += 1;
    if (e.kind === 'firewall') prev.firewallTests += 1;
    if (e.kind === 'dns') prev.dnsTests += 1;
    if (e.kind === 'dns-performance') prev.performanceTests += 1;
    userMap.set(e.userEmail, prev);
  }

  return {
    totals: {
      totalTests: execs.length,
      firewallTests: execs.filter((e) => e.kind === 'firewall').length,
      dnsTests: execs.filter((e) => e.kind === 'dns').length,
      performanceTests: execs.filter((e) => e.kind === 'dns-performance').length,
      passedTests: execs.filter((e) => e.status === 'PASS').length,
      blockedTests: execs.filter((e) => e.status === 'BLOCKED').length,
      warningTests: execs.filter((e) => e.status === 'WARNING').length,
      failedTests: execs.filter((e) => e.status === 'BLOCKED').length,
    },
    userActivity: Array.from(userMap.values()).sort((a, b) => b.totalTests - a.totalTests),
    securityEvents: store.securityEvents.slice(0, 100),
    config: store.config,
    recentTests: execs.slice(0, 30).map((e) => ({
      id: e.id,
      kind: e.kind,
      ownerEmail: e.userEmail,
      ownerName: e.userName,
      target: e.target,
      overallStatus: e.status,
      latencyMs: e.latencyMs,
      createdAt: e.createdAt,
    })),
  };
}

export function updateAdminConfig(updates: Partial<NetworkAdminConfig>): NetworkAdminConfig {
  const nextAllowedPorts = Array.isArray(updates.allowedPorts)
    ? Array.from(
        new Set(
          updates.allowedPorts
            .map((p) => Number(p))
            .filter((p) => Number.isInteger(p) && p in ALLOWED_PORT_CATALOG)
        )
      )
    : store.config.allowedPorts;

  store.config = {
    allowedPorts: nextAllowedPorts.length > 0 ? nextAllowedPorts : [80, 443],
    probeTimeoutMs:
      updates.probeTimeoutMs !== undefined
        ? Math.min(10000, Math.max(1000, Math.round(Number(updates.probeTimeoutMs) || 4000)))
        : store.config.probeTimeoutMs,
    maxPortsPerTest:
      updates.maxPortsPerTest !== undefined
        ? Math.min(8, Math.max(1, Math.round(Number(updates.maxPortsPerTest) || 5)))
        : store.config.maxPortsPerTest,
    rateLimitPerMinute:
      updates.rateLimitPerMinute !== undefined
        ? Math.min(120, Math.max(5, Math.round(Number(updates.rateLimitPerMinute) || 24)))
        : store.config.rateLimitPerMinute,
  };
  persistStore();
  return store.config;
}
