import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Info, Plus, Search, ShieldAlert, X } from 'lucide-react';
import {
  CitationRow,
  ClinicalDisclaimerBanner,
  ClinicalEmptyState,
  ClinicalStatementsList,
  MissingDataRiskNotice,
  RelatedDrugsBar,
  SeverityLabel,
  VerificationBadge,
} from '@/src/components/clinical/ClinicalShared';
import { Button } from '@/src/components/ui/button';
import { Input } from '@/src/components/ui/input';
import { useClinical } from '@/src/context/ClinicalContext';
import { resolveDrugClassification } from '@/src/data/classificationRegistry';
import {
  PENDING_REFERENCE_MESSAGE,
  VERIFIED_DATA_UNAVAILABLE_MESSAGE,
} from '@/src/data/permittedTextbooks';
import {
  formatClinicalSeverity,
  formatCypRole,
  formatCypStrength,
} from '@/src/lib/clinicalFormatters';
import {
  checkMultiDrugInteractions,
  classifyInteractionSyndromeKeys,
  classifyMedicationCypStatuses,
  evaluateVerificationSummary,
  INTERACTION_SYNDROME_CATEGORIES,
  NO_DOCUMENTED_INTERACTION_MESSAGE,
  PHASE3_CYP_ENZYME_TABS,
  type InteractionSyndromeKey,
} from '@/src/lib/clinicalKnowledgeEngine';
import type {
  ClinicalSeverity,
  ClinicalStatement,
  DrugMonograph,
  TextbookCitation,
} from '@/src/types/clinical';

