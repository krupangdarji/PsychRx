import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { Button } from '@/src/components/ui/button';
import { Input } from '@/src/components/ui/input';
import {
  AUDIT_DOMAIN_LABELS,
  collectRuntimeTelemetry,
  runSystemHealthAudit,
  type AuditDomain,
  type AuditPriority,
} from '@/src/lib/systemHealthAudit';
import type {
  ClinicalEntry,
  ClinicalRevision,
  DrugMonograph,
  PermittedTextbookRecord,
} from '@/src/types/clinical';

interface SystemHealthDashboardProps {
  allDrugs: DrugMonograph[];
  publishedDrugs: DrugMonograph[];
  allEntries: ClinicalEntry[];
  publishedEntries: ClinicalEntry[];
  textbooks: PermittedTextbookRecord[];
  revisions: ClinicalRevision[];
  user: {
    uid: string;
    email?: string | null;
    emailVerified?: boolean;
  } | null;
  isAdmin: boolean;
  authReady: boolean;
  dataError: string | null;
  syncStatus: 'idle' | 'syncing' | 'synced' | 'error';
  lastSyncedAt: string | null;
  onRefresh: () => Promise<void>;
  onEditDrug: (drug: DrugMonograph) => void;
  onAuditDrug: (drug: DrugMonograph) => void;
}

function downloadJsonReport(filename: string, payload: unknown) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function scoreColorClass(score: number): string {
  if (score >= 85) return 'text-emerald-700 dark:text-emerald-400';
  if (score >= 70) return 'text-teal-700 dark:text-teal-400';
  if (score >= 55) return 'text-amber-700 dark:text-amber-400';
  return 'text-red-700 dark:text-red-400';
}

function priorityStyle(priority: AuditPriority): {
  border: string;
  label: string;
  labelClass: string;
} {
  switch (priority) {
    case 'critical':
      return {
        border: 'border-red-500/35 bg-red-50/15 dark:bg-red-950/10',
        label: 'CRITICAL',
        labelClass: 'text-red-700 dark:text-red-400',
      };
    case 'high':
      return {
        border: 'border-amber-500/35 bg-amber-50/15 dark:bg-amber-950/10',
        label: 'HIGH',
        labelClass: 'text-amber-700 dark:text-amber-400',
      };
    case 'medium':
      return {
        border: 'border-teal-600/30',
        label: 'MEDIUM',
        labelClass: 'text-teal-700 dark:text-teal-400',
      };
    case 'low':
      return {
        border: 'border-border',
        label: 'LOW',
        labelClass: 'text-muted-foreground',
      };
  }
}

interface AuditBaselineSnapshot {
  label: string;
  capturedAt: string;
  overallReadinessScore: number;
  clinicalContentScore: number;
  citationIntegrityScore: number;
  securityScore: number;
  moduleIntegrationScore: number;
  safetyCriticalUnresolvedMeds: number;
  interactionPendingCount: number;
  clinicalCitationVerificationPct: number;
}

const BASELINE_STORAGE_KEY = 'psychrx_audit_baseline_snapshot_v2';

const DEFAULT_PRE_PHASE2_BASELINE: AuditBaselineSnapshot = {
  label: 'Pre-Phase-2 Audit Baseline',
  capturedAt: '2026-12-15',
  overallReadinessScore: 89,
  clinicalContentScore: 86,
  citationIntegrityScore: 85,
  securityScore: 96,
  moduleIntegrationScore: 80,
  safetyCriticalUnresolvedMeds: 7,
  interactionPendingCount: 19,
  clinicalCitationVerificationPct: 0,
};

function loadSavedBaseline(): AuditBaselineSnapshot {
  if (typeof window === 'undefined') return DEFAULT_PRE_PHASE2_BASELINE;
  try {
    const raw = window.localStorage.getItem(BASELINE_STORAGE_KEY);
    if (!raw) return DEFAULT_PRE_PHASE2_BASELINE;
    return JSON.parse(raw) as AuditBaselineSnapshot;
  } catch {
    return DEFAULT_PRE_PHASE2_BASELINE;
  }
}

