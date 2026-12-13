import { jsPDF } from 'jspdf';
import type {
  DnsPerformanceResult,
  DnsResolutionResult,
  FirewallTestResult,
  SavedNetworkTest,
} from '../types/network';

function addWrappedText(doc: jsPDF, text: string, x: number, y: number, maxWidth: number, lineHeight = 5.5): number {
  const lines = doc.splitTextToSize(text, maxWidth) as string[];
  let cursor = y;
  for (const line of lines) {
    if (cursor > 276) {
      doc.addPage();
      cursor = 20;
    }
    doc.text(line, x, cursor);
    cursor += lineHeight;
  }
  return cursor;
}

export function exportDiagnosticPdf(params: {
  title: string;
  kind: SavedNetworkTest['kind'];
  target: string;
  status: string;
  timestamp: string;
  studentName?: string;
  studentEmail?: string;
  payload: FirewallTestResult | DnsResolutionResult | DnsPerformanceResult;
}) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageWidth = 210;
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;

  // Header Banner
  doc.setFillColor(7, 11, 30);
  doc.rect(0, 0, pageWidth, 34, 'F');
  doc.setTextColor(56, 189, 248);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text('RE:SOURCE · NETWORK SECURITY & DIAGNOSTICS REPORT', margin, 12);

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(15);
  doc.text(params.title, margin, 21);

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(180, 198, 224);
  doc.text(`Target: ${params.target}   |   Status: ${params.status}   |   Generated: ${params.timestamp}`, margin, 28);

  let y = 44;
  doc.setTextColor(30, 41, 59);
  doc.setFontSize(9.5);
  if (params.studentName || params.studentEmail) {
    y = addWrappedText(
      doc,
      `Authenticated Operator: ${params.studentName || 'Student'} (${params.studentEmail || ''})`,
      margin,
      y,
      contentWidth
    );
    y += 2;
  }

  if (params.kind === 'firewall') {
    const fw = params.payload as FirewallTestResult;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('Firewall & Connectivity Summary', margin, y);
    y += 6;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    y = addWrappedText(doc, fw.summary, margin, y, contentWidth);
    y = addWrappedText(
      doc,
      `Resolved Public IPs: ${fw.resolvedIps.join(', ') || 'None'} · Overall Latency: ${fw.latencyMs}ms`,
      margin,
      y + 1,
      contentWidth
    );
    y += 4;

    doc.setFont('helvetica', 'bold');
    doc.text('Security & Connectivity Checks', margin, y);
    y += 5.5;
    doc.setFont('helvetica', 'normal');
    for (const c of fw.checks) {
      y = addWrappedText(
        doc,
        `[${c.status}] ${c.name} (${c.latencyMs !== null ? `${c.latencyMs}ms` : 'N/A'}): ${c.detail}`,
        margin,
        y,
        contentWidth
      );
    }

    y += 3;
    doc.setFont('helvetica', 'bold');
    doc.text('Allowlisted Service Port Probes', margin, y);
    y += 5.5;
    doc.setFont('helvetica', 'normal');
    for (const p of fw.portResults) {
      y = addWrappedText(
        doc,
        `[${p.status}] Port ${p.port} (${p.service}) — ${p.latencyMs !== null ? `${p.latencyMs}ms` : 'N/A'} — ${p.detail}`,
        margin,
        y,
        contentWidth
      );
    }

    y += 3;
    doc.setFont('helvetica', 'bold');
    doc.text('TLS & Security Headers Overview', margin, y);
    y += 5.5;
    doc.setFont('helvetica', 'normal');
    y = addWrappedText(
      doc,
      `HTTPS Reachable: ${fw.securityOverview.httpsReachable ? 'Yes' : 'No'} | TLS: ${fw.securityOverview.tlsProtocol || 'N/A'} | Cert CN: ${fw.securityOverview.certSubject || 'N/A'}`,
      margin,
      y,
      contentWidth
    );
    for (const h of fw.securityOverview.headers) {
      y = addWrappedText(doc, `[${h.status}] ${h.name}: ${h.value}`, margin, y, contentWidth);
    }
  } else if (params.kind === 'dns') {
    const dns = params.payload as DnsResolutionResult;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('DNS Resolution Records', margin, y);
    y += 6;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    y = addWrappedText(
      doc,
      `Primary Resolver: ${dns.primaryResolver} · Total Query Time: ${dns.totalTimeMs}ms · Queried Types: ${dns.queriedTypes.join(', ')}`,
      margin,
      y,
      contentWidth
    );
    y += 3;

    for (const rec of dns.records) {
      y = addWrappedText(
        doc,
        `[${rec.status}] ${rec.type} (${rec.domain}) -> ${rec.value} | TTL: ${rec.ttl ?? 'N/A'}s | ${rec.queryTimeMs}ms | ${rec.responseStatus}`,
        margin,
        y,
        contentWidth
      );
    }

    y += 3;
    doc.setFont('helvetica', 'bold');
    doc.text('DNS Resolution Path Stages', margin, y);
    y += 5.5;
    doc.setFont('helvetica', 'normal');
    for (const st of dns.flowStages) {
      y = addWrappedText(
        doc,
        `${st.step}. ${st.node} [${st.status}] (${st.endpoint}): ${st.detail}`,
        margin,
        y,
        contentWidth
      );
    }
  } else {
    const perf = params.payload as DnsPerformanceResult;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('Multi-Resolver DNS Performance Benchmark', margin, y);
    y += 6;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    y = addWrappedText(
      doc,
      `Record Type: ${perf.recordType} | Availability: ${perf.availabilityPercent}% | Avg Latency: ${perf.avgLatencyMs ?? 'N/A'}ms | Fastest: ${perf.fastestResolver || 'N/A'}`,
      margin,
      y,
      contentWidth
    );
    y = addWrappedText(
      doc,
      `Propagation Status (${perf.propagationStatus}): ${perf.propagationSummary}`,
      margin,
      y + 1,
      contentWidth
    );
    y += 3;

    for (const r of perf.resolvers) {
      y = addWrappedText(
        doc,
        `[${r.status}] ${r.resolverName} (${r.resolverIp}): ${r.latencyMs ?? 'N/A'}ms | TTL: ${r.ttl ?? 'N/A'}s | Answers: ${r.answers.join(', ') || r.responseStatus}`,
        margin,
        y,
        contentWidth
      );
    }
  }

  y += 6;
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  addWrappedText(
    doc,
    'Generated by RE:SOURCE Network Security & Diagnostics (Safe, non-invasive authorized connectivity and DNS checks only).',
    margin,
    y,
    contentWidth
  );

  const safeSlug = params.target.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 40) || 'target';
  doc.save(`resource-${params.kind}-${safeSlug}.pdf`);
}
