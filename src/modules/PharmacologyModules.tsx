import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Download,
  Info,
  Plus,
  Printer,
  Search,
  X,
} from 'lucide-react';
import {
  CitationRow,
  ClinicalDisclaimerBanner,
  ClinicalEmptyState,
  ClinicalStatementsList,
  DisabledCalculatorNotice,
  MissingDataRiskNotice,
  RelatedDrugsBar,
  triggerTextDownload,
  VerificationBadge,
} from '@/src/components/clinical/ClinicalShared';
import { Button } from '@/src/components/ui/button';
import { Input } from '@/src/components/ui/input';
import { useClinical } from '@/src/context/ClinicalContext';
import { resolveDrugClassification } from '@/src/data/classificationRegistry';
import {
  NO_REFERENCED_DATA_MESSAGE,
  PENDING_REFERENCE_MESSAGE,
  VERIFIED_DATA_UNAVAILABLE_MESSAGE,
} from '@/src/data/permittedTextbooks';
import {
  matchesReceptorSearchQuery,
  normalizeReceptorTarget,
  TARGET_TYPE_LABELS,
} from '@/src/data/receptorRegistry';
import {
  formatCypStrength,
  formatReceptorAction,
} from '@/src/lib/clinicalFormatters';
import {
  buildComparisonReport,
  type ComparisonDomain,
  DOSE_EQUIVALENCE_CATEGORIES,
  type DoseEquivalenceCategory,
  evaluateVerificationSummary,
  exportComparisonMarkdown,
  extractDoseEquivalenceRecords,
  extractSwitchingProtocols,
  MAX_COMPARISON_MEDICATIONS,
  SWITCHING_METHOD_LABELS,
} from '@/src/lib/clinicalKnowledgeEngine';
import type {
  DrugMonograph,
  ReceptorActivityItem,
  ReceptorTargetType,
  TextbookCitation,
} from '@/src/types/clinical';

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/* ============================================================================
   MODULE 3: RECEPTOR PHARMACOLOGY EXPLORER
============================================================================ */
const RECEPTOR_ACTION_OPTIONS: Array<{
  value: 'all' | ReceptorActivityItem['action'];
  label: string;
}> = [
  { value: 'all', label: 'All Actions' },
  { value: 'agonist', label: 'Agonist' },
  { value: 'partial_agonist', label: 'Partial Agonist' },
  { value: 'antagonist', label: 'Antagonist' },
  { value: 'inverse_agonist', label: 'Inverse Agonist' },
  { value: 'inhibitor', label: 'Inhibitor' },
  { value: 'modulator', label: 'Modulator' },
  { value: 'unspecified', label: 'Unspecified' },
];

