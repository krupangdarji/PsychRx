import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Info, Search } from 'lucide-react';
import {
  CitationRow,
  ClinicalDisclaimerBanner,
  ClinicalEmptyState,
  ClinicalStatementsList,
  MissingDataRiskNotice,
  RelatedDrugsBar,
  SeverityLabel,
} from '@/src/components/clinical/ClinicalShared';
import { Input } from '@/src/components/ui/input';
import { useClinical } from '@/src/context/ClinicalContext';
import {
  PENDING_REFERENCE_MESSAGE,
  VERIFIED_DATA_UNAVAILABLE_MESSAGE,
} from '@/src/data/permittedTextbooks';
import {
  formatClinicalSeverity,
  formatCypRole,
  formatCypStrength,
} from '@/src/lib/clinicalFormatters';
import type { ClinicalSeverity, ClinicalStatement, TextbookCitation } from '@/src/types/clinical';

/* ============================================================================
   MODULE 7: DRUG INTERACTION REFERENCE DATABASE
============================================================================ */
export const DrugInteractionsModule: React.FC<{ onSelectDrug: (id: string) => void }> = ({
  onSelectDrug,
}) => {
  const { publishedDrugs, publishedEntries } = useClinical();
  const [queryText, setQueryText] = useState('');
  const [severityFilter, setSeverityFilter] = useState<'all' | ClinicalSeverity>('all');
  const [pairDrugA, setPairDrugA] = useState('');
  const [pairDrugB, setPairDrugB] = useState('');

  const interactionEntries = useMemo(
    () => publishedEntries.filter((e) => e.moduleType === 'interaction'),
    [publishedEntries]
  );

  const drugsWithInteractions = useMemo(
    () => publishedDrugs.filter((d) => (d.drugInteractions?.length || 0) > 0),
    [publishedDrugs]
  );

  // Two-drug verified lookup — strictly queries verified published entries and monograph
  // drugInteractions statements; NEVER generates or infers pairwise interactions.
  const pairLookup = useMemo(() => {
    if (!pairDrugA || !pairDrugB || pairDrugA === pairDrugB) return null;
    const drugA = publishedDrugs.find((d) => d.id === pairDrugA);
    const drugB = publishedDrugs.find((d) => d.id === pairDrugB);
    if (!drugA || !drugB) return null;

    const aKeys = [drugA.slug.toLowerCase(), drugA.genericName.toLowerCase()];
    const bKeys = [drugB.slug.toLowerCase(), drugB.genericName.toLowerCase()];

    const matchedEntries = interactionEntries.filter((entry) => {
      const hay = [
        entry.title,
        entry.summary,
        ...entry.relatedDrugSlugs,
        ...entry.statements.map((s) => s.text),
      ]
        .join(' ')
        .toLowerCase();
      return aKeys.some((k) => hay.includes(k)) && bKeys.some((k) => hay.includes(k));
    });

    const aMentioningB = (drugA.drugInteractions || []).filter((stmt) => {
      const text = `${stmt.label || ''} ${stmt.text}`.toLowerCase();
      return bKeys.some((k) => text.includes(k));
    });

    const bMentioningA = (drugB.drugInteractions || []).filter((stmt) => {
      const text = `${stmt.label || ''} ${stmt.text}`.toLowerCase();
      return aKeys.some((k) => text.includes(k));
    });

    // Separate metabolic context (strictly informational, NOT a verified clinical interaction)
    const enzymesA = new Map<string, string[]>();
    for (const c of drugA.cypProfile || []) {
      const key = c.enzyme.toUpperCase();
      const arr = enzymesA.get(key) || [];
      arr.push(`${formatCypRole(c.role)} (${formatCypStrength(c.strength)})`);
      enzymesA.set(key, arr);
    }
    const sharedEnzymes: Array<{ enzyme: string; drugARoles: string; drugBRoles: string }> = [];
    const seenShared = new Set<string>();
    for (const c of drugB.cypProfile || []) {
      const key = c.enzyme.toUpperCase();
      if (enzymesA.has(key) && !seenShared.has(key)) {
        seenShared.add(key);
        const bRoles = (drugB.cypProfile || [])
          .filter((item) => item.enzyme.toUpperCase() === key)
          .map((item) => `${formatCypRole(item.role)} (${formatCypStrength(item.strength)})`)
          .join(', ');
        sharedEnzymes.push({
          enzyme: c.enzyme,
          drugARoles: (enzymesA.get(key) || []).join(', '),
          drugBRoles: bRoles,
        });
      }
    }

    return {
      drugA,
      drugB,
      matchedEntries,
      aMentioningB,
      bMentioningA,
      hasVerifiedInteraction:
        matchedEntries.length > 0 || aMentioningB.length > 0 || bMentioningA.length > 0,
      sharedEnzymes,
    };
  }, [pairDrugA, pairDrugB, publishedDrugs, interactionEntries]);

  const filteredEntries = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    return interactionEntries.filter((e) => {
      if (severityFilter !== 'all' && e.severity !== severityFilter) return false;
      if (!q) return true;
      return (
        e.title.toLowerCase().includes(q) ||
        e.summary.toLowerCase().includes(q) ||
        e.relatedDrugSlugs.some((s) => s.toLowerCase().includes(q)) ||
        e.statements.some((s) => s.text.toLowerCase().includes(q))
      );
    });
  }, [interactionEntries, queryText, severityFilter]);

  // Apply BOTH text query and severityFilter accurately to monograph drugInteractions statements
  const filteredDrugs = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    const out: Array<{ drug: (typeof drugsWithInteractions)[number]; statements: ClinicalStatement[] }> = [];

    for (const drug of drugsWithInteractions) {
      const nameMatches = !q || drug.genericName.toLowerCase().includes(q);
      const matchingStatements = (drug.drugInteractions || []).filter((stmt) => {
        const stmtSeverity: ClinicalSeverity = stmt.severity || 'standard';
        if (severityFilter !== 'all' && stmtSeverity !== severityFilter) return false;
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
  }, [drugsWithInteractions, queryText, severityFilter]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
          Drug Interaction Reference Database
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Search verified pharmacokinetic and pharmacodynamic interactions dynamically sourced from
          published monographs and independent verified interaction entries.
        </p>
      </div>

      {/* Section 5 Safety Distinction */}
      <div className="rounded-lg border border-teal-600/30 bg-teal-50/50 p-4 dark:bg-teal-950/20">
        <div className="flex items-start gap-2.5 text-xs text-foreground">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-teal-700 dark:text-teal-400" />
          <p className="leading-relaxed">
            <strong>Interaction Verification Rule:</strong> Verified clinical drug interactions are
            strictly separated from CYP450 metabolic pathways and receptor binding associations.
            High-risk and contraindicated alerts render only when supported by verified textbook
            citations. Absence of a listed interaction does not imply absence of clinical risk.
          </p>
        </div>
      </div>

      {/* Optional Two-Drug Verified Pair Lookup */}
      {publishedDrugs.length >= 2 && (
        <div className="rounded-lg border border-border bg-card p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-semibold text-foreground">
                Two-Medication Verified Interaction Lookup
              </h2>
              <p className="text-xs text-muted-foreground">
                Queries strictly verified clinical interaction records — never synthesizes or
                predicts unverified interactions.
              </p>
            </div>
            {(pairDrugA || pairDrugB) && (
              <button
                type="button"
                onClick={() => {
                  setPairDrugA('');
                  setPairDrugB('');
                }}
                className="text-xs font-medium text-teal-700 hover:underline dark:text-teal-400 cursor-pointer"
              >
                Clear pair
              </button>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <select
              value={pairDrugA}
              onChange={(e) => setPairDrugA(e.target.value)}
              className="h-9 rounded-md border border-input bg-background px-3 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="">Select first published medication...</option>
              {publishedDrugs.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.genericName}
                </option>
              ))}
            </select>
            <select
              value={pairDrugB}
              onChange={(e) => setPairDrugB(e.target.value)}
              className="h-9 rounded-md border border-input bg-background px-3 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="">Select second published medication...</option>
              {publishedDrugs
                .filter((d) => d.id !== pairDrugA)
                .map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.genericName}
                  </option>
                ))}
            </select>
          </div>

          {pairLookup && (
            <div className="rounded-md border border-border bg-muted/30 p-4 space-y-3">
              {pairLookup.hasVerifiedInteraction ? (
                <div className="space-y-3">
                  <p className="text-xs font-semibold text-foreground">
                    Verified Clinical Interaction Records for {pairLookup.drugA.genericName} +{' '}
                    {pairLookup.drugB.genericName}
                  </p>
                  {pairLookup.matchedEntries.map((entry) => (
                    <div key={entry.id} className="space-y-2">
                      <p className="text-xs font-medium text-foreground">{entry.title}</p>
                      <ClinicalStatementsList statements={entry.statements} />
                    </div>
                  ))}
                  {pairLookup.aMentioningB.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-xs font-medium text-muted-foreground">
                        From {pairLookup.drugA.genericName} monograph:
                      </p>
                      <ClinicalStatementsList statements={pairLookup.aMentioningB} />
                    </div>
                  )}
                  {pairLookup.bMentioningA.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-xs font-medium text-muted-foreground">
                        From {pairLookup.drugB.genericName} monograph:
                      </p>
                      <ClinicalStatementsList statements={pairLookup.bMentioningA} />
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-foreground">
                    {VERIFIED_DATA_UNAVAILABLE_MESSAGE}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    No verified pairwise clinical interaction record between{' '}
                    <strong>{pairLookup.drugA.genericName}</strong> and{' '}
                    <strong>{pairLookup.drugB.genericName}</strong> is currently published in
                    PsychRx. Missing or unavailable clinical information does not imply absence of
                    clinical risk.
                  </p>
                </div>
              )}

              {pairLookup.sharedEnzymes.length > 0 && (
                <div className="border-t border-border pt-3 space-y-1.5">
                  <p className="text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                    Separate CYP450 Metabolic Context (Enzyme Pathway Overlap Only — Not a Verified
                    Clinical Interaction)
                  </p>
                  <div className="space-y-1 text-xs text-muted-foreground">
                    {pairLookup.sharedEnzymes.map((item) => (
                      <p key={item.enzyme}>
                        <span className="font-mono font-semibold text-foreground">
                          {item.enzyme}:
                        </span>{' '}
                        {pairLookup.drugA.genericName} ({item.drugARoles}) ·{' '}
                        {pairLookup.drugB.genericName} ({item.drugBRoles})
                      </p>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Search & Severity Filter */}
      <div className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="Search interacting drugs, enzyme pathways, or mechanisms..."
            className="pl-9"
          />
        </div>
        <div className="flex flex-wrap items-center gap-1 rounded-md bg-muted p-1">
          {(['all', 'contraindicated', 'high_risk', 'caution', 'standard'] as const).map((sev) => (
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
          ))}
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
                Medication-Specific Drug Interactions (From Published Monographs)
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
                    <span className="text-xs text-muted-foreground">{drug.drugClass}</span>
                  </div>
                  <ClinicalStatementsList statements={statements} />
                </div>
              ))}
            </section>
          )}

          {filteredEntries.length === 0 && filteredDrugs.length === 0 && (
            <div className="rounded-lg border border-border bg-card p-6 text-center text-sm text-muted-foreground">
              {VERIFIED_DATA_UNAVAILABLE_MESSAGE} No published interaction statements match the
              selected severity or search criteria.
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
const STANDARD_ENZYME_TABS = ['ALL', 'CYP1A2', 'CYP2B6', 'CYP2C9', 'CYP2C19', 'CYP2D6', 'CYP3A4', 'UGT'];

export const Cyp450ExplorerModule: React.FC<{ onSelectDrug: (id: string) => void }> = ({
  onSelectDrug,
}) => {
  const { publishedDrugs, publishedEntries } = useClinical();
  const [selectedEnzyme, setSelectedEnzyme] = useState('ALL');
  const [roleFilter, setRoleFilter] = useState<'all' | 'substrate' | 'inhibitor' | 'inducer'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedRowKey, setExpandedRowKey] = useState<string | null>(null);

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
  }, [rows, selectedEnzyme, roleFilter, searchQuery]);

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

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
          CYP450 Enzyme Explorer
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Inspect textbook-verified substrates, inhibitors, and inducers dynamically indexed from
          published drug monographs and independent CYP450 reference notes.
        </p>
      </div>

      {/* Section 5 Safety Distinction */}
      <div className="rounded-lg border border-teal-600/30 bg-teal-50/50 p-4 dark:bg-teal-950/20">
        <div className="flex items-start gap-2.5 text-xs text-foreground">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-teal-700 dark:text-teal-400" />
          <p className="leading-relaxed">
            <strong>Metabolic Pathway Distinction:</strong> Shared CYP450 substrate, inhibitor, or
            inducer status indicates a theoretical pharmacokinetic pathway and is{' '}
            <strong>distinct from a verified clinical drug interaction</strong>. Clinical
            significance depends on therapeutic index, alternative clearance routes, active
            metabolites, and pharmacogenomic phenotype.
          </p>
        </div>
      </div>

      <div className="space-y-3 rounded-lg border border-border bg-card p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search medication, isoenzyme, or metabolic note..."
              className="pl-9 h-9 text-xs"
            />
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
          {STANDARD_ENZYME_TABS.map((enz) => (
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
                      <th className="px-4 py-3 font-medium">Strength / Magnitude</th>
                      <th className="px-4 py-3 font-medium">Clinical Note</th>
                      <th className="px-4 py-3 font-medium text-right">Citations</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {filtered.map((row) => {
                      const isExpanded = expandedRowKey === row.rowKey;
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
                            <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">
                              {formatCypStrength(row.strength)}
                            </td>
                            <td className="px-4 py-3 text-muted-foreground">
                              {row.clinicalNote || '—'}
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
                              <td colSpan={6} className="px-4 py-3">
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
              {VERIFIED_DATA_UNAVAILABLE_MESSAGE} No published CYP450 pathways match the selected
              enzyme, role, or search filter.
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
