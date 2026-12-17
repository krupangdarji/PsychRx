import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Edit3,
  FileSearch,
  History,
  ShieldAlert,
} from 'lucide-react';
import { StatusText } from '@/src/components/clinical/ClinicalShared';
import { Button } from '@/src/components/ui/button';
import { Input } from '@/src/components/ui/input';
import { NO_REFERENCED_DATA_MESSAGE } from '@/src/data/permittedTextbooks';
import { saveDrugMonograph } from '@/src/lib/clinicalRepository';
import {
  buildSafetyCriticalReviewQueue,
  PRIORITY_SAFETY_DRUGS,
  type SafetyCriticalQueueItem,
} from '@/src/lib/clinicalReviewQueues';
import type {
  ClinicalRevision,
  DrugMonograph,
  UnsupportedSectionReason,
} from '@/src/types/clinical';

interface SafetyCriticalQueuePanelProps {
  allDrugs: DrugMonograph[];
  revisions: ClinicalRevision[];
  reviewerDefaultName: string;
  onRefresh: () => Promise<void>;
  onEditDrug: (drug: DrugMonograph) => void;
  onAuditDrug: (drug: DrugMonograph) => void;
}

type QueueFilter = 'all' | 'priority_7' | 'unresolved' | 'published_unresolved' | 'dosage_conflicts';

function reasonLabel(reason: UnsupportedSectionReason): string {
  switch (reason) {
    case 'individualized_concentration_guided':
      return 'Concentration-guided / individualized dosing (no fixed mg max)';
    case 'non_cyp_metabolism':
      return 'Non-CYP-mediated metabolism';
    case 'not_applicable':
      return 'Not applicable to this medication';
    case 'unsupported_in_sources':
    default:
      return 'Unsupported in available approved sources';
  }
}