export const ReceptorExplorerModule: React.FC<{ onSelectDrug: (id: string) => void }> = ({
  onSelectDrug,
}) => {
  const { publishedDrugs, publishedEntries } = useClinical();
  const [receptorFilter, setReceptorFilter] = useState('');
  const [selectedDrugId, setSelectedDrugId] = useState('ALL');
  const [targetTypeFilter, setTargetTypeFilter] = useState<'all' | ReceptorTargetType>('all');
  const [actionFilter, setActionFilter] = useState<'all' | ReceptorActivityItem['action']>('all');
  const [expandedRowKey, setExpandedRowKey] = useState<string | null>(null);

  const rows = useMemo(() => {
    const out: Array<{
      rowKey: string;
      drugId: string;
      drugName: string;
      drugClass: string;
      receptor: string;
      canonicalTarget: string;
      targetType: ReceptorTargetType;
      subtypeDetail: string | null;
      wasNormalized: boolean;
      action: ReceptorActivityItem['action'];
      affinitySummary: string;
      kiNm: number | null | undefined;
      clinicalCorrelate: string;
      occupancyDisclaimer: string;
      references: TextbookCitation[];
      verification: ReturnType<typeof evaluateVerificationSummary>;
    }> = [];
    for (const d of publishedDrugs) {
      for (const [idx, r] of (d.receptorActivity || []).entries()) {
        const norm = normalizeReceptorTarget(r.receptor);
        out.push({
          rowKey: `${d.id}-${r.id || r.receptor}-${idx}`,
          drugId: d.id,
          drugName: d.genericName,
          drugClass: resolveDrugClassification(d).primaryClass,
          receptor: r.receptor,
          canonicalTarget: r.canonicalTarget || norm.canonicalName,
          targetType: r.targetType || norm.targetType,
          subtypeDetail: norm.subtypeDetail,
          wasNormalized: norm.wasNormalized,
          action: r.action,
          affinitySummary: r.affinitySummary,
          kiNm: r.kiNm,
          clinicalCorrelate: r.clinicalCorrelate || '',
          occupancyDisclaimer: r.occupancyDisclaimer || '',
          references: r.references || [],
          verification: evaluateVerificationSummary(r.references, d, r.reviewedBy),
        });
      }
    }
    return out;
  }, [publishedDrugs]);

  const receptorEntries = useMemo(
    () => publishedEntries.filter((e) => e.moduleType === 'receptor'),
    [publishedEntries]
  );

  const filtered = useMemo(() => {
    const q = receptorFilter.trim().toLowerCase();
    return rows.filter((r) => {
      if (selectedDrugId !== 'ALL' && r.drugId !== selectedDrugId) return false;
      if (targetTypeFilter !== 'all' && r.targetType !== targetTypeFilter) return false;
      if (actionFilter !== 'all' && r.action !== actionFilter) return false;
      if (!q) return true;
      return (
        matchesReceptorSearchQuery(r.receptor, q) ||
        r.drugName.toLowerCase().includes(q) ||
        r.action.toLowerCase().includes(q) ||
        formatReceptorAction(r.action).toLowerCase().includes(q) ||
        r.affinitySummary.toLowerCase().includes(q) ||
        r.clinicalCorrelate.toLowerCase().includes(q)
      );
    });
  }, [rows, selectedDrugId, receptorFilter, targetTypeFilter, actionFilter]);

  const filteredEntries = useMemo(() => {
    const q = receptorFilter.trim().toLowerCase();
    if (!q) return receptorEntries;
    return receptorEntries.filter(
      (e) =>
        e.title.toLowerCase().includes(q) ||
        e.summary.toLowerCase().includes(q) ||
        e.relatedDrugSlugs.some((s) => s.toLowerCase().includes(q))
    );
  }, [receptorEntries, receptorFilter]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
          Receptor Pharmacology Explorer
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Explore verified receptor, transporter, enzyme, and ion-channel binding profiles across
          published monographs by medication, canonical target, or pharmacologic action.
        </p>
      </div>

      {/* Mandatory clinical safety distinction */}
      <div className="rounded-lg border border-teal-600/30 bg-teal-50/50 p-4 dark:bg-teal-950/20">
        <div className="flex items-start gap-2.5 text-xs text-foreground">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-teal-700 dark:text-teal-400" />
          <p className="leading-relaxed">
            <strong>Pharmacology Safety Distinction:</strong> In vitro receptor binding affinity
            (Ki) does <strong>not</strong> equal in vivo clinical receptor occupancy. Experimental
            Ki values from heterogeneous assays are never combined into cross-drug numerical
            potency rankings, and PsychRx disables occupancy curves without verified PET datasets.
          </p>
        </div>
      </div>

      <div className="space-y-3 rounded-lg border border-border bg-card p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-1 flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-52 max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={receptorFilter}
                onChange={(e) => setReceptorFilter(e.target.value)}
                placeholder="Search target or alias (D2, 5-HT2A, alpha-1, SERT)..."
                className="pl-9 h-9 text-xs"
              />
            </div>
            <select
              aria-label="Filter by medication"
              value={selectedDrugId}
              onChange={(e) => setSelectedDrugId(e.target.value)}
              className="h-9 rounded-md border border-input bg-background px-2.5 text-xs text-foreground"
            >
              <option value="ALL">All Medications ({publishedDrugs.length})</option>
              {publishedDrugs.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.genericName} ({d.receptorActivity?.length || 0} targets)
                </option>
              ))}
            </select>
            <select
              aria-label="Filter by pharmacologic action"
              value={actionFilter}
              onChange={(e) =>
                setActionFilter(e.target.value as 'all' | ReceptorActivityItem['action'])
              }
              className="h-9 rounded-md border border-input bg-background px-2.5 text-xs text-foreground"
            >
              {RECEPTOR_ACTION_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
          <p className="text-xs text-muted-foreground tabular-nums">
            {filtered.length} {filtered.length === 1 ? 'annotation' : 'annotations'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-md bg-muted p-1">
          {(['all', 'receptor', 'transporter', 'ion_channel', 'enzyme'] as const).map((tt) => (
            <button
              key={tt}
              type="button"
              onClick={() => setTargetTypeFilter(tt)}
              className={`rounded px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                targetTypeFilter === tt
                  ? 'bg-card text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {tt === 'all' ? 'All Targets' : `${TARGET_TYPE_LABELS[tt]}s`}
            </button>
          ))}
        </div>
      </div>

      {rows.length === 0 && receptorEntries.length === 0 ? (
        <ClinicalEmptyState
          title="Receptor Pharmacology Matrix Empty"
          description="No verified receptor affinity rows have been published yet. Importing textbook-cited drug monographs with receptorActivity arrays will automatically populate this explorer."
        />
      ) : (
        <div className="space-y-6">
          {filtered.length > 0 && (
            <section className="space-y-2.5">
              <h2 className="font-display text-sm font-semibold text-foreground">
                Medication-Specific Receptor &amp; Target Profiles
              </h2>
              <div className="overflow-x-auto rounded-lg border border-border bg-card">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-border bg-muted/50 text-muted-foreground">
                    <tr>
                      <th className="px-4 py-3 font-medium">Medication</th>
                      <th className="px-4 py-3 font-medium">Canonical Target / Type</th>
                      <th className="px-4 py-3 font-medium">Pharmacologic Action</th>
                      <th className="px-4 py-3 font-medium">Affinity / Referenced Ki</th>
                      <th className="px-4 py-3 font-medium">Clinical Correlate</th>
                      <th className="px-4 py-3 font-medium">Verification</th>
                      <th className="px-4 py-3 font-medium text-right">Citations</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {filtered.map((row) => {
                      const isExpanded = expandedRowKey === row.rowKey;
                      return (
                        <React.Fragment key={row.rowKey}>
                          <tr className="hover:bg-muted/25 align-top">
                            <td className="px-4 py-3">
                              <button
                                type="button"
                                onClick={() => onSelectDrug(row.drugId)}
                                className="font-semibold text-foreground hover:text-teal-700 dark:hover:text-teal-400 cursor-pointer"
                              >
                                {row.drugName}
                              </button>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              <div className="font-mono font-semibold text-foreground">
                                {row.canonicalTarget}
                              </div>
                              <div className="text-[11px] text-muted-foreground">
                                {TARGET_TYPE_LABELS[row.targetType]}
                                {row.wasNormalized ? ` · Source: ${row.receptor}` : ''}
                              </div>
                            </td>
                            <td className="px-4 py-3 text-foreground whitespace-nowrap">
                              {formatReceptorAction(row.action)}
                            </td>
                            <td className="px-4 py-3 text-foreground">
                              {row.affinitySummary || NO_REFERENCED_DATA_MESSAGE}
                              {typeof row.kiNm === 'number' && (
                                <span className="ml-1.5 font-mono text-[11px] text-muted-foreground">
                                  (Ki {row.kiNm} nM)
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3 text-muted-foreground">
                              {row.clinicalCorrelate || '—'}
                            </td>
                            <td className="px-4 py-3">
                              <VerificationBadge
                                state={row.verification.state}
                                label={row.verification.label}
                              />
                            </td>
                            <td className="px-4 py-3 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => setExpandedRowKey(isExpanded ? null : row.rowKey)}
                                className="inline-flex items-center gap-1 font-medium text-teal-700 hover:underline dark:text-teal-400 cursor-pointer tabular-nums"
                              >
                                {isExpanded ? (
                                  <ChevronDown className="h-3.5 w-3.5" />
                                ) : (
                                  <ChevronRight className="h-3.5 w-3.5" />
                                )}
                                {row.references.length > 0
                                  ? `${row.references.length} ${row.references.length === 1 ? 'Ref' : 'Refs'}`
                                  : 'Pending'}
                              </button>
                            </td>
                          </tr>
                          {isExpanded && (
                            <tr className="bg-muted/20">
                              <td colSpan={7} className="px-4 py-3 space-y-2">
                                <p className="text-[11px] text-muted-foreground italic">
                                  {row.occupancyDisclaimer ||
                                    'Assay limitation: In vitro binding affinity does not predict in vivo receptor occupancy or clinical efficacy.'}
                                </p>
                                {row.references.length > 0 ? (
                                  row.references.map((ref) => (
                                    <CitationRow key={ref.id} citation={ref} />
                                  ))
                                ) : (
                                  <p className="text-xs text-muted-foreground">
                                    {PENDING_REFERENCE_MESSAGE}
                                  </p>
                                )}
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {filtered.length === 0 && filteredEntries.length === 0 && (
            <div className="rounded-lg border border-border bg-card p-6 text-center text-sm text-muted-foreground">
              No published receptor annotations match the active medication, target type, or action
              filters.
            </div>
          )}

          {filteredEntries.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-display text-sm font-semibold text-foreground">
                Independent Receptor Pharmacology Notes
              </h2>
              {filteredEntries.map((entry) => (
                <div key={entry.id} className="rounded-lg border border-border bg-card p-5 space-y-3">
                  <h3 className="font-display text-base font-semibold text-foreground">
                    {entry.title}
                  </h3>
                  {entry.summary && <p className="text-sm text-muted-foreground">{entry.summary}</p>}
                  <ClinicalStatementsList statements={entry.statements} />
                  <RelatedDrugsBar
                    slugs={entry.relatedDrugSlugs}
                    publishedDrugs={publishedDrugs}
                    onSelectDrug={onSelectDrug}
                  />
                </div>
              ))}
            </section>
          )}
        </div>
      )}

      <MissingDataRiskNotice detail="Unlisted receptor targets reflect unavailable textbook data rather than confirmed absence of receptor binding." />
      <ClinicalDisclaimerBanner compact />
    </div>
  );
};

/* ============================================================================
   MODULE 4: ADVANCED SIDE-BY-SIDE MEDICATION COMPARISON (2 TO 5 MEDICATIONS)
============================================================================ */
const COMPARE_DOMAIN_TABS: Array<{ id: ComparisonDomain; label: string }> = [
  { id: 'all', label: 'All Categories' },
  { id: 'overview_dosing', label: 'Class & Dosing' },
  { id: 'pharmacology', label: 'MOA, PK & Receptors' },
  { id: 'safety', label: 'Safety & Interactions' },
  { id: 'populations', label: 'Populations & Organs' },
  { id: 'monitoring_transitions', label: 'Monitoring & Transitions' },
];

type ComparisonViewMode = 'matrix' | 'receptors' | 'side_effects';

export const MedicationComparisonModule: React.FC<{
  initialSelectedIds: string[];
  onUpdateSelectedIds: (ids: string[]) => void;
  onSelectDrug?: (id: string) => void;
}> = ({ initialSelectedIds, onUpdateSelectedIds, onSelectDrug }) => {
  const { publishedDrugs } = useClinical();
  const [pickerValue, setPickerValue] = useState('');
  const [pickerSearch, setPickerSearch] = useState('');
  const [classFilter, setClassFilter] = useState('ALL');
  const [domainFilter, setDomainFilter] = useState<ComparisonDomain>('all');
  const [viewMode, setViewMode] = useState<ComparisonViewMode>('matrix');
  const [highlightDifferences, setHighlightDifferences] = useState(true);
  const [onlyDifferences, setOnlyDifferences] = useState(false);
  const [expandedCellKey, setExpandedCellKey] = useState<string | null>(null);

  const selectedDrugs = useMemo(
    () =>
      initialSelectedIds
        .slice(0, MAX_COMPARISON_MEDICATIONS)
        .map((id) => publishedDrugs.find((d) => d.id === id))
        .filter((d): d is DrugMonograph => Boolean(d)),
    [initialSelectedIds, publishedDrugs]
  );

  const classOptions = useMemo(() => {
    const set = new Set<string>();
    for (const d of publishedDrugs) {
      set.add(resolveDrugClassification(d).primaryClass);
    }
    return Array.from(set).sort();
  }, [publishedDrugs]);

  const availableToAdd = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    return publishedDrugs.filter((d) => {
      if (initialSelectedIds.includes(d.id)) return false;
      const cls = resolveDrugClassification(d).primaryClass;
      if (classFilter !== 'ALL' && cls !== classFilter) return false;
      if (!q) return true;
      return (
        d.genericName.toLowerCase().includes(q) ||
        cls.toLowerCase().includes(q) ||
        (d.subClass || '').toLowerCase().includes(q)
      );
    });
  }, [publishedDrugs, initialSelectedIds, classFilter, pickerSearch]);

  const comparison = useMemo(() => buildComparisonReport(selectedDrugs), [selectedDrugs]);

  const visibleRows = useMemo(() => {
    return comparison.rows.filter((row) => {
      if (domainFilter !== 'all' && row.category.domain !== domainFilter) return false;
      if (onlyDifferences && !row.hasMeaningfulDifference) return false;
      return true;
    });
  }, [comparison.rows, domainFilter, onlyDifferences]);

  const handleAdd = () => {
    if (!pickerValue || initialSelectedIds.length >= MAX_COMPARISON_MEDICATIONS) return;
    onUpdateSelectedIds([...initialSelectedIds, pickerValue]);
    setPickerValue('');
  };

  const handleExportMarkdown = () => {
    const md = exportComparisonMarkdown(selectedDrugs, visibleRows);
    triggerTextDownload(
      `psychrx-comparison-${new Date().toISOString().slice(0, 10)}.md`,
      md,
      'text/markdown;charset=utf-8'
    );
  };

  const handleExportHtml = () => {
    const ths = selectedDrugs.map((d) => `<th>${escapeHtml(d.genericName)}</th>`).join('');
    const trs = visibleRows
      .map((r) => {
        const tds = r.cells.map((c) => `<td>${escapeHtml(c.text)}</td>`).join('');
        return `<tr><th>${escapeHtml(r.category.label)}</th>${tds}</tr>`;
      })
      .join('');
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>PsychRx Comparison Report</title><style>body{font-family:system-ui,sans-serif;padding:24px;color:#0f172a}table{width:100%;border-collapse:collapse;font-size:13px}th,td{border:1px solid #cbd5e1;padding:8px;text-align:left;vertical-align:top}thead th{background:#f1f5f9}</style></head><body><h1>PsychRx Medication Comparison</h1><p>Generated: ${escapeHtml(new Date().toISOString())} · No numerical risk scores computed.</p><table><thead><tr><th>Clinical Domain</th>${ths}</tr></thead><tbody>${trs}</tbody></table></body></html>`;
    triggerTextDownload(
      `psychrx-comparison-${new Date().toISOString().slice(0, 10)}.html`,
      html,
      'text/html;charset=utf-8'
    );
  };

  const handleExportJson = () => {
    const payload = {
      generatedAt: new Date().toISOString(),
      medications: selectedDrugs.map((d) => ({
        id: d.id,
        slug: d.slug,
        genericName: d.genericName,
        drugClass: resolveDrugClassification(d).primaryClass,
        status: d.status,
        reviewerName: d.reviewerName,
        lastReviewedDate: d.lastReviewedDate,
      })),
      comparisonRows: visibleRows.map((r) => ({
        category: r.category.label,
        hasMeaningfulDifference: r.hasMeaningfulDifference,
        cells: r.cells.map((c) => ({
          drugId: c.drugId,
          summaryText: c.text,
          verification: c.verification.label,
          citationCount: c.citations.length,
        })),
      })),
    };
    triggerTextDownload(
      `psychrx-comparison-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(payload, null, 2),
      'application/json'
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
            Advanced Side-by-Side Medication Comparison
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Compare 2 to {MAX_COMPARISON_MEDICATIONS} published drug monographs across 25+ clinical
            categories, receptor profiles, and adverse-effect domains with expandable citations and
            no unverified numerical risk scores.
          </p>
        </div>

        {selectedDrugs.length >= 2 && (
          <div className="no-print flex flex-wrap items-center gap-2 shrink-0">
            <Button variant="outline" size="sm" onClick={() => window.print()}>
              <Printer className="h-3.5 w-3.5" />
              Print
            </Button>
            <Button variant="outline" size="sm" onClick={handleExportMarkdown}>
              <Download className="h-3.5 w-3.5" />
              Markdown
            </Button>
            <Button variant="outline" size="sm" onClick={handleExportHtml}>
              <Download className="h-3.5 w-3.5" />
              HTML
            </Button>
            <Button variant="outline" size="sm" onClick={handleExportJson}>
              <Download className="h-3.5 w-3.5" />
              JSON
            </Button>
          </div>
        )}
      </div>

      {publishedDrugs.length === 0 ? (
        <ClinicalEmptyState
          title="No Published Medications Available to Compare"
          description="Publish two or more drug monographs in the centralized database to unlock side-by-side clinical comparison."
        />
      ) : (
        <>
          <div className="no-print space-y-3 rounded-lg border border-border bg-card p-4">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-44 max-w-xs">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={pickerSearch}
                  onChange={(e) => setPickerSearch(e.target.value)}
                  placeholder="Filter medications to add..."
                  className="h-9 pl-8 text-xs"
                />
              </div>
              <select
                aria-label="Filter medication picker by class"
                value={classFilter}
                onChange={(e) => setClassFilter(e.target.value)}
                className="h-9 rounded-md border border-input bg-card px-2.5 text-xs text-foreground"
              >
                <option value="ALL">All Drug Classes</option>
                {classOptions.map((cls) => (
                  <option key={cls} value={cls}>
                    {cls}
                  </option>
                ))}
              </select>
              <select
                aria-label="Select medication to compare"
                value={pickerValue}
                onChange={(e) => setPickerValue(e.target.value)}
                disabled={
                  selectedDrugs.length >= MAX_COMPARISON_MEDICATIONS || availableToAdd.length === 0
                }
                className="h-9 min-w-56 rounded-md border border-input bg-card px-3 text-xs text-foreground"
              >
                <option value="">
                  {selectedDrugs.length >= MAX_COMPARISON_MEDICATIONS
                    ? `Maximum ${MAX_COMPARISON_MEDICATIONS} medications selected`
                    : `Select medication (${selectedDrugs.length}/${MAX_COMPARISON_MEDICATIONS})...`}
                </option>
                {availableToAdd.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.genericName} ({resolveDrugClassification(d).primaryClass})
                  </option>
                ))}
              </select>
              <Button
                variant="default"
                size="sm"
                disabled={!pickerValue || selectedDrugs.length >= MAX_COMPARISON_MEDICATIONS}
                onClick={handleAdd}
              >
                <Plus className="h-3.5 w-3.5" />
                Add ({selectedDrugs.length}/{MAX_COMPARISON_MEDICATIONS})
              </Button>
              {selectedDrugs.length > 0 && (
                <Button variant="ghost" size="sm" onClick={() => onUpdateSelectedIds([])}>
                  Clear All
                </Button>
              )}
            </div>
          </div>

          {selectedDrugs.length < 2 ? (
            <div className="rounded-lg border border-border bg-card p-8 text-center text-sm text-muted-foreground space-y-2">
              <p>
                Select <strong>2 to {MAX_COMPARISON_MEDICATIONS}</strong> published medications above
                to generate the comparison matrix.
              </p>
              {selectedDrugs.length === 1 && (
                <p className="text-xs">
                  Currently selected: <strong>{selectedDrugs[0].genericName}</strong>. Choose at
                  least one more agent.
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {/* View Mode + Difference Controls */}
              <div className="no-print flex flex-col gap-3 rounded-lg border border-border bg-card p-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-1 rounded-md bg-muted p-1">
                  {(
                    [
                      { id: 'matrix', label: `Comparison Matrix (${COMPARE_DOMAIN_TABS.find((t) => t.id === domainFilter)?.label})` },
                      { id: 'receptors', label: `Receptor Matrix (${comparison.receptorMatrix.length})` },
                      { id: 'side_effects', label: `Side-Effect Matrix (${comparison.adverseEffectMatrix.length})` },
                    ] as const
                  ).map((mode) => (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => setViewMode(mode.id)}
                      className={`rounded px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        viewMode === mode.id
                          ? 'bg-card text-foreground shadow-xs'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {mode.label}
                    </button>
                  ))}
                </div>

                {viewMode === 'matrix' && (
                  <div className="flex flex-wrap items-center gap-4 text-xs">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer text-foreground">
                      <input
                        type="checkbox"
                        checked={highlightDifferences}
                        onChange={(e) => setHighlightDifferences(e.target.checked)}
                        className="rounded border-border"
                      />
                      Highlight meaningful differences
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer text-foreground">
                      <input
                        type="checkbox"
                        checked={onlyDifferences}
                        onChange={(e) => setOnlyDifferences(e.target.checked)}
                        className="rounded border-border"
                      />
                      Differences only
                    </label>
                  </div>
                )}
              </div>

              {viewMode === 'matrix' && (
                <>
                  <div className="no-print flex flex-wrap items-center gap-1 rounded-md bg-muted p-1">
                    {COMPARE_DOMAIN_TABS.map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setDomainFilter(tab.id)}
                        className={`rounded px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                          domainFilter === tab.id
                            ? 'bg-card text-foreground shadow-xs'
                            : 'text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  <div className="overflow-x-auto rounded-lg border border-border bg-card">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-border bg-muted/50">
                        <tr>
                          <th className="w-48 px-4 py-3 font-semibold text-foreground">
                            Clinical Domain
                          </th>
                          {selectedDrugs.map((drug) => {
                            const drugVer = evaluateVerificationSummary(drug.references, drug);
                            return (
                              <th
                                key={drug.id}
                                className="min-w-52 px-4 py-3 font-semibold text-foreground align-top"
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div className="space-y-1">
                                    {onSelectDrug ? (
                                      <button
                                        type="button"
                                        onClick={() => onSelectDrug(drug.id)}
                                        className="hover:text-teal-700 dark:hover:text-teal-400 cursor-pointer text-left text-sm"
                                      >
                                        {drug.genericName}
                                      </button>
                                    ) : (
                                      <span className="text-sm">{drug.genericName}</span>
                                    )}
                                    <div>
                                      <VerificationBadge
                                        state={drugVer.state}
                                        label={drugVer.label}
                                      />
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    aria-label={`Remove ${drug.genericName}`}
                                    onClick={() =>
                                      onUpdateSelectedIds(
                                        initialSelectedIds.filter((id) => id !== drug.id)
                                      )
                                    }
                                    className="no-print rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
                                  >
                                    <X className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </th>
                            );
                          })}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {visibleRows.map((row) => (
                          <tr
                            key={row.category.id}
                            className={`align-top transition-colors ${
                              highlightDifferences && row.hasMeaningfulDifference
                                ? 'bg-teal-50/35 dark:bg-teal-950/15 hover:bg-teal-50/55 dark:hover:bg-teal-950/25'
                                : 'hover:bg-muted/20'
                            }`}
                          >
                            <td className="px-4 py-3 font-medium text-foreground">
                              <div>{row.category.label}</div>
                              {highlightDifferences && row.hasMeaningfulDifference && (
                                <span className="mt-0.5 inline-block text-[10px] font-semibold uppercase tracking-wide text-teal-700 dark:text-teal-400">
                                  Differs
                                </span>
                              )}
                            </td>
                            {row.cells.map((cell) => {
                              const cellKey = `${row.category.id}:${cell.drugId}`;
                              const isExpanded = expandedCellKey === cellKey;
                              return (
                                <td
                                  key={cellKey}
                                  className={`px-4 py-3 leading-relaxed ${
                                    cell.isEmpty
                                      ? 'text-muted-foreground italic'
                                      : 'text-foreground'
                                  }`}
                                >
                                  <p>{cell.text}</p>
                                  {!cell.isEmpty && (
                                    <div className="no-print mt-1.5 flex flex-wrap items-center gap-2 text-[11px]">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setExpandedCellKey(isExpanded ? null : cellKey)
                                        }
                                        className="inline-flex items-center gap-0.5 font-medium text-teal-700 hover:underline dark:text-teal-400 cursor-pointer"
                                      >
                                        {isExpanded ? (
                                          <ChevronDown className="h-3 w-3" />
                                        ) : (
                                          <ChevronRight className="h-3 w-3" />
                                        )}
                                        {cell.citations.length}{' '}
                                        {cell.citations.length === 1 ? 'citation' : 'citations'}
                                      </button>
                                    </div>
                                  )}
                                  {isExpanded && cell.citations.length > 0 && (
                                    <div className="mt-2 rounded border border-border bg-card p-2">
                                      {cell.citations.map((ref) => (
                                        <CitationRow key={ref.id} citation={ref} />
                                      ))}
                                    </div>
                                  )}
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}

              {viewMode === 'receptors' && (
                <div className="overflow-x-auto rounded-lg border border-border bg-card">
                  {comparison.receptorMatrix.length === 0 ? (
                    <p className="p-6 text-center text-xs text-muted-foreground">
                      {VERIFIED_DATA_UNAVAILABLE_MESSAGE} None of the selected medications contain
                      published receptor annotations.
                    </p>
                  ) : (
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-border bg-muted/50">
                        <tr>
                          <th className="px-4 py-3 font-semibold text-foreground">
                            Canonical Target
                          </th>
                          {selectedDrugs.map((d) => (
                            <th key={d.id} className="px-4 py-3 font-semibold text-foreground">
                              {d.genericName}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {comparison.receptorMatrix.map((row) => (
                          <tr key={row.canonicalTarget} className="align-top hover:bg-muted/20">
                            <td className="px-4 py-3">
                              <span className="font-mono font-semibold text-foreground">
                                {row.canonicalTarget}
                              </span>
                              <div className="text-[11px] text-muted-foreground">
                                {row.targetTypeLabel}
                              </div>
                            </td>
                            {selectedDrugs.map((d) => {
                              const items = row.byDrugId.get(d.id);
                              return (
                                <td key={d.id} className="px-4 py-3 text-foreground">
                                  {!items || items.length === 0 ? (
                                    <span className="text-muted-foreground italic">
                                      Not listed in source
                                    </span>
                                  ) : (
                                    <ul className="space-y-1">
                                      {items.map((it, i) => (
                                        <li key={i}>
                                          <span className="font-medium">
                                            {formatReceptorAction(it.action)}
                                          </span>
                                          {it.affinitySummary ? ` — ${it.affinitySummary}` : ''}
                                          {typeof it.kiNm === 'number' && (
                                            <span className="ml-1 font-mono text-[11px] text-muted-foreground">
                                              (Ki {it.kiNm} nM)
                                            </span>
                                          )}
                                        </li>
                                      ))}
                                    </ul>
                                  )}
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              )}

              {viewMode === 'side_effects' && (
                <div className="overflow-x-auto rounded-lg border border-border bg-card">
                  {comparison.adverseEffectMatrix.length === 0 ? (
                    <p className="p-6 text-center text-xs text-muted-foreground">
                      No indexed adverse-effect matches found across the selected medications.
                    </p>
                  ) : (
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-border bg-muted/50">
                        <tr>
                          <th className="px-4 py-3 font-semibold text-foreground">
                            Adverse-Effect Domain
                          </th>
                          {selectedDrugs.map((d) => (
                            <th key={d.id} className="px-4 py-3 font-semibold text-foreground">
                              {d.genericName}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {comparison.adverseEffectMatrix.map((row) => (
                          <tr key={row.effectId} className="align-top hover:bg-muted/20">
                            <td className="px-4 py-3 font-medium text-foreground">
                              {row.effectLabel}
                            </td>
                            {selectedDrugs.map((d) => {
                              const cell = row.byDrugId.get(d.id);
                              if (!cell || cell.matchedTexts.length === 0) {
                                return (
                                  <td key={d.id} className="px-4 py-3 text-muted-foreground italic">
                                    Not noted in listed monograph AE statements
                                  </td>
                                );
                              }
                              return (
                                <td key={d.id} className="px-4 py-3 space-y-1">
                                  <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold">
                                    {cell.presentSerious && (
                                      <span className="text-red-700 dark:text-red-400">
                                        Serious AE Cited
                                      </span>
                                    )}
                                    {cell.presentCommon && (
                                      <span className="text-amber-700 dark:text-amber-400">
                                        Common AE Cited
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-foreground leading-relaxed">
                                    {cell.matchedTexts.slice(0, 2).join(' · ')}
                                  </p>
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              )}
            </div>
          )}
        </>
      )}

      <MissingDataRiskNotice detail="Empty or unreferenced comparison cells indicate unavailable textbook data and do not imply clinical equivalence or safety." />
      <ClinicalDisclaimerBanner compact />
    </div>
  );
};

/* ============================================================================
   MODULE 5: DOSE EQUIVALENCE FRAMEWORK (SECTION J — VERIFICATION GATED)
============================================================================ */
export const DoseEquivalenceModule: React.FC<{ onSelectDrug?: (id: string) => void }> = ({
  onSelectDrug,
}) => {
  const { publishedDrugs, publishedEntries } = useClinical();
  const [selectedCategory, setSelectedCategory] = useState<'all' | DoseEquivalenceCategory>('all');

  const records = useMemo(
    () => extractDoseEquivalenceRecords(publishedEntries),
    [publishedEntries]
  );

  // Enforce verification gate: only clinically verified + published datasets are displayed
  const verifiedRecords = useMemo(
    () =>
      records.filter((r) => {
        if (!r.isVerifiedDataset) return false;
        if (selectedCategory !== 'all' && r.datasetCategory !== selectedCategory) return false;
        return true;
      }),
    [records, selectedCategory]
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
          Dose Equivalence Reference Framework
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Methodology-separated clinical equivalence datasets for antipsychotics, benzodiazepines,
          antidepressants, and oral-to-LAI transitions. Automated conversion calculations are never
          derived from therapeutic dose ranges.
        </p>
      </div>

      <DisabledCalculatorNotice
        title="Automated Dose Equivalence Calculator Disabled Pending Verified Datasets"
        limitations={[
          'Antipsychotic chlorpromazine equivalents, antipsychotic olanzapine equivalents, benzodiazepine diazepam equivalents, antidepressant equivalence, and oral-to-LAI protocols apply distinct methodologies and must never be blended.',
          'Equivalence estimates are population references and do not account for individual CYP450 phenotypes, hepatic/renal impairment, age, formulation bioavailability, or receptor profile differences.',
          'Interactive calculation remains locked until underlying conversion tables with verified clinical reviewer sign-off are published.',
        ]}
      />

      {/* Methodology Category Tabs */}
      <div className="flex flex-wrap items-center gap-1 rounded-md bg-muted p-1">
        <button
          type="button"
          onClick={() => setSelectedCategory('all')}
          className={`rounded px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
            selectedCategory === 'all'
              ? 'bg-card text-foreground shadow-xs'
              : 'text-muted-foreground hover:text-foreground'
          }`}
        >
          All 5 Equivalence Methodologies ({records.filter((r) => r.isVerifiedDataset).length})
        </button>
        {DOSE_EQUIVALENCE_CATEGORIES.map((cat) => {
          const count = records.filter(
            (r) => r.isVerifiedDataset && r.datasetCategory === cat.id
          ).length;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.id)}
              className={`rounded px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                selectedCategory === cat.id
                  ? 'bg-card text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {cat.label} ({count})
            </button>
          );
        })}
      </div>

      {verifiedRecords.length === 0 ? (
        <ClinicalEmptyState
          title="Verified Dose Equivalence Datasets Unavailable"
          description="No verified and published dose equivalence conversion datasets exist for this methodology in PsychRx. Conversions cannot be calculated from monograph starting, therapeutic, or maximum dose ranges."
          secondaryNote="Required metadata per verified dataset: Medication & formulation, Reference medication, Equivalent dose, Equivalence methodology, Clinical context, Evidence limitations, Source citation, and Reviewer verification."
        />
      ) : (
        <div className="space-y-4">
          {verifiedRecords.map((rec) => {
            const ver = evaluateVerificationSummary(rec.entry.references, rec.entry);
            return (
              <div
                key={rec.entry.id}
                className="rounded-lg border border-border bg-card p-5 space-y-3"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="font-display text-base font-semibold text-foreground">
                    {rec.entry.title}
                  </h2>
                  <VerificationBadge
                    state={ver.state}
                    label={ver.label}
                    authorityLabel={ver.authorityLabel}
                  />
                </div>
                {rec.medicationAndFormulation && (
                  <div className="grid gap-3 rounded-md border border-border bg-muted/30 p-3.5 text-xs sm:grid-cols-2 lg:grid-cols-3">
                    <div>
                      <span className="text-muted-foreground">Medication &amp; Formulation:</span>
                      <p className="font-semibold text-foreground">
                        {rec.medicationAndFormulation}
                      </p>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Reference Medication:</span>
                      <p className="font-semibold text-foreground">{rec.referenceMedication}</p>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Equivalent Dose:</span>
                      <p className="font-mono font-semibold text-foreground">{rec.equivalentDose}</p>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Equivalence Methodology:</span>
                      <p className="text-foreground">{rec.equivalenceMethodology}</p>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Clinical Context:</span>
                      <p className="text-foreground">{rec.clinicalContext || '—'}</p>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Reviewer Verification:</span>
                      <p className="text-foreground">
                        {rec.entry.reviewerName} ({rec.entry.lastReviewedDate})
                      </p>
                    </div>
                  </div>
                )}
                {rec.evidenceLimitations && (
                  <p className="text-xs text-amber-800 dark:text-amber-300">
                    <strong>Evidence Limitations:</strong> {rec.evidenceLimitations}
                  </p>
                )}
                <ClinicalStatementsList statements={rec.entry.statements} />
                <RelatedDrugsBar
                  slugs={rec.entry.relatedDrugSlugs}
                  publishedDrugs={publishedDrugs}
                  onSelectDrug={onSelectDrug}
                />
              </div>
            );
          })}
        </div>
      )}

      <MissingDataRiskNotice detail="Equivalence ratios are strictly kept separate by methodology and never inferred from monograph dosing ranges." />
      <ClinicalDisclaimerBanner compact />
    </div>
  );
};

