export type DiagnosticStatus = 'PASS' | 'BLOCKED' | 'WARNING' | 'NOT TESTED';

export type DnsRecordType = 'A' | 'AAAA' | 'CNAME' | 'MX' | 'NS' | 'TXT' | 'SOA' | 'PTR';

export const ALL_DNS_RECORD_TYPES: DnsRecordType[] = ['A', 'AAAA', 'CNAME', 'MX', 'NS', 'TXT', 'SOA', 'PTR'];

export interface FirewallCheckItem {
  id: string;
  name: string;
  category: 'Firewall' | 'Connectivity' | 'HTTP/TLS' | 'Timeout' | 'Rule';
  status: DiagnosticStatus;
  detail: string;
  latencyMs: number | null;
  endpoint?: string;
}

export interface PortProbeResult {
  port: number;
  service: string;
  status: DiagnosticStatus;
  latencyMs: number | null;
  detail: string;
}

export interface SecurityHeaderCheck {
  name: string;
  status: DiagnosticStatus;
  value: string;
}

export interface SecurityConfigurationOverview {
  httpsReachable: boolean;
  tlsProtocol: string | null;
  tlsAuthorized: boolean | null;
  certSubject: string | null;
  certValidTo: string | null;
  headers: SecurityHeaderCheck[];
}

export interface InboundOutboundCheck {
  direction: 'Outbound' | 'Inbound';
  scope: string;
  status: DiagnosticStatus;
  detail: string;
  latencyMs: number | null;
}

export interface FirewallTestResult {
  id: string;
  target: string;
  normalizedHost: string;
  resolvedIps: string[];
  status: DiagnosticStatus;
  summary: string;
  latencyMs: number;
  timestamp: string;
  checks: FirewallCheckItem[];
  portResults: PortProbeResult[];
  inboundOutbound: InboundOutboundCheck[];
  securityOverview: SecurityConfigurationOverview;
}

export interface DnsRecordEntry {
  domain: string;
  type: DnsRecordType;
  value: string;
  resolver: string;
  queryTimeMs: number;
  status: DiagnosticStatus;
  responseStatus: string;
  ttl: number | null;
  errorDetails?: string;
}

export interface DnsFlowStage {
  id: string;
  step: number;
  node: 'Client' | 'Recursive Resolver' | 'Root DNS' | 'TLD DNS' | 'Authoritative DNS' | 'DNS Response';
  label: string;
  endpoint: string;
  status: DiagnosticStatus;
  latencyMs: number | null;
  detail: string;
}

export interface DnsResolutionResult {
  id: string;
  domain: string;
  queriedTypes: DnsRecordType[];
  primaryResolver: string;
  totalTimeMs: number;
  status: DiagnosticStatus;
  records: DnsRecordEntry[];
  flowStages: DnsFlowStage[];
  authoritativeServers: string[];
  timestamp: string;
}

export interface ResolverComparisonItem {
  resolverId: 'google' | 'cloudflare' | 'quad9';
  resolverName: string;
  resolverIp: string;
  protocol: string;
  status: DiagnosticStatus;
  available: boolean;
  latencyMs: number | null;
  answers: string[];
  ttl: number | null;
  responseStatus: string;
  cacheSignal: string;
  errorDetails?: string;
}

export interface DnsPerformanceResult {
  id: string;
  domain: string;
  recordType: DnsRecordType;
  timestamp: string;
  status: DiagnosticStatus;
  avgLatencyMs: number | null;
  fastestResolver: string | null;
  availabilityPercent: number;
  propagationStatus: 'Consistent' | 'Partial' | 'Divergent' | 'Unavailable';
  propagationSummary: string;
  cacheNote: string;
  resolvers: ResolverComparisonItem[];
}

export type SavedNetworkTestKind = 'firewall' | 'dns' | 'dns-performance';

export interface SavedNetworkTest {
  id: string;
  kind: SavedNetworkTestKind;
  ownerEmail: string;
  ownerName: string;
  ownerDept: string;
  target: string;
  overallStatus: DiagnosticStatus;
  summaryMetric: string;
  latencyMs: number | null;
  createdAt: string;
  payload: FirewallTestResult | DnsResolutionResult | DnsPerformanceResult;
}

export interface SecurityEventLog {
  id: string;
  timestamp: string;
  userEmail: string;
  target: string;
  eventType: 'SSRF_BLOCKED' | 'RATE_LIMITED' | 'UNAUTHORIZED_ADMIN' | 'INVALID_TARGET' | 'PROBE_EXECUTED';
  severity: 'HIGH' | 'MEDIUM' | 'INFO';
  detail: string;
}

export interface NetworkAdminConfig {
  allowedPorts: number[];
  probeTimeoutMs: number;
  maxPortsPerTest: number;
  rateLimitPerMinute: number;
}

export interface NetworkUserActivity {
  email: string;
  name: string;
  department: string;
  totalTests: number;
  firewallTests: number;
  dnsTests: number;
  performanceTests: number;
  lastTestedTarget: string;
  lastTestedAt: string;
}

export interface NetworkAdminOverview {
  totals: {
    totalTests: number;
    firewallTests: number;
    dnsTests: number;
    performanceTests: number;
    passedTests: number;
    blockedTests: number;
    warningTests: number;
    failedTests: number;
  };
  userActivity: NetworkUserActivity[];
  securityEvents: SecurityEventLog[];
  config: NetworkAdminConfig;
  recentTests: Array<{
    id: string;
    kind: SavedNetworkTestKind;
    ownerEmail: string;
    ownerName: string;
    target: string;
    overallStatus: DiagnosticStatus;
    latencyMs: number | null;
    createdAt: string;
  }>;
}

export interface NetworkDashboardSummary {
  config: NetworkAdminConfig;
  stats: {
    totalTests: number;
    successfulTests: number;
    failedTests: number;
    lastTestTime: string | null;
    lastFirewallStatus: DiagnosticStatus;
    lastDnsStatus: DiagnosticStatus;
    lastDnsResponseMs: number | null;
    lastConnectivityStatus: DiagnosticStatus;
  };
  history: SavedNetworkTest[];
}
