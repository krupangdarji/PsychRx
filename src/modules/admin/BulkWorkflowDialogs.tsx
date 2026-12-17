import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { Button } from '@/src/components/ui/button';
import { Checkbox } from '@/src/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/src/components/ui/dialog';
import { Input } from '@/src/components/ui/input';
import type {
  BulkActionKind,
  BulkExecutionProgress,
  BulkPreflightReport,
} from '@/src/lib/bulkGovernance';

function getActionLabel(action: BulkActionKind): string {
  switch (action) {
    case 'verify':
      return 'Verify Selected Records';
    case 'publish':
      return 'Publish Verified Records';
    case 'verify_and_publish':
      return 'Verify & Publish Records';
    case 'unpublish':
      return 'Unpublish Records to Draft';
    case 'move_to_draft':
      return 'Move Selected Records to Draft';
  }
}

interface BulkConfirmationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  preflight: BulkPreflightReport | null;
  reviewerIdentity: string;
  customTitle?: string;
  customDescription?: string;
  executing: boolean;
  onConfirm: (revisionReason: string) => Promise<void>;
}

export const BulkConfirmationDialog: React.FC<BulkConfirmationDialogProps> = ({
  open,
  onOpenChange,
  preflight,
  reviewerIdentity,
  customTitle,
  customDescription,
  executing,
  onConfirm,
}) => {
  const [reviewerAttested, setReviewerAttested] = useState(false);
  const [safetyAttested, setSafetyAttested] = useState(false);
  const [revisionReason, setRevisionReason] = useState('');

  useEffect(() => {
    if (open && preflight) {
      setReviewerAttested(false);
      setSafetyAttested(false);
      setRevisionReason(
        preflight.action === 'verify'
          ? 'Bulk clinical review verification completed'
          : preflight.action === 'publish'
            ? 'Bulk publication of verified clinical records'
            : preflight.action === 'verify_and_publish'
              ? 'Bulk clinical verification and publication completed'
              : preflight.action === 'unpublish'
                ? 'Bulk unpublish to draft for clinical revision'
                : 'Bulk move to draft status'
      );
    }
  }, [open, preflight]);

  if (!preflight) return null;

  const canSubmit =
    preflight.eligibleRecords.length > 0 &&
    !executing &&
    (!preflight.requiresReviewerAttestation || reviewerAttested) &&
    (!preflight.requiresSafetyAttestation || safetyAttested);

  const entityNoun =
    preflight.entityType === 'drug'
      ? 'drug monograph(s)'
      : preflight.entityType === 'clinical_entry'
        ? 'clinical module entry(s)'
        : 'reference source(s)';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[88vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-teal-700 dark:text-teal-400" />
            {customTitle || getActionLabel(preflight.action)}
          </DialogTitle>
          <DialogDescription>
            {customDescription ||
              `Preflight clinical governance check across ${preflight.totalSelected} selected ${entityNoun}. Blocked or unverified items will be skipped cleanly and logged.`}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 text-xs">
          {/* Summary Grid */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-md border border-border bg-muted/30 p-3">
              <p className="text-[11px] text-muted-foreground">Total Selected</p>
              <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-foreground">
                {preflight.totalSelected}
              </p>
            </div>
            <div className="rounded-md border border-teal-600/35 bg-teal-50/40 p-3 dark:bg-teal-950/20">
              <p className="text-[11px] text-teal-800 dark:text-teal-300">Eligible to Update</p>
              <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-teal-700 dark:text-teal-400">
                {preflight.eligibleRecords.length}
              </p>
            </div>
            <div className="rounded-md border border-amber-500/35 bg-amber-50/40 p-3 dark:bg-amber-950/20">
              <p className="text-[11px] text-amber-800 dark:text-amber-300">Blocked / Skipped</p>
              <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-amber-700 dark:text-amber-400">
                {preflight.blockedRecords.length}
              </p>
            </div>
            <div className="rounded-md border border-border bg-muted/30 p-3">
              <p className="text-[11px] text-muted-foreground">High-Risk Flagged</p>
              <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-foreground">
                {preflight.highRiskCount}
              </p>
            </div>
          </div>

          {/* Diagnostic Breakdown */}
          <div className="grid gap-2 rounded-md border border-border bg-card p-3 sm:grid-cols-2">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Records needing verification (Draft/Pending):</span>
              <span className="font-mono font-semibold tabular-nums">
                {preflight.requiresClinicalVerificationCount}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Records with citation flags:</span>
              <span className="font-mono font-semibold tabular-nums">
                {preflight.missingCitationsCount}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Incomplete safety-critical domains:</span>
              <span className="font-mono font-semibold tabular-nums">
                {preflight.incompleteSafetyCriticalCount}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Already in target workflow state:</span>
              <span className="font-mono font-semibold tabular-nums">
                {preflight.skippedAlreadyInTargetCount}
              </span>
            </div>
          </div>

          {/* Blocked Records List */}
          {preflight.blockedRecords.length > 0 && (
            <div className="space-y-2 rounded-md border border-amber-500/35 bg-amber-50/40 p-3 dark:bg-amber-950/20">
              <div className="flex items-center gap-1.5 font-semibold text-amber-800 dark:text-amber-300">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>
                  Blocked or Already-Completed Records ({preflight.blockedRecords.length}) — Will Be
                  Skipped Safely
                </span>
              </div>
              <div className="max-h-36 space-y-1.5 overflow-y-auto pr-1">
                {preflight.blockedRecords.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-start justify-between gap-2 border-t border-border/50 pt-1.5 first:border-t-0 first:pt-0"
                  >
                    <span className="font-medium text-foreground">
                      {item.title}{' '}
                      <span className="font-mono text-[11px] text-muted-foreground">
                        ({item.currentStatus})
                      </span>
                    </span>
                    <span className="text-muted-foreground">{item.reason}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Eligible Safety Warnings Preview */}
          {preflight.eligibleRecords.some((r) => r.warnings.length > 0) && (
            <div className="space-y-2 rounded-md border border-red-500/35 bg-red-50/35 p-3 dark:bg-red-950/20">
              <div className="flex items-center gap-1.5 font-semibold text-red-700 dark:text-red-400">
                <ShieldAlert className="h-4 w-4 shrink-0" />
                <span>Safety-Critical &amp; High-Risk Advisories on Eligible Records</span>
              </div>
              <div className="max-h-32 space-y-1 overflow-y-auto pr-1">
                {preflight.eligibleRecords
                  .filter((r) => r.warnings.length > 0)
                  .slice(0, 25)
                  .map((r) => (
                    <div key={r.id} className="text-[11px] text-foreground">
                      <span className="font-semibold">{r.title}:</span>{' '}
                      <span className="text-muted-foreground">{r.warnings.join(' · ')}</span>
                    </div>
                  ))}
              </div>
            </div>
          )}

          {/* Revision Reason Input */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-foreground">
              Audit Revision Note (recorded on every individual revision entry)
            </label>
            <Input
              value={revisionReason}
              onChange={(e) => setRevisionReason(e.target.value)}
              placeholder="Enter clinical rationale for this bulk workflow action..."
              maxLength={240}
            />
          </div>

          {/* Mandatory Reviewer Attestation */}
          {preflight.requiresReviewerAttestation && preflight.eligibleRecords.length > 0 && (
            <label className="flex items-start gap-2.5 rounded-md border border-teal-700/35 bg-teal-50/40 p-3.5 cursor-pointer dark:bg-teal-950/20">
              <Checkbox
                checked={reviewerAttested}
                onCheckedChange={(checked) => setReviewerAttested(Boolean(checked))}
                aria-label="Clinical reviewer attestation"
                className="mt-0.5"
              />
              <span className="leading-relaxed text-foreground">
                I, <strong>{reviewerIdentity}</strong>, confirm that I am authorized as the
                clinical reviewer for these <strong>{preflight.eligibleRecords.length}</strong>{' '}
                eligible {entityNoun}, and that all clinical content and source citations meet
                PsychRx governance requirements for{' '}
                <strong>{preflight.action.replace(/_/g, ' ')}</strong>.
              </span>
            </label>
          )}

          {/* Mandatory Safety-Critical Missing Fields Acknowledgement */}
          {preflight.requiresSafetyAttestation && preflight.eligibleRecords.length > 0 && (
            <label className="flex items-start gap-2.5 rounded-md border border-red-500/40 bg-red-50/40 p-3.5 cursor-pointer dark:bg-red-950/20">
              <Checkbox
                checked={safetyAttested}
                onCheckedChange={(checked) => setSafetyAttested(Boolean(checked))}
                aria-label="Safety-critical completeness acknowledgement"
                className="mt-0.5"
              />
              <span className="leading-relaxed text-foreground">
                <strong>Safety-Critical Acknowledgement:</strong> One or more selected monographs
                have unacknowledged empty safety-critical domains (marked above). Clinicians will
                see &ldquo;No referenced data available&rdquo; for empty domains. Confirm
                acknowledgement to proceed and record in immutable audit logs.
              </span>
            </label>
          )}

          <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-3">
            <Button
              variant="outline"
              size="sm"
              disabled={executing}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button
              variant={preflight.action === 'unpublish' || preflight.action === 'move_to_draft' ? 'outline' : 'accent'}
              size="sm"
              disabled={!canSubmit}
              onClick={() =>
                void onConfirm(revisionReason.trim() || getActionLabel(preflight.action))
              }
            >
              {executing ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Committing Batches...
                </>
              ) : (
                `Execute on ${preflight.eligibleRecords.length} Eligible Record(s)`
              )}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

interface BulkProgressDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  progress: BulkExecutionProgress | null;
  retrying: boolean;
  onRetryFailed: () => Promise<void>;
}

export const BulkProgressDialog: React.FC<BulkProgressDialogProps> = ({
  open,
  onOpenChange,
  progress,
  retrying,
  onRetryFailed,
}) => {
  const [outcomeFilter, setOutcomeFilter] = useState<'all' | 'failed' | 'skipped' | 'succeeded'>(
    'all'
  );

  if (!progress) return null;

  const visibleItems = progress.items.filter((item) =>
    outcomeFilter === 'all' ? true : item.status === outcomeFilter
  );

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!progress.completed || retrying) return;
        onOpenChange(next);
      }}
    >
      <DialogContent className="max-w-3xl max-h-[88vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {progress.completed ? (
              progress.failed > 0 ? (
                <AlertTriangle className="h-5 w-5 text-amber-600 dark:text-amber-400" />
              ) : (
                <CheckCircle2 className="h-5 w-5 text-teal-700 dark:text-teal-400" />
              )
            ) : (
              <Loader2 className="h-5 w-5 animate-spin text-teal-700 dark:text-teal-400" />
            )}
            Bulk Operation {progress.completed ? 'Complete' : 'In Progress'}
          </DialogTitle>
          <DialogDescription>
            Operation ID:{' '}
            <span className="font-mono text-foreground">{progress.bulkOperationId}</span> · Each
            committed record receives an individual immutable audit trail entry.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 text-xs">
          {/* Progress Bar */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between font-mono tabular-nums">
              <span className="text-muted-foreground">
                Processed {progress.processed} / {progress.total}
              </span>
              <span className="font-semibold text-foreground">{progress.percentage}%</span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full bg-teal-600 transition-all duration-200 dark:bg-teal-400"
                style={{ width: `${progress.percentage}%` }}
              />
            </div>
          </div>

          {/* Counters */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-md border border-border bg-muted/30 p-2.5">
              <p className="text-[11px] text-muted-foreground">Total Targeted</p>
              <p className="font-mono text-base font-semibold tabular-nums">{progress.total}</p>
            </div>
            <div className="rounded-md border border-teal-600/35 bg-teal-50/40 p-2.5 dark:bg-teal-950/20">
              <p className="text-[11px] text-teal-800 dark:text-teal-300">Succeeded</p>
              <p className="font-mono text-base font-semibold tabular-nums text-teal-700 dark:text-teal-400">
                {progress.succeeded}
              </p>
            </div>
            <div className="rounded-md border border-amber-500/35 bg-amber-50/40 p-2.5 dark:bg-amber-950/20">
              <p className="text-[11px] text-amber-800 dark:text-amber-300">Skipped</p>
              <p className="font-mono text-base font-semibold tabular-nums text-amber-700 dark:text-amber-400">
                {progress.skipped}
              </p>
            </div>
            <div className="rounded-md border border-red-500/35 bg-red-50/40 p-2.5 dark:bg-red-950/20">
              <p className="text-[11px] text-red-800 dark:text-red-300">Failed</p>
              <p className="font-mono text-base font-semibold tabular-nums text-red-700 dark:text-red-400">
                {progress.failed}
              </p>
            </div>
          </div>

          {/* Outcome Filter Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(['all', 'failed', 'skipped', 'succeeded'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setOutcomeFilter(tab)}
                className={`rounded px-2.5 py-1 text-xs font-medium capitalize cursor-pointer ${
                  outcomeFilter === tab
                    ? 'bg-teal-700 text-white dark:bg-teal-600'
                    : 'bg-muted text-muted-foreground hover:text-foreground'
                }`}
              >
                {tab} (
                {tab === 'all'
                  ? progress.items.length
                  : progress.items.filter((i) => i.status === tab).length}
                )
              </button>
            ))}
          </div>

          {/* Breakdown List */}
          <div className="max-h-60 overflow-y-auto rounded-md border border-border bg-card divide-y divide-border">
            {visibleItems.length === 0 ? (
              <p className="p-4 text-center text-muted-foreground">No records in this view.</p>
            ) : (
              visibleItems.map((item) => (
                <div
                  key={`${item.id}-${item.status}`}
                  className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
                >
                  <div className="flex items-center gap-2">
                    {item.status === 'succeeded' ? (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-teal-600 dark:text-teal-400" />
                    ) : item.status === 'skipped' ? (
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                    ) : (
                      <XCircle className="h-3.5 w-3.5 shrink-0 text-destructive" />
                    )}
                    <span className="font-medium text-foreground">{item.title}</span>
                    {item.newVersion ? (
                      <span className="font-mono text-[11px] text-muted-foreground">
                        v{item.previousVersion} → v{item.newVersion}
                      </span>
                    ) : null}
                  </div>
                  <span className="text-[11px] text-muted-foreground">
                    {item.reason ||
                      (item.previousStatus && item.newStatus
                        ? `${item.previousStatus} → ${item.newStatus}`
                        : item.status)}
                  </span>
                </div>
              ))
            )}
          </div>

          <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-3">
            {progress.completed && progress.failed > 0 && (
              <Button
                variant="outline"
                size="sm"
                disabled={retrying}
                onClick={() => void onRetryFailed()}
              >
                <RefreshCw className={`h-3.5 w-3.5 ${retrying ? 'animate-spin' : ''}`} />
                {retrying ? 'Retrying Failed...' : `Retry Failed Records (${progress.failed})`}
              </Button>
            )}
            <Button
              variant="default"
              size="sm"
              disabled={!progress.completed || retrying}
              onClick={() => onOpenChange(false)}
            >
              {progress.completed ? 'Close' : 'Running...'}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