export const SystemHealthDashboard: React.FC<SystemHealthDashboardProps> = ({
  allDrugs,
  publishedDrugs,
  allEntries,
  publishedEntries,
  textbooks,
  revisions,
  user,
  isAdmin,
  authReady,
  dataError,
  syncStatus,
  lastSyncedAt,
  onRefresh,
  onEditDrug,
  onAuditDrug,
}) => {
  const [auditTick, setAuditTick] = useState(0);
  const [rerunning, setRerunning] = useState(false);
  const [priorityFilter, setPriorityFilter] = useState<'all' | AuditPriority>('all');
  const [domainFilter, setDomainFilter] = useState<'all' | AuditDomain>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [baseline, setBaseline] = useState<AuditBaselineSnapshot>(() => loadSavedBaseline());

  const report = useMemo(() => {
    void auditTick;
    return runSystemHealthAudit({
      allDrugs,
      publishedDrugs,
      allEntries,
      publishedEntries,
      textbooks,
      revisions,
      user,
      isAdmin,
      authReady,
      dataError,
      syncStatus,
      lastSyncedAt,
      runtimeTelemetry: collectRuntimeTelemetry(),
    });
  }, [
    auditTick,
    allDrugs,
    publishedDrugs,
    allEntries,
    publishedEntries,
    textbooks,
    revisions,
    user,
    isAdmin,
    authReady,
    dataError,
    syncStatus,
    lastSyncedAt,
  ]);

  const drugByName = useMemo(
    () => new Map(allDrugs.map((d) => [d.genericName.toLowerCase(), d])),
    [allDrugs]
  );

  const filteredIssues = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return report.issues.filter((issue) => {
      if (priorityFilter !== 'all' && issue.priority !== priorityFilter) return false;
      if (domainFilter !== 'all' && issue.domain !== domainFilter) return false;
      if (!q) return true;
      return (
        issue.title.toLowerCase().includes(q) ||
        issue.summary.toLowerCase().includes(q) ||
        issue.domainLabel.toLowerCase().includes(q) ||
        issue.affectedMedications.some((m) => m.toLowerCase().includes(q)) ||
        issue.affectedModules.some((m) => m.toLowerCase().includes(q))
      );
    });
  }, [report.issues, priorityFilter, domainFilter, searchQuery]);

  const handleRerunAudit = async () => {
    setRerunning(true);
    try {
      await onRefresh();
      setAuditTick((t) => t + 1);
    } finally {
      setRerunning(false);
    }
  };

  const handleExportReport = () => {
    const dateStamp = new Date().toISOString().slice(0, 10);
    downloadJsonReport(`psychrx-system-health-audit-${dateStamp}.json`, {
      ...report,
      baselineComparison: {
        baseline,
        deltas: {
          overallReadinessDelta: report.scores.overallReadinessScore - baseline.overallReadinessScore,
          clinicalContentDelta: report.scores.clinicalContentScore - baseline.clinicalContentScore,
          citationIntegrityDelta:
            report.scores.citationIntegrityScore - baseline.citationIntegrityScore,
          moduleIntegrationDelta:
            report.scores.moduleIntegrationScore - baseline.moduleIntegrationScore,
          safetyCriticalUnresolvedDelta:
            report.phase2Metrics.safetyCriticalUnresolvedMeds -
            baseline.safetyCriticalUnresolvedMeds,
        },
      },
    });
  };

  const handlePinCurrentAsBaseline = () => {
    const next: AuditBaselineSnapshot = {
      label: 'Pinned Live Baseline',
      capturedAt: new Date().toISOString().slice(0, 10),
      overallReadinessScore: report.scores.overallReadinessScore,
      clinicalContentScore: report.scores.clinicalContentScore,
      citationIntegrityScore: report.scores.citationIntegrityScore,
      securityScore: report.scores.securityScore,
      moduleIntegrationScore: report.scores.moduleIntegrationScore,
      safetyCriticalUnresolvedMeds: report.phase2Metrics.safetyCriticalUnresolvedMeds,
      interactionPendingCount: report.phase2Metrics.interactionSeverityReview.pendingCount,
      clinicalCitationVerificationPct: report.phase2Metrics.clinicalCitationVerificationPct,
    };
    setBaseline(next);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(BASELINE_STORAGE_KEY, JSON.stringify(next));
    }
  };

  const handleResetBaseline = () => {
    setBaseline(DEFAULT_PRE_PHASE2_BASELINE);
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(BASELINE_STORAGE_KEY);
    }
  };

  const scoreCards = [
    {
      label: 'Overall Readiness',
      score: report.scores.overallReadinessScore,
      sub: `${report.issueCounts.critical} critical · ${report.issueCounts.high} high priority`,
    },
    {
      label: 'Clinical Content Integrity',
      score: report.scores.clinicalContentScore,
      sub: `${report.clinicalContentSummary.averageCompletenessPct}% avg completeness · ${report.clinicalContentSummary.monographsMissingSafetyCritical} safety gaps`,
    },
    {
      label: 'Citation Integrity',
      score: report.scores.citationIntegrityScore,
      sub: `${report.citationSummary.totalCitationsScanned} refs · ${report.citationSummary.publishedMonographsWithUnresolvedCitationFlags} unresolved flags`,
    },
    {
      label: 'Security Readiness',
      score: report.scores.securityScore,
      sub: `${report.securityChecklist.filter((c) => c.status === 'pass').length}/${report.securityChecklist.length} safeguards verified`,
    },
    {
      label: 'Module Integration',
      score: report.scores.moduleIntegrationScore,
      sub: `${report.moduleIntegrationSummary.emptyProtocolModules.length} empty protocol module(s)`,
    },
    {
      label: 'UX & Performance',
      score: report.scores.performanceScore,
      sub: report.telemetry.largestJsTransferKb
        ? `Largest JS ~${report.telemetry.largestJsTransferKb} KB · ${report.databaseIntegrity.totalMedications}/500 docs`
        : `${report.databaseIntegrity.totalMedications}/500 docs loaded`,
    },
  ];

  const renderCheckIcon = (status: 'pass' | 'warn' | 'fail') => {
    if (status === 'pass') {
      return <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />;
    }
    if (status === 'warn') {
      return <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" />;
    }
    return <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700 dark:text-red-400" />;
  };

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="rounded-lg border border-border bg-card p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-teal-700 dark:text-teal-400" />
              <h2 className="font-display text-base font-semibold text-foreground">
                Pre-Release System Health & Readiness Audit
              </h2>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Read-only diagnostic across 7 clinical, governance, security, and performance domains.
              Evaluated at{' '}
              <span className="font-mono tabular-nums text-foreground">
                {new Date(report.generatedAt).toLocaleString()}
              </span>{' '}
              ({report.auditScope}).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={rerunning}
              onClick={() => void handleRerunAudit()}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${rerunning ? 'animate-spin' : ''}`} />
              {rerunning ? 'Auditing...' : 'Re-Run Pre-Release Audit'}
            </Button>
            <Button variant="accent" size="sm" onClick={handleExportReport}>
              <Download className="h-3.5 w-3.5" />
              Export JSON Audit Report
            </Button>
          </div>
        </div>
      </div>

      {/* 6 Readiness Score Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-6">
        {scoreCards.map((card) => (
          <div key={card.label} className="rounded-lg border border-border bg-card p-4">
            <p className="text-[11px] font-medium text-muted-foreground">{card.label}</p>
            <p
              className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${scoreColorClass(
                card.score
              )}`}
            >
              {card.score}%
            </p>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted">
              <div
                className={`h-full ${
                  card.score >= 85
                    ? 'bg-emerald-600 dark:bg-emerald-400'
                    : card.score >= 70
                      ? 'bg-teal-600 dark:bg-teal-400'
                      : card.score >= 55
                        ? 'bg-amber-600 dark:bg-amber-400'
                        : 'bg-red-600 dark:bg-red-400'
                }`}
                style={{ width: `${card.score}%` }}
              />
            </div>
            <p className="mt-2 text-[11px] leading-snug text-muted-foreground">{card.sub}</p>
          </div>
        ))}
      </div>

      {/* Transparent Score Formulas */}
      <div className="rounded-lg border border-border bg-card p-4">
        <p className="text-xs font-semibold text-foreground mb-2">
          Computed Scoring Methodology (Weighted Readiness Breakdown)
        </p>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5 text-[11px]">
          {report.scores.scoreBreakdowns.map((item) => (
            <div key={item.key} className="rounded border border-border bg-muted/30 p-2.5 space-y-1">
              <div className="flex items-center justify-between font-medium text-foreground">
                <span>{item.label}</span>
                <span className="font-mono tabular-nums">
                  {item.score}% ({item.weightPct}% wt)
                </span>
              </div>
              <p className="text-muted-foreground leading-snug">{item.formulaSummary}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Phase 2 Clinical Governance Indicators & Before vs After Comparison */}
      <div className="grid gap-6 lg:grid-cols-3">
        <section className="rounded-lg border border-border bg-card p-5 space-y-3 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-sm font-semibold text-foreground">
              Phase 2 Clinical Safety &amp; Standardization Governance Indicators
            </h3>
            <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
              9 tracked quality indicators
            </span>
          </div>
          <div className="grid gap-3 sm:grid-cols-3 text-xs">
            <div className="rounded border border-border bg-muted/25 p-3">
              <p className="text-[11px] text-muted-foreground">1. Unresolved Safety Gaps</p>
              <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-red-700 dark:text-red-400">
                {report.phase2Metrics.safetyCriticalUnresolvedMeds} meds
              </p>
              <p className="text-[11px] text-muted-foreground">
                of {report.phase2Metrics.safetyCriticalTotalInQueue} in safety queue
              </p>
            </div>
            <div className="rounded border border-border bg-muted/25 p-3">
              <p className="text-[11px] text-muted-foreground">2. Interaction Severity Review</p>
              <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-foreground">
                {report.phase2Metrics.interactionSeverityReview.progressPct}%
              </p>
              <p className="text-[11px] text-muted-foreground">
                {report.phase2Metrics.interactionSeverityReview.reviewedCount}/
                {report.phase2Metrics.interactionSeverityReview.totalFlagged} confirmed
              </p>
            </div>
            <div className="rounded border border-border bg-muted/25 p-3">
              <p className="text-[11px] text-muted-foreground">3. Receptor Standardization</p>
              <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-teal-700 dark:text-teal-400">
                {report.phase2Metrics.receptorStandardization.progressPct}%
              </p>
              <p className="text-[11px] text-muted-foreground">
                {report.phase2Metrics.receptorStandardization.canonicalMappedCount}/
                {report.phase2Metrics.receptorStandardization.totalRows} canonical ·{' '}
                {report.phase2Metrics.receptorStandardization.unspecifiedActionCount -
                  report.phase2Metrics.receptorStandardization.reviewedUnspecifiedCount}{' '}
                unspec
              </p>
            </div>
            <div className="rounded border border-border bg-muted/25 p-3">
              <p className="text-[11px] text-muted-foreground">4. CYP450 Profile Review</p>
              <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-foreground">
                {report.phase2Metrics.cyp450Review.progressPct}%
              </p>
              <p className="text-[11px] text-muted-foreground">
                {report.phase2Metrics.cyp450Review.reviewedUnspecifiedCount}/
                {report.phase2Metrics.cyp450Review.unspecifiedCount} unspec ·{' '}
                {report.phase2Metrics.cyp450Review.nonCypAcknowledgedCount} non-CYP ack
              </p>
            </div>
            <div className="rounded border border-border bg-muted/25 p-3">
              <p className="text-[11px] text-muted-foreground">5. Citation Metadata Complete</p>
              <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                {report.phase2Metrics.citationMetadataCompletenessPct}%
              </p>
              <p className="text-[11px] text-muted-foreground">
                Permitted &amp; structural fields
              </p>
            </div>
            <div className="rounded border border-border bg-muted/25 p-3">
              <p className="text-[11px] text-muted-foreground">6. Clinical Citation Verification</p>
              <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-amber-700 dark:text-amber-400">
                {report.phase2Metrics.clinicalCitationVerificationPct}%
              </p>
              <p className="text-[11px] text-muted-foreground">
                Explicit reviewer sign-off only
              </p>
            </div>
            <div className="rounded border border-border bg-muted/25 p-3">
              <p className="text-[11px] text-muted-foreground">7. Published Needing Re-Review</p>
              <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-foreground">
                {report.phase2Metrics.publishedRequiringReReviewCount}
              </p>
              <p className="text-[11px] text-muted-foreground">
                Unresolved safety/dosing/citation flags
              </p>
            </div>
            <div className="rounded border border-border bg-muted/25 p-3">
              <p className="text-[11px] text-muted-foreground">8. Acknowledged N/A Sections</p>
              <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-foreground">
                {report.phase2Metrics.acknowledgedUnsupportedSectionsCount}
              </p>
              <p className="text-[11px] text-muted-foreground">
                Recorded reviewer justifications
              </p>
            </div>
            <div className="rounded border border-border bg-muted/25 p-3">
              <p className="text-[11px] text-muted-foreground">9. Module Readiness</p>
              <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-teal-700 dark:text-teal-400">
                {report.phase2Metrics.moduleReadinessPct}%
              </p>
              <p className="text-[11px] text-muted-foreground">
                Mean across all 13 clinical modules
              </p>
            </div>
          </div>
        </section>

        <section className="rounded-lg border border-border bg-card p-5 space-y-3 text-xs">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-semibold text-foreground">
                Before vs. After Comparison
              </h3>
              <p className="text-[11px] text-muted-foreground">
                Baseline: {baseline.label} ({baseline.capturedAt})
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border text-muted-foreground">
                <tr>
                  <th className="py-1.5 font-medium">Metric</th>
                  <th className="py-1.5 text-right font-medium">Before</th>
                  <th className="py-1.5 text-right font-medium">Current</th>
                  <th className="py-1.5 text-right font-medium">Delta</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border font-mono tabular-nums">
                {[
                  {
                    label: 'Overall Readiness',
                    before: baseline.overallReadinessScore,
                    after: report.scores.overallReadinessScore,
                    suffix: '%',
                  },
                  {
                    label: 'Clinical Content',
                    before: baseline.clinicalContentScore,
                    after: report.scores.clinicalContentScore,
                    suffix: '%',
                  },
                  {
                    label: 'Citation Integrity',
                    before: baseline.citationIntegrityScore,
                    after: report.scores.citationIntegrityScore,
                    suffix: '%',
                  },
                  {
                    label: 'Module Integration',
                    before: baseline.moduleIntegrationScore,
                    after: report.scores.moduleIntegrationScore,
                    suffix: '%',
                  },
                  {
                    label: 'Citation Verified',
                    before: baseline.clinicalCitationVerificationPct,
                    after: report.phase2Metrics.clinicalCitationVerificationPct,
                    suffix: '%',
                  },
                  {
                    label: 'Safety Unresolved',
                    before: baseline.safetyCriticalUnresolvedMeds,
                    after: report.phase2Metrics.safetyCriticalUnresolvedMeds,
                    suffix: '',
                    invertGood: true,
                  },
                ].map((row) => {
                  const delta = row.after - row.before;
                  const deltaText = delta === 0 ? '0' : `${delta > 0 ? '+' : ''}${delta}${row.suffix}`;
                  const good = row.invertGood ? delta < 0 : delta > 0;
                  const bad = row.invertGood ? delta > 0 : delta < 0;
                  return (
                    <tr key={row.label}>
                      <td className="py-1.5 font-sans text-foreground">{row.label}</td>
                      <td className="py-1.5 text-right text-muted-foreground">
                        {row.before}
                        {row.suffix}
                      </td>
                      <td className="py-1.5 text-right font-semibold text-foreground">
                        {row.after}
                        {row.suffix}
                      </td>
                      <td
                        className={`py-1.5 text-right font-semibold ${
                          good
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : bad
                              ? 'text-red-700 dark:text-red-400'
                              : 'text-muted-foreground'
                        }`}
                      >
                        {deltaText}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap gap-2 border-t border-border pt-3">
            <Button type="button" variant="outline" size="sm" onClick={handlePinCurrentAsBaseline}>
              Pin Current as Baseline
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={handleResetBaseline}>
              Reset Baseline
            </Button>
          </div>
        </section>
      </div>

      {/* Prioritized Issues & Corrective Actions */}
      <section className="space-y-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-1 rounded-md bg-muted p-1">
            {(
              [
                { key: 'all', label: `All (${report.issueCounts.total})` },
                { key: 'critical', label: `Critical (${report.issueCounts.critical})` },
                { key: 'high', label: `High (${report.issueCounts.high})` },
                { key: 'medium', label: `Medium (${report.issueCounts.medium})` },
                { key: 'low', label: `Low (${report.issueCounts.low})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setPriorityFilter(tab.key)}
                className={`rounded px-2.5 py-1 text-xs font-medium cursor-pointer whitespace-nowrap ${
                  priorityFilter === tab.key
                    ? 'bg-card text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter issues by audit domain"
              value={domainFilter}
              onChange={(e) => setDomainFilter(e.target.value as 'all' | AuditDomain)}
              className="h-9 rounded-md border border-input bg-card px-2.5 text-xs text-foreground"
            >
              <option value="all">All 7 Audit Domains</option>
              {(Object.keys(AUDIT_DOMAIN_LABELS) as AuditDomain[]).map((d) => (
                <option key={d} value={d}>
                  {AUDIT_DOMAIN_LABELS[d]}
                </option>
              ))}
            </select>
            <div className="relative w-64">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter by drug, module, or issue..."
                className="h-9 pl-8 text-xs"
              />
            </div>
          </div>
        </div>

        {filteredIssues.length === 0 ? (
          <div className="rounded-lg border border-border bg-card p-6 text-center text-xs text-muted-foreground">
            No findings match the selected priority, domain, or search filter.
          </div>
        ) : (
          <div className="space-y-3">
            {filteredIssues.map((issue) => {
              const pStyle = priorityStyle(issue.priority);
              return (
                <div
                  key={issue.id}
                  className={`rounded-lg border bg-card p-4 space-y-2.5 ${pStyle.border}`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                        <span className={`font-mono ${pStyle.labelClass}`}>{pStyle.label}</span>
                        <span className="text-muted-foreground">·</span>
                        <span className="text-muted-foreground">{issue.domainLabel}</span>
                      </div>
                      <h3 className="font-display text-sm font-semibold text-foreground">
                        {issue.title}
                      </h3>
                    </div>
                  </div>

                  <p className="text-xs text-muted-foreground leading-relaxed">{issue.summary}</p>

                  <div className="grid gap-3 pt-1 text-xs md:grid-cols-2">
                    <div>
                      <p className="text-[11px] font-medium text-muted-foreground">
                        Affected Modules
                      </p>
                      <p className="mt-0.5 text-foreground">
                        {issue.affectedModules.length > 0
                          ? issue.affectedModules.join(', ')
                          : 'System-wide'}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] font-medium text-muted-foreground">
                        Affected Medications ({issue.affectedMedications.length})
                      </p>
                      {issue.affectedMedications.length === 0 ? (
                        <p className="mt-0.5 text-muted-foreground">Not medication-specific</p>
                      ) : (
                        <div className="mt-1 flex flex-wrap gap-1.5">
                          {issue.affectedMedications.slice(0, 12).map((medName) => {
                            const matched = drugByName.get(medName.toLowerCase());
                            return matched ? (
                              <button
                                key={medName}
                                type="button"
                                onClick={() => onAuditDrug(matched)}
                                className="rounded border border-border bg-muted/40 px-2 py-0.5 text-[11px] font-medium text-foreground hover:border-teal-600 hover:text-teal-700 dark:hover:text-teal-400 cursor-pointer"
                                title={`Audit ${matched.genericName}`}
                              >
                                {medName}
                              </button>
                            ) : (
                              <span
                                key={medName}
                                className="rounded border border-border bg-muted/40 px-2 py-0.5 text-[11px] text-muted-foreground"
                              >
                                {medName}
                              </span>
                            );
                          })}
                          {issue.affectedMedications.length > 12 && (
                            <span className="text-[11px] text-muted-foreground self-center">
                              +{issue.affectedMedications.length - 12} more (see JSON export)
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {issue.evidence.length > 0 && (
                    <div className="rounded border border-border bg-muted/30 p-2.5 text-[11px] space-y-1">
                      <p className="font-semibold text-foreground">Diagnostic Evidence</p>
                      <ul className="list-disc pl-4 space-y-0.5 text-muted-foreground max-h-32 overflow-y-auto">
                        {issue.evidence.map((ev, i) => (
                          <li key={i}>{ev}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2 text-xs">
                    <p className="text-foreground">
                      <strong className="text-teal-700 dark:text-teal-400">
                        Recommended Action:
                      </strong>{' '}
                      {issue.recommendedAction}
                    </p>
                    {issue.affectedMedications.length === 1 &&
                      drugByName.get(issue.affectedMedications[0].toLowerCase()) && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            const target = drugByName.get(issue.affectedMedications[0].toLowerCase());
                            if (target) onEditDrug(target);
                          }}
                        >
                          Edit Monograph
                        </Button>
                      )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Domain Breakdown Grid */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Drug Class Distribution */}
        <section className="rounded-lg border border-border bg-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-semibold text-foreground">
              Medication Inventory by Drug Class
            </h3>
            <span className="font-mono text-xs tabular-nums text-muted-foreground">
              Total: {report.databaseIntegrity.totalMedications} (
              {report.databaseIntegrity.publishedMedications} published)
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border text-muted-foreground">
                <tr>
                  <th className="py-2 font-medium">Drug Class</th>
                  <th className="py-2 text-right font-medium">Published</th>
                  <th className="py-2 text-right font-medium">Draft / Review</th>
                  <th className="py-2 text-right font-medium">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {report.databaseIntegrity.byDrugClass.map((row) => (
                  <tr key={row.drugClass}>
                    <td className="py-2 font-medium text-foreground">{row.drugClass}</td>
                    <td className="py-2 text-right font-mono tabular-nums text-foreground">
                      {row.published}
                    </td>
                    <td className="py-2 text-right font-mono tabular-nums text-muted-foreground">
                      {row.nonPublic}
                    </td>
                    <td className="py-2 text-right font-mono tabular-nums font-semibold text-foreground">
                      {row.total}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Citation & Clinical Anomaly Telemetry */}
        <section className="rounded-lg border border-border bg-card p-5 space-y-4">
          <h3 className="font-display text-sm font-semibold text-foreground">
            Citation & Pharmacology Verification Counters
          </h3>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="rounded border border-border bg-muted/30 p-3">
              <p className="text-[11px] text-muted-foreground">Total Citations Scanned</p>
              <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-foreground">
                {report.citationSummary.totalCitationsScanned}
              </p>
              <p className="text-[11px] text-muted-foreground">
                {report.citationSummary.textbookCitationsCount} textbook ·{' '}
                {report.citationSummary.regulatoryCitationsCount} regulatory ·{' '}
                {report.citationSummary.guidelineCitationsCount} guideline
              </p>
            </div>
            <div className="rounded border border-border bg-muted/30 p-3">
              <p className="text-[11px] text-muted-foreground">Draft-Status Nested Refs</p>
              <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-amber-700 dark:text-amber-400">
                {report.citationSummary.draftStatusCitationsInPublishedMonographs}
              </p>
              <p className="text-[11px] text-muted-foreground">
                Across {report.citationSummary.monographsWithDraftStatusCitations} published drugs
              </p>
            </div>
            <div className="rounded border border-border bg-muted/30 p-3">
              <p className="text-[11px] text-muted-foreground">Interaction Severity Gaps</p>
              <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-foreground">
                {report.clinicalContentSummary.interactionSeverityMismatches.length}
              </p>
              <p className="text-[11px] text-muted-foreground">
                High-risk wording tagged standard/unset
              </p>
            </div>
            <div className="rounded border border-border bg-muted/30 p-3">
              <p className="text-[11px] text-muted-foreground">Receptor Naming Variants</p>
              <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-foreground">
                {report.clinicalContentSummary.receptorNamingClusters.length}
              </p>
              <p className="text-[11px] text-muted-foreground">
                Duplicate target clusters + {report.clinicalContentSummary.unspecifiedCypStrengths.length} unspecified CYP
              </p>
            </div>
          </div>

          <div className="space-y-1.5 border-t border-border pt-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Duplicate IDs / Slugs / Names</span>
              <span className="font-mono font-semibold text-foreground">
                {report.databaseIntegrity.duplicateIds.length +
                  report.databaseIntegrity.duplicateSlugs.length +
                  report.databaseIntegrity.duplicateNames.length}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Unapproved Citation Sources</span>
              <span className="font-mono font-semibold text-foreground">
                {report.citationSummary.unapprovedSourcesCount}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Published Monographs with Citation Flags</span>
              <span className="font-mono font-semibold text-foreground">
                {report.citationSummary.publishedMonographsWithUnresolvedCitationFlags}
              </span>
            </div>
          </div>
        </section>
      </div>

      {/* Security, Publishing Workflow & UX/Performance Verification Checklists */}
      <div className="grid gap-6 lg:grid-cols-3">
        <section className="rounded-lg border border-border bg-card p-5 space-y-3">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-teal-700 dark:text-teal-400" />
            <h3 className="font-display text-sm font-semibold text-foreground">
              Security & Authorization
            </h3>
          </div>
          <div className="space-y-2.5 text-xs">
            {report.securityChecklist.map((item) => (
              <div key={item.id} className="flex items-start gap-2">
                {renderCheckIcon(item.status)}
                <div>
                  <p className="font-medium text-foreground">{item.check}</p>
                  <p className="text-[11px] text-muted-foreground leading-snug">{item.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-lg border border-border bg-card p-5 space-y-3">
          <h3 className="font-display text-sm font-semibold text-foreground">
            Publishing & Re-Review Workflow
          </h3>
          <div className="space-y-2.5 text-xs">
            {report.workflowChecks.map((item) => (
              <div key={item.id} className="flex items-start gap-2">
                {renderCheckIcon(item.status)}
                <div>
                  <p className="font-medium text-foreground">{item.check}</p>
                  <p className="text-[11px] text-muted-foreground leading-snug">{item.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-lg border border-border bg-card p-5 space-y-3">
          <h3 className="font-display text-sm font-semibold text-foreground">
            UX, Accessibility & Performance
          </h3>
          <div className="space-y-2.5 text-xs">
            {report.uxPerformanceChecks.map((item) => (
              <div key={item.id} className="flex items-start gap-2">
                {renderCheckIcon(item.status)}
                <div>
                  <p className="font-medium text-foreground">{item.check}</p>
                  <p className="text-[11px] text-muted-foreground leading-snug">{item.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
