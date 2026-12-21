import React, { useMemo, useState } from 'react';
import { BookCheck, CheckCircle2, Filter, Layers, ShieldCheck } from 'lucide-react';
import { StatusText } from '@/src/components/clinical/ClinicalShared';
import { Button } from '@/src/components/ui/button';
import { Input } from '@/src/components/ui/input';
import {
  previewClassificationMigration,
  resolveDrugClassification,
} from '@/src/data/classificationRegistry';
import { saveDrugMonograph } from '@/src/lib/clinicalRepository';
import {
  applyBatchCitationVerificationToDrug,
  buildCitationGovernanceQueue,
} from '@/src/lib/clinicalReviewQueues';
import type { ContentStatus, DrugMonograph } from '@/src/types/clinical';

interface ClassificationCitationPanelProps {
  allDrugs: DrugMonograph[];
  reviewerDefaultName: string;
  onRefresh: () => Promise<void>;
}

export const ClassificationCitationPanel: React.FC<ClassificationCitationPanelProps> = ({
  allDrugs,
  reviewerDefaultName,
  onRefresh,
}) => {
  const [subTab, setSubTab] = useState<'citations' | 'classification'>('citations');
  const [classSearch, setClassSearch] = useState('');

  // Citation governance state
  const [citSearch, setCitSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ContentStatus>('draft');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'textbook' | 'regulatory' | 'guideline'>('all');
  const [visibleLimit, setVisibleLimit] = useState(50);
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(() => new Set());
  const [targetStatus, setTargetStatus] = useState<ContentStatus>('verified');
  const [reviewerName, setReviewerName] = useState(reviewerDefaultName);
  const [reviewDate, setReviewDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [verificationNote, setVerificationNote] = useState('');
  const [confirmedExplicitly, setConfirmedExplicitly] = useState(false);
  const [applying, setApplying] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const classificationRows = useMemo(() => {
    const q = classSearch.trim().toLowerCase();
    return allDrugs
      .map((drug) => ({ drug, resolved: resolveDrugClassification(drug) }))
      .filter(({ drug, resolved }) => {
        if (!q) return true;
        return (
          drug.genericName.toLowerCase().includes(q) ||
          resolved.primaryClass.toLowerCase().includes(q) ||
          resolved.pharmacologicalSubclass.toLowerCase().includes(q) ||
          resolved.rawDrugClass.toLowerCase().includes(q) ||
          resolved.searchAliases.some((a) => a.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => a.drug.genericName.localeCompare(b.drug.genericName));
  }, [allDrugs, classSearch]);

  const classMigrationPreview = useMemo(
    () => previewClassificationMigration(allDrugs),
    [allDrugs]
  );

  const allCitations = useMemo(() => buildCitationGovernanceQueue(allDrugs), [allDrugs]);

  const citationStats = useMemo(() => {
    const metadataComplete = allCitations.filter((c) => c.metadataComplete).length;
    const permittedValid = allCitations.filter((c) => c.permittedSourceValid).length;
    const clinicallyVerified = allCitations.filter(
      (c) =>
        c.citation.verificationStatus === 'verified' ||
        c.citation.verificationStatus === 'published'
    ).length;
    const draftCount = allCitations.filter(
      (c) =>
        c.citation.verificationStatus === 'draft' ||
        c.citation.verificationStatus === 'pending_review'
    ).length;
    return {
      total: allCitations.length,
      metadataComplete,
      permittedValid,
      clinicallyVerified,
      draftCount,
    };
  }, [allCitations]);

  const filteredCitations = useMemo(() => {
    const q = citSearch.trim().toLowerCase();
    return allCitations.filter((item) => {
      if (statusFilter !== 'all' && item.citation.verificationStatus !== statusFilter) return false;
      if (sourceFilter === 'textbook' && item.sourceTypeLabel !== 'Textbook') return false;
      if (sourceFilter === 'regulatory' && item.sourceTypeLabel !== 'Regulatory SmPC') return false;
      if (sourceFilter === 'guideline' && item.sourceTypeLabel !== 'Clinical Guideline') return false;
      if (!q) return true;
      return (
        item.drugName.toLowerCase().includes(q) ||
        item.sectionLabel.toLowerCase().includes(q) ||
        item.citation.textbookTitle.toLowerCase().includes(q) ||
        item.associatedStatementPreview.toLowerCase().includes(q)
      );
    });
  }, [allCitations, statusFilter, sourceFilter, citSearch]);

  const visibleCitations = useMemo(
    () => filteredCitations.slice(0, visibleLimit),
    [filteredCitations, visibleLimit]
  );

  const toggleRow = (key: string) => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const selectVisibleCitations = () => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      for (const item of visibleCitations) {
        next.add(item.key);
      }
      return next;
    });
  };

  const handleApplyBatchVerification = async () => {
    setNotice(null);
    setErrorMsg(null);
    if (selectedKeys.size === 0) {
      setErrorMsg('Select one or more citations to update.');
      return;
    }
    if (!confirmedExplicitly) {
      setErrorMsg(
        'Explicit reviewer confirmation checkbox must be checked before modifying citation verification statuses.'
      );
      return;
    }
    if (!reviewerName.trim()) {
      setErrorMsg('Reviewer name is required.');
      return;
    }

    setApplying(true);
    try {
      const keysByDrugId = new Map<string, Set<string>>();
      for (const item of allCitations) {
        if (!selectedKeys.has(item.key)) continue;
        const set = keysByDrugId.get(item.drugId) || new Set<string>();
        set.add(item.key);
        keysByDrugId.set(item.drugId, set);
      }

      let updatedCitationsTotal = 0;
      let updatedMonographsCount = 0;

      for (const [drugId, drugKeys] of keysByDrugId.entries()) {
        const drug = allDrugs.find((d) => d.id === drugId);
        if (!drug) continue;
        const { updatedDrug, updatedCount } = applyBatchCitationVerificationToDrug(drug, drugKeys, {
          targetStatus,
          reviewerName: reviewerName.trim(),
          reviewDate,
          verificationNote: verificationNote.trim() || undefined,
          confirmedExplicitly,
        });
        if (updatedCount > 0) {
          await saveDrugMonograph(updatedDrug, {
            action: 'updated',
            previousStatus: drug.status,
            changeSummary: `[Citation Verification] Reviewer (${reviewerName.trim()}) explicitly updated ${updatedCount} citation(s) to "${targetStatus}"${verificationNote.trim() ? `: ${verificationNote.trim()}` : ''}`,
          });
          updatedCitationsTotal += updatedCount;
          updatedMonographsCount += 1;
        }
      }

      await onRefresh();
      setSelectedKeys(new Set());
      setConfirmedExplicitly(false);
      setVerificationNote('');
      setNotice(
        `Explicitly updated ${updatedCitationsTotal} selected citation(s) across ${updatedMonographsCount} monograph(s) to "${targetStatus}".`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Batch citation verification failed.');
    } finally {
      setApplying(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-lg border border-border bg-card p-5 space-y-4">
        <div>
          <h2 className="font-display text-base font-semibold text-foreground">
            Drug Classification Hierarchy &amp; Citation Verification Governance
          </h2>
          <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
            Strictly separates structural citation completeness from clinical reviewer verification.
            Parent monograph publication never auto-verifies nested citations; batch verification applies
            only to citations explicitly checked and confirmed by a clinical reviewer.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-md bg-muted p-1">
          <button
            type="button"
            onClick={() => setSubTab('citations')}
            className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium cursor-pointer ${
              subTab === 'citations'
                ? 'bg-card text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <BookCheck className="h-3.5 w-3.5" />
            Citation Verification Governance ({citationStats.total})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('classification')}
            className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium cursor-pointer ${
              subTab === 'classification'
                ? 'bg-card text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            Classification Registry &amp; Diff ({classMigrationPreview.length} updates)
          </button>
        </div>
      </div>

      {notice && (
        <div className="rounded-md border border-teal-600/35 bg-teal-50/50 px-4 py-3 text-xs text-foreground dark:bg-teal-950/20">
          {notice}
        </div>
      )}
      {errorMsg && (
        <div className="rounded-md border border-destructive/40 bg-destructive/10 px-4 py-3 text-xs text-destructive">
          {errorMsg}
        </div>
      )}

      {/* CITATION VERIFICATION GOVERNANCE */}
      {subTab === 'citations' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 text-xs">
            <div className="rounded-lg border border-border bg-card p-3.5">
              <p className="text-[11px] text-muted-foreground">1. Citation Metadata Complete</p>
              <p className="mt-0.5 font-mono text-xl font-semibold tabular-nums text-foreground">
                {citationStats.metadataComplete}/{citationStats.total}
              </p>
            </div>
            <div className="rounded-lg border border-border bg-card p-3.5">
              <p className="text-[11px] text-muted-foreground">2. Permitted Registry Sources</p>
              <p className="mt-0.5 font-mono text-xl font-semibold tabular-nums text-teal-700 dark:text-teal-400">
                {citationStats.permittedValid}/{citationStats.total}
              </p>
            </div>
            <div className="rounded-lg border border-border bg-card p-3.5">
              <p className="text-[11px] text-muted-foreground">3. Clinically Verified / Published</p>
              <p className="mt-0.5 font-mono text-xl font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                {citationStats.clinicallyVerified}
              </p>
            </div>
            <div className="rounded-lg border border-border bg-card p-3.5">
              <p className="text-[11px] text-muted-foreground">4. Awaiting Citation Sign-Off</p>
              <p className="mt-0.5 font-mono text-xl font-semibold tabular-nums text-amber-700 dark:text-amber-400">
                {citationStats.draftCount}
              </p>
            </div>
          </div>

          {/* Filter & Search Bar */}
          <div className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <Filter className="h-3.5 w-3.5 text-muted-foreground" />
              <select
                aria-label="Filter citations by verification status"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as 'all' | ContentStatus);
                  setVisibleLimit(50);
                }}
                className="h-9 rounded-md border border-input bg-card px-2.5 text-xs text-foreground"
              >
                <option value="draft">Draft Citations Only</option>
                <option value="pending_review">Pending Review</option>
                <option value="verified">Clinically Verified</option>
                <option value="published">Published Citations</option>
                <option value="all">All Citations ({allCitations.length})</option>
              </select>

              <select
                aria-label="Filter citations by source type"
                value={sourceFilter}
                onChange={(e) =>
                  setSourceFilter(
                    e.target.value as 'all' | 'textbook' | 'regulatory' | 'guideline'
                  )
                }
                className="h-9 rounded-md border border-input bg-card px-2.5 text-xs text-foreground"
              >
                <option value="all">All Source Types</option>
                <option value="textbook">Textbooks Only</option>
                <option value="regulatory">Regulatory SmPC Only</option>
                <option value="guideline">Clinical Guidelines Only</option>
              </select>
            </div>

            <Input
              value={citSearch}
              onChange={(e) => setCitSearch(e.target.value)}
              placeholder="Search medication, section, textbook, or statement..."
              className="h-9 max-w-sm text-xs"
            />
          </div>

          {/* Explicit Batch Verification Workbench */}
          <div className="rounded-lg border border-border bg-card p-4 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-teal-700 dark:text-teal-400" />
                <span className="font-semibold text-foreground">
                  Selected-Citation Reviewer Sign-Off ({selectedKeys.size} selected)
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Button type="button" variant="outline" size="sm" onClick={selectVisibleCitations}>
                  Select Visible ({visibleCitations.length})
                </Button>
                {selectedKeys.size > 0 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setSelectedKeys(new Set())}
                  >
                    Clear Selection
                  </Button>
                )}
              </div>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              <select
                aria-label="Target citation verification status"
                value={targetStatus}
                onChange={(e) => setTargetStatus(e.target.value as ContentStatus)}
                className="h-9 rounded-md border border-input bg-card px-2.5 text-xs text-foreground"
              >
                <option value="verified">Set Status: Clinically Verified</option>
                <option value="pending_review">Set Status: Pending Review</option>
                <option value="draft">Set Status: Draft</option>
                <option value="published">Set Status: Published</option>
              </select>
              <Input
                value={reviewerName}
                onChange={(e) => setReviewerName(e.target.value)}
                placeholder="Clinical Reviewer Name *"
                className="h-9 text-xs"
              />
              <Input
                type="date"
                value={reviewDate}
                onChange={(e) => setReviewDate(e.target.value)}
                className="h-9 font-mono text-xs"
              />
              <Input
                value={verificationNote}
                onChange={(e) => setVerificationNote(e.target.value)}
                placeholder="Verification note (optional)"
                className="h-9 text-xs"
              />
            </div>

            <div className="flex flex-col gap-3 border-t border-border pt-3 sm:flex-row sm:items-center sm:justify-between">
              <label className="flex items-start gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={confirmedExplicitly}
                  onChange={(e) => setConfirmedExplicitly(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-border accent-teal-700"
                />
                <span className="text-foreground leading-relaxed">
                  I confirm I have verified the selected clinical statement(s) against their attached
                  source citations (no automatic verification of unreviewed entries).
                </span>
              </label>
              <Button
                variant="default"
                size="sm"
                disabled={applying || selectedKeys.size === 0 || !confirmedExplicitly}
                onClick={() => void handleApplyBatchVerification()}
              >
                {applying
                  ? 'Saving Verification...'
                  : `Verify ${selectedKeys.size} Selected Citation(s)`}
              </Button>
            </div>
          </div>

          {/* Citations Table */}
          <div className="overflow-x-auto rounded-lg border border-border bg-card">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border bg-muted/50 text-muted-foreground">
                <tr>
                  <th className="w-10 px-3 py-2.5 text-center">Sel</th>
                  <th className="px-3 py-2.5 font-medium">Medication &amp; Section</th>
                  <th className="px-3 py-2.5 font-medium">Source Citation &amp; Metadata</th>
                  <th className="px-3 py-2.5 font-medium">Clinical Statement Preview</th>
                  <th className="px-3 py-2.5 font-medium">1. Metadata / Source</th>
                  <th className="px-3 py-2.5 font-medium">2. Reviewer Verification</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {visibleCitations.map((item) => {
                  const checked = selectedKeys.has(item.key);
                  return (
                    <tr key={item.key} className="hover:bg-muted/20 align-top">
                      <td className="px-3 py-2.5 text-center">
                        <input
                          type="checkbox"
                          checked={checked}
                          aria-label={`Select citation for ${item.drugName} ${item.sectionLabel}`}
                          onChange={() => toggleRow(item.key)}
                          className="h-4 w-4 rounded border-border accent-teal-700"
                        />
                      </td>
                      <td className="px-3 py-2.5">
                        <p className="font-semibold text-foreground">{item.drugName}</p>
                        <p className="text-[11px] text-muted-foreground">{item.sectionLabel}</p>
                      </td>
                      <td className="px-3 py-2.5 max-w-xs">
                        <p className="font-medium text-foreground">{item.citation.textbookTitle}</p>
                        <p className="text-[11px] text-muted-foreground font-mono">
                          {item.sourceTypeLabel} ·{' '}
                          {item.citation.pageNumber
                            ? `p. ${item.citation.pageNumber}`
                            : item.citation.section || 'No section/page'}
                        </p>
                      </td>
                      <td className="px-3 py-2.5 max-w-md text-muted-foreground">
                        {item.associatedStatementPreview.slice(0, 140)}
                        {item.associatedStatementPreview.length > 140 ? '…' : ''}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        {item.metadataComplete && item.permittedSourceValid ? (
                          <span className="inline-flex items-center gap-1 text-teal-700 dark:text-teal-400">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Complete &amp; Approved
                          </span>
                        ) : (
                          <span className="text-amber-700 dark:text-amber-400">
                            {!item.permittedSourceValid
                              ? 'Unapproved source'
                              : `Missing: ${item.missingMetadataFields.join(', ')}`}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <StatusText status={item.citation.verificationStatus} />
                        {item.citation.verifiedBy && (
                          <p className="text-[11px] text-muted-foreground">
                            {item.citation.verifiedBy}
                          </p>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {filteredCitations.length > visibleLimit && (
            <div className="flex items-center justify-center gap-3">
              <span className="text-xs text-muted-foreground font-mono tabular-nums">
                Showing {visibleCitations.length} of {filteredCitations.length} matching citations
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setVisibleLimit((l) => l + 50)}
              >
                Load 50 More
              </Button>
            </div>
          )}
        </div>
      )}

      {/* DRUG CLASSIFICATION HIERARCHY & MIGRATION PREVIEW */}
      {subTab === 'classification' && (
        <div className="space-y-4">
          <div className="rounded-lg border border-border bg-card p-5 space-y-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="font-display text-sm font-semibold text-foreground">
                  Antipsychotic &amp; Class Hierarchy Consolidation Preview ({classMigrationPreview.length} updates)
                </h3>
                <p className="text-xs text-muted-foreground">
                  Consolidates overlapping top-level labels (e.g., First-generation antipsychotic, Typical
                  antipsychotic, Atypical antipsychotic combination) into Primary Class &ldquo;Antipsychotic&rdquo;
                  while preserving generation/combination distinctions in Subclass and search aliases.
                </p>
              </div>
              <Input
                value={classSearch}
                onChange={(e) => setClassSearch(e.target.value)}
                placeholder="Filter drug or class..."
                className="h-9 max-w-xs text-xs"
              />
            </div>

            {classMigrationPreview.length > 0 && (
              <div className="overflow-x-auto rounded border border-border">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-border bg-muted/50 text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2 font-medium">Medication</th>
                      <th className="px-3 py-2 font-medium">Current Class / Subclass</th>
                      <th className="px-3 py-2 font-medium">Proposed Primary Class</th>
                      <th className="px-3 py-2 font-medium">Proposed Pharmacological Subclass</th>
                      <th className="px-3 py-2 font-medium">Therapeutic Category</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {classMigrationPreview.map((row) => (
                      <tr key={row.drugId} className="hover:bg-muted/20">
                        <td className="px-3 py-2 font-medium text-foreground">{row.genericName}</td>
                        <td className="px-3 py-2 text-muted-foreground">
                          {row.currentDrugClass}
                          {row.currentSubClass ? ` · ${row.currentSubClass}` : ''}
                        </td>
                        <td className="px-3 py-2 font-semibold text-teal-700 dark:text-teal-400">
                          {row.proposedDrugClass}
                        </td>
                        <td className="px-3 py-2 text-foreground">{row.proposedSubClass}</td>
                        <td className="px-3 py-2 text-muted-foreground">
                          {row.therapeuticCategory}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="overflow-x-auto rounded-lg border border-border bg-card">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border bg-muted/50 text-muted-foreground">
                <tr>
                  <th className="px-3 py-2.5 font-medium">Medication</th>
                  <th className="px-3 py-2.5 font-medium">Primary Class</th>
                  <th className="px-3 py-2.5 font-medium">Pharmacological Subclass</th>
                  <th className="px-3 py-2.5 font-medium">Therapeutic Category</th>
                  <th className="px-3 py-2.5 font-medium">Secondary / Aliases</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {classificationRows.map(({ drug, resolved }) => (
                  <tr key={drug.id} className="hover:bg-muted/20">
                    <td className="px-3 py-2.5 font-medium text-foreground">{drug.genericName}</td>
                    <td className="px-3 py-2.5 font-semibold text-foreground">
                      {resolved.primaryClass}
                    </td>
                    <td className="px-3 py-2.5 text-muted-foreground">
                      {resolved.pharmacologicalSubclass}
                    </td>
                    <td className="px-3 py-2.5 text-muted-foreground">
                      {resolved.therapeuticCategory}
                    </td>
                    <td className="px-3 py-2.5 text-[11px] text-muted-foreground">
                      {[...resolved.secondaryClasses, ...resolved.searchAliases]
                        .slice(0, 4)
                        .join(', ') || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
