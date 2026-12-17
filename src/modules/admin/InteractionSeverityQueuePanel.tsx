import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { StatusText } from '@/src/components/clinical/ClinicalShared';
import { Button } from '@/src/components/ui/button';
import { Input } from '@/src/components/ui/input';
import { saveDrugMonograph } from '@/src/lib/clinicalRepository';
import {
  buildInteractionSeverityQueue,
  type InteractionSeverityQueueItem,
} from '@/src/lib/clinicalReviewQueues';
import type { ClinicalSeverity, DrugMonograph } from '@/src/types/clinical';

interface InteractionSeverityQueuePanelProps {
  allDrugs: DrugMonograph[];
  reviewerDefaultName: string;
  onRefresh: () => Promise<void>;
}

const SEVERITY_LABELS: Record<ClinicalSeverity | 'unset', string> = {
  contraindicated: 'Contraindicated',
  high_risk: 'High Risk',
  caution: 'Caution',
  standard: 'Standard',
  unset: 'Unset',
};

export const InteractionSeverityQueuePanel: React.FC<InteractionSeverityQueuePanelProps> = ({
  allDrugs,
  reviewerDefaultName,
  onRefresh,
}) => {
  const [filter, setFilter] = useState<'pending' | 'all' | 'reviewed'>('pending');
  const [search, setSearch] = useState('');
  const [selectedSeverity, setSelectedSeverity] = useState<Record<string, ClinicalSeverity>>({});
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const queue = useMemo(() => buildInteractionSeverityQueue(allDrugs), [allDrugs]);

  const pendingCount = queue.filter((i) => !i.isReviewed).length;
  const reviewedCount = queue.filter((i) => i.isReviewed).length;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return queue.filter((item) => {
      if (filter === 'pending' && item.isReviewed) return false;
      if (filter === 'reviewed' && !item.isReviewed) return false;
      if (!q) return true;
      return (
        item.drug.genericName.toLowerCase().includes(q) ||
        item.interactingDrugOrClass.toLowerCase().includes(q) ||
        item.statement.text.toLowerCase().includes(q)
      );
    });
  }, [queue, filter, search]);

  const handleConfirmSeverity = async (item: InteractionSeverityQueueItem) => {
    setNotice(null);
    setErrorMsg(null);
    const chosenSeverity = selectedSeverity[item.key] || item.advisorySuggestedSeverity;
    const note = (reviewNotes[item.key] || '').trim();
    const today = new Date().toISOString().slice(0, 10);

    setBusyKey(item.key);
    try {
      const nextInteractions = [...(item.drug.drugInteractions || [])];
      const targetStmt = nextInteractions[item.statementIndex];
      if (!targetStmt) throw new Error('Interaction statement index out of bounds.');

      nextInteractions[item.statementIndex] = {
        ...targetStmt,
        severity: chosenSeverity,
        severityReviewedBy: reviewerDefaultName,
        severityReviewedAt: today,
        ...(note ? { severityReviewNote: note } : {}),
      };

      await saveDrugMonograph(
        {
          ...item.drug,
          drugInteractions: nextInteractions,
        },
        {
          action: 'updated',
          previousStatus: item.drug.status,
          changeSummary: `[Interaction Severity] Reviewer confirmed "${chosenSeverity}" (was "${item.currentSeverity}") for ${item.drug.genericName} — ${item.interactingDrugOrClass}${note ? `: ${note}` : ''}`,
        }
      );
      await onRefresh();
      setNotice(
        `Confirmed severity "${SEVERITY_LABELS[chosenSeverity]}" for ${item.drug.genericName} (${item.interactingDrugOrClass}).`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to confirm interaction severity.');
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-lg border border-border bg-card p-5 space-y-4">
        <div>
          <h2 className="font-display text-base font-semibold text-foreground">
            Drug Interaction Severity Review Queue
          </h2>
          <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
            Displays drug interaction statements containing severe warning terms (e.g., contraindicated, fatal,
            serotonin toxicity, QT prolongation) whose structured severity tag remains standard or unset.
            Suggested severities are strictly advisory — no record is modified without explicit reviewer confirmation.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-3 border-t border-border pt-4 text-xs">
          <div className="rounded border border-border bg-muted/30 p-3">
            <p className="text-[11px] text-muted-foreground">Total Flagged Statements</p>
            <p className="mt-0.5 font-mono text-xl font-semibold tabular-nums text-foreground">
              {queue.length}
            </p>
          </div>
          <div className="rounded border border-border bg-muted/30 p-3">
            <p className="text-[11px] text-muted-foreground">Awaiting Confirmation</p>
            <p className="mt-0.5 font-mono text-xl font-semibold tabular-nums text-amber-700 dark:text-amber-400">
              {pendingCount}
            </p>
          </div>
          <div className="rounded border border-border bg-muted/30 p-3">
            <p className="text-[11px] text-muted-foreground">Reviewer Confirmed</p>
            <p className="mt-0.5 font-mono text-xl font-semibold tabular-nums text-teal-700 dark:text-teal-400">
              {reviewedCount}
            </p>
          </div>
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

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1 rounded-md bg-muted p-1">
          {(
            [
              { key: 'pending', label: `Pending Review (${pendingCount})` },
              { key: 'reviewed', label: `Reviewed (${reviewedCount})` },
              { key: 'all', label: `All Flagged (${queue.length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilter(tab.key)}
              className={`rounded px-2.5 py-1 text-xs font-medium cursor-pointer ${
                filter === tab.key
                  ? 'bg-card text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter by medication or interaction text..."
          className="h-9 max-w-xs text-xs"
        />
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-lg border border-border bg-card p-6 text-center text-xs text-muted-foreground">
          No drug interaction severity statements match the selected filter.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => {
            const targetSeverity = selectedSeverity[item.key] || item.advisorySuggestedSeverity;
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
                    <span className="font-medium text-foreground">
                      Interacting agent/class: {item.interactingDrugOrClass}
                    </span>
                    <span className="text-muted-foreground">·</span>
                    <StatusText status={item.drug.status} />
                  </div>
                  {item.isReviewed ? (
                    <span className="inline-flex items-center gap-1 font-medium text-teal-700 dark:text-teal-400">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Reviewed ({item.statement.severityReviewedBy || 'Verified'})
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 font-medium text-amber-700 dark:text-amber-400">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      Requires Explicit Reviewer Confirmation
                    </span>
                  )}
                </div>

                <div className="rounded border border-border bg-muted/25 p-3 space-y-1.5">
                  <p className="text-foreground leading-relaxed">{item.statement.text}</p>
                  <p className="text-[11px] text-muted-foreground">
                    <strong>References:</strong>{' '}
                    {item.supportingReferences.length > 0
                      ? item.supportingReferences
                          .map(
                            (r) =>
                              `${r.textbookTitle}${r.pageNumber ? ` (p. ${r.pageNumber})` : r.section ? ` (${r.section})` : ''}`
                          )
                          .join('; ')
                      : 'No direct statement references attached'}
                  </p>
                </div>

                <div className="grid gap-3 sm:grid-cols-2 rounded border border-border bg-muted/15 p-3">
                  <div>
                    <p className="text-[11px] text-muted-foreground">Current Severity Metadata</p>
                    <p className="mt-0.5 font-mono font-semibold text-foreground">
                      {SEVERITY_LABELS[item.currentSeverity]}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-muted-foreground">
                      Advisory Suggestion (Not Auto-Applied)
                    </p>
                    <p className="mt-0.5 font-mono font-semibold text-amber-700 dark:text-amber-400">
                      {SEVERITY_LABELS[item.advisorySuggestedSeverity]}
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      {item.reasonForSuggestion} (Matched: {item.matchedTerms.join(', ')})
                    </p>
                  </div>
                </div>

                <div className="flex flex-col gap-2 pt-1 sm:flex-row sm:items-center">
                  <select
                    aria-label={`Confirmed severity for ${item.drug.genericName}`}
                    value={targetSeverity}
                    onChange={(e) =>
                      setSelectedSeverity((prev) => ({
                        ...prev,
                        [item.key]: e.target.value as ClinicalSeverity,
                      }))
                    }
                    className="h-9 rounded-md border border-input bg-card px-2.5 text-xs text-foreground"
                  >
                    <option value="contraindicated">Confirm: Contraindicated</option>
                    <option value="high_risk">Confirm: High Risk</option>
                    <option value="caution">Confirm: Caution</option>
                    <option value="standard">Confirm: Standard (Keep unchanged)</option>
                  </select>

                  <Input
                    value={reviewNotes[item.key] || ''}
                    onChange={(e) =>
                      setReviewNotes((prev) => ({ ...prev, [item.key]: e.target.value }))
                    }
                    placeholder="Optional clinical rationale for severity classification..."
                    className="h-9 flex-1 text-xs"
                  />

                  <Button
                    variant="default"
                    size="sm"
                    disabled={busyKey === item.key}
                    onClick={() => void handleConfirmSeverity(item)}
                  >
                    {busyKey === item.key ? 'Saving...' : 'Confirm & Save Severity'}
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
