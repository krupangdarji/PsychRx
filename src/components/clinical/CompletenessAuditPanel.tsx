import React, { useState } from 'react';
import {
  AlertTriangle,
  BookCheck,
  CheckCircle2,
  ClipboardCheck,
  FileCode2,
  ShieldAlert,
} from 'lucide-react';
import { StatusText } from '@/src/components/clinical/ClinicalShared';
import { Button } from '@/src/components/ui/button';
import { Input } from '@/src/components/ui/input';
import {
  SAFETY_CRITICAL_CATEGORY_LABELS,
  type MonographGovernanceAudit,
} from '@/src/lib/completenessAudit';
import { cn } from '@/src/lib/utils';
import type { UnsupportedSectionReason } from '@/src/types/clinical';

interface CompletenessAuditPanelProps {
  audit: MonographGovernanceAudit;
  compact?: boolean;
  onAcknowledgeSection?: (
    fieldKey: string,
    reason: UnsupportedSectionReason,
    note?: string
  ) => void;
  onRemoveAcknowledgement?: (fieldKey: string) => void;
}

export const CompletenessAuditPanel: React.FC<CompletenessAuditPanelProps> = ({
  audit,
  compact = false,
  onAcknowledgeSection,
  onRemoveAcknowledgement,
}) => {
  const { schemaValidity, citationCompleteness, contentCompleteness, reviewerVerification } = audit;
  const [editingAckKey, setEditingAckKey] = useState<string | null>(null);
  const [ackReason, setAckReason] = useState<UnsupportedSectionReason>('unsupported_in_sources');
  const [ackNote, setAckNote] = useState('');

  const completenessBarColor =
    contentCompleteness.percentage >= 80 && contentCompleteness.missingSafetyCritical.length === 0
      ? 'bg-teal-600 dark:bg-teal-400'
      : contentCompleteness.unacknowledgedMissingSafetyCritical.length > 0
        ? 'bg-amber-600 dark:bg-amber-400'
        : 'bg-slate-600 dark:bg-slate-400';

  return (
    <div className="space-y-4">
      {/* Four Distinct Governance Pillars */}
      <div className={cn('grid gap-3', compact ? 'sm:grid-cols-2' : 'sm:grid-cols-2 lg:grid-cols-4')}>
        {/* 1. JSON Schema Validity */}
        <div className="rounded-md border border-border bg-card p-3.5 space-y-1">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
            <FileCode2 className="h-3.5 w-3.5 shrink-0" />
            <span>1. JSON Schema Validity</span>
          </div>
          <p className="text-xs font-semibold text-foreground">
            {schemaValidity.valid ? (
              <span className="inline-flex items-center gap-1 text-teal-700 dark:text-teal-400">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Schema valid
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-destructive">
                <AlertTriangle className="h-3.5 w-3.5" />
                {schemaValidity.errorCount} schema {schemaValidity.errorCount === 1 ? 'error' : 'errors'}
              </span>
            )}
          </p>
          <p className="text-[11px] text-muted-foreground">
            Structural data types & required keys
          </p>
        </div>

        {/* 2. Citation Completeness */}
        <div className="rounded-md border border-border bg-card p-3.5 space-y-1">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
            <BookCheck className="h-3.5 w-3.5 shrink-0" />
            <span>2. Citation Completeness</span>
          </div>
          <p className="text-xs font-semibold text-foreground">
            {citationCompleteness.status === 'complete' ? (
              <span className="inline-flex items-center gap-1 text-teal-700 dark:text-teal-400">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {citationCompleteness.label}
              </span>
            ) : citationCompleteness.status === 'no_content' ? (
              <span className="text-muted-foreground">{citationCompleteness.label}</span>
            ) : (
              <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400">
                <AlertTriangle className="h-3.5 w-3.5" />
                {citationCompleteness.label}
              </span>
            )}
          </p>
          <p className="text-[11px] text-muted-foreground">
            Validates textbook & approved regulatory sources
          </p>
        </div>

        {/* 3. Clinical Content Completeness */}
        <div className="rounded-md border border-border bg-card p-3.5 space-y-1.5">
          <div className="flex items-center justify-between gap-1 text-[11px] font-medium text-muted-foreground">
            <span>3. Clinical Content Completeness</span>
            <span className="font-mono font-semibold tabular-nums text-foreground">
              {contentCompleteness.percentage}%
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
            <div
              className={cn('h-full transition-all', completenessBarColor)}
              style={{ width: `${contentCompleteness.percentage}%` }}
            />
          </div>
          <p className="font-mono text-[11px] tabular-nums text-muted-foreground">
            {contentCompleteness.populatedCount} populated · {contentCompleteness.emptyCount} empty
            {contentCompleteness.acknowledgedCount > 0
              ? ` (${contentCompleteness.acknowledgedCount} ack)`
              : ''}
          </p>
        </div>

        {/* 4. Clinical Reviewer Verification */}
        <div className="rounded-md border border-border bg-card p-3.5 space-y-1">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
            <ClipboardCheck className="h-3.5 w-3.5 shrink-0" />
            <span>4. Clinical Reviewer Verification</span>
          </div>
          <p className="text-xs font-semibold">
            <StatusText status={reviewerVerification.status} />
          </p>
          <p className="text-[11px] text-muted-foreground truncate">
            {reviewerVerification.hasReviewerName ? reviewerVerification.reviewerName : 'Reviewer unassigned'} ·{' '}
            <span className="font-mono tabular-nums">
              {reviewerVerification.hasReviewDate ? reviewerVerification.lastReviewedDate : 'No review date'}
            </span>
          </p>
        </div>
      </div>

      {/* Missing Safety-Critical Information Alert */}
      {contentCompleteness.missingSafetyCritical.length > 0 && (
        <div className="rounded-md border border-red-500/40 bg-red-50/50 p-4 text-xs space-y-2 dark:bg-red-950/20">
          <div className="flex items-start gap-2">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-700 dark:text-red-400" />
            <div className="space-y-1">
              <p className="font-semibold text-red-800 dark:text-red-300">
                Missing Safety-Critical Clinical Information ({contentCompleteness.missingSafetyCritical.length}{' '}
                {contentCompleteness.missingSafetyCritical.length === 1 ? 'field' : 'fields'})
              </p>
              <p className="text-muted-foreground leading-relaxed">
                Key safety domains currently lack verified source entries (
                {contentCompleteness.missingSafetyCategories
                  .map((c) => SAFETY_CRITICAL_CATEGORY_LABELS[c])
                  .join(', ')}
                ). Explicit clinical reviewer acknowledgement is required prior to publishing.
              </p>
            </div>
          </div>
          <div className="grid gap-1.5 pt-1 sm:grid-cols-2">
            {contentCompleteness.missingSafetyCritical.map((field) => (
              <div
                key={field.key}
                className="flex items-center justify-between gap-2 rounded border border-red-500/25 bg-card/80 px-2.5 py-1.5"
              >
                <span className="font-medium text-foreground">{field.label}</span>
                <span className="text-[11px] font-medium text-red-700 dark:text-red-400">
                  {field.acknowledgement
                    ? field.acknowledgement.reason === 'unsupported_in_sources'
                      ? 'Ack: Unsupported'
                      : field.acknowledgement.reason === 'individualized_concentration_guided'
                        ? 'Ack: Concentration-guided'
                        : field.acknowledgement.reason === 'non_cyp_metabolism'
                          ? 'Ack: Non-CYP'
                          : 'Ack: N/A'
                    : field.safetyCategory
                      ? SAFETY_CRITICAL_CATEGORY_LABELS[field.safetyCategory]
                      : 'Safety'}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Full List of Missing Clinical Sections */}
      {contentCompleteness.missingFields.length > 0 ? (
        <div className="rounded-md border border-border bg-muted/30 p-4 text-xs space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold text-foreground">
              Missing Clinical Sections ({contentCompleteness.emptyCount} of {contentCompleteness.totalCount}
              {contentCompleteness.acknowledgedCount > 0
                ? ` · ${contentCompleteness.acknowledgedCount} acknowledged`
                : ''}
              )
            </p>
            <span className="text-[11px] text-muted-foreground">
              Empty sections display &ldquo;No referenced data available&rdquo;
            </span>
          </div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {contentCompleteness.missingFields.map((field) => {
              const ack = field.acknowledgement;
              const isEditing = editingAckKey === field.key;
              return (
                <div
                  key={field.key}
                  className={cn(
                    'flex flex-col justify-between gap-1.5 rounded border p-2.5',
                    ack
                      ? 'border-teal-600/35 bg-teal-50/30 dark:bg-teal-950/15'
                      : field.safetyCritical
                        ? 'border-red-500/35 bg-red-50/30 dark:bg-red-950/15'
                        : 'border-border bg-card'
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-foreground truncate">{field.label}</span>
                    {field.safetyCritical && (
                      <span className="shrink-0 font-mono text-[10px] font-semibold uppercase text-red-700 dark:text-red-400">
                        Safety
                      </span>
                    )}
                  </div>

                  {ack ? (
                    <div className="space-y-1 text-[11px] text-muted-foreground">
                      <p className="font-medium text-teal-800 dark:text-teal-300">
                        {ack.reason === 'unsupported_in_sources'
                          ? 'Acknowledged: Unsupported in approved sources'
                          : ack.reason === 'individualized_concentration_guided'
                            ? 'Acknowledged: Concentration-guided / individualized dosing'
                            : ack.reason === 'non_cyp_metabolism'
                              ? 'Acknowledged: Non-CYP-mediated metabolism'
                              : 'Acknowledged: Not applicable'}
                      </p>
                      {ack.note && <p className="italic">{ack.note}</p>}
                      <p className="font-mono text-[10px]">
                        {ack.acknowledgedBy} · {ack.acknowledgedAt}
                      </p>
                      {onRemoveAcknowledgement && (
                        <button
                          type="button"
                          onClick={() => onRemoveAcknowledgement(field.key)}
                          className="text-[11px] font-medium text-destructive hover:underline cursor-pointer"
                        >
                          Clear acknowledgement
                        </button>
                      )}
                    </div>
                  ) : onAcknowledgeSection ? (
                    isEditing ? (
                      <div className="space-y-1.5 pt-1 border-t border-border/70">
                        <select
                          value={ackReason}
                          onChange={(e) =>
                            setAckReason(e.target.value as UnsupportedSectionReason)
                          }
                          className="h-8 w-full rounded border border-input bg-card px-2 text-[11px] text-foreground"
                        >
                          <option value="unsupported_in_sources">
                            Unsupported in available sources
                          </option>
                          <option value="individualized_concentration_guided">
                            Concentration-guided / individualized dosing (e.g., Lithium)
                          </option>
                          <option value="non_cyp_metabolism">
                            Non-CYP-mediated metabolism
                          </option>
                          <option value="not_applicable">
                            Not applicable to medication
                          </option>
                        </select>
                        <Input
                          value={ackNote}
                          onChange={(e) => setAckNote(e.target.value)}
                          placeholder="Optional rationale note (no fabricated data)"
                          className="h-8 text-[11px]"
                        />
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-7 px-2 text-[11px]"
                            onClick={() => {
                              setEditingAckKey(null);
                              setAckNote('');
                            }}
                          >
                            Cancel
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-7 px-2 text-[11px]"
                            onClick={() => {
                              onAcknowledgeSection(field.key, ackReason, ackNote.trim() || undefined);
                              setEditingAckKey(null);
                              setAckNote('');
                            }}
                          >
                            Save Ack
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingAckKey(field.key);
                          setAckReason('unsupported_in_sources');
                          setAckNote('');
                        }}
                        className="text-left text-[11px] font-medium text-teal-700 hover:underline dark:text-teal-400 cursor-pointer"
                      >
                        Acknowledge unsupported / N/A
                      </button>
                    )
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="rounded-md border border-teal-600/30 bg-teal-50/40 px-4 py-3 text-xs text-teal-800 dark:bg-teal-950/20 dark:text-teal-300">
          All {contentCompleteness.totalCount} structured clinical sections are populated.
        </div>
      )}
    </div>
  );
};
