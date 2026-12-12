import React, { useMemo, useState } from 'react';
import { Info, Plus, Search, X } from 'lucide-react';
import {
  ClinicalDisclaimerBanner,
  ClinicalEmptyState,
  ClinicalStatementsList,
  DisabledCalculatorNotice,
} from '@/src/components/clinical/ClinicalShared';
import { Button } from '@/src/components/ui/button';
import { Input } from '@/src/components/ui/input';
import { useClinical } from '@/src/context/ClinicalContext';
import {
  NO_REFERENCED_DATA_MESSAGE,
  PENDING_REFERENCE_MESSAGE,
} from '@/src/data/permittedTextbooks';
import { formatReceptorAction } from '@/src/lib/clinicalFormatters';
import type { DrugMonograph } from '@/src/types/clinical';

/* ============================================================================
   MODULE 3: RECEPTOR PHARMACOLOGY EXPLORER
============================================================================ */
export const ReceptorExplorerModule: React.FC<{ onSelectDrug: (id: string) => void }> = ({
  onSelectDrug,
}) => {
  const { publishedDrugs, publishedEntries } = useClinical();
  const [receptorFilter, setReceptorFilter] = useState('');

  const rows = useMemo(() => {
    const out: Array<{
      drugId: string;
      drugName: string;
      drugClass: string;
      receptor: string;
      action: string;
      affinitySummary: string;
      clinicalCorrelate: string;
      refCount: number;
    }> = [];
    for (const d of publishedDrugs) {
      for (const r of d.receptorActivity || []) {
        out.push({
          drugId: d.id,
          drugName: d.genericName,
          drugClass: d.drugClass,
          receptor: r.receptor,
          action: r.action,
          affinitySummary: r.affinitySummary,
          clinicalCorrelate: r.clinicalCorrelate || '',
          refCount: r.references?.length || 0,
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
        formatReceptorAction(r.action).toLowerCase().includes(q)
    );
  }, [rows, receptorFilter]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
          Receptor Pharmacology Explorer
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Query verified receptor binding profiles across published monographs and textbook receptor
          reference notes.
        </p>
      </div>

      {/* Mandatory clinical safety distinction */}
      <div className="rounded-lg border border-teal-600/30 bg-teal-50/50 p-4 dark:bg-teal-950/20">
        <div className="flex items-start gap-2.5 text-xs text-foreground">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-teal-700 dark:text-teal-400" />
          <p className="leading-relaxed">
            <strong>Pharmacology Safety Distinction:</strong> In vitro receptor binding affinity
            (Ki) is <strong>not equivalent</strong> to in vivo clinical receptor occupancy. PsychRx
            does not generate dose-dependent receptor occupancy curves without verified textbook PET
            occupancy data.
          </p>
        </div>
      </div>

      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={receptorFilter}
          onChange={(e) => setReceptorFilter(e.target.value)}
          placeholder="Search receptor target (e.g., D2, 5-HT2A, H1, M1) or drug..."
          className="pl-9"
        />
      </div>

      {rows.length === 0 && receptorEntries.length === 0 ? (
        <ClinicalEmptyState
          title="Receptor Pharmacology Matrix Empty"
          description="No verified receptor affinity rows have been published yet. Importing textbook-cited drug monographs with receptorActivity arrays will automatically populate this explorer."
        />
      ) : (
        <>
          {filtered.length > 0 && (
            <div className="overflow-x-auto rounded-lg border border-border bg-card">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-muted/50 text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 font-medium">Medication</th>
                    <th className="px-4 py-3 font-medium">Receptor</th>
                    <th className="px-4 py-3 font-medium">Pharmacologic Action</th>
                    <th className="px-4 py-3 font-medium">Textbook Affinity Summary</th>
                    <th className="px-4 py-3 font-medium">Clinical Correlate</th>
                    <th className="px-4 py-3 font-medium text-right">Refs</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filtered.map((row, i) => (
                    <tr key={`${row.drugId}-${row.receptor}-${i}`} className="hover:bg-muted/25">
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => onSelectDrug(row.drugId)}
                          className="font-semibold text-foreground hover:text-teal-700 dark:hover:text-teal-400 cursor-pointer"
                        >
                          {row.drugName}
                        </button>
                      </td>
                      <td className="px-4 py-3 font-mono font-semibold text-foreground">
                        {row.receptor}
                      </td>
                      <td className="px-4 py-3 text-foreground">
                        {formatReceptorAction(row.action)}
                      </td>
                      <td className="px-4 py-3 text-foreground">
                        {row.affinitySummary || NO_REFERENCED_DATA_MESSAGE}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {row.clinicalCorrelate || '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-muted-foreground">
                        {row.refCount}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {receptorEntries.length > 0 && (
            <div className="space-y-4">
              {receptorEntries.map((entry) => (
                <div key={entry.id} className="rounded-lg border border-border bg-card p-5 space-y-3">
                  <h2 className="font-display text-base font-semibold text-foreground">{entry.title}</h2>
                  {entry.summary && <p className="text-sm text-muted-foreground">{entry.summary}</p>}
                  <ClinicalStatementsList statements={entry.statements} />
                </div>
              ))}
            </div>
          )}
        </>
      )}

      <ClinicalDisclaimerBanner compact />
    </div>
  );
};

/* ============================================================================
   MODULE 4: SIDE-BY-SIDE MEDICATION COMPARISON
============================================================================ */
const COMPARE_ROWS: Array<{ label: string; extract: (d: DrugMonograph) => string }> = [
  { label: 'Drug Class', extract: (d) => [d.drugClass, d.subClass].filter(Boolean).join(' / ') },
  { label: 'Formulations', extract: (d) => d.formulations.join(', ') || NO_REFERENCED_DATA_MESSAGE },
  {
    label: 'Mechanism of Action',
    extract: (d) => d.mechanismOfAction.map((s) => s.text).join(' • ') || NO_REFERENCED_DATA_MESSAGE,
  },
  {
    label: 'Approved Indications',
    extract: (d) => d.approvedIndications.map((s) => s.text).join(' • ') || NO_REFERENCED_DATA_MESSAGE,
  },
  {
    label: 'Starting / Therapeutic / Max Dose',
    extract: (d) => {
      const parts = [
        d.startingDose[0]?.text && `Start: ${d.startingDose[0].text}`,
        d.therapeuticDose[0]?.text && `Target: ${d.therapeuticDose[0].text}`,
        d.maximumDose[0]?.text && `Max: ${d.maximumDose[0].text}`,
      ].filter(Boolean);
      return parts.length > 0 ? parts.join(' | ') : NO_REFERENCED_DATA_MESSAGE;
    },
  },
  {
    label: 'Half-Life & Metabolism',
    extract: (d) => {
      const parts = [
        d.halfLife[0]?.text && `t½: ${d.halfLife[0].text}`,
        d.metabolism[0]?.text && `Metabolism: ${d.metabolism[0].text}`,
      ].filter(Boolean);
      return parts.length > 0 ? parts.join(' | ') : NO_REFERENCED_DATA_MESSAGE;
    },
  },
  {
    label: 'Receptor Activity',
    extract: (d) =>
      d.receptorActivity.length > 0
        ? d.receptorActivity
            .map((r) => `${r.receptor} (${formatReceptorAction(r.action)})`)
            .join(', ')
        : NO_REFERENCED_DATA_MESSAGE,
  },
  {
    label: 'Serious Adverse Effects',
    extract: (d) =>
      d.seriousAdverseEffects.map((s) => s.text).join(' • ') || NO_REFERENCED_DATA_MESSAGE,
  },
  {
    label: 'Pregnancy & Lactation',
    extract: (d) =>
      d.pregnancyAndLactation.map((s) => s.text).join(' • ') || NO_REFERENCED_DATA_MESSAGE,
  },
  {
    label: 'Renal / Hepatic / Cardiac',
    extract: (d) => {
      const parts = [
        d.renalImpairment[0]?.text && `Renal: ${d.renalImpairment[0].text}`,
        d.hepaticImpairment[0]?.text && `Hepatic: ${d.hepaticImpairment[0].text}`,
        d.cardiacConsiderations[0]?.text && `Cardiac: ${d.cardiacConsiderations[0].text}`,
      ].filter(Boolean);
      return parts.length > 0 ? parts.join(' | ') : NO_REFERENCED_DATA_MESSAGE;
    },
  },
  {
    label: 'Baseline Monitoring',
    extract: (d) =>
      d.baselineMonitoring.map((s) => s.text).join(' • ') || NO_REFERENCED_DATA_MESSAGE,
  },
];

export const MedicationComparisonModule: React.FC<{
  initialSelectedIds: string[];
  onUpdateSelectedIds: (ids: string[]) => void;
}> = ({ initialSelectedIds, onUpdateSelectedIds }) => {
  const { publishedDrugs } = useClinical();
  const [pickerValue, setPickerValue] = useState('');

  const selectedDrugs = useMemo(
    () =>
      initialSelectedIds
        .map((id) => publishedDrugs.find((d) => d.id === id))
        .filter((d): d is DrugMonograph => Boolean(d)),
    [initialSelectedIds, publishedDrugs]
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
          Compare up to four published drug monographs across dosing, pharmacokinetics, receptor
          binding, safety, and monitoring parameters.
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
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onUpdateSelectedIds([])}
              >
                Clear All
              </Button>
            )}
          </div>

          {selectedDrugs.length === 0 ? (
            <div className="rounded-lg border border-border bg-card p-8 text-center text-sm text-muted-foreground">
              Select up to 4 published medications above to generate a comparison matrix.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-border bg-card">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-muted/50">
                  <tr>
                    <th className="w-48 px-4 py-3 font-semibold text-foreground">Clinical Domain</th>
                    {selectedDrugs.map((drug) => (
                      <th key={drug.id} className="min-w-56 px-4 py-3 font-semibold text-foreground">
                        <div className="flex items-center justify-between gap-2">
                          <span>{drug.genericName}</span>
                          <button
                            type="button"
                            aria-label={`Remove ${drug.genericName}`}
                            onClick={() =>
                              onUpdateSelectedIds(initialSelectedIds.filter((id) => id !== drug.id))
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
                  {COMPARE_ROWS.map((row) => (
                    <tr key={row.label} className="align-top hover:bg-muted/20">
                      <td className="px-4 py-3 font-medium text-muted-foreground">{row.label}</td>
                      {selectedDrugs.map((drug) => (
                        <td
                          key={`${drug.id}-${row.label}`}
                          className="px-4 py-3 text-foreground leading-relaxed"
                        >
                          {row.extract(drug)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      <ClinicalDisclaimerBanner compact />
    </div>
  );
};

/* ============================================================================
   MODULE 5: DOSE EQUIVALENCE REFERENCE TOOLS (LOCKED CALCULATOR)
============================================================================ */
export const DoseEquivalenceModule: React.FC = () => {
  const { publishedEntries } = useClinical();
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
                <h2 className="font-display text-base font-semibold text-foreground">{entry.title}</h2>
                <span className="text-xs text-muted-foreground">
                  {entry.category || 'Equivalence Reference'} · Reviewed{' '}
                  {entry.lastReviewedDate || PENDING_REFERENCE_MESSAGE}
                </span>
              </div>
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

/* ============================================================================
   MODULE 6: DRUG SWITCHING & CROSS-TAPERING REFERENCES (LOCKED RECOMMENDER)
============================================================================ */
export const DrugSwitchingModule: React.FC<{ onSelectDrug: (id: string) => void }> = ({
  onSelectDrug,
}) => {
  const { publishedDrugs, publishedEntries } = useClinical();
  const switchingEntries = useMemo(
    () => publishedEntries.filter((e) => e.moduleType === 'switching'),
    [publishedEntries]
  );
  const drugsWithSwitching = useMemo(
    () => publishedDrugs.filter((d) => (d.switchingConsiderations?.length || 0) > 0),
    [publishedDrugs]
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
          Drug Switching & Cross-Tapering References
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Textbook-derived transition considerations, washout intervals, and cross-titration
          principles. Automated switching schedules are disabled for clinical safety.
        </p>
      </div>

      <DisabledCalculatorNotice
        title="Automated Switching & Cross-Tapering Generator Disabled"
        limitations={[
          'Switching protocols depend on pharmacodynamic rebound risk, half-life of parent drug and active metabolites, MAOI washout requirements, and relapse severity.',
          'PsychRx displays verified textbook switching references only and does not generate patient-specific cross-taper schedules.',
        ]}
      />

      {switchingEntries.length === 0 && drugsWithSwitching.length === 0 ? (
        <ClinicalEmptyState
          title="No Verified Switching References Published"
          description="Published switching guidance from approved textbooks and monograph switchingConsiderations fields will appear here automatically."
        />
      ) : (
        <div className="space-y-5">
          {switchingEntries.map((entry) => (
            <div key={entry.id} className="rounded-lg border border-border bg-card p-5 space-y-3">
              <h2 className="font-display text-base font-semibold text-foreground">{entry.title}</h2>
              {entry.summary && <p className="text-sm text-muted-foreground">{entry.summary}</p>}
              <ClinicalStatementsList statements={entry.statements} />
            </div>
          ))}
          {drugsWithSwitching.map((drug) => (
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
        </div>
      )}

      <ClinicalDisclaimerBanner compact />
    </div>
  );
};
