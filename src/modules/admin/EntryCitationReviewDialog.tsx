import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, BookCheck, CheckCircle2, ExternalLink, Lock } from 'lucide-react';
import { StatusText } from '@/src/components/clinical/ClinicalShared';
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
import { saveClinicalEntry } from '@/src/lib/clinicalRepository';
import {
  applyExplicitCitationVerificationToEntry,
  listClinicalEntryCitations,
  type EntryCitationItem,
} from '@/src/lib/clinicalReviewQueues';
import {
  getClinicalEntryBlockReasons,
  getClinicalEntryCitationStats,
  isClinicalEntryClinicallyVerified,
  isValidOfficialSourceUrl,
} from '@/src/lib/validation';
import type { ClinicalEntry, ContentStatus } from '@/src/types/clinical';

interface EntryCitationReviewDialogProps {
  open: boolean;
  entry: ClinicalEntry | null;
  reviewerDefaultName: string;
  onOpenChange: (open: boolean) => void;
  onSaved: (updatedEntry: ClinicalEntry, updatedCount: number) => Promise<void>;
}

export const EntryCitationReviewDialog: React.FC<EntryCitationReviewDialogProps> = ({
  open,
  entry,
  reviewerDefaultName,
  onOpenChange,
  onSaved,
}) => {
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(() => new Set());
  const [targetStatus, setTargetStatus] = useState<ContentStatus>('verified');
  const [reviewerName, setReviewerName] = useState('');
  const [reviewDate, setReviewDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [verificationNote, setVerificationNote] = useState('');
  const [confirmedExplicitly, setConfirmedExplicitly] = useState(false);
  const [updateEntryReviewer, setUpdateEntryReviewer] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (open && entry) {
      setSelectedKeys(new Set());
      setTargetStatus('verified');
      setReviewerName(entry.reviewerName?.trim() || reviewerDefaultName || '');
      setReviewDate(new Date().toISOString().slice(0, 10));
      setVerificationNote('');
      setConfirmedExplicitly(false);
      setUpdateEntryReviewer(true);
      setErrorMsg(null);
    }
  }, [open, entry, reviewerDefaultName]);

  const citationItems = useMemo(() => (entry ? listClinicalEntryCitations(entry) : []), [entry]);
  const stats = useMemo(() => (entry ? getClinicalEntryCitationStats(entry) : null), [entry]);
  const blockReasons = useMemo(() => (entry ? getClinicalEntryBlockReasons(entry) : []), [entry]);
  const isVerifiedReady = useMemo(
    () => (entry ? isClinicalEntryClinicallyVerified(entry) : false),
    [entry]
  );

  const entryLevelItems = useMemo(
    () => citationItems.filter((c) => c.scope === 'entry'),
    [citationItems]
  );
  const statementLevelItems = useMemo(
    () => citationItems.filter((c) => c.scope === 'statement'),
    [citationItems]
  );

  const unverifiedKeys = useMemo(
    () =>
      citationItems
        .filter(
          (item) =>
            item.citation.verificationStatus !== 'verified' &&
            item.citation.verificationStatus !== 'published'
        )
        .map((item) => item.key),
    [citationItems]
  );

  const selectedHasFlagged = useMemo(
    () =>
      citationItems.some(
        (item) =>
          selectedKeys.has(item.key) && (!item.permittedSourceValid || !item.metadataComplete)
      ),
    [citationItems, selectedKeys]
  );

  if (!entry || !stats) return null;

  const toggleKey = (key: string, checked: boolean) => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (checked) next.add(key);
      else next.delete(key);
      return next;
    });
  };

  const handleSave = async () => {
    setErrorMsg(null);
    if (selectedKeys.size === 0) {
      setErrorMsg('Select at least one citation to update.');
      return;
    }
    if (!reviewerName.trim()) {
      setErrorMsg('Reviewer name is required.');
      return;
    }
    if (!reviewDate.trim()) {
      setErrorMsg('Review date is required.');
      return;
    }
    if (!confirmedExplicitly) {
      setErrorMsg(
        'Confirm the attestation checkbox before saving explicit citation verification.'
      );
      return;
    }

    setSaving(true);
    try {
      const { updatedEntry, updatedCount } = applyExplicitCitationVerificationToEntry(
        entry,
        selectedKeys,
        {
          targetStatus,
          reviewerName: reviewerName.trim(),
          reviewDate: reviewDate.trim(),
          verificationNote: verificationNote.trim() || undefined,
          confirmedExplicitly,
          updateEntryReviewer,
        }
      );

      if (updatedCount === 0) {
        setErrorMsg('No matching citations were updated.');
        setSaving(false);
        return;
      }

      const saved = await saveClinicalEntry(updatedEntry, {
        action: 'updated',
        previousStatus: entry.status,
        changeSummary: `[Entry Citation Review] Reviewer (${reviewerName.trim()}) explicitly set ${updatedCount} citation(s) to "${targetStatus}" on ${reviewDate.trim()}${verificationNote.trim() ? `: ${verificationNote.trim()}` : ''}`,
      });

      await onSaved(saved, updatedCount);
      onOpenChange(false);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to save citation verification update.'
      );
    } finally {
      setSaving(false);
    }
  };

  const renderCitationRow = (item: EntryCitationItem) => {
    const { citation } = item;
    const isChecked = selectedKeys.has(item.key);
    const isAlreadyVerified =
      citation.verificationStatus === 'verified' || citation.verificationStatus === 'published';
    const hasUrl = isValidOfficialSourceUrl(citation.officialSourceUrl);
    const metaParts = [
      citation.edition,
      citation.publicationYear,
      citation.section && `Sec. ${citation.section}`,
      citation.pageNumber && `p. ${citation.pageNumber}`,
      citation.revisionDate && `Rev. ${citation.revisionDate}`,
    ].filter(Boolean);

    return (
      <div
        key={item.key}
        className={`flex items-start gap-3 rounded-md border p-3 text-xs transition-colors ${
          isChecked
            ? 'border-teal-600/60 bg-teal-50/40 dark:bg-teal-950/20'
            : 'border-border bg-card'
        }`}
      >
        <Checkbox
          checked={isChecked}
          aria-label={`Select citation ${citation.textbookTitle} (${item.locationLabel})`}
          onCheckedChange={(checked) => toggleKey(item.key, Boolean(checked))}
          className="mt-0.5"
        />
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div className="flex flex-wrap items-baseline gap-x-2">
              <span className="font-medium text-foreground">{citation.textbookTitle}</span>
              <span className="font-mono text-[11px] text-muted-foreground">
                {item.sourceTypeLabel}
              </span>
            </div>
            <span className="font-mono text-[11px] tabular-nums">
              <StatusText status={citation.verificationStatus} />
              {citation.verifiedBy ? ` · ${citation.verifiedBy}` : ''}
              {citation.reviewDate ? ` (${citation.reviewDate})` : ''}
            </span>
          </div>

          <p className="text-[11px] text-muted-foreground">
            <span className="font-medium text-foreground">{item.locationLabel}</span>
            {item.scope === 'statement' && item.statementPreview
              ? `: ${item.statementPreview.slice(0, 140)}${item.statementPreview.length > 140 ? '…' : ''}`
              : ''}
          </p>

          {metaParts.length > 0 && (
            <p className="font-mono text-[11px] text-muted-foreground">{metaParts.join(' · ')}</p>
          )}

          {hasUrl && citation.officialSourceUrl && (
            <a
              href={citation.officialSourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-mono text-[11px] text-teal-700 hover:underline dark:text-teal-400 break-all"
            >
              {citation.officialSourceUrl}
              <ExternalLink className="h-3 w-3 shrink-0" />
            </a>
          )}

          {(!item.permittedSourceValid || !item.metadataComplete || !isAlreadyVerified) && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 pt-0.5 text-[11px]">
              {!item.permittedSourceValid && (
                <span className="font-medium text-destructive">Unapproved source</span>
              )}
              {!item.metadataComplete && (
                <span className="font-medium text-amber-700 dark:text-amber-400">
                  Missing metadata: {item.missingMetadataFields.join(', ')}
                </span>
              )}
              {item.permittedSourceValid && item.metadataComplete && !isAlreadyVerified && (
                <span className="text-amber-700 dark:text-amber-400">
                  Awaiting individual reviewer sign-off
                </span>
              )}
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <BookCheck className="h-5 w-5 text-teal-700 dark:text-teal-400" />
            Review Entry Citations
          </DialogTitle>
          <DialogDescription>
            {entry.title} ({entry.moduleType} · status: {entry.status.replace('_', ' ')}). Verify
            only the citations you have personally reviewed. All existing entry-level and
            statement-level citations are preserved.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Live verification & gate summary */}
          <div
            className={`rounded-md border p-3 text-xs space-y-1.5 ${
              isVerifiedReady
                ? 'border-teal-600/35 bg-teal-50/40 dark:bg-teal-950/20'
                : 'border-amber-500/35 bg-amber-50/50 dark:bg-amber-950/20'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
                {isVerifiedReady ? (
                  <CheckCircle2 className="h-4 w-4 text-teal-700 dark:text-teal-400" />
                ) : (
                  <Lock className="h-4 w-4 text-amber-700 dark:text-amber-400" />
                )}
                {isVerifiedReady
                  ? 'Verified & Eligible for Clinical Module Display'
                  : 'Currently Blocked from Clinical Module Display'}
              </span>
              <span className="font-mono tabular-nums font-medium text-foreground">
                {stats.verified}/{stats.total} verified ({stats.entryLevelVerified}/
                {stats.entryLevelTotal} entry · {stats.statementLevelVerified}/
                {stats.statementLevelTotal} statement)
              </span>
            </div>

            {blockReasons.length > 0 && (
              <ul className="list-disc pl-5 space-y-0.5 text-muted-foreground">
                {blockReasons.map((r, i) => (
                  <li key={`${r.code}-${i}`}>
                    <strong className="text-foreground">{r.label}:</strong> {r.detail}
                  </li>
                ))}
              </ul>
            )}
          </div>

          {errorMsg && (
            <div className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {errorMsg}
            </div>
          )}

          {/* Selection controls */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-mono tabular-nums text-muted-foreground">
              {selectedKeys.size} of {citationItems.length} citation(s) selected
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={unverifiedKeys.length === 0}
                onClick={() => setSelectedKeys(new Set(unverifiedKeys))}
              >
                Select All Unverified ({unverifiedKeys.length})
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={citationItems.length === 0}
                onClick={() => setSelectedKeys(new Set(citationItems.map((c) => c.key)))}
              >
                Select All ({citationItems.length})
              </Button>
              {selectedKeys.size > 0 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setSelectedKeys(new Set())}
                >
                  Clear
                </Button>
              )}
            </div>
          </div>

          {/* Citation lists */}
          {citationItems.length === 0 ? (
            <div className="rounded-md border border-border bg-muted/30 p-6 text-center text-xs text-muted-foreground">
              No entry-level or statement-level citations are attached to this record.
            </div>
          ) : (
            <div className="space-y-4">
              {entryLevelItems.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-semibold text-foreground">
                    Entry-Level References ({stats.entryLevelVerified}/{stats.entryLevelTotal}{' '}
                    verified)
                  </h4>
                  <div className="space-y-2">{entryLevelItems.map(renderCitationRow)}</div>
                </div>
              )}

              {statementLevelItems.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-semibold text-foreground">
                    Statement-Level References ({stats.statementLevelVerified}/
                    {stats.statementLevelTotal} verified)
                  </h4>
                  <div className="space-y-2">{statementLevelItems.map(renderCitationRow)}</div>
                </div>
              )}
            </div>
          )}

          {selectedHasFlagged && (
            <div className="flex items-start gap-2 rounded-md border border-amber-500/40 bg-amber-50/50 px-3 py-2 text-xs text-amber-900 dark:bg-amber-950/20 dark:text-amber-300">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                One or more selected citations reference an unapproved source or are missing
                required metadata. Even if marked verified, this entry will remain blocked until
                those source/metadata issues are resolved.
              </span>
            </div>
          )}

          {/* Reviewer sign-off fields */}
          <div className="grid gap-3 rounded-md border border-border bg-muted/25 p-3.5 sm:grid-cols-3 text-xs">
            <div className="space-y-1">
              <label className="font-medium text-foreground">Reviewer Name *</label>
              <Input
                value={reviewerName}
                onChange={(e) => setReviewerName(e.target.value)}
                placeholder="e.g., Dr. Krupang Darji"
                className="h-9 text-xs bg-card"
              />
            </div>
            <div className="space-y-1">
              <label className="font-medium text-foreground">Review Date *</label>
              <Input
                type="date"
                value={reviewDate}
                onChange={(e) => setReviewDate(e.target.value)}
                className="h-9 text-xs bg-card font-mono"
              />
            </div>
            <div className="space-y-1">
              <label className="font-medium text-foreground">Set Citation Status</label>
              <select
                value={targetStatus}
                onChange={(e) => setTargetStatus(e.target.value as ContentStatus)}
                className="h-9 w-full rounded-md border border-input bg-card px-2.5 text-xs text-foreground"
              >
                <option value="verified">Clinically Verified</option>
                <option value="pending_review">Pending Review</option>
                <option value="draft">Draft (Unverified)</option>
                <option value="published">Published</option>
              </select>
            </div>
            <div className="space-y-1 sm:col-span-3">
              <label className="font-medium text-foreground">Review Note (optional)</label>
              <Input
                value={verificationNote}
                onChange={(e) => setVerificationNote(e.target.value)}
                placeholder="Optional note appended to selected citation audit notes"
                className="h-9 text-xs bg-card"
              />
            </div>

            <label className="flex items-start gap-2 sm:col-span-3 cursor-pointer">
              <Checkbox
                checked={updateEntryReviewer}
                onCheckedChange={(checked) => setUpdateEntryReviewer(Boolean(checked))}
                className="mt-0.5"
              />
              <span className="text-muted-foreground">
                Also save this reviewer name and review date on the parent clinical entry record.
              </span>
            </label>

            <label className="flex items-start gap-2 sm:col-span-3 cursor-pointer">
              <Checkbox
                checked={confirmedExplicitly}
                onCheckedChange={(checked) => setConfirmedExplicitly(Boolean(checked))}
                className="mt-0.5"
              />
              <span className="font-medium text-foreground">
                I confirm that I have personally reviewed the {selectedKeys.size} selected
                citation(s) against their primary source(s). All existing citations will be
                preserved.
              </span>
            </label>
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button
              variant="accent"
              size="sm"
              disabled={saving || selectedKeys.size === 0 || !confirmedExplicitly}
              onClick={() => void handleSave()}
            >
              {saving
                ? 'Saving Review...'
                : `Save Citation Review (${selectedKeys.size} selected)`}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
