import React, { useMemo } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Download,
  Edit3,
  Link2Off,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { triggerTextDownload } from '@/src/components/clinical/ClinicalShared';
import { Button } from '@/src/components/ui/button';
import { SAFETY_CRITICAL_CATEGORY_LABELS } from '@/src/lib/completenessAudit';
import { buildPhase3ModuleIntegrationReport } from '@/src/lib/clinicalKnowledgeEngine';
import { formatContentStatus } from '@/src/lib/clinicalFormatters';
import { computeModuleCoverageReport } from '@/src/lib/moduleCoverage';
import type {
  ClinicalEntry,
  DrugMonograph,
  PermittedTextbookRecord,
} from '@/src/types/clinical';

interface ModuleCoverageDashboardProps {
  allDrugs: DrugMonograph[];
  publishedDrugs: DrugMonograph[];
  allEntries: ClinicalEntry[];
  publishedEntries: ClinicalEntry[];
  textbooks: PermittedTextbookRecord[];
  lastSyncedAt: string | null;
  syncStatus: 'idle' | 'syncing' | 'synced' | 'error';
  onRefresh: () => Promise<void>;
  onEditDrug: (drug: DrugMonograph) => void;
  onAuditDrug: (drug: DrugMonograph) => void;
}

export const ModuleCoverageDashboard: React.FC<ModuleCoverageDashboardProps> = ({
  allDrugs,
  publishedDrugs,
  allEntries,
  publishedEntries,
  textbooks,
  lastSyncedAt,
  syncStatus,
  onRefresh,
  onEditDrug,
  onAuditDrug,
}) => {
  const report = useMemo(
    () =>
      computeModuleCoverageReport({
        allDrugs,
        publishedDrugs,
        allEntries,
        publishedEntries,
        textbooks,
        lastSyncedAt,
        syncStatus,
      }),
    [allDrugs, publishedDrugs, allEntries, publishedEntries, textbooks, lastSyncedAt, syncStatus]
  );

  const phase3Report = useMemo(
    () =>
      buildPhase3ModuleIntegrationReport({
        allDrugs,
        publishedDrugs,
        allEntries,
        publishedEntries,
      }),
    [allDrugs, publishedDrugs, allEntries, publishedEntries]
  );

  const drugById = useMemo(() => new Map(allDrugs.map((d) => [d.id, d])), [allDrugs]);

  const syncHealthy =
    report.synchronizationStatus.syncStatus === 'synced' &&
    report.synchronizationStatus.publicDrugsIsolatedFromDrafts &&
    report.synchronizationStatus.publicEntriesIsolatedFromDrafts &&
    report.synchronizationStatus.publishedCountMatchesAdmin;

  return (
    <div className="space-y-6">
      {/* 1. Module Synchronization Status Bar */}
      <div className="rounded-lg border border-border bg-card p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-muted text-teal-700 dark:text-teal-400">
              <Database className="h-4 w-4" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-sm font-semibold text-foreground">
                  Centralized Database Synchronization Status
                </h2>
                {syncHealthy ? (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Synchronized
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 dark:text-amber-400">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    {syncStatus === 'syncing' ? 'Syncing...' : 'Attention Required'}
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Last synchronized:{' '}
                <span className="font-mono tabular-nums text-foreground">
                  {lastSyncedAt ? new Date(lastSyncedAt).toLocaleString() : 'Pending'}
                </span>{' '}
                · Draft Isolation:{' '}
                <span className="font-medium text-foreground">
                  {report.synchronizationStatus.publicDrugsIsolatedFromDrafts &&
                  report.synchronizationStatus.publicEntriesIsolatedFromDrafts
                    ? 'Verified (0 unpublished records exposed publicly)'
                    : 'Isolation mismatch detected'}
                </span>
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                triggerTextDownload(
                  'psychrx-phase3-module-integration-report.json',
                  JSON.stringify(phase3Report, null, 2),
                  'application/json'
                )
              }
            >
              <Download className="h-3.5 w-3.5" />
              Export JSON Module Integration Report
            </Button>
            <Button variant="outline" size="sm" onClick={() => void onRefresh()}>
              <RefreshCw className="h-3.5 w-3.5" />
              Re-verify Sync
            </Button>
          </div>
        </div>
      </div>

      {/* 1B. Phase 3 Module Integration Governance & Verification Gates */}
      <section className="space-y-3 rounded-lg border border-border bg-card p-5">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h3 className="font-display text-sm font-semibold text-foreground">
              Phase 3 Module Integration Governance & Verification Gates
            </h3>
            <p className="mt-0.5 text-xs text-muted-foreground leading-relaxed">
              {phase3Report.verificationGateSummary.publishedVsVerifiedClarification}
            </p>
          </div>
          <span className="shrink-0 font-mono text-[11px] text-amber-800 dark:text-amber-300">
            {phase3Report.verificationGateSummary.monographNestedCitationSignOffPendingCount}{' '}
            monograph citations pending sign-off
          </span>
        </div>

        <div className="overflow-x-auto rounded-md border border-border">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-muted/50 text-muted-foreground">
              <tr>
                <th className="px-3 py-2.5 font-medium">Module</th>
                <th className="px-3 py-2.5 font-medium">Linked Meds</th>
                <th className="px-3 py-2.5 font-medium">Statements (Verified / Pending)</th>
                <th className="px-3 py-2.5 font-medium text-right">Citation %</th>
                <th className="px-3 py-2.5 font-medium text-right">Protocols (Pub / Ver)</th>
                <th className="px-3 py-2.5 font-medium text-right">Safety Issues</th>
                <th className="px-3 py-2.5 font-medium">Gate Status & Unavailable Functions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {phase3Report.moduleRows.map((row) => (
                <tr key={row.moduleId} className="hover:bg-muted/20 align-top">
                  <td className="px-3 py-2.5 font-semibold text-foreground whitespace-nowrap">
                    {row.moduleName}
                  </td>
                  <td className="px-3 py-2.5 font-mono tabular-nums text-foreground whitespace-nowrap">
                    {row.linkedMedications}/{row.totalPublishedMedications}
                    <div className="text-[11px] font-normal text-muted-foreground">
                      {row.missingSourceDataCount} missing
                    </div>
                  </td>
                  <td className="px-3 py-2.5 font-mono tabular-nums whitespace-nowrap">
                    <span className="text-foreground font-semibold">{row.availableStatements}</span>
                    <div className="text-[11px] text-muted-foreground">
                      {row.clinicallyVerifiedStatements} verified ·{' '}
                      {row.unverifiedOrPendingSignoffStatements} pending
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-foreground whitespace-nowrap">
                    {row.citationCoveragePct}%
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-foreground whitespace-nowrap">
                    {row.publishedProtocols} / {row.verifiedProtocols}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                    <span
                      className={
                        row.unresolvedSafetyCriticalIssues > 0
                          ? 'font-semibold text-red-700 dark:text-red-400'
                          : 'text-emerald-700 dark:text-emerald-400'
                      }
                    >
                      {row.unresolvedSafetyCriticalIssues}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-[11px] min-w-[240px]">
                    <div className="flex items-center gap-1 font-medium">
                      {row.verificationGateStatus === 'awaiting_verified_datasets' ? (
                        <span className="inline-flex items-center gap-1 text-amber-800 dark:text-amber-300">
                          <Lock className="h-3 w-3 shrink-0" />
                          Awaiting Verified Datasets
                        </span>
                      ) : row.verificationGateStatus === 'operational_with_gated_calculators' ? (
                        <span className="inline-flex items-center gap-1 text-teal-700 dark:text-teal-400">
                          <CheckCircle2 className="h-3 w-3 shrink-0" />
                          Operational (Calculators Gated)
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                          <CheckCircle2 className="h-3 w-3 shrink-0" />
                          Operational (Monograph-Driven)
                        </span>
                      )}
                    </div>
                    {row.unavailableFunctions.length > 0 && (
                      <ul className="mt-1 list-disc pl-4 text-muted-foreground space-y-0.5">
                        {row.unavailableFunctions.map((fn, idx) => (
                          <li key={idx}>{fn}</li>
                        ))}
                      </ul>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 2. Top-Level Coverage & Governance Summary Grid */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-6">
        <div className="rounded-lg border border-border bg-card p-4">
          <p className="text-[11px] font-medium text-muted-foreground">Drug Monographs</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-foreground">
            {report.drugStats.total}
          </p>
          <p className="mt-1 text-[11px] text-muted-foreground">
            {report.drugStats.published} published · {report.drugStats.draft + report.drugStats.pendingReview + report.drugStats.verified} non-public
          </p>
        </div>

        <div className="rounded-lg border border-border bg-card p-4">
          <p className="text-[11px] font-medium text-muted-foreground">Clinical Entries</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-foreground">
            {report.entryStats.total}
          </p>
          <p className="mt-1 text-[11px] text-muted-foreground">
            {report.entryStats.published} published · {report.independentProtocolSummary.populatedModuleCount}/
            {report.independentProtocolSummary.totalProtocolModules} types
          </p>
        </div>

        <div className="rounded-lg border border-border bg-card p-4">
          <p className="text-[11px] font-medium text-muted-foreground">Avg Published Completeness</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-teal-700 dark:text-teal-400">
            {report.completenessSummary.averagePublishedPct}%
          </p>
          <p className="mt-1 text-[11px] text-muted-foreground tabular-nums">
            {report.completenessSummary.totalEmptyFieldsPublished} empty of{' '}
            {report.completenessSummary.totalFieldsPublished} fields
          </p>
        </div>

        <div className="rounded-lg border border-border bg-card p-4">
          <p className="text-[11px] font-medium text-muted-foreground">Citation Flags</p>
          <p
            className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${
              report.citationAuditSummary.totalMonographFlags +
                report.citationAuditSummary.totalEntryFlags >
              0
                ? 'text-amber-700 dark:text-amber-400'
                : 'text-emerald-700 dark:text-emerald-400'
            }`}
          >
            {report.citationAuditSummary.totalMonographFlags +
              report.citationAuditSummary.totalEntryFlags}
          </p>
          <p className="mt-1 text-[11px] text-muted-foreground tabular-nums">
            {report.citationAuditSummary.totalPublishedCitationsIndexed} published citations
            indexed
          </p>
        </div>

        <div className="rounded-lg border border-border bg-card p-4">
          <p className="text-[11px] font-medium text-muted-foreground">Safety-Critical Gaps</p>
          <p
            className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${
              report.safetyCriticalGaps.publishedDrugsWithGaps > 0
                ? 'text-red-700 dark:text-red-400'
                : 'text-emerald-700 dark:text-emerald-400'
            }`}
          >
            {report.safetyCriticalGaps.publishedDrugsWithGaps}
          </p>
          <p className="mt-1 text-[11px] text-muted-foreground">
            published monographs ({report.safetyCriticalGaps.allDrugsWithGaps} total)
          </p>
        </div>

        <div className="rounded-lg border border-border bg-card p-4">
          <p className="text-[11px] font-medium text-muted-foreground">Orphaned References</p>
          <p
            className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${
              report.orphanedReferences.length > 0
                ? 'text-amber-700 dark:text-amber-400'
                : 'text-emerald-700 dark:text-emerald-400'
            }`}
          >
            {report.orphanedReferences.length}
          </p>
          <p className="mt-1 text-[11px] text-muted-foreground">
            unmatched drug slugs in entries
          </p>
        </div>
      </div>

      {/* 3. Medication-Specific Data Coverage Across All Clinical Modules */}
      <section className="space-y-2.5">
        <div>
          <h3 className="font-display text-sm font-semibold text-foreground">
            Medication-Specific & Protocol Coverage by Clinical Module
          </h3>
          <p className="text-xs text-muted-foreground">
            Shows how many published drug monographs automatically supply each module alongside
            published independent ClinicalModuleEntry protocols.
          </p>
        </div>

        <div className="overflow-x-auto rounded-lg border border-border bg-card">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-muted/50 text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">Clinical Module</th>
                <th className="px-4 py-3 font-medium">Connected Monograph Fields</th>
                <th className="px-4 py-3 font-medium">Published Monograph Coverage</th>
                <th className="px-4 py-3 font-medium text-right">Independent Protocols</th>
                <th className="px-4 py-3 font-medium">Readiness Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {report.medicationCoverage.map((row) => (
                <tr key={row.moduleId} className="hover:bg-muted/20">
                  <td className="px-4 py-3 font-semibold text-foreground whitespace-nowrap">
                    {row.moduleName}
                  </td>
                  <td className="px-4 py-3 font-mono text-[11px] text-muted-foreground">
                    {row.sourceFields}
                  </td>
                  <td className="px-4 py-3">
                    {row.requiresIndependentJson ? (
                      <span className="text-muted-foreground italic">
                        Independent JSON required
                      </span>
                    ) : (
                      <div className="flex items-center gap-2.5">
                        <div className="h-1.5 w-24 overflow-hidden rounded-full bg-muted">
                          <div
                            className="h-full bg-teal-600 dark:bg-teal-400"
                            style={{ width: `${row.coveragePct}%` }}
                          />
                        </div>
                        <span className="font-mono tabular-nums text-foreground">
                          {row.populatedDrugCount}/{row.totalPublishedDrugs} ({row.coveragePct}%)
                        </span>
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-foreground">
                    {row.independentEntryCount}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    {row.requiresIndependentJson ? (
                      row.independentEntryCount > 0 ? (
                        <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                          Active (Independent JSON)
                        </span>
                      ) : (
                        <span className="text-amber-700 dark:text-amber-400 font-medium">
                          Awaiting Independent JSON
                        </span>
                      )
                    ) : row.populatedDrugCount > 0 ? (
                      <span className="text-teal-700 dark:text-teal-400 font-medium">
                        Live from Monographs
                        {row.independentEntryCount > 0 ? ' + Protocols' : ''}
                      </span>
                    ) : (
                      <span className="text-muted-foreground">No Populated Data</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 4. Independent Clinical Module Entries by moduleType + Missing Fields */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-lg border border-border bg-card p-5 space-y-3">
          <div>
            <h3 className="font-display text-sm font-semibold text-foreground">
              Independent Clinical Module Database (By moduleType)
            </h3>
            <p className="text-xs text-muted-foreground">
              Counts of standalone ClinicalModuleEntry records across all 11 protocol categories.
            </p>
          </div>
          <div className="divide-y divide-border text-xs">
            {report.entryStats.byModuleType.map((row) => (
              <div key={row.moduleType} className="flex items-center justify-between py-2">
                <div>
                  <span className="font-medium text-foreground">{row.label}</span>
                  <span className="ml-2 font-mono text-[11px] text-muted-foreground">
                    {row.moduleType}
                  </span>
                </div>
                <div className="font-mono tabular-nums text-muted-foreground">
                  <span className="font-semibold text-foreground">{row.published}</span> pub ·{' '}
                  {row.unpublished} draft/review
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-lg border border-border bg-card p-5 space-y-3">
          <div>
            <h3 className="font-display text-sm font-semibold text-foreground">
              Most Frequently Missing Monograph Fields (Published)
            </h3>
            <p className="text-xs text-muted-foreground">
              Fields currently empty across the {report.drugStats.published} published drug
              monographs.
            </p>
          </div>
          {report.completenessSummary.mostMissingFields.length === 0 ? (
            <div className="flex items-center gap-2 rounded-md border border-teal-600/30 bg-teal-50/40 p-3 text-xs text-teal-800 dark:bg-teal-950/20 dark:text-teal-300">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              All structured clinical fields are populated across all published monographs.
            </div>
          ) : (
            <div className="divide-y divide-border text-xs">
              {report.completenessSummary.mostMissingFields.map((item) => (
                <div key={item.key} className="flex items-center justify-between py-2">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-foreground">{item.label}</span>
                    {item.safetyCritical && (
                      <span className="text-[11px] font-semibold text-red-700 dark:text-red-400">
                        Safety-Critical
                      </span>
                    )}
                  </div>
                  <span className="font-mono tabular-nums text-muted-foreground">
                    Missing in {item.missingCount}/{item.totalPublished}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* 5. Safety-Critical Gaps Detail + Orphaned References */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-lg border border-border bg-card p-5 space-y-3">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-red-700 dark:text-red-400" />
            <h3 className="font-display text-sm font-semibold text-foreground">
              Safety-Critical Gaps Across Monographs
            </h3>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 text-xs">
            {report.safetyCriticalGaps.byCategory.map((cat) => (
              <div
                key={cat.category}
                className="rounded-md border border-border bg-muted/30 px-3 py-2"
              >
                <p className="text-[11px] text-muted-foreground">
                  {SAFETY_CRITICAL_CATEGORY_LABELS[cat.category]}
                </p>
                <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-foreground">
                  {cat.missingInPublishedCount} missing
                </p>
              </div>
            ))}
          </div>

          {report.safetyCriticalGaps.affectedDrugs.length === 0 ? (
            <p className="text-xs text-teal-700 dark:text-teal-400">
              All monographs contain verified data across Dosage, Serious Adverse Effects,
              Contraindications, Drug Interactions, and Monitoring.
            </p>
          ) : (
            <div className="divide-y divide-border text-xs">
              {report.safetyCriticalGaps.affectedDrugs.map((item) => {
                const fullDrug = drugById.get(item.drugId);
                return (
                  <div
                    key={item.drugId}
                    className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                  >
                    <div>
                      <p className="font-semibold text-foreground">
                        {item.genericName}{' '}
                        <span className="font-normal text-muted-foreground">
                          ({formatContentStatus(item.status)} · {item.completenessPct}%)
                        </span>
                      </p>
                      <p className="text-[11px] text-red-700 dark:text-red-400">
                        Missing: {item.missingFieldLabels.join(', ')}
                      </p>
                    </div>
                    {fullDrug && (
                      <div className="flex items-center gap-1.5">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => onAuditDrug(fullDrug)}
                        >
                          Audit
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => onEditDrug(fullDrug)}
                        >
                          <Edit3 className="h-3 w-3" />
                          Edit
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="rounded-lg border border-border bg-card p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Link2Off className="h-4 w-4 text-amber-700 dark:text-amber-400" />
            <h3 className="font-display text-sm font-semibold text-foreground">
              Orphaned Medication References Audit
            </h3>
          </div>
          <p className="text-xs text-muted-foreground">
            Detects <span className="font-mono">relatedDrugSlugs</span> on clinical module entries
            that do not match any monograph or point to an unpublished draft from a published
            protocol.
          </p>

          {report.orphanedReferences.length === 0 ? (
            <div className="flex items-center gap-2 rounded-md border border-teal-600/30 bg-teal-50/40 p-3 text-xs text-teal-800 dark:bg-teal-950/20 dark:text-teal-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              0 orphaned medication references detected across all clinical module entries.
            </div>
          ) : (
            <div className="divide-y divide-border text-xs">
              {report.orphanedReferences.map((orphan, idx) => (
                <div key={`${orphan.entryId}-${orphan.referencedSlug}-${idx}`} className="py-2">
                  <p className="font-medium text-foreground">
                    {orphan.entryTitle}{' '}
                    <span className="font-mono text-[11px] text-muted-foreground">
                      ({orphan.moduleType})
                    </span>
                  </p>
                  <p className="text-[11px] text-amber-800 dark:text-amber-300">
                    Unresolved slug <span className="font-mono">{orphan.referencedSlug}</span> —{' '}
                    {orphan.reason === 'missing_monograph'
                      ? 'No monograph exists with this slug'
                      : 'Published entry links to an unpublished draft monograph'}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