/* ============================================================================
   MODULE 6: DRUG SWITCHING & CROSS-TAPERING (SECTION K — VERIFICATION GATED)
============================================================================ */
export const DrugSwitchingModule: React.FC<{ onSelectDrug: (id: string) => void }> = ({
  onSelectDrug,
}) => {
  const { publishedDrugs, publishedEntries } = useClinical();
  const [queryText, setQueryText] = useState('');
  const [fromDrugId, setFromDrugId] = useState('');
  const [toDrugId, setToDrugId] = useState('');
  const [methodFilter, setMethodFilter] = useState('ALL');

  const switchingRecords = useMemo(
    () =>
      extractSwitchingProtocols(publishedEntries, 'switching').filter(
        (r) => r.isVerifiedProtocol
      ),
    [publishedEntries]
  );

  const drugsWithSwitching = useMemo(
    () => publishedDrugs.filter((d) => (d.switchingConsiderations?.length || 0) > 0),
    [publishedDrugs]
  );

  const pairCheck = useMemo(() => {
    if (!fromDrugId || !toDrugId || fromDrugId === toDrugId) return null;
    const fromDrug = publishedDrugs.find((d) => d.id === fromDrugId);
    const toDrug = publishedDrugs.find((d) => d.id === toDrugId);
    if (!fromDrug || !toDrug) return null;

    const matchingProtocols = switchingRecords.filter((rec) => {
      if (rec.structured) {
        const sMatch = rec.structured.startingMedication
          .toLowerCase()
          .includes(fromDrug.genericName.toLowerCase());
        const tMatch = rec.structured.targetMedication
          .toLowerCase()
          .includes(toDrug.genericName.toLowerCase());
        if (sMatch && tMatch) return true;
      }
      const slugs = rec.entry.relatedDrugSlugs.map((s) => s.toLowerCase());
      return (
        slugs.includes(fromDrug.slug.toLowerCase()) && slugs.includes(toDrug.slug.toLowerCase())
      );
    });

    return { fromDrug, toDrug, matchingProtocols };
  }, [fromDrugId, toDrugId, publishedDrugs, switchingRecords]);

  const filteredProtocols = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    return switchingRecords.filter((rec) => {
      if (methodFilter !== 'ALL' && rec.structured?.switchingMethod !== methodFilter) return false;
      if (!q) return true;
      return (
        rec.entry.title.toLowerCase().includes(q) ||
        rec.entry.summary.toLowerCase().includes(q) ||
        rec.entry.relatedDrugSlugs.some((s) => s.toLowerCase().includes(q)) ||
        rec.entry.statements.some((s) => s.text.toLowerCase().includes(q))
      );
    });
  }, [switchingRecords, methodFilter, queryText]);

  const filteredDrugs = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    if (!q) return drugsWithSwitching;
    return drugsWithSwitching.filter(
      (d) =>
        d.genericName.toLowerCase().includes(q) ||
        resolveDrugClassification(d).primaryClass.toLowerCase().includes(q) ||
        d.switchingConsiderations.some((s) => s.text.toLowerCase().includes(q))
    );
  }, [drugsWithSwitching, queryText]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
          Drug Switching &amp; Cross-Tapering Framework
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Structured transition protocols supporting direct switching, cross-tapering, taper and
          switch, washout periods, and formulation transitions, alongside medication-specific
          switching considerations from published monographs.
        </p>
      </div>

      <DisabledCalculatorNotice
        title="Automated Switching Schedule Generator Disabled"
        limitations={[
          'Switching protocols depend on pharmacodynamic rebound risk, parent/active metabolite half-lives, MAOI washouts, and relapse severity.',
          'PsychRx never derives switching schedules automatically from elimination half-life or dose equivalence.',
        ]}
      />

      {/* Structured Pairwise Switching Lookup */}
      {publishedDrugs.length >= 2 && (
        <section className="rounded-lg border border-border bg-card p-5 space-y-3">
          <div>
            <h2 className="font-display text-sm font-semibold text-foreground">
              Medication Pair Switching Protocol Lookup
            </h2>
            <p className="text-xs text-muted-foreground">
              Select starting and target medications to check for a verified switching protocol.
              Unsupported pairs remain explicitly unavailable.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <select
              aria-label="Starting medication"
              value={fromDrugId}
              onChange={(e) => setFromDrugId(e.target.value)}
              className="h-9 rounded-md border border-input bg-background px-3 text-xs text-foreground"
            >
              <option value="">Select starting medication...</option>
              {publishedDrugs.map((d) => (
                <option key={d.id} value={d.id}>
                  From: {d.genericName}
                </option>
              ))}
            </select>
            <select
              aria-label="Target medication"
              value={toDrugId}
              onChange={(e) => setToDrugId(e.target.value)}
              className="h-9 rounded-md border border-input bg-background px-3 text-xs text-foreground"
            >
              <option value="">Select target medication...</option>
              {publishedDrugs
                .filter((d) => d.id !== fromDrugId)
                .map((d) => (
                  <option key={d.id} value={d.id}>
                    To: {d.genericName}
                  </option>
                ))}
            </select>
          </div>

          {pairCheck && (
            <div className="rounded-md border border-border bg-muted/30 p-4 space-y-3 text-xs">
              {pairCheck.matchingProtocols.length > 0 ? (
                pairCheck.matchingProtocols.map((rec) => (
                  <div key={rec.entry.id} className="space-y-2">
                    <p className="font-semibold text-foreground">{rec.entry.title}</p>
                    <ClinicalStatementsList statements={rec.entry.statements} />
                  </div>
                ))
              ) : (
                <div className="space-y-1.5">
                  <p className="font-semibold text-foreground">
                    {VERIFIED_DATA_UNAVAILABLE_MESSAGE}
                  </p>
                  <p className="text-muted-foreground">
                    No verified drug-pair switching protocol is published for{' '}
                    <strong>{pairCheck.fromDrug.genericName}</strong> →{' '}
                    <strong>{pairCheck.toDrug.genericName}</strong>. Individual monograph switching
                    considerations are shown below for clinical reference only.
                  </p>
                </div>
              )}

              <div className="grid gap-3 border-t border-border pt-3 md:grid-cols-2">
                <div>
                  <p className="font-semibold text-foreground mb-1.5">
                    {pairCheck.fromDrug.genericName} — Monograph Switching Notes
                  </p>
                  <ClinicalStatementsList statements={pairCheck.fromDrug.switchingConsiderations} />
                </div>
                <div>
                  <p className="font-semibold text-foreground mb-1.5">
                    {pairCheck.toDrug.genericName} — Monograph Switching Notes
                  </p>
                  <ClinicalStatementsList statements={pairCheck.toDrug.switchingConsiderations} />
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-52 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="Search medication or switching consideration..."
              className="pl-9 h-9 text-xs"
            />
          </div>
          <select
            aria-label="Filter by switching method"
            value={methodFilter}
            onChange={(e) => setMethodFilter(e.target.value)}
            className="h-9 rounded-md border border-input bg-card px-2.5 text-xs text-foreground"
          >
            <option value="ALL">All Transition Methods</option>
            {Object.entries(SWITCHING_METHOD_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <p className="text-xs text-muted-foreground tabular-nums">
          {filteredProtocols.length} verified pair{' '}
          {filteredProtocols.length === 1 ? 'protocol' : 'protocols'} · {filteredDrugs.length}{' '}
          monograph {filteredDrugs.length === 1 ? 'profile' : 'profiles'}
        </p>
      </div>

      {switchingRecords.length === 0 && drugsWithSwitching.length === 0 ? (
        <ClinicalEmptyState
          title="No Verified Switching References Published"
          description="Published switching guidance from approved textbooks and monograph switchingConsiderations fields will appear here automatically."
        />
      ) : (
        <div className="space-y-6">
          {filteredProtocols.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-display text-sm font-semibold text-foreground">
                Verified Drug-Pair Switching Protocols
              </h2>
              {filteredProtocols.map((rec) => {
                const ver = evaluateVerificationSummary(rec.entry.references, rec.entry);
                return (
                  <div
                    key={rec.entry.id}
                    className="rounded-lg border border-border bg-card p-5 space-y-3"
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h3 className="font-display text-base font-semibold text-foreground">
                        {rec.entry.title}
                      </h3>
                      <VerificationBadge
                        state={ver.state}
                        label={ver.label}
                        authorityLabel={ver.authorityLabel}
                      />
                    </div>
                    {rec.structured && (
                      <div className="grid gap-2.5 rounded-md border border-border bg-muted/30 p-3.5 text-xs sm:grid-cols-2 lg:grid-cols-3">
                        <div>
                          <span className="text-muted-foreground">Starting → Target:</span>
                          <p className="font-semibold text-foreground">
                            {rec.structured.startingMedication} →{' '}
                            {rec.structured.targetMedication}
                          </p>
                        </div>
                        <div>
                          <span className="text-muted-foreground">Method:</span>
                          <p className="font-semibold text-foreground">
                            {SWITCHING_METHOD_LABELS[rec.structured.switchingMethod] ||
                              rec.structured.switchingMethod}
                          </p>
                        </div>
                        <div>
                          <span className="text-muted-foreground">Indication / Population:</span>
                          <p className="text-foreground">
                            {[rec.structured.indication, rec.structured.population]
                              .filter(Boolean)
                              .join(' · ') || 'General'}
                          </p>
                        </div>
                        <div>
                          <span className="text-muted-foreground">Formulation:</span>
                          <p className="text-foreground">{rec.structured.formulation || 'Standard oral'}</p>
                        </div>
                        {rec.structured.washoutPeriod && (
                          <div>
                            <span className="text-muted-foreground">Washout Period:</span>
                            <p className="font-semibold text-red-700 dark:text-red-400">
                              {rec.structured.washoutPeriod}
                            </p>
                          </div>
                        )}
                        <div>
                          <span className="text-muted-foreground">Reviewer Verification:</span>
                          <p className="text-foreground">
                            {rec.entry.reviewerName} ({rec.entry.lastReviewedDate})
                          </p>
                        </div>
                        <div className="sm:col-span-2 lg:col-span-3">
                          <span className="text-muted-foreground">Protocol Steps:</span>
                          <ol className="mt-1 list-decimal pl-4 space-y-0.5 text-foreground">
                            {rec.structured.protocolSteps.map((step, i) => (
                              <li key={i}>{step}</li>
                            ))}
                          </ol>
                        </div>
                        {rec.structured.contraindicationsAndExceptions && (
                          <div className="sm:col-span-2 lg:col-span-3">
                            <span className="text-muted-foreground">
                              Contraindications &amp; Exceptions:
                            </span>
                            <p className="text-red-700 dark:text-red-400">
                              {rec.structured.contraindicationsAndExceptions}
                            </p>
                          </div>
                        )}
                        {rec.structured.monitoringRequirements && (
                          <div className="sm:col-span-2 lg:col-span-3">
                            <span className="text-muted-foreground">Monitoring:</span>
                            <p className="text-foreground">{rec.structured.monitoringRequirements}</p>
                          </div>
                        )}
                      </div>
                    )}
                    {rec.entry.summary && (
                      <p className="text-sm text-muted-foreground">{rec.entry.summary}</p>
                    )}
                    <ClinicalStatementsList statements={rec.entry.statements} />
                    <RelatedDrugsBar
                      slugs={rec.entry.relatedDrugSlugs}
                      publishedDrugs={publishedDrugs}
                      onSelectDrug={onSelectDrug}
                    />
                  </div>
                );
              })}
            </section>
          )}

          {filteredDrugs.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-display text-sm font-semibold text-foreground">
                Medication-Specific Switching Considerations (From Published Monographs)
              </h2>
              {filteredDrugs.map((drug) => (
                <div key={drug.id} className="rounded-lg border border-border bg-card p-5 space-y-3">
                  <div className="flex items-baseline justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectDrug(drug.id)}
                      className="font-display text-base font-semibold text-foreground hover:text-teal-700 dark:hover:text-teal-400 cursor-pointer"
                    >
                      {drug.genericName} — Switching Considerations
                    </button>
                    <span className="text-xs text-muted-foreground">
                      {resolveDrugClassification(drug).primaryClass}
                    </span>
                  </div>
                  <ClinicalStatementsList statements={drug.switchingConsiderations} />
                </div>
              ))}
            </section>
          )}

          {filteredProtocols.length === 0 && filteredDrugs.length === 0 && (
            <div className="rounded-lg border border-border bg-card p-6 text-center text-sm text-muted-foreground">
              No published switching references match "{queryText}".
            </div>
          )}
        </div>
      )}

      <MissingDataRiskNotice detail="Absence of a listed switching protocol does not indicate that abrupt cessation or direct switching is safe." />
      <ClinicalDisclaimerBanner compact />
    </div>
  );
};