/* ============================================================================
   MODULE 7: MULTI-MEDICATION DRUG INTERACTION CHECKER & REFERENCE DATABASE
============================================================================ */
export const DrugInteractionsModule: React.FC<{ onSelectDrug: (id: string) => void }> = ({
  onSelectDrug,
}) => {
  const { publishedDrugs, publishedEntries } = useClinical();
  const [selectedMedIds, setSelectedMedIds] = useState<string[]>([]);
  const [medPickerId, setMedPickerId] = useState('');
  const [syndromeFilter, setSyndromeFilter] = useState<'all' | InteractionSyndromeKey>('all');
  const [expandedFindingKey, setExpandedFindingKey] = useState<string | null>(null);

  const [queryText, setQueryText] = useState('');
  const [severityFilter, setSeverityFilter] = useState<'all' | ClinicalSeverity>('all');

  const interactionEntries = useMemo(
    () => publishedEntries.filter((e) => e.moduleType === 'interaction'),
    [publishedEntries]
  );

  const drugsWithInteractions = useMemo(
    () => publishedDrugs.filter((d) => (d.drugInteractions?.length || 0) > 0),
    [publishedDrugs]
  );

  const selectedMeds = useMemo(
    () =>
      selectedMedIds
        .map((id) => publishedDrugs.find((d) => d.id === id))
        .filter((d): d is DrugMonograph => Boolean(d)),
    [selectedMedIds, publishedDrugs]
  );

  const availableMedsToAdd = useMemo(
    () => publishedDrugs.filter((d) => !selectedMedIds.includes(d.id)),
    [publishedDrugs, selectedMedIds]
  );

  const handleAddMed = () => {
    if (!medPickerId || selectedMedIds.includes(medPickerId)) return;
    setSelectedMedIds((prev) => [...prev, medPickerId]);
    setMedPickerId('');
  };

  // Multi-medication interaction check via Central Clinical Knowledge Engine
  const multiCheck = useMemo(() => {
    if (selectedMeds.length < 2) return null;
    return checkMultiDrugInteractions(selectedMeds, interactionEntries);
  }, [selectedMeds, interactionEntries]);

  const filteredDocumented = useMemo(() => {
    if (!multiCheck) return [];
    if (syndromeFilter === 'all') return multiCheck.documented;
    return multiCheck.documented.filter((f) => f.syndromeTags.includes(syndromeFilter));
  }, [multiCheck, syndromeFilter]);

  // Monograph & entry reference browser filtering
  const filteredEntries = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    return interactionEntries.filter((e) => {
      if (severityFilter !== 'all' && e.severity !== severityFilter) return false;
      if (syndromeFilter !== 'all') {
        const tags = classifyInteractionSyndromeKeys(
          `${e.title} ${e.summary} ${e.statements.map((s) => s.text).join(' ')}`
        );
        if (!tags.includes(syndromeFilter)) return false;
      }
      if (!q) return true;
      return (
        e.title.toLowerCase().includes(q) ||
        e.summary.toLowerCase().includes(q) ||
        e.relatedDrugSlugs.some((s) => s.toLowerCase().includes(q)) ||
        e.statements.some((s) => s.text.toLowerCase().includes(q))
      );
    });
  }, [interactionEntries, queryText, severityFilter, syndromeFilter]);

  const filteredDrugs = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    const out: Array<{ drug: DrugMonograph; statements: ClinicalStatement[] }> = [];

    for (const drug of drugsWithInteractions) {
      const nameMatches = !q || drug.genericName.toLowerCase().includes(q);
      const matchingStatements = (drug.drugInteractions || []).filter((stmt) => {
        const stmtSeverity: ClinicalSeverity = stmt.severity || 'standard';
        if (severityFilter !== 'all' && stmtSeverity !== severityFilter) return false;
        if (syndromeFilter !== 'all') {
          const tags = classifyInteractionSyndromeKeys(`${stmt.label || ''} ${stmt.text}`);
          if (!tags.includes(syndromeFilter)) return false;
        }
        if (!q || nameMatches) return true;
        return (
          stmt.text.toLowerCase().includes(q) || (stmt.label || '').toLowerCase().includes(q)
        );
      });

      if (matchingStatements.length > 0) {
        out.push({ drug, statements: matchingStatements });
      }
    }

    return out;
  }, [drugsWithInteractions, queryText, severityFilter, syndromeFilter]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
          Drug Interaction Checker &amp; Reference Database
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Evaluate combinations of two or more published medications across documented
          pharmacokinetic and pharmacodynamic interactions, strictly separated from theoretical
          CYP450 or receptor mechanism overlaps.
        </p>
      </div>

      {/* Interaction Verification Rule */}
      <div className="rounded-lg border border-teal-600/30 bg-teal-50/50 p-4 dark:bg-teal-950/20">
        <div className="flex items-start gap-2.5 text-xs text-foreground">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-teal-700 dark:text-teal-400" />
          <p className="leading-relaxed">
            <strong>Interaction Verification Rule:</strong> Documented drug interactions are
            strictly separated from theoretical CYP450/receptor overlaps. High-risk and
            contraindicated alerts display only when supported by referenced monograph statements or
            published interaction records. PsychRx does not generate unreferenced drug
            substitutions or automated dose adjustments.
          </p>
        </div>
      </div>

      {/* Multi-Medication Checker */}
      {publishedDrugs.length >= 2 && (
        <section className="rounded-lg border border-border bg-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-semibold text-foreground">
                Multi-Medication Interaction Checker (Select 2+ Published Medications)
              </h2>
              <p className="text-xs text-muted-foreground">
                Evaluates all pairs across direct monograph mentions, class-level interaction notices,
                and independent interaction records.
              </p>
            </div>
            {selectedMeds.length > 0 && (
              <Button variant="ghost" size="sm" onClick={() => setSelectedMedIds([])}>
                Clear Regimen ({selectedMeds.length})
              </Button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Select medication to add to interaction check"
              value={medPickerId}
              onChange={(e) => setMedPickerId(e.target.value)}
              disabled={availableMedsToAdd.length === 0}
              className="h-9 min-w-60 rounded-md border border-input bg-background px-3 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="">Add published medication to check...</option>
              {availableMedsToAdd.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.genericName} ({resolveDrugClassification(d).primaryClass})
                </option>
              ))}
            </select>
            <Button size="sm" disabled={!medPickerId} onClick={handleAddMed}>
              <Plus className="h-3.5 w-3.5" />
              Add Medication
            </Button>
          </div>

          {selectedMeds.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {selectedMeds.map((d) => (
                <div
                  key={d.id}
                  className="inline-flex items-center gap-2 rounded-md border border-border bg-muted/40 px-2.5 py-1 text-xs"
                >
                  <button
                    type="button"
                    onClick={() => onSelectDrug(d.id)}
                    className="font-semibold text-foreground hover:text-teal-700 dark:hover:text-teal-400 cursor-pointer"
                  >
                    {d.genericName}
                  </button>
                  <span className="text-[11px] text-muted-foreground">
                    ({resolveDrugClassification(d).primaryClass})
                  </span>
                  <button
                    type="button"
                    aria-label={`Remove ${d.genericName}`}
                    onClick={() =>
                      setSelectedMedIds((prev) => prev.filter((id) => id !== d.id))
                    }
                    className="text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {selectedMeds.length === 1 && (
            <p className="text-xs text-muted-foreground">
              Select at least one additional medication ({selectedMeds[0].genericName} selected) to
              check pairwise and regimen-level interactions.
            </p>
          )}

          {multiCheck && (
            <div className="space-y-4 border-t border-border pt-4">
              {/* Regimen Check Summary */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-medium text-foreground tabular-nums">
                  Evaluated {multiCheck.pairCount}{' '}
                  {multiCheck.pairCount === 1 ? 'medication pair' : 'medication pairs'} across{' '}
                  {selectedMeds.length} agents ·{' '}
                  <span className="font-mono font-semibold">
                    {filteredDocumented.length} documented{' '}
                    {filteredDocumented.length === 1 ? 'finding' : 'findings'}
                  </span>
                </span>
                {multiCheck.syndromeHits.length > 0 && (
                  <span className="text-amber-700 dark:text-amber-300 font-medium">
                    Syndromes flagged:{' '}
                    {multiCheck.syndromeHits
                      .map(
                        (k) =>
                          INTERACTION_SYNDROME_CATEGORIES.find((c) => c.key === k)?.label || k
                      )
                      .join(', ')}
                  </span>
                )}
              </div>

              {/* Zone 1: Documented Clinical Interactions */}
              <div className="space-y-2.5">
                <h3 className="font-display text-xs font-semibold uppercase tracking-wide text-foreground">
                  1. Documented Clinical Interactions (Source-Supported)
                </h3>
                {filteredDocumented.length === 0 ? (
                  <div className="rounded-md border border-border bg-muted/30 p-4 text-xs">
                    <p className="font-semibold text-foreground">
                      {NO_DOCUMENTED_INTERACTION_MESSAGE}
                    </p>
                    <p className="mt-1 text-muted-foreground">
                      Checked {multiCheck.pairCount} pair(s) against published drug interaction
                      monographs and independent interaction entries.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {filteredDocumented.map((finding) => {
                      const isExpanded = expandedFindingKey === finding.id;
                      const isHighRisk =
                        finding.severity === 'high_risk' || finding.severity === 'contraindicated';
                      return (
                        <div
                          key={finding.id}
                          className={`rounded-md border p-4 space-y-2.5 text-xs ${
                            isHighRisk
                              ? 'border-red-500/40 bg-red-50/40 dark:bg-red-950/20'
                              : 'border-border bg-background/60'
                          }`}
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-display text-sm font-semibold text-foreground">
                                  {finding.drugA.genericName} + {finding.drugB.genericName}
                                </span>
                                {finding.references.length > 0 && (
                                  <SeverityLabel severity={finding.severity} />
                                )}
                              </div>
                              <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                                <span className="font-medium text-foreground">
                                  {finding.pkPdClass}
                                </span>
                                <span>·</span>
                                <span>
                                  {finding.sourceKind === 'independent_entry'
                                    ? 'Independent Interaction Protocol'
                                    : finding.sourceKind === 'direct_monograph_pair'
                                      ? 'Direct Monograph Pair Match'
                                      : 'Class-Level Monograph Interaction Notice'}
                                </span>
                              </div>
                            </div>
                            <VerificationBadge
                              state={finding.verification.state}
                              label={finding.verification.label}
                              authorityLabel={finding.verification.authorityLabel}
                            />
                          </div>

                          <div className="grid gap-2 md:grid-cols-2">
                            <div>
                              <p className="text-[11px] font-medium text-muted-foreground">
                                Mechanism &amp; Clinical Consequence
                              </p>
                              <p className="mt-0.5 text-foreground leading-relaxed">
                                {finding.clinicalConsequence}
                              </p>
                            </div>
                            <div className="space-y-1.5">
                              <div>
                                <p className="text-[11px] font-medium text-muted-foreground">
                                  Source-Supported Management
                                </p>
                                <p className="mt-0.5 text-foreground leading-relaxed">
                                  {finding.managementGuidance ||
                                    'No specific management protocol extracted beyond monograph warning.'}
                                </p>
                              </div>
                              {finding.monitoringRequirement && (
                                <div>
                                  <p className="text-[11px] font-medium text-muted-foreground">
                                    Monitoring Requirements
                                  </p>
                                  <p className="mt-0.5 text-foreground">
                                    {finding.monitoringRequirement}
                                  </p>
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2">
                            <span className="text-[11px] text-muted-foreground">
                              {finding.syndromeTags.length > 0
                                ? `Categories: ${finding.syndromeTags
                                    .map(
                                      (k) =>
                                        INTERACTION_SYNDROME_CATEGORIES.find((c) => c.key === k)
                                          ?.label || k
                                    )
                                    .join(', ')}`
                                : 'General documented interaction'}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedFindingKey(isExpanded ? null : finding.id)
                              }
                              className="inline-flex items-center gap-1 font-medium text-teal-700 hover:underline dark:text-teal-400 cursor-pointer"
                            >
                              {isExpanded ? (
                                <ChevronDown className="h-3.5 w-3.5" />
                              ) : (
                                <ChevronRight className="h-3.5 w-3.5" />
                              )}
                              {finding.references.length}{' '}
                              {finding.references.length === 1 ? 'Reference' : 'References'}
                            </button>
                          </div>

                          {isExpanded && (
                            <div className="border-t border-border pt-2">
                              {finding.references.length > 0 ? (
                                finding.references.map((ref) => (
                                  <CitationRow key={ref.id} citation={ref} />
                                ))
                              ) : (
                                <p className="text-muted-foreground">{PENDING_REFERENCE_MESSAGE}</p>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Zone 2: Theoretical Mechanism-Based Concerns */}
              {multiCheck.theoretical.length > 0 && (
                <div className="rounded-md border border-amber-500/35 bg-amber-50/40 p-4 space-y-3 dark:bg-amber-950/15">
                  <div className="flex items-start gap-2">
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" />
                    <div>
                      <h3 className="font-display text-xs font-semibold text-amber-900 dark:text-amber-300">
                        2. Theoretical Mechanism-Based Context (CYP450 &amp; Receptor Overlaps — Distinct from Documented Interactions)
                      </h3>
                      <p className="text-[11px] text-muted-foreground">
                        Shared enzyme metabolism or receptor binding targets are pharmacological
                        properties only and do not establish a verified clinical interaction.
                      </p>
                    </div>
                  </div>
                  <div className="space-y-2.5 text-xs">
                    {multiCheck.theoretical.map((ov) => (
                      <div
                        key={ov.pairLabel}
                        className="rounded border border-border/80 bg-card/80 p-3 space-y-1.5"
                      >
                        <p className="font-semibold text-foreground">{ov.pairLabel}</p>
                        {ov.cypOverlaps.map((c) => (
                          <p key={c.enzyme} className="text-muted-foreground">
                            <span className="font-mono font-semibold text-foreground">
                              {c.enzyme}:
                            </span>{' '}
                            {ov.drugA.genericName} ({c.drugARoles}) · {ov.drugB.genericName} (
                            {c.drugBRoles}) — <em>{c.potentialDirection}</em>
                          </p>
                        ))}
                        {ov.receptorOverlaps.length > 0 && (
                          <p className="text-muted-foreground">
                            <span className="font-semibold text-foreground">
                              Shared targets ({ov.receptorOverlaps.length}):
                            </span>{' '}
                            {ov.receptorOverlaps
                              .map(
                                (r) =>
                                  `${r.canonicalTarget} (${ov.drugA.genericName}: ${r.drugAAction}; ${ov.drugB.genericName}: ${r.drugBAction})`
                              )
                              .join(' · ')}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* Search, Syndrome Index & Severity Filters for Monograph Browser */}
      <div className="space-y-3 rounded-lg border border-border bg-card p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="Search interacting drugs, mechanisms, or consequences..."
              className="pl-9"
            />
          </div>
          <div className="flex flex-wrap items-center gap-1 rounded-md bg-muted p-1">
            {(['all', 'contraindicated', 'high_risk', 'caution', 'standard'] as const).map(
              (sev) => (
                <button
                  key={sev}
                  type="button"
                  onClick={() => setSeverityFilter(sev)}
                  className={`rounded px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    severityFilter === sev
                      ? 'bg-card text-foreground shadow-xs'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {sev === 'all' ? 'All Severities' : formatClinicalSeverity(sev)}
                </button>
              )
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label
            htmlFor="interaction-syndrome-select"
            className="text-xs font-medium text-muted-foreground"
          >
            Indexed Syndrome Category:
          </label>
          <select
            id="interaction-syndrome-select"
            value={syndromeFilter}
            onChange={(e) => setSyndromeFilter(e.target.value as 'all' | InteractionSyndromeKey)}
            className="h-8 rounded-md border border-input bg-background px-2.5 text-xs text-foreground"
          >
            <option value="all">All 11 Clinical Interaction Categories</option>
            {INTERACTION_SYNDROME_CATEGORIES.map((cat) => (
              <option key={cat.key} value={cat.key}>
                {cat.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {interactionEntries.length === 0 && drugsWithInteractions.length === 0 ? (
        <ClinicalEmptyState
          title="No Verified Drug Interactions Published"
          description="Import textbook-verified drug interaction entries (moduleType: 'interaction') or monographs containing drugInteractions to populate this clinical reference."
        />
      ) : (
        <div className="space-y-6">
          {filteredEntries.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-display text-sm font-semibold text-foreground">
                Independent Verified Interaction Entries ({filteredEntries.length})
              </h2>
              {filteredEntries.map((entry) => (
                <div key={entry.id} className="rounded-lg border border-border bg-card p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-display text-base font-semibold text-foreground">
                      {entry.title}
                    </h3>
                    {entry.references.length > 0 && <SeverityLabel severity={entry.severity} />}
                  </div>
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

          {filteredDrugs.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-display text-sm font-semibold text-foreground">
                Medication-Specific Drug Interactions ({filteredDrugs.length} Monographs)
              </h2>
              {filteredDrugs.map(({ drug, statements }) => (
                <div key={drug.id} className="rounded-lg border border-border bg-card p-5 space-y-3">
                  <div className="flex items-baseline justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectDrug(drug.id)}
                      className="font-display text-base font-semibold text-foreground hover:text-teal-700 dark:hover:text-teal-400 cursor-pointer"
                    >
                      {drug.genericName} — Monograph Drug Interactions
                    </button>
                    <span className="text-xs text-muted-foreground">
                      {resolveDrugClassification(drug).primaryClass}
                    </span>
                  </div>
                  <ClinicalStatementsList statements={statements} />
                </div>
              ))}
            </section>
          )}

          {filteredEntries.length === 0 && filteredDrugs.length === 0 && (
            <div className="rounded-lg border border-border bg-card p-6 text-center text-sm text-muted-foreground">
              {VERIFIED_DATA_UNAVAILABLE_MESSAGE} No published interaction statements match the
              selected severity, syndrome category, or search criteria.
            </div>
          )}
        </div>
      )}

      <MissingDataRiskNotice detail="Unlisted drug pairs have not been verified as interaction-free; consult full prescribing monographs and primary pharmacology references." />
      <ClinicalDisclaimerBanner compact />
    </div>
  );
};

/* ============================================================================
   MODULE 8: CYP450 ENZYME EXPLORER
============================================================================ */
export const Cyp450ExplorerModule: React.FC<{ onSelectDrug: (id: string) => void }> = ({
  onSelectDrug,
}) => {
  const { publishedDrugs, publishedEntries } = useClinical();
  const [selectedEnzyme, setSelectedEnzyme] = useState('ALL');
  const [selectedDrugId, setSelectedDrugId] = useState('ALL');
  const [roleFilter, setRoleFilter] = useState<'all' | 'substrate' | 'inhibitor' | 'inducer'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedRowKey, setExpandedRowKey] = useState<string | null>(null);

  const medCypStatuses = useMemo(
    () => classifyMedicationCypStatuses(publishedDrugs),
    [publishedDrugs]
  );

  const selectedMedStatus = useMemo(
    () =>
      selectedDrugId !== 'ALL'
        ? medCypStatuses.find((s) => s.drug.id === selectedDrugId) || null
        : null,
    [medCypStatuses, selectedDrugId]
  );

  const rows = useMemo(() => {
    const list: Array<{
      rowKey: string;
      drugId: string;
      drugName: string;
      enzyme: string;
      role: 'substrate' | 'inhibitor' | 'inducer';
      strength: string;
      clinicalNote: string;
      references: TextbookCitation[];
      verification: ReturnType<typeof evaluateVerificationSummary>;
    }> = [];
    for (const d of publishedDrugs) {
      for (const [idx, c] of (d.cypProfile || []).entries()) {
        list.push({
          rowKey: `${d.id}-${c.id || c.enzyme}-${c.role}-${idx}`,
          drugId: d.id,
          drugName: d.genericName,
          enzyme: c.enzyme,
          role: c.role,
          strength: c.strength,
          clinicalNote: c.clinicalNote || '',
          references: c.references || [],
          verification: evaluateVerificationSummary(c.references, d, c.reviewedBy),
        });
      }
    }
    return list;
  }, [publishedDrugs]);

  const cypEntries = useMemo(
    () => publishedEntries.filter((e) => e.moduleType === 'cyp450'),
    [publishedEntries]
  );

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rows.filter((r) => {
      if (selectedDrugId !== 'ALL' && r.drugId !== selectedDrugId) return false;
      if (selectedEnzyme !== 'ALL' && !r.enzyme.toUpperCase().includes(selectedEnzyme)) {
        return false;
      }
      if (roleFilter !== 'all' && r.role !== roleFilter) return false;
      if (
        q &&
        !r.drugName.toLowerCase().includes(q) &&
        !r.enzyme.toLowerCase().includes(q) &&
        !r.clinicalNote.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [rows, selectedEnzyme, selectedDrugId, roleFilter, searchQuery]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return cypEntries.filter((e) => {
      if (
        selectedEnzyme !== 'ALL' &&
        !`${e.title} ${e.summary} ${e.category || ''}`.toUpperCase().includes(selectedEnzyme)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        e.title.toLowerCase().includes(q) ||
        e.summary.toLowerCase().includes(q) ||
        e.relatedDrugSlugs.some((s) => s.toLowerCase().includes(q))
      );
    });
  }, [cypEntries, selectedEnzyme, searchQuery]);

  const nonCypMedsCount = medCypStatuses.filter(
    (s) => s.statusCategory === 'non_cyp_metabolism'
  ).length;
  const unavailableCypMedsCount = medCypStatuses.filter(
    (s) => s.statusCategory === 'cyp_data_unavailable'
  ).length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
          CYP450 Interaction &amp; Pathway Explorer
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Reverse-lookup substrates, inhibitors, and inducers across CYP1A2, CYP2B6, CYP2C8,
          CYP2C9, CYP2C19, CYP2D6, CYP3A4, CYP3A5, and UGT pathways, or inspect a single
          medication&apos;s metabolic profile.
        </p>
      </div>

      {/* Metabolic Pathway Distinction */}
      <div className="rounded-lg border border-teal-600/30 bg-teal-50/50 p-4 dark:bg-teal-950/20">
        <div className="flex items-start gap-2.5 text-xs text-foreground">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-teal-700 dark:text-teal-400" />
          <p className="leading-relaxed">
            <strong>Metabolic Pathway Distinction:</strong> Shared CYP450 pathways are distinct from
            verified clinical drug interactions. Entries labeled{' '}
            <span className="font-mono">Strength Unspecified</span> mean the source did not assign
            a magnitude and are <strong>never assumed weak</strong>. Medications with confirmed
            non-CYP clearance ({nonCypMedsCount}) are separated from agents lacking referenced CYP
            data ({unavailableCypMedsCount}).
          </p>
        </div>
      </div>

      <div className="space-y-3 rounded-lg border border-border bg-card p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-1 flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-52 max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search medication, isoenzyme, or note..."
                className="pl-9 h-9 text-xs"
              />
            </div>
            <select
              aria-label="Filter by medication"
              value={selectedDrugId}
              onChange={(e) => setSelectedDrugId(e.target.value)}
              className="h-9 rounded-md border border-input bg-background px-2.5 text-xs text-foreground"
            >
              <option value="ALL">All Published Medications ({publishedDrugs.length})</option>
              {medCypStatuses.map((s) => (
                <option key={s.drug.id} value={s.drug.id}>
                  {s.drug.genericName} (
                  {s.statusCategory === 'cyp_documented'
                    ? `${s.pathwayCount} CYP`
                    : s.statusCategory === 'non_cyp_metabolism'
                      ? 'Non-CYP clearance'
                      : 'CYP unavailable'}
                  )
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-1 rounded-md bg-muted p-1">
            {(['all', 'substrate', 'inhibitor', 'inducer'] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRoleFilter(r)}
                className={`rounded px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  roleFilter === r
                    ? 'bg-card text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {r === 'all' ? 'All Roles' : `${formatCypRole(r)}s`}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-md bg-muted p-1">
          {PHASE3_CYP_ENZYME_TABS.map((enz) => (
            <button
              key={enz}
              type="button"
              onClick={() => setSelectedEnzyme(enz)}
              className={`rounded px-2.5 py-1 font-mono text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                selectedEnzyme === enz
                  ? 'bg-card text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {enz}
            </button>
          ))}
        </div>
      </div>

      {/* Selected Medication Non-CYP / Unavailable CYP Diagnostic Banner */}
      {selectedMedStatus && selectedMedStatus.statusCategory !== 'cyp_documented' && (
        <div className="rounded-lg border border-border bg-card p-5 space-y-2 text-xs">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-sm font-semibold text-foreground">
              {selectedMedStatus.drug.genericName} —{' '}
              {selectedMedStatus.statusCategory === 'non_cyp_metabolism'
                ? 'Confirmed Non-CYP-Mediated Metabolism / Renal Clearance'
                : 'CYP450 Profile Data Unavailable'}
            </h2>
            <Button
              variant="outline"
              size="sm"
              onClick={() => onSelectDrug(selectedMedStatus.drug.id)}
            >
              Open Full Monograph
            </Button>
          </div>
          <p className="text-muted-foreground leading-relaxed">
            {selectedMedStatus.statusCategory === 'non_cyp_metabolism'
              ? selectedMedStatus.nonCypNote ||
                'Monograph documents non-CYP450 elimination or minimal hepatic CYP metabolism.'
              : `${VERIFIED_DATA_UNAVAILABLE_MESSAGE} No CYP450 substrate, inhibitor, or inducer pathways are currently recorded for this medication.`}
          </p>
        </div>
      )}

      {rows.length === 0 && cypEntries.length === 0 ? (
        <ClinicalEmptyState
          title="CYP450 Matrix Awaiting Verified Entries"
          description="No verified metabolic enzyme pathways are published yet. Populate cypProfile arrays in drug monographs or import cyp450 entries to activate interactive filtering."
        />
      ) : (
        <div className="space-y-6">
          {filtered.length > 0 && (
            <section className="space-y-2.5">
              <h2 className="font-display text-sm font-semibold text-foreground">
                Medication-Specific CYP450 Pathways ({filtered.length})
              </h2>
              <div className="overflow-x-auto rounded-lg border border-border bg-card">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-border bg-muted/50 text-muted-foreground">
                    <tr>
                      <th className="px-4 py-3 font-medium">Enzyme</th>
                      <th className="px-4 py-3 font-medium">Medication</th>
                      <th className="px-4 py-3 font-medium">Role</th>
                      <th className="px-4 py-3 font-medium">Strength / Classification</th>
                      <th className="px-4 py-3 font-medium">Clinical Consequence / Note</th>
                      <th className="px-4 py-3 font-medium">Verification</th>
                      <th className="px-4 py-3 font-medium text-right">Citations</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {filtered.map((row) => {
                      const isExpanded = expandedRowKey === row.rowKey;
                      const isUnspec = row.strength === 'unspecified';
                      return (
                        <React.Fragment key={row.rowKey}>
                          <tr className="hover:bg-muted/25 align-top">
                            <td className="px-4 py-3 font-mono font-semibold text-foreground whitespace-nowrap">
                              {row.enzyme}
                            </td>
                            <td className="px-4 py-3">
                              <button
                                type="button"
                                onClick={() => onSelectDrug(row.drugId)}
                                className="font-semibold text-foreground hover:text-teal-700 dark:hover:text-teal-400 cursor-pointer"
                              >
                                {row.drugName}
                              </button>
                            </td>
                            <td className="px-4 py-3 text-foreground whitespace-nowrap">
                              {formatCypRole(row.role)}
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              <span
                                className={
                                  isUnspec
                                    ? 'text-amber-700 dark:text-amber-400 font-medium'
                                    : 'text-foreground'
                                }
                              >
                                {isUnspec
                                  ? 'Unspecified (not assumed weak)'
                                  : formatCypStrength(row.strength)}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-muted-foreground">
                              {row.clinicalNote || '—'}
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
                              <td colSpan={7} className="px-4 py-3">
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

          {filtered.length === 0 &&
            filteredEntries.length === 0 &&
            (!selectedMedStatus || selectedMedStatus.statusCategory === 'cyp_documented') && (
              <div className="rounded-lg border border-border bg-card p-6 text-center text-sm text-muted-foreground">
                {VERIFIED_DATA_UNAVAILABLE_MESSAGE} No published CYP450 pathways match the selected
                enzyme, medication, role, or search filter.
              </div>
            )}

          {filteredEntries.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-display text-sm font-semibold text-foreground">
                Independent CYP450 Reference Entries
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

      <MissingDataRiskNotice detail="Absence of an enzyme annotation does not confirm lack of hepatic metabolism or enzyme interaction." />
      <ClinicalDisclaimerBanner compact />
    </div>
  );
};
