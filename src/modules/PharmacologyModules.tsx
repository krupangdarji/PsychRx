import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Info, Plus, Search, X } from 'lucide-react';
import {
  CitationRow,
  ClinicalDisclaimerBanner,
  ClinicalEmptyState,
  ClinicalStatementsList,
  DisabledCalculatorNotice,
  MissingDataRiskNotice,
  RelatedDrugsBar,
} from '@/src/components/clinical/ClinicalShared';
import { Button } from '@/src/components/ui/button';
import { Input } from '@/src/components/ui/input';
import { useClinical } from '@/src/context/ClinicalContext';
import {
  NO_REFERENCED_DATA_MESSAGE,
  PENDING_REFERENCE_MESSAGE,
} from '@/src/data/permittedTextbooks';
import {
  formatCypRole,
  formatCypStrength,
  formatReceptorAction,
} from '@/src/lib/clinicalFormatters';
import type { DrugMonograph, TextbookCitation } from '@/src/types/clinical';

/* ============================================================================
   MODULE 3: RECEPTOR PHARMACOLOGY EXPLORER
============================================================================ */
export const ReceptorExplorerModule: React.FC<{ onSelectDrug: (id: string) => void }> = ({
  onSelectDrug,
}) => {
  const { publishedDrugs, publishedEntries } = useClinical();
  const [receptorFilter, setReceptorFilter] = useState('');
  const [expandedRowKey, setExpandedRowKey] = useState<string | null>(null);

  const rows = useMemo(() => {
    const out: Array<{
      rowKey: string;
      drugId: string;
      drugName: string;
      drugClass: string;
      receptor: string;
      action: string;
      affinitySummary: string;
      kiNm: number | null | undefined;
      clinicalCorrelate: string;
      occupancyDisclaimer: string;
      references: TextbookCitation[];
    }> = [];
    for (const d of publishedDrugs) {
      for (const [idx, r] of (d.receptorActivity || []).entries()) {
        out.push({
          rowKey: `${d.id}-${r.id || r.receptor}-${idx}`,
          drugId: d.id,
          drugName: d.genericName,
          drugClass: d.drugClass,
          receptor: r.receptor,
          action: r.action,
          affinitySummary: r.affinitySummary,
          kiNm: r.kiNm,
          clinicalCorrelate: r.clinicalCorrelate || '',
          occupancyDisclaimer: r.occupancyDisclaimer || '',
          references: r.references || [],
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
    if (!q) return rows;
    return rows.filter(
      (r) =>
        r.receptor.toLowerCase().includes(q) ||
        r.drugName.toLowerCase().includes(q) ||
        r.action.toLowerCase().includes(q) ||
        formatReceptorAction(r.action).toLowerCase().includes(q) ||
        r.affinitySummary.toLowerCase().includes(q) ||
        r.clinicalCorrelate.toLowerCase().includes(q)
    );
  }, [rows, receptorFilter]);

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
          Query verified receptor binding profiles dynamically indexed from published drug
          monographs alongside independent textbook receptor reference notes.
        </p>
      </div>

      {/* Mandatory clinical safety distinction */}
      <div className="rounded-lg border border-teal-600/30 bg-teal-50/50 p-4 dark:bg-teal-950/20">
        <div className="flex items-start gap-2.5 text-xs text-foreground">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-teal-700 dark:text-teal-400" />
          <p className="leading-relaxed">
            <strong>Pharmacology Safety Distinction:</strong> In vitro receptor binding affinity
            (Ki) is <strong>not equivalent</strong> to in vivo clinical receptor occupancy and does
            not by itself establish a verified clinical drug interaction. PsychRx does not generate
            dose-dependent occupancy curves without verified textbook PET datasets.
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={receptorFilter}
            onChange={(e) => setReceptorFilter(e.target.value)}
            placeholder="Search receptor target (e.g., D2, 5-HT2A, H1, M1) or drug..."
            className="pl-9"
          />
        </div>
        <p className="text-xs text-muted-foreground tabular-nums">
          {filtered.length} monograph {filtered.length === 1 ? 'annotation' : 'annotations'} ·{' '}
          {filteredEntries.length} independent {filteredEntries.length === 1 ? 'entry' : 'entries'}
        </p>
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
                Medication-Specific Receptor Profiles (From Published Monographs)
              </h2>
              <div className="overflow-x-auto rounded-lg border border-border bg-card">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-border bg-muted/50 text-muted-foreground">
                    <tr>
                      <th className="px-4 py-3 font-medium">Medication</th>
                      <th className="px-4 py-3 font-medium">Receptor</th>
                      <th className="px-4 py-3 font-medium">Pharmacologic Action</th>
                      <th className="px-4 py-3 font-medium">Textbook Affinity Summary</th>
                      <th className="px-4 py-3 font-medium">Clinical Correlate</th>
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
                            <td className="px-4 py-3 font-mono font-semibold text-foreground whitespace-nowrap">
                              {row.receptor}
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
                                {row.occupancyDisclaimer && (
                                  <p className="mb-2 text-xs text-muted-foreground italic">
                                    {row.occupancyDisclaimer}
                                  </p>
                                )}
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
              No published receptor annotations match "{receptorFilter}".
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
   MODULE 4: SIDE-BY-SIDE MEDICATION COMPARISON
============================================================================ */
type CompareDomain =
  | 'all'
  | 'overview_dosing'
  | 'pharmacology'
  | 'safety'
  | 'populations'
  | 'monitoring_transitions';

interface CompareRowDef {
  label: string;
  domain: Exclude<CompareDomain, 'all'>;
  extract: (d: DrugMonograph) => string;
}

const joinStatements = (items?: Array<{ text: string }>): string => {
  if (!items || items.length === 0) return NO_REFERENCED_DATA_MESSAGE;
  const text = items.map((s) => s.text).filter(Boolean).join(' • ');
  return text || NO_REFERENCED_DATA_MESSAGE;
};

const COMPARE_ROWS: CompareRowDef[] = [
  {
    label: 'Drug Class & Subclass',
    domain: 'overview_dosing',
    extract: (d) => [d.drugClass, d.subClass].filter(Boolean).join(' / ') || NO_REFERENCED_DATA_MESSAGE,
  },
  {
    label: 'Formulations',
    domain: 'overview_dosing',
    extract: (d) => (d.formulations?.length ? d.formulations.join(', ') : NO_REFERENCED_DATA_MESSAGE),
  },
  {
    label: 'Approved Indications',
    domain: 'overview_dosing',
    extract: (d) => joinStatements(d.approvedIndications),
  },
  {
    label: 'Off-Label Indications',
    domain: 'overview_dosing',
    extract: (d) => joinStatements(d.offLabelIndications),
  },
  {
    label: 'Indication-Specific Dosage',
    domain: 'overview_dosing',
    extract: (d) => joinStatements(d.indicationSpecificDosage),
  },
  {
    label: 'Starting / Therapeutic / Max Dose',
    domain: 'overview_dosing',
    extract: (d) => {
      const parts = [
        d.startingDose?.[0]?.text && `Start: ${d.startingDose.map((s) => s.text).join('; ')}`,
        d.therapeuticDose?.[0]?.text && `Target: ${d.therapeuticDose.map((s) => s.text).join('; ')}`,
        d.maximumDose?.[0]?.text && `Max: ${d.maximumDose.map((s) => s.text).join('; ')}`,
      ].filter(Boolean);
      return parts.length > 0 ? parts.join(' | ') : NO_REFERENCED_DATA_MESSAGE;
    },
  },
  {
    label: 'Titration',
    domain: 'overview_dosing',
    extract: (d) => joinStatements(d.titration),
  },
  {
    label: 'Mechanism of Action',
    domain: 'pharmacology',
    extract: (d) => joinStatements(d.mechanismOfAction),
  },
  {
    label: 'Pharmacokinetics',
    domain: 'pharmacology',
    extract: (d) => joinStatements(d.pharmacokinetics),
  },
  {
    label: 'Half-Life',
    domain: 'pharmacology',
    extract: (d) => joinStatements(d.halfLife),
  },
  {
    label: 'Metabolism & Active Metabolites',
    domain: 'pharmacology',
    extract: (d) => {
      const parts = [
        d.metabolism?.length && `Metabolism: ${d.metabolism.map((s) => s.text).join('; ')}`,
        d.activeMetabolites?.length &&
          `Active metabolites: ${d.activeMetabolites.map((s) => s.text).join('; ')}`,
      ].filter(Boolean);
      return parts.length > 0 ? parts.join(' | ') : NO_REFERENCED_DATA_MESSAGE;
    },
  },
  {
    label: 'Receptor Activity',
    domain: 'pharmacology',
    extract: (d) =>
      d.receptorActivity?.length
        ? d.receptorActivity
            .map((r) => `${r.receptor} (${formatReceptorAction(r.action)})`)
            .join(', ')
        : NO_REFERENCED_DATA_MESSAGE,
  },
  {
    label: 'CYP450 Profile',
    domain: 'pharmacology',
    extract: (d) =>
      d.cypProfile?.length
        ? d.cypProfile
            .map(
              (c) =>
                `${c.enzyme} ${formatCypRole(c.role)}${
                  c.strength && c.strength !== 'unspecified'
                    ? ` (${formatCypStrength(c.strength)})`
                    : ''
                }`
            )
            .join(', ')
        : NO_REFERENCED_DATA_MESSAGE,
  },
  {
    label: 'Common Adverse Effects',
    domain: 'safety',
    extract: (d) => joinStatements(d.commonAdverseEffects),
  },
  {
    label: 'Serious Adverse Effects',
    domain: 'safety',
    extract: (d) => joinStatements(d.seriousAdverseEffects),
  },
  {
    label: 'Contraindications',
    domain: 'safety',
    extract: (d) => joinStatements(d.contraindications),
  },
  {
    label: 'Precautions',
    domain: 'safety',
    extract: (d) => joinStatements(d.precautions),
  },
  {
    label: 'Drug Interactions',
    domain: 'safety',
    extract: (d) => joinStatements(d.drugInteractions),
  },
  {
    label: 'Pregnancy & Lactation',
    domain: 'populations',
    extract: (d) => joinStatements(d.pregnancyAndLactation),
  },
  {
    label: 'Pediatric Considerations',
    domain: 'populations',
    extract: (d) => joinStatements(d.pediatricConsiderations),
  },
  {
    label: 'Geriatric Considerations',
    domain: 'populations',
    extract: (d) => joinStatements(d.geriatricConsiderations),
  },
  {
    label: 'Renal Impairment',
    domain: 'populations',
    extract: (d) => joinStatements(d.renalImpairment),
  },
  {
    label: 'Hepatic Impairment',
    domain: 'populations',
    extract: (d) => joinStatements(d.hepaticImpairment),
  },
  {
    label: 'Cardiac Considerations',
    domain: 'populations',
    extract: (d) => joinStatements(d.cardiacConsiderations),
  },
  {
    label: 'Seizure Considerations',
    domain: 'populations',
    extract: (d) => joinStatements(d.seizureConsiderations),
  },
  {
    label: 'Baseline Monitoring',
    domain: 'monitoring_transitions',
    extract: (d) => joinStatements(d.baselineMonitoring),
  },
  {
    label: 'Follow-Up Monitoring',
    domain: 'monitoring_transitions',
    extract: (d) => joinStatements(d.followUpMonitoring),
  },
  {
    label: 'Switching Considerations',
    domain: 'monitoring_transitions',
    extract: (d) => joinStatements(d.switchingConsiderations),
  },
  {
    label: 'Deprescribing Considerations',
    domain: 'monitoring_transitions',
    extract: (d) => joinStatements(d.deprescribingConsiderations),
  },
  {
    label: 'Clinical Pearls',
    domain: 'monitoring_transitions',
    extract: (d) => joinStatements(d.clinicalPearls),
  },
];

const COMPARE_DOMAIN_TABS: Array<{ id: CompareDomain; label: string }> = [
  { id: 'all', label: 'All Fields (30)' },
  { id: 'overview_dosing', label: 'Overview & Dosing' },
  { id: 'pharmacology', label: 'Pharmacology & CYP' },
  { id: 'safety', label: 'Safety & Interactions' },
  { id: 'populations', label: 'Populations & Comorbidities' },
  { id: 'monitoring_transitions', label: 'Monitoring & Transitions' },
];

export const MedicationComparisonModule: React.FC<{
  initialSelectedIds: string[];
  onUpdateSelectedIds: (ids: string[]) => void;
  onSelectDrug?: (id: string) => void;
}> = ({ initialSelectedIds, onUpdateSelectedIds, onSelectDrug }) => {
  const { publishedDrugs } = useClinical();
  const [pickerValue, setPickerValue] = useState('');
  const [domainFilter, setDomainFilter] = useState<CompareDomain>('all');

  const selectedDrugs = useMemo(
    () =>
      initialSelectedIds
        .map((id) => publishedDrugs.find((d) => d.id === id))
        .filter((d): d is DrugMonograph => Boolean(d)),
    [initialSelectedIds, publishedDrugs]
  );

  const visibleRows = useMemo(
    () =>
      domainFilter === 'all'
        ? COMPARE_ROWS
        : COMPARE_ROWS.filter((row) => row.domain === domainFilter),
    [domainFilter]
  );

  const availableToAdd = publishedDrugs.filter((d) => !initialSelectedIds.includes(d.id));

  const handleAdd = () => {
    if (!pickerValue || initialSelectedIds.length >= 4) return;
    onUpdateSelectedIds([...initialSelectedIds, pickerValue]);
    setPickerValue('');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
          Side-by-Side Medication Comparison
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Compare up to four published drug monographs dynamically across all structured dosing,
          pharmacokinetics, receptor, CYP450, safety, special-population, comorbidity, monitoring,
          and transition fields.
        </p>
      </div>

      {publishedDrugs.length === 0 ? (
        <ClinicalEmptyState
          title="No Published Medications Available to Compare"
          description="Publish two or more drug monographs in the centralized database to unlock side-by-side clinical comparison."
        />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-card p-4">
            <select
              value={pickerValue}
              onChange={(e) => setPickerValue(e.target.value)}
              disabled={selectedDrugs.length >= 4 || availableToAdd.length === 0}
              className="h-10 min-w-56 rounded-md border border-input bg-card px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="">Select medication to compare...</option>
              {availableToAdd.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.genericName} ({d.drugClass})
                </option>
              ))}
            </select>
            <Button
              variant="default"
              size="sm"
              disabled={!pickerValue || selectedDrugs.length >= 4}
              onClick={handleAdd}
            >
              <Plus className="h-4 w-4" />
              Add to Matrix
            </Button>
            {selectedDrugs.length > 0 && (
              <Button variant="ghost" size="sm" onClick={() => onUpdateSelectedIds([])}>
                Clear All
              </Button>
            )}
          </div>

          {selectedDrugs.length === 0 ? (
            <div className="rounded-lg border border-border bg-card p-8 text-center text-sm text-muted-foreground">
              Select up to 4 published medications above to generate a complete side-by-side
              comparison matrix.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-1 rounded-md bg-muted p-1">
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
                      {selectedDrugs.map((drug) => (
                        <th key={drug.id} className="min-w-56 px-4 py-3 font-semibold text-foreground">
                          <div className="flex items-center justify-between gap-2">
                            {onSelectDrug ? (
                              <button
                                type="button"
                                onClick={() => onSelectDrug(drug.id)}
                                className="hover:text-teal-700 dark:hover:text-teal-400 cursor-pointer text-left"
                              >
                                {drug.genericName}
                              </button>
                            ) : (
                              <span>{drug.genericName}</span>
                            )}
                            <button
                              type="button"
                              aria-label={`Remove ${drug.genericName}`}
                              onClick={() =>
                                onUpdateSelectedIds(
                                  initialSelectedIds.filter((id) => id !== drug.id)
                                )
                              }
                              className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {visibleRows.map((row) => (
                      <tr key={row.label} className="align-top hover:bg-muted/20">
                        <td className="px-4 py-3 font-medium text-muted-foreground">{row.label}</td>
                        {selectedDrugs.map((drug) => {
                          const val = row.extract(drug);
                          const isEmpty = val === NO_REFERENCED_DATA_MESSAGE;
                          return (
                            <td
                              key={`${drug.id}-${row.label}`}
                              className={`px-4 py-3 leading-relaxed ${
                                isEmpty ? 'text-muted-foreground italic' : 'text-foreground'
                              }`}
                            >
                              {val}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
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
   MODULE 5: DOSE EQUIVALENCE REFERENCE TOOLS (LOCKED CALCULATOR)
============================================================================ */
export const DoseEquivalenceModule: React.FC<{ onSelectDrug?: (id: string) => void }> = ({
  onSelectDrug,
}) => {
  const { publishedDrugs, publishedEntries } = useClinical();
  const entries = useMemo(
    () => publishedEntries.filter((e) => e.moduleType === 'dose_equivalence'),
    [publishedEntries]
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
          Dose Equivalence Reference Tools
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Textbook-cited equivalence tables with explicit methodological limitations. Interactive
          dose calculation remains locked until underlying conversion tables are verified.
        </p>
      </div>

      <DisabledCalculatorNotice
        title="Automated Dose Equivalence Calculator Disabled"
        limitations={[
          'Dose equivalence ratios vary substantially depending on methodology (e.g., minimum effective dose, near-maximal effective dose, classical chlorpromazine equivalents, defined daily doses, or expert consensus).',
          'Equivalence estimates are population averages and do not account for individual CYP450 phenotypes, hepatic/renal impairment, age, formulation bioavailability, or receptor profile differences.',
          'Never use equivalence ratios as automated conversion prescriptions without full clinical evaluation.',
        ]}
      />

      {entries.length === 0 ? (
        <ClinicalEmptyState
          title="No Verified Dose Equivalence Tables Published"
          description="Import verified textbook dose equivalence reference entries (moduleType: 'dose_equivalence') with explicit method citations to display them here."
        />
      ) : (
        <div className="space-y-4">
          {entries.map((entry) => (
            <div key={entry.id} className="rounded-lg border border-border bg-card p-5 space-y-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-display text-base font-semibold text-foreground">
                  {entry.title}
                </h2>
                <span className="text-xs text-muted-foreground">
                  {entry.category || 'Equivalence Reference'} · Reviewed{' '}
                  {entry.lastReviewedDate || PENDING_REFERENCE_MESSAGE}
                </span>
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
        </div>
      )}

      <MissingDataRiskNotice detail="Equivalence ratios are never automatically inferred from monograph dosing ranges." />
      <ClinicalDisclaimerBanner compact />
    </div>
  );
};

/* ============================================================================
   MODULE 6: DRUG SWITCHING & CROSS-TAPERING REFERENCES (LOCKED RECOMMENDER)
============================================================================ */
export const DrugSwitchingModule: React.FC<{ onSelectDrug: (id: string) => void }> = ({
  onSelectDrug,
}) => {
  const { publishedDrugs, publishedEntries } = useClinical();
  const [queryText, setQueryText] = useState('');

  const switchingEntries = useMemo(
    () => publishedEntries.filter((e) => e.moduleType === 'switching'),
    [publishedEntries]
  );
  const drugsWithSwitching = useMemo(
    () => publishedDrugs.filter((d) => (d.switchingConsiderations?.length || 0) > 0),
    [publishedDrugs]
  );

  const filteredEntries = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    if (!q) return switchingEntries;
    return switchingEntries.filter(
      (e) =>
        e.title.toLowerCase().includes(q) ||
        e.summary.toLowerCase().includes(q) ||
        e.relatedDrugSlugs.some((s) => s.toLowerCase().includes(q)) ||
        e.statements.some((s) => s.text.toLowerCase().includes(q))
    );
  }, [switchingEntries, queryText]);

  const filteredDrugs = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    if (!q) return drugsWithSwitching;
    return drugsWithSwitching.filter(
      (d) =>
        d.genericName.toLowerCase().includes(q) ||
        d.drugClass.toLowerCase().includes(q) ||
        d.switchingConsiderations.some((s) => s.text.toLowerCase().includes(q))
    );
  }, [drugsWithSwitching, queryText]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
          Drug Switching & Cross-Tapering References
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Textbook-derived transition considerations, washout intervals, and cross-titration
          principles dynamically combined from independent switching protocols and published
          monographs. Automated switching schedules are disabled for clinical safety.
        </p>
      </div>

      <DisabledCalculatorNotice
        title="Automated Switching & Cross-Tapering Generator Disabled"
        limitations={[
          'Switching protocols depend on pharmacodynamic rebound risk, half-life of parent drug and active metabolites, MAOI washout requirements, and relapse severity.',
          'PsychRx displays verified textbook switching references only and does not generate patient-specific cross-taper schedules.',
        ]}
      />

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="Search medication or switching consideration..."
            className="pl-9"
          />
        </div>
        <p className="text-xs text-muted-foreground tabular-nums">
          {filteredEntries.length} independent{' '}
          {filteredEntries.length === 1 ? 'protocol' : 'protocols'} · {filteredDrugs.length}{' '}
          monograph {filteredDrugs.length === 1 ? 'profile' : 'profiles'}
        </p>
      </div>

      {switchingEntries.length === 0 && drugsWithSwitching.length === 0 ? (
        <ClinicalEmptyState
          title="No Verified Switching References Published"
          description="Published switching guidance from approved textbooks and monograph switchingConsiderations fields will appear here automatically."
        />
      ) : (
        <div className="space-y-6">
          {filteredEntries.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-display text-sm font-semibold text-foreground">
                Independent Drug-Pair Switching Protocols
              </h2>
              {filteredEntries.map((entry) => (
                <div key={entry.id} className="rounded-lg border border-border bg-card p-5 space-y-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="font-display text-base font-semibold text-foreground">
                      {entry.title}
                    </h3>
                    <span className="text-xs text-muted-foreground">
                      {entry.category || 'Switching Protocol'}
                    </span>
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
                    <span className="text-xs text-muted-foreground">{drug.drugClass}</span>
                  </div>
                  <ClinicalStatementsList statements={drug.switchingConsiderations} />
                </div>
              ))}
            </section>
          )}

          {filteredEntries.length === 0 && filteredDrugs.length === 0 && (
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