export const SafetyCriticalQueuePanel: React.FC<SafetyCriticalQueuePanelProps> = ({
  allDrugs,
  revisions,
  reviewerDefaultName,
  onRefresh,
  onEditDrug,
  onAuditDrug,
}) => {
  const [filter, setFilter] = useState<QueueFilter>('all');
  const [search, setSearch] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [ackFieldByDrug, setAckFieldByDrug] = useState<Record<string, string>>({});
  const [ackReasonByDrug, setAckReasonByDrug] = useState<Record<string, UnsupportedSectionReason>>({});
  const [ackNoteByDrug, setAckNoteByDrug] = useState<Record<string, string>>({});
  const [ackReviewerByDrug, setAckReviewerByDrug] = useState<Record<string, string>>({});
  const [ackDateByDrug, setAckDateByDrug] = useState<Record<string, string>>({});
  const [busyDrugId, setBusyDrugId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const queue = useMemo(
    () => buildSafetyCriticalReviewQueue(allDrugs, revisions),
    [allDrugs, revisions]
  );

  const stats = useMemo(() => {
    const priorityItems = queue.filter((i) => i.isNamedPriorityDrug);
    const unresolvedItems = queue.filter((i) => i.unresolvedIssueCount > 0);
    const publishedUnresolved = unresolvedItems.filter((i) => i.drug.status === 'published');
    const dosageConflicts = queue.filter((i) => i.dosageConflicts.length > 0);
    return {
      priorityCount: priorityItems.length,
      totalInQueue: queue.length,
      unresolvedCount: unresolvedItems.length,
      publishedUnresolvedCount: publishedUnresolved.length,
      dosageConflictsCount: dosageConflicts.length,
    };
  }, [queue]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return queue.filter((item) => {
      if (filter === 'priority_7' && !item.isNamedPriorityDrug) return false;
      if (filter === 'unresolved' && item.unresolvedIssueCount === 0) return false;
      if (
        filter === 'published_unresolved' &&
        !(item.unresolvedIssueCount > 0 && item.drug.status === 'published')
      ) {
        return false;
      }
      if (filter === 'dosage_conflicts' && item.dosageConflicts.length === 0) return false;
      if (!q) return true;
      return (
        item.drug.genericName.toLowerCase().includes(q) ||
        item.drug.drugClass.toLowerCase().includes(q) ||
        item.missingSafetyFields.some((f) => f.label.toLowerCase().includes(q))
      );
    });
  }, [queue, filter, search]);

  const getSelectedFieldKey = (item: SafetyCriticalQueueItem): string => {
    const existing = ackFieldByDrug[item.drug.id];
    if (existing) return existing;
    if (item.unacknowledgedSafetyFields.length > 0) {
      return item.unacknowledgedSafetyFields[0].key;
    }
    if (item.dosageConflicts.length > 0) return 'dosageConflictReview';
    return item.missingSafetyFields[0]?.key || 'maximumDose';
  };

  const getDefaultReason = (item: SafetyCriticalQueueItem, fieldKey: string): UnsupportedSectionReason => {
    const chosen = ackReasonByDrug[item.drug.id];
    if (chosen) return chosen;
    if (item.supportsConcentrationGuidedDosing && fieldKey === 'maximumDose') {
      return 'individualized_concentration_guided';
    }
    return 'unsupported_in_sources';
  };

  const handleRecordAcknowledgement = async (item: SafetyCriticalQueueItem) => {
    setNotice(null);
    setErrorMsg(null);
    const drug = item.drug;
    const fieldKey = getSelectedFieldKey(item);
    const reason = getDefaultReason(item, fieldKey);
    const reviewer = (ackReviewerByDrug[drug.id] ?? reviewerDefaultName).trim();
    const ackDate = (ackDateByDrug[drug.id] ?? new Date().toISOString().slice(0, 10)).trim();
    const justification = (ackNoteByDrug[drug.id] ?? '').trim();

    if (!reviewer) {
      setErrorMsg('Reviewer name is required to record a safety-critical section acknowledgement.');
      return;
    }
    if (!justification) {
      setErrorMsg('Please enter a clinical justification note before recording acknowledgement.');
      return;
    }

    setBusyDrugId(drug.id);
    try {
      const rest = (drug.unsupportedSectionAcknowledgements || []).filter(
        (a) => a.fieldKey !== fieldKey
      );
      const nextDrug: DrugMonograph = {
        ...drug,
        unsupportedSectionAcknowledgements: [
          ...rest,
          {
            fieldKey,
            reason,
            note: justification,
            acknowledgedBy: reviewer,
            acknowledgedAt: ackDate,
          },
        ],
      };

      await saveDrugMonograph(nextDrug, {
        action: 'updated',
        previousStatus: drug.status,
        changeSummary: `[Safety Review] Recorded reviewer acknowledgement for ${fieldKey} (${reason}) by ${reviewer}: ${justification}`,
      });
      await onRefresh();
      setAckNoteByDrug((prev) => ({ ...prev, [drug.id]: '' }));
      setNotice(
        `Recorded clinical reviewer acknowledgement on "${drug.genericName}" for "${fieldKey}".`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save acknowledgement.');
    } finally {
      setBusyDrugId(null);
    }
  };

  const handleRemediationMoveToPendingReview = async (item: SafetyCriticalQueueItem) => {
    setNotice(null);
    setErrorMsg(null);
    const drug = item.drug;
    setBusyDrugId(drug.id);
    try {
      await saveDrugMonograph(
        {
          ...drug,
          status: 'pending_review',
          verificationStatus: 'pending_review',
          reviewerName: drug.reviewerName || reviewerDefaultName,
        },
        {
          action: 'status_changed',
          previousStatus: drug.status,
          changeSummary: `[Safety Review Remediation] Transitioned published monograph with ${item.unresolvedIssueCount} unresolved safety-critical gap(s) to pending_review for clinical verification.`,
        }
      );
      await onRefresh();
      setNotice(
        `Moved "${drug.genericName}" from published to pending_review for safety remediation.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update status.');
    } finally {
      setBusyDrugId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Summary KPIs */}
      <div className="rounded-lg border border-border bg-card p-5 space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-foreground">
              Safety-Critical Content Review Queue
            </h2>
            <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
              Prioritizes {PRIORITY_SAFETY_DRUGS.map((s) => s.charAt(0).toUpperCase() + s.slice(1)).join(', ')} and
              all monographs with missing safety-critical domains or dosing disparities. Unsupported fields
              are never fabricated; reviewers may extract referenced text or record an explicit clinical justification
              (including serum concentration-guided dosing for agents such as Lithium).
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 border-t border-border pt-4 lg:grid-cols-4 text-xs">
          <div className="rounded border border-border bg-muted/30 p-3">
            <p className="text-[11px] text-muted-foreground">Named Priority Meds</p>
            <p className="mt-0.5 font-mono text-xl font-semibold tabular-nums text-foreground">
              {stats.priorityCount}
            </p>
          </div>
          <div className="rounded border border-border bg-muted/30 p-3">
            <p className="text-[11px] text-muted-foreground">Total Safety-Gap Monographs</p>
            <p className="mt-0.5 font-mono text-xl font-semibold tabular-nums text-foreground">
              {stats.totalInQueue}
            </p>
          </div>
          <div className="rounded border border-border bg-muted/30 p-3">
            <p className="text-[11px] text-muted-foreground">Unresolved (Published)</p>
            <p className="mt-0.5 font-mono text-xl font-semibold tabular-nums text-red-700 dark:text-red-400">
              {stats.publishedUnresolvedCount}
            </p>
          </div>
          <div className="rounded border border-border bg-muted/30 p-3">
            <p className="text-[11px] text-muted-foreground">Dosing Range Conflicts</p>
            <p className="mt-0.5 font-mono text-xl font-semibold tabular-nums text-amber-700 dark:text-amber-400">
              {stats.dosageConflictsCount}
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

      {/* Filter Bar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1 rounded-md bg-muted p-1">
          {(
            [
              { key: 'all', label: `All Queue (${queue.length})` },
              { key: 'priority_7', label: `7 Priority Meds (${stats.priorityCount})` },
              { key: 'unresolved', label: `Unresolved (${stats.unresolvedCount})` },
              { key: 'published_unresolved', label: `Published Unresolved (${stats.publishedUnresolvedCount})` },
              { key: 'dosage_conflicts', label: `Dosage Conflicts (${stats.dosageConflictsCount})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilter(tab.key)}
              className={`rounded px-2.5 py-1 text-xs font-medium cursor-pointer whitespace-nowrap ${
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
          placeholder="Search medication or missing safety field..."
          className="h-9 max-w-xs text-xs"
        />
      </div>

      {/* Queue List */}
      {filtered.length === 0 ? (
        <div className="rounded-lg border border-border bg-card p-6 text-center text-xs text-muted-foreground">
          No safety-critical queue items match the selected filter.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => {
            const isExpanded = expandedId === item.drug.id;
            const selectedFieldKey = getSelectedFieldKey(item);
            const selectedReason = getDefaultReason(item, selectedFieldKey);
            const reviewerVal = ackReviewerByDrug[item.drug.id] ?? reviewerDefaultName;
            const dateVal = ackDateByDrug[item.drug.id] ?? new Date().toISOString().slice(0, 10);
            const noteVal = ackNoteByDrug[item.drug.id] ?? '';

            return (
              <div
                key={item.drug.id}
                className="rounded-lg border border-border bg-card p-4 space-y-3"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      {item.isNamedPriorityDrug && (
                        <span className="font-mono text-[11px] font-semibold uppercase text-red-700 dark:text-red-400">
                          Priority Med
                        </span>
                      )}
                      {item.isNamedPriorityDrug && <span className="text-muted-foreground">·</span>}
                      <span className="font-display text-sm font-semibold text-foreground">
                        {item.drug.genericName}
                      </span>
                      <span className="text-muted-foreground">·</span>
                      <span className="text-muted-foreground">{item.drug.drugClass}</span>
                      <span className="text-muted-foreground">·</span>
                      <StatusText status={item.drug.status} />
                      <span className="text-muted-foreground">·</span>
                      <span className="font-mono tabular-nums text-muted-foreground">
                        {item.completenessPct}% complete
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                      {item.unacknowledgedSafetyFields.length > 0 ? (
                        <span className="inline-flex items-center gap-1 font-medium text-red-700 dark:text-red-400">
                          <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                          Missing safety-critical:{' '}
                          {item.unacknowledgedSafetyFields.map((f) => f.label).join(', ')}
                        </span>
                      ) : item.missingSafetyFields.length > 0 ? (
                        <span className="inline-flex items-center gap-1 font-medium text-teal-700 dark:text-teal-400">
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                          {item.acknowledgedSafetyFields.length} missing safety field(s) acknowledged
                        </span>
                      ) : null}
                      {item.dosageConflicts.length > 0 && (
                        <span className="inline-flex items-center gap-1 font-medium text-amber-700 dark:text-amber-400">
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                          {item.dosageConflicts.length} dosage range conflict(s)
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setExpandedId(isExpanded ? null : item.drug.id)}
                    >
                      {isExpanded ? 'Hide Review Workbench' : 'Review & Resolve'}
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => onEditDrug(item.drug)}>
                      <Edit3 className="h-3.5 w-3.5" />
                      Monograph Editor
                    </Button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="space-y-4 border-t border-border pt-4 text-xs">
                    {/* Missing safety fields & Dosage conflicts */}
                    <div className="grid gap-4 lg:grid-cols-2">
                      <div className="space-y-2 rounded-md border border-border bg-muted/25 p-3.5">
                        <p className="font-semibold text-foreground">
                          Missing Safety-Critical Sections ({item.missingSafetyFields.length})
                        </p>
                        {item.missingSafetyFields.length === 0 ? (
                          <p className="text-muted-foreground">
                            All 10 safety-critical fields have cited clinical entries.
                          </p>
                        ) : (
                          <ul className="space-y-1.5">
                            {item.missingSafetyFields.map((f) => (
                              <li
                                key={f.key}
                                className="flex items-start justify-between gap-2 border-b border-border/50 pb-1 last:border-b-0"
                              >
                                <span className="font-medium text-foreground">{f.label}</span>
                                {f.acknowledgement ? (
                                  <span className="text-right text-teal-700 dark:text-teal-400">
                                    Ack: {reasonLabel(f.acknowledgement.reason)} ({f.acknowledgement.acknowledgedBy},{' '}
                                    {f.acknowledgement.acknowledgedAt})
                                  </span>
                                ) : (
                                  <span className="font-medium text-red-700 dark:text-red-400">
                                    Unresolved — displays &ldquo;{NO_REFERENCED_DATA_MESSAGE}&rdquo;
                                  </span>
                                )}
                              </li>
                            ))}
                          </ul>
                        )}

                        {item.dosageConflicts.length > 0 && (
                          <div className="mt-3 space-y-1.5 border-t border-border pt-2.5">
                            <p className="font-semibold text-amber-800 dark:text-amber-300">
                              Conflicting Dosage Statements
                            </p>
                            {item.dosageConflicts.map((c, idx) => (
                              <div key={idx} className="space-y-1 text-muted-foreground">
                                <p className="font-medium text-foreground">{c.detail}</p>
                                {c.therapeuticText && (
                                  <p>
                                    <strong>Therapeutic:</strong> {c.therapeuticText}
                                  </p>
                                )}
                                {c.maximumText && (
                                  <p>
                                    <strong>Maximum:</strong> {c.maximumText}
                                  </p>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Existing statements & approved references */}
                      <div className="space-y-2 rounded-md border border-border bg-muted/25 p-3.5">
                        <p className="font-semibold text-foreground">
                          Existing Populated Clinical Statements ({item.existingClinicalStatementsCount}) &amp;
                          Approved References ({item.existingApprovedReferences.length})
                        </p>
                        {item.existingClinicalStatementsPreview.length > 0 ? (
                          <ul className="space-y-1 max-h-36 overflow-y-auto text-muted-foreground">
                            {item.existingClinicalStatementsPreview.map((s, idx) => (
                              <li key={idx}>
                                <strong className="text-foreground">{s.fieldLabel}:</strong>{' '}
                                {s.text.slice(0, 140)}
                                {s.text.length > 140 ? '…' : ''}
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="text-muted-foreground italic">{NO_REFERENCED_DATA_MESSAGE}</p>
                        )}

                        <div className="border-t border-border pt-2">
                          <p className="font-medium text-foreground mb-1">Existing Approved Citations:</p>
                          <ul className="space-y-0.5 max-h-24 overflow-y-auto text-[11px] text-muted-foreground">
                            {item.existingApprovedReferences.slice(0, 8).map((r, i) => (
                              <li key={i}>
                                {r.textbookTitle}{' '}
                                {r.pageNumber
                                  ? `(p. ${r.pageNumber})`
                                  : r.section
                                    ? `(${r.section})`
                                    : ''}
                              </li>
                            ))}
                            {item.existingApprovedReferences.length > 8 && (
                              <li>+{item.existingApprovedReferences.length - 8} more references</li>
                            )}
                          </ul>
                        </div>
                      </div>
                    </div>

                    {/* Recommended Actions & Admin Remediation */}
                    <div className="rounded-md border border-border bg-muted/20 p-3.5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="space-y-1">
                        <p className="font-semibold text-foreground">Recommended Reviewer Actions</p>
                        <ul className="list-disc pl-4 space-y-0.5 text-muted-foreground">
                          {item.recommendedActions.map((act, i) => (
                            <li key={i}>{act}</li>
                          ))}
                        </ul>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <Button variant="outline" size="sm" onClick={() => onAuditDrug(item.drug)}>
                          <FileSearch className="h-3.5 w-3.5" />
                          Full Governance Audit
                        </Button>
                        {item.drug.status === 'published' && item.unresolvedIssueCount > 0 && (
                          <Button
                            variant="destructive"
                            size="sm"
                            disabled={busyDrugId === item.drug.id}
                            onClick={() => void handleRemediationMoveToPendingReview(item)}
                          >
                            Move to Pending Review
                          </Button>
                        )}
                      </div>
                    </div>

                    {/* Acknowledge Unsupported / N/A / Concentration-Guided Dosing */}
                    {(item.missingSafetyFields.length > 0 || item.dosageConflicts.length > 0) && (
                      <div className="rounded-md border border-border bg-card p-3.5 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="font-semibold text-foreground">
                            Record Explicit Reviewer Section Acknowledgement (No Data Fabrication)
                          </p>
                          {item.supportsConcentrationGuidedDosing && (
                            <span className="font-medium text-teal-700 dark:text-teal-400">
                              Concentration-guided dosing supported (no arbitrary fixed numeric maximum required)
                            </span>
                          )}
                        </div>
                        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                          <select
                            aria-label="Safety field to acknowledge"
                            value={selectedFieldKey}
                            onChange={(e) =>
                              setAckFieldByDrug((prev) => ({ ...prev, [item.drug.id]: e.target.value }))
                            }
                            className="h-9 rounded-md border border-input bg-card px-2.5 text-xs text-foreground"
                          >
                            {item.missingSafetyFields.map((f) => (
                              <option key={f.key} value={f.key}>
                                {f.label} {f.acknowledgement ? '(Already ack)' : ''}
                              </option>
                            ))}
                            {item.dosageConflicts.length > 0 && (
                              <option value="dosageConflictReview">
                                Dosage Range Scope / Route-Specific Clarification
                              </option>
                            )}
                          </select>

                          <select
                            aria-label="Acknowledgement reason"
                            value={selectedReason}
                            onChange={(e) =>
                              setAckReasonByDrug((prev) => ({
                                ...prev,
                                [item.drug.id]: e.target.value as UnsupportedSectionReason,
                              }))
                            }
                            className="h-9 rounded-md border border-input bg-card px-2.5 text-xs text-foreground"
                          >
                            <option value="unsupported_in_sources">
                              Unsupported in approved textbook/SmPC sources
                            </option>
                            <option value="individualized_concentration_guided">
                              Concentration-guided / individualized dosing (e.g., Lithium)
                            </option>
                            <option value="not_applicable">
                              Not applicable to this agent
                            </option>
                          </select>

                          <Input
                            value={reviewerVal}
                            onChange={(e) =>
                              setAckReviewerByDrug((prev) => ({
                                ...prev,
                                [item.drug.id]: e.target.value,
                              }))
                            }
                            placeholder="Clinical Reviewer Name *"
                            className="h-9 text-xs"
                          />

                          <Input
                            type="date"
                            value={dateVal}
                            onChange={(e) =>
                              setAckDateByDrug((prev) => ({
                                ...prev,
                                [item.drug.id]: e.target.value,
                              }))
                            }
                            className="h-9 text-xs font-mono"
                          />
                        </div>

                        <div className="flex flex-col gap-2 sm:flex-row">
                          <Input
                            value={noteVal}
                            onChange={(e) =>
                              setAckNoteByDrug((prev) => ({
                                ...prev,
                                [item.drug.id]: e.target.value,
                              }))
                            }
                            placeholder="Required clinical justification (e.g., Target serum lithium 0.6–1.2 mEq/L guides individualized ceiling; fixed mg ceiling omitted by Maudsley/Stahl)..."
                            className="h-9 flex-1 text-xs"
                          />
                          <Button
                            variant="default"
                            size="sm"
                            disabled={busyDrugId === item.drug.id}
                            onClick={() => void handleRecordAcknowledgement(item)}
                          >
                            {busyDrugId === item.drug.id ? 'Saving...' : 'Record Acknowledgement'}
                          </Button>
                        </div>
                      </div>
                    )}

                    {/* Resolution History */}
                    <div className="space-y-1.5 border-t border-border pt-3">
                      <p className="inline-flex items-center gap-1.5 font-semibold text-foreground">
                        <History className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" />
                        Resolution &amp; Revision History ({item.resolutionHistory.length})
                      </p>
                      {item.resolutionHistory.length === 0 ? (
                        <p className="text-muted-foreground">
                          No historical revisions logged in /revisions for this monograph yet.
                        </p>
                      ) : (
                        <ul className="space-y-1 max-h-32 overflow-y-auto text-[11px] text-muted-foreground">
                          {item.resolutionHistory.slice(0, 8).map((rev) => (
                            <li key={rev.id} className="flex flex-wrap gap-x-2">
                              <span className="font-mono tabular-nums text-foreground">
                                {rev.createdAt ? new Date(rev.createdAt).toLocaleDateString() : '—'}
                              </span>
                              <span>·</span>
                              <span className="font-medium text-foreground">{rev.reviewerName}</span>
                              <span>·</span>
                              <span>{rev.changeSummary}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
