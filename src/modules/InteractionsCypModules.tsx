import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import {
  ClinicalDisclaimerBanner,
  ClinicalEmptyState,
  ClinicalStatementsList,
  SeverityLabel,
} from '@/src/components/clinical/ClinicalShared';
import { Input } from '@/src/components/ui/input';
import { useClinical } from '@/src/context/ClinicalContext';
import type { ClinicalSeverity } from '@/src/types/clinical';

/* ============================================================================
   MODULE 7: DRUG INTERACTION REFERENCE DATABASE
============================================================================ */
export const DrugInteractionsModule: React.FC<{ onSelectDrug: (id: string) => void }> = ({
  onSelectDrug,
}) => {
  const { publishedDrugs, publishedEntries } = useClinical();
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

  const filteredEntries = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    return interactionEntries.filter((e) => {
      if (severityFilter !== 'all' && e.severity !== severityFilter) return false;
      if (!q) return true;
      return (
        e.title.toLowerCase().includes(q) ||
        e.summary.toLowerCase().includes(q) ||
        e.relatedDrugSlugs.some((s) => s.toLowerCase().includes(q))
      );
    });
  }, [interactionEntries, queryText, severityFilter]);

  const filteredDrugs = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    return drugsWithInteractions.filter((d) => {
      if (!q) return true;
      return (
        d.genericName.toLowerCase().includes(q) ||
        d.drugInteractions.some((s) => s.text.toLowerCase().includes(q))
      );
    });
  }, [drugsWithInteractions, queryText]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
          Drug Interaction Reference Database
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Search verified pharmacokinetic and pharmacodynamic interactions. High-risk and
          contraindicated interaction alerts are displayed strictly when supported by verified
          textbook citations.
        </p>
      </div>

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
              className={`rounded px-2.5 py-1 text-xs font-medium capitalize transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                severityFilter === sev
                  ? 'bg-card text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {sev === 'all' ? 'All Severities' : sev.replace('_', ' ')}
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
        <div className="space-y-4">
          {filteredEntries.map((entry) => (
            <div key={entry.id} className="rounded-lg border border-border bg-card p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-base font-semibold text-foreground">
                  {entry.title}
                </h2>
                {entry.references.length > 0 && <SeverityLabel severity={entry.severity} />}
              </div>
              {entry.summary && <p className="text-sm text-muted-foreground">{entry.summary}</p>}
              <ClinicalStatementsList statements={entry.statements} />
            </div>
          ))}

          {filteredDrugs.map((drug) => (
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
              <ClinicalStatementsList statements={drug.drugInteractions} />
            </div>
          ))}
        </div>
      )}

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

  const rows = useMemo(() => {
    const list: Array<{
      drugId: string;
      drugName: string;
      enzyme: string;
      role: 'substrate' | 'inhibitor' | 'inducer';
      strength: string;
      clinicalNote: string;
      refCount: number;
    }> = [];
    for (const d of publishedDrugs) {
      for (const c of d.cypProfile || []) {
        list.push({
          drugId: d.id,
          drugName: d.genericName,
          enzyme: c.enzyme,
          role: c.role,
          strength: c.strength,
          clinicalNote: c.clinicalNote || '',
          refCount: c.references?.length || 0,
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
    return rows.filter((r) => {
      if (selectedEnzyme !== 'ALL' && !r.enzyme.toUpperCase().includes(selectedEnzyme)) return false;
      if (roleFilter !== 'all' && r.role !== roleFilter) return false;
      return true;
    });
  }, [rows, selectedEnzyme, roleFilter]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
          CYP450 Enzyme Explorer
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Inspect textbook-verified substrates, inhibitors, and inducers across hepatic metabolic
          isoenzymes.
        </p>
      </div>

      <div className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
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

        <div className="flex items-center gap-1 rounded-md bg-muted p-1">
          {(['all', 'substrate', 'inhibitor', 'inducer'] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRoleFilter(r)}
              className={`rounded px-2.5 py-1 text-xs font-medium capitalize transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                roleFilter === r
                  ? 'bg-card text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {r === 'all' ? 'All Roles' : `${r}s`}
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
        <div className="space-y-5">
          {filtered.length > 0 && (
            <div className="overflow-x-auto rounded-lg border border-border bg-card">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-muted/50 text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 font-medium">Enzyme</th>
                    <th className="px-4 py-3 font-medium">Medication</th>
                    <th className="px-4 py-3 font-medium">Role</th>
                    <th className="px-4 py-3 font-medium">Strength / Magnitude</th>
                    <th className="px-4 py-3 font-medium">Clinical Note</th>
                    <th className="px-4 py-3 font-medium text-right">Refs</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filtered.map((row, idx) => (
                    <tr key={`${row.drugId}-${row.enzyme}-${row.role}-${idx}`} className="hover:bg-muted/25">
                      <td className="px-4 py-3 font-mono font-semibold text-foreground">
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
                      <td className="px-4 py-3 capitalize text-foreground">{row.role}</td>
                      <td className="px-4 py-3 capitalize text-muted-foreground">{row.strength}</td>
                      <td className="px-4 py-3 text-muted-foreground">{row.clinicalNote || '—'}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-muted-foreground">
                        {row.refCount}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {cypEntries.map((entry) => (
            <div key={entry.id} className="rounded-lg border border-border bg-card p-5 space-y-3">
              <h2 className="font-display text-base font-semibold text-foreground">{entry.title}</h2>
              {entry.summary && <p className="text-sm text-muted-foreground">{entry.summary}</p>}
              <ClinicalStatementsList statements={entry.statements} />
            </div>
          ))}
        </div>
      )}

      <ClinicalDisclaimerBanner compact />
    </div>
  );
};
