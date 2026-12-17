import React, { useMemo, useState } from 'react';
import { CheckCircle2, Edit3, Info } from 'lucide-react';
import { Button } from '@/src/components/ui/button';
import { Input } from '@/src/components/ui/input';
import {
  previewReceptorStandardization,
  RECEPTOR_TERMINOLOGY_REGISTRY,
  TARGET_TYPE_LABELS,
} from '@/src/data/receptorRegistry';
import {
  formatCypRole,
  formatCypStrength,
  formatReceptorAction,
} from '@/src/lib/clinicalFormatters';
import { saveDrugMonograph } from '@/src/lib/clinicalRepository';
import {
  buildCypQualityReviewQueue,
  buildUnspecifiedReceptorQueue,
  type CypQualityQueueItem,
  type NonCypMetabolismCandidate,
  type UnspecifiedReceptorQueueItem,
} from '@/src/lib/clinicalReviewQueues';
import type { CypEnzymeItem, DrugMonograph, ReceptorActivityItem } from '@/src/types/clinical';

interface PharmacologyStandardizationPanelProps {
  allDrugs: DrugMonograph[];
  reviewerDefaultName: string;
  onRefresh: () => Promise<void>;
  onEditDrug: (drug: DrugMonograph) => void;
}

export const PharmacologyStandardizationPanel: React.FC<PharmacologyStandardizationPanelProps> = ({
  allDrugs,
  reviewerDefaultName,
  onRefresh,
  onEditDrug,
}) => {
  const [subTab, setSubTab] = useState<'receptors_registry' | 'unspecified_receptors' | 'cyp_review'>(
    'unspecified_receptors'
  );
  const [cypFilter, setCypFilter] = useState<'unspecified' | 'mismatches' | 'non_cyp' | 'all'>(
    'unspecified'
  );
  const [cypSearch, setCypSearch] = useState('');
  const [selectedReceptorAction, setSelectedReceptorAction] = useState<
    Record<string, ReceptorActivityItem['action']>
  >({});
  const [selectedCypStrength, setSelectedCypStrength] = useState<
    Record<string, CypEnzymeItem['strength']>
  >({});
  const [cypNoteByKey, setCypNoteByKey] = useState<Record<string, string>>({});
  const [nonCypNoteByDrug, setNonCypNoteByDrug] = useState<Record<string, string>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const receptorPreview = useMemo(() => previewReceptorStandardization(allDrugs), [allDrugs]);
  const unspecifiedReceptors = useMemo(() => buildUnspecifiedReceptorQueue(allDrugs), [allDrugs]);
  const cypQueue = useMemo(() => buildCypQualityReviewQueue(allDrugs), [allDrugs]);

  const filteredCypRows = useMemo(() => {
    const q = cypSearch.trim().toLowerCase();
    return cypQueue.cypRows.filter((row) => {
      if (cypFilter === 'unspecified' && !(row.isUnspecified && !row.isReviewed)) return false;
      if (cypFilter === 'mismatches' && !row.roleStrengthMismatch) return false;
      if (!q) return true;
      return (
        row.drug.genericName.toLowerCase().includes(q) ||
        row.item.enzyme.toLowerCase().includes(q) ||
        row.item.role.toLowerCase().includes(q)
      );
    });
  }, [cypQueue.cypRows, cypFilter, cypSearch]);

  const filteredNonCyp = useMemo(() => {
    const q = cypSearch.trim().toLowerCase();
    return cypQueue.nonCypCandidates.filter((cand) => {
      if (!q) return true;
      return (
        cand.drug.genericName.toLowerCase().includes(q) ||
        cand.metabolismSummary.toLowerCase().includes(q)
      );
    });
  }, [cypQueue.nonCypCandidates, cypSearch]);

  const handleSaveReceptorAction = async (item: UnspecifiedReceptorQueueItem) => {
    setNotice(null);
    setErrorMsg(null);
    const chosenAction = selectedReceptorAction[item.key] || item.item.action;
    const today = new Date().toISOString().slice(0, 10);

    setBusyKey(item.key);
    try {
      const nextReceptors = [...(item.drug.receptorActivity || [])];
      const existing = nextReceptors[item.rowIndex];
      if (!existing) throw new Error('Receptor row not found.');

      nextReceptors[item.rowIndex] = {
        ...existing,
        action: chosenAction,
        canonicalTarget: item.canonicalTarget,
        targetType: item.targetType as ReceptorActivityItem['targetType'],
        reviewedBy: reviewerDefaultName,
        reviewedAt: today,
      };

      await saveDrugMonograph(
        {
          ...item.drug,
          receptorActivity: nextReceptors,
        },
        {
          action: 'updated',
          previousStatus: item.drug.status,
          changeSummary: `[Receptor Review] ${item.drug.genericName} ${item.item.receptor}: confirmed action "${chosenAction}" by ${reviewerDefaultName}.`,
        }
      );
      await onRefresh();
      setNotice(
        `Saved receptor action "${formatReceptorAction(chosenAction)}" for ${item.drug.genericName} (${item.item.receptor}).`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save receptor review.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveCypStrength = async (row: CypQualityQueueItem) => {
    setNotice(null);
    setErrorMsg(null);
    const chosenStrength = selectedCypStrength[row.key] || row.item.strength;
    const note = (cypNoteByKey[row.key] || '').trim();
    const today = new Date().toISOString().slice(0, 10);

    if (!row.recommendedStrengthOptions.includes(chosenStrength)) {
      setErrorMsg(
        `Invalid strength "${chosenStrength}" for role "${row.item.role}". Allowed: ${row.recommendedStrengthOptions.join(', ')}.`
      );
      return;
    }

    setBusyKey(row.key);
    try {
      const nextCyp = [...(row.drug.cypProfile || [])];
      const existing = nextCyp[row.rowIndex];
      if (!existing) throw new Error('CYP row not found.');

      nextCyp[row.rowIndex] = {
        ...existing,
        strength: chosenStrength,
        reviewedBy: reviewerDefaultName,
        reviewedAt: today,
        ...(note ? { reviewNote: note } : {}),
      };

      await saveDrugMonograph(
        {
          ...row.drug,
          cypProfile: nextCyp,
        },
        {
          action: 'updated',
          previousStatus: row.drug.status,
          changeSummary: `[CYP450 Review] ${row.drug.genericName} ${row.item.enzyme} (${row.item.role}): confirmed strength "${chosenStrength}" by ${reviewerDefaultName}${note ? ` — ${note}` : ''}.`,
        }
      );
      await onRefresh();
      setNotice(
        `Saved CYP450 ${row.item.enzyme} (${formatCypRole(row.item.role)} · ${formatCypStrength(chosenStrength)}) for ${row.drug.genericName}.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update CYP450 strength.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleAcknowledgeNonCyp = async (cand: NonCypMetabolismCandidate) => {
    setNotice(null);
    setErrorMsg(null);
    const note =
      (nonCypNoteByDrug[cand.drug.id] || '').trim() ||
      'Confirmed non-CYP-mediated elimination/metabolism in approved pharmacology sources; CYP450 table intentionally omitted.';
    const today = new Date().toISOString().slice(0, 10);

    setBusyKey(`noncyp::${cand.drug.id}`);
    try {
      const rest = (cand.drug.unsupportedSectionAcknowledgements || []).filter(
        (a) => a.fieldKey !== 'cypProfile'
      );
      await saveDrugMonograph(
        {
          ...cand.drug,
          unsupportedSectionAcknowledgements: [
            ...rest,
            {
              fieldKey: 'cypProfile',
              reason: 'non_cyp_metabolism',
              note,
              acknowledgedBy: reviewerDefaultName,
              acknowledgedAt: today,
            },
          ],
        },
        {
          action: 'updated',
          previousStatus: cand.drug.status,
          changeSummary: `[CYP450 Review] Recorded non_cyp_metabolism acknowledgement for ${cand.drug.genericName}: ${note}`,
        }
      );
      await onRefresh();
      setNotice(`Recorded non-CYP metabolism acknowledgement for "${cand.drug.genericName}".`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to acknowledge non-CYP metabolism.');
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-lg border border-border bg-card p-5 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-foreground">
              Receptor Standardization &amp; CYP450 Quality Governance
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Standardizes receptor/transporter/ion-channel nomenclature without altering source text or
              fabricating Ki values, and tracks manual review of unspecified receptor actions and CYP450 tiers.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-md bg-muted p-1">
          <button
            type="button"
            onClick={() => setSubTab('unspecified_receptors')}
            className={`rounded px-3 py-1.5 text-xs font-medium cursor-pointer ${
              subTab === 'unspecified_receptors'
                ? 'bg-card text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            Unspecified Receptor Queue ({unspecifiedReceptors.filter((r) => !r.isReviewed).length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('receptors_registry')}
            className={`rounded px-3 py-1.5 text-xs font-medium cursor-pointer ${
              subTab === 'receptors_registry'
                ? 'bg-card text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            Receptor Registry &amp; Diff ({receptorPreview.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('cyp_review')}
            className={`rounded px-3 py-1.5 text-xs font-medium cursor-pointer ${
              subTab === 'cyp_review'
                ? 'bg-card text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            CYP450 Quality Review ({cypQueue.cypRows.filter((r) => !r.isReviewed).length} rows ·{' '}
            {cypQueue.nonCypCandidates.filter((c) => !c.hasNonCypAck).length} empty)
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

      {/* SUB-TAB 1: UNSPECIFIED RECEPTOR ACTIONS MANUAL REVIEW */}
      {subTab === 'unspecified_receptors' && (
        <div className="space-y-3">
          {unspecifiedReceptors.length === 0 ? (
            <div className="rounded-lg border border-border bg-card p-6 text-center text-xs text-muted-foreground">
              All receptor rows have specified pharmacological actions.
            </div>
          ) : (
            unspecifiedReceptors.map((item) => {
              const chosenAction = selectedReceptorAction[item.key] || item.item.action;
              return (
                <div
                  key={item.key}
                  className="rounded-lg border border-border bg-card p-4 space-y-3 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-sm font-semibold text-foreground">
                        {item.drug.genericName}
                      </span>
                      <span className="text-muted-foreground">·</span>
                      <span className="font-mono font-semibold text-foreground">
                        {item.canonicalTarget}
                      </span>
                      <span className="text-muted-foreground">
                        ({TARGET_TYPE_LABELS[item.targetType as keyof typeof TARGET_TYPE_LABELS] || item.targetType} · Source: {item.item.receptor})
                      </span>
                    </div>
                    {item.isReviewed ? (
                      <span className="inline-flex items-center gap-1 font-medium text-teal-700 dark:text-teal-400">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Reviewed ({item.item.reviewedBy || 'Verified'})
                      </span>
                    ) : (
                      <span className="font-medium text-amber-700 dark:text-amber-400">
                        Manual Verification Needed (Action: Unspecified)
                      </span>
                    )}
                  </div>

                  <div className="grid gap-2 rounded border border-border bg-muted/25 p-3 sm:grid-cols-2">
                    <div>
                      <p className="text-[11px] text-muted-foreground">Textbook Affinity Summary</p>
                      <p className="mt-0.5 text-foreground">{item.item.affinitySummary || '—'}</p>
                    </div>
                    <div>
                      <p className="text-[11px] text-muted-foreground">Clinical Correlate</p>
                      <p className="mt-0.5 text-foreground">{item.item.clinicalCorrelate || '—'}</p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label={`Verified receptor action for ${item.drug.genericName} ${item.item.receptor}`}
                      value={chosenAction}
                      onChange={(e) =>
                        setSelectedReceptorAction((prev) => ({
                          ...prev,
                          [item.key]: e.target.value as ReceptorActivityItem['action'],
                        }))
                      }
                      className="h-9 rounded-md border border-input bg-card px-2.5 text-xs text-foreground"
                    >
                      <option value="antagonist">Antagonist</option>
                      <option value="partial_agonist">Partial Agonist</option>
                      <option value="agonist">Agonist</option>
                      <option value="inverse_agonist">Inverse Agonist</option>
                      <option value="inhibitor">Transporter / Enzyme Inhibitor</option>
                      <option value="modulator">Allosteric Modulator</option>
                      <option value="unspecified">Confirm Unspecified (Source omits action)</option>
                    </select>
                    <Button
                      variant="default"
                      size="sm"
                      disabled={busyKey === item.key}
                      onClick={() => void handleSaveReceptorAction(item)}
                    >
                      {busyKey === item.key ? 'Saving...' : 'Confirm & Save Action'}
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => onEditDrug(item.drug)}>
                      <Edit3 className="h-3.5 w-3.5" />
                      Edit Monograph
                    </Button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* SUB-TAB 2: CANONICAL RECEPTOR REGISTRY & STANDARDIZATION DIFF */}
      {subTab === 'receptors_registry' && (
        <div className="space-y-5">
          <div className="rounded-lg border border-border bg-card p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-sm font-semibold text-foreground">
                Live Receptor Nomenclature Standardization Preview ({receptorPreview.length} rows across{' '}
                {new Set(receptorPreview.map((r) => r.drugId)).size} medications)
              </h3>
              <span className="text-xs text-muted-foreground">
                Original source strings remain preserved; apply persisted canonical tags in Backup &amp; Migrations.
              </span>
            </div>
            <div className="overflow-x-auto max-h-72 overflow-y-auto rounded border border-border">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-muted/50 text-muted-foreground sticky top-0">
                  <tr>
                    <th className="px-3 py-2 font-medium">Medication</th>
                    <th className="px-3 py-2 font-medium">Original Term (Preserved)</th>
                    <th className="px-3 py-2 font-medium">Canonical Target</th>
                    <th className="px-3 py-2 font-medium">Target Class</th>
                    <th className="px-3 py-2 font-medium">Subtype Preserved</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {receptorPreview.map((row) => (
                    <tr key={`${row.drugId}-${row.rowId}`} className="hover:bg-muted/20">
                      <td className="px-3 py-2 font-medium text-foreground">{row.genericName}</td>
                      <td className="px-3 py-2 font-mono text-muted-foreground">{row.rawReceptor}</td>
                      <td className="px-3 py-2 font-mono font-semibold text-teal-700 dark:text-teal-400">
                        {row.canonicalTarget}
                      </td>
                      <td className="px-3 py-2 text-foreground">
                        {TARGET_TYPE_LABELS[row.targetType]}
                      </td>
                      <td className="px-3 py-2 text-muted-foreground">{row.subtypeDetail || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-lg border border-border bg-card p-5 space-y-3">
            <h3 className="font-display text-sm font-semibold text-foreground">
              Centralized Receptor, Transporter &amp; Ion-Channel Terminology Registry (
              {RECEPTOR_TERMINOLOGY_REGISTRY.length})
            </h3>
            <div className="overflow-x-auto max-h-72 overflow-y-auto rounded border border-border">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-muted/50 text-muted-foreground sticky top-0">
                  <tr>
                    <th className="px-3 py-2 font-medium">Canonical</th>
                    <th className="px-3 py-2 font-medium">Type</th>
                    <th className="px-3 py-2 font-medium">Family</th>
                    <th className="px-3 py-2 font-medium">Full Biological Target</th>
                    <th className="px-3 py-2 font-medium">Recognized Aliases</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {RECEPTOR_TERMINOLOGY_REGISTRY.map((entry) => (
                    <tr key={entry.canonicalName} className="hover:bg-muted/20">
                      <td className="px-3 py-2 font-mono font-semibold text-foreground">
                        {entry.canonicalName}
                      </td>
                      <td className="px-3 py-2 text-foreground">
                        {TARGET_TYPE_LABELS[entry.targetType]}
                      </td>
                      <td className="px-3 py-2 text-muted-foreground">{entry.family}</td>
                      <td className="px-3 py-2 text-foreground">{entry.fullName}</td>
                      <td className="px-3 py-2 font-mono text-[11px] text-muted-foreground">
                        {entry.aliases.join(', ')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 3: CYP450 PROFILE QUALITY REVIEW */}
      {subTab === 'cyp_review' && (
        <div className="space-y-4">
          <div className="flex items-start gap-2 rounded-md border border-border bg-muted/40 px-4 py-3 text-xs text-muted-foreground">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-teal-700 dark:text-teal-400" />
            <div>
              <strong className="text-foreground">Pharmacological CYP450 Strength Standard:</strong>{' '}
              Substrates classify as <span className="font-mono">major</span> /{' '}
              <span className="font-mono">minor</span> / <span className="font-mono">unspecified</span>.
              Inhibitors and inducers classify as <span className="font-mono">strong</span> /{' '}
              <span className="font-mono">moderate</span> / <span className="font-mono">weak</span> /{' '}
              <span className="font-mono">unspecified</span>. Non-CYP-eliminated agents (e.g., Lithium, Gabapentin,
              Pregabalin, Lorazepam) should record a <span className="font-mono">non_cyp_metabolism</span>{' '}
              acknowledgement rather than fabricating CYP rows.
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-1 rounded-md bg-muted p-1">
              <button
                type="button"
                onClick={() => setCypFilter('unspecified')}
                className={`rounded px-2.5 py-1 text-xs font-medium cursor-pointer ${
                  cypFilter === 'unspecified'
                    ? 'bg-card text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Unreviewed Unspecified (
                {cypQueue.cypRows.filter((r) => r.isUnspecified && !r.isReviewed).length})
              </button>
              <button
                type="button"
                onClick={() => setCypFilter('mismatches')}
                className={`rounded px-2.5 py-1 text-xs font-medium cursor-pointer ${
                  cypFilter === 'mismatches'
                    ? 'bg-card text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Role/Strength Mismatches (
                {cypQueue.cypRows.filter((r) => r.roleStrengthMismatch).length})
              </button>
              <button
                type="button"
                onClick={() => setCypFilter('non_cyp')}
                className={`rounded px-2.5 py-1 text-xs font-medium cursor-pointer ${
                  cypFilter === 'non_cyp'
                    ? 'bg-card text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Empty CYP / Non-CYP ({cypQueue.nonCypCandidates.length})
              </button>
              <button
                type="button"
                onClick={() => setCypFilter('all')}
                className={`rounded px-2.5 py-1 text-xs font-medium cursor-pointer ${
                  cypFilter === 'all'
                    ? 'bg-card text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                All Flagged CYP ({cypQueue.cypRows.length})
              </button>
            </div>
            <Input
              value={cypSearch}
              onChange={(e) => setCypSearch(e.target.value)}
              placeholder="Search drug, enzyme (CYP2D6), or role..."
              className="h-9 max-w-xs text-xs"
            />
          </div>

          {cypFilter === 'non_cyp' ? (
            <div className="space-y-3">
              {filteredNonCyp.map((cand) => (
                <div
                  key={cand.drug.id}
                  className="rounded-lg border border-border bg-card p-4 space-y-2.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-display text-sm font-semibold text-foreground">
                        {cand.drug.genericName}
                      </span>
                      <span className="ml-2 text-muted-foreground">{cand.drug.drugClass}</span>
                    </div>
                    {cand.hasNonCypAck ? (
                      <span className="inline-flex items-center gap-1 font-medium text-teal-700 dark:text-teal-400">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Acknowledged ({cand.acknowledgement?.reason})
                      </span>
                    ) : (
                      <span className="font-medium text-amber-700 dark:text-amber-400">
                        0 CYP450 rows · Review whether non-CYP or missing extraction
                      </span>
                    )}
                  </div>
                  <p className="text-muted-foreground">
                    <strong className="text-foreground">Documented Metabolism:</strong>{' '}
                    {cand.metabolismSummary || 'No metabolism statement populated yet.'}
                  </p>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <Input
                      value={nonCypNoteByDrug[cand.drug.id] || ''}
                      onChange={(e) =>
                        setNonCypNoteByDrug((prev) => ({
                          ...prev,
                          [cand.drug.id]: e.target.value,
                        }))
                      }
                      placeholder="Clinical justification (e.g., Renally excreted unchanged / UGT glucuronidation only)..."
                      className="h-9 flex-1 text-xs"
                    />
                    <Button
                      variant="default"
                      size="sm"
                      disabled={busyKey === `noncyp::${cand.drug.id}`}
                      onClick={() => void handleAcknowledgeNonCyp(cand)}
                    >
                      Acknowledge Non-CYP Metabolism
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => onEditDrug(cand.drug)}>
                      Open Editor
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="space-y-3">
              {filteredCypRows.length === 0 ? (
                <div className="rounded-lg border border-border bg-card p-6 text-center text-xs text-muted-foreground">
                  No CYP450 rows match the selected filter.
                </div>
              ) : (
                filteredCypRows.slice(0, 60).map((row) => {
                  const chosen = selectedCypStrength[row.key] || row.item.strength;
                  return (
                    <div
                      key={row.key}
                      className="rounded-lg border border-border bg-card p-4 space-y-2.5 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-display text-sm font-semibold text-foreground">
                            {row.drug.genericName}
                          </span>
                          <span className="text-muted-foreground">·</span>
                          <span className="font-mono font-semibold text-foreground">
                            {row.item.enzyme}
                          </span>
                          <span className="text-muted-foreground">·</span>
                          <span>{formatCypRole(row.item.role)}</span>
                          <span className="text-muted-foreground">·</span>
                          <span className="font-mono text-amber-700 dark:text-amber-400">
                            Current: {formatCypStrength(row.item.strength)}
                          </span>
                        </div>
                        {row.isReviewed && (
                          <span className="inline-flex items-center gap-1 text-teal-700 dark:text-teal-400">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Reviewed ({row.item.reviewedBy})
                          </span>
                        )}
                      </div>
                      {row.item.clinicalNote && (
                        <p className="text-muted-foreground">{row.item.clinicalNote}</p>
                      )}
                      <p className="text-[11px] text-muted-foreground">{row.guidanceNote}</p>
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <select
                          aria-label={`CYP strength for ${row.drug.genericName} ${row.item.enzyme}`}
                          value={chosen}
                          onChange={(e) =>
                            setSelectedCypStrength((prev) => ({
                              ...prev,
                              [row.key]: e.target.value as CypEnzymeItem['strength'],
                            }))
                          }
                          className="h-9 rounded-md border border-input bg-card px-2.5 text-xs text-foreground"
                        >
                          {row.recommendedStrengthOptions.map((opt) => (
                            <option key={opt} value={opt}>
                              {formatCypStrength(opt)} ({opt})
                            </option>
                          ))}
                        </select>
                        <Input
                          value={cypNoteByKey[row.key] || ''}
                          onChange={(e) =>
                            setCypNoteByKey((prev) => ({ ...prev, [row.key]: e.target.value }))
                          }
                          placeholder="Optional CYP source verification note..."
                          className="h-9 flex-1 text-xs"
                        />
                        <Button
                          variant="default"
                          size="sm"
                          disabled={busyKey === row.key}
                          onClick={() => void handleSaveCypStrength(row)}
                        >
                          {busyKey === row.key ? 'Saving...' : 'Confirm CYP Classification'}
                        </Button>
                      </div>
                    </div>
                  );
                })
              )}
              {filteredCypRows.length > 60 && (
                <p className="text-center text-xs text-muted-foreground">
                  Showing first 60 of {filteredCypRows.length} matching rows — use search to filter specific drugs or enzymes.
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
