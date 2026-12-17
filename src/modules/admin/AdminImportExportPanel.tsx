import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileArchive,
  FileJson,
  Layers,
  Loader2,
  Send,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { Button } from '@/src/components/ui/button';
import { Switch } from '@/src/components/ui/switch';
import { Textarea } from '@/src/components/ui/textarea';
import {
  createEmptyBulkBundleTemplate,
  createEmptyClinicalEntryTemplate,
  createEmptyMonographTemplate,
} from '@/src/data/templates';
import {
  executeBulkImportBundleBatch,
  type BulkActionKind,
  type ImportBatchSummary,
} from '@/src/lib/bulkGovernance';
import { auditMonographCompleteness } from '@/src/lib/completenessAudit';
import {
  clinicalEntryImportSchema,
  detectDrugDuplicates,
  detectEntryDuplicates,
  detectEntryMissingReferences,
  detectMissingReferences,
  drugMonographImportSchema,
  toSlug,
  type DuplicateMatch,
  type EntryDuplicateMatch,
  type MissingReferenceIssue,
} from '@/src/lib/validation';
import type { ClinicalEntry, DrugMonograph } from '@/src/types/clinical';

interface AdminImportExportPanelProps {
  existingDrugs: DrugMonograph[];
  existingEntries: ClinicalEntry[];
  isAdmin?: boolean;
  reviewerName?: string;
  activeImportBatch?: ImportBatchSummary | null;
  onImported: () => Promise<void>;
  onBatchCommitted?: (summary: ImportBatchSummary) => void;
  onReviewImportedBatch?: (batch: ImportBatchSummary) => void;
  onSelectImportedBatch?: (batch: ImportBatchSummary) => void;
  onBulkActionImportedBatch?: (batch: ImportBatchSummary, action: BulkActionKind) => void;
}

interface ValidationPreview {
  valid: boolean;
  errors: string[];
  parsedDrugs: Array<Omit<DrugMonograph, 'updatedByUid' | 'createdAt' | 'updatedAt'>>;
  parsedEntries: Array<Omit<ClinicalEntry, 'updatedByUid' | 'createdAt' | 'updatedAt'>>;
  duplicates: DuplicateMatch[];
  entryDuplicates: EntryDuplicateMatch[];
  missingRefsCount: number;
  missingRefSamples: MissingReferenceIssue[];
}

function downloadJson(filename: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export const AdminImportExportPanel: React.FC<AdminImportExportPanelProps> = ({
  existingDrugs,
  existingEntries,
  isAdmin = true,
  reviewerName = 'Dr. Krupang Darji',
  activeImportBatch = null,
  onImported,
  onBatchCommitted,
  onReviewImportedBatch,
  onSelectImportedBatch,
  onBulkActionImportedBatch,
}) => {
  const [rawJson, setRawJson] = useState('');
  const [forceDraftOnImport, setForceDraftOnImport] = useState(true);
  const [overwriteDuplicates, setOverwriteDuplicates] = useState(false);
  const [preview, setPreview] = useState<ValidationPreview | null>(null);
  const [importing, setImporting] = useState(false);
  const [importProgress, setImportProgress] = useState<{ pct: number; label: string } | null>(null);
  const [importResult, setImportResult] = useState<string | null>(null);
  const [localBatchSummary, setLocalBatchSummary] = useState<ImportBatchSummary | null>(null);
  const [downloadingPhase4Zip, setDownloadingPhase4Zip] = useState(false);
  const [zipDownloadError, setZipDownloadError] = useState<string | null>(null);

  const displayedBatch = activeImportBatch || localBatchSummary;

  const handleDownloadPhase4Zip = async () => {
    setDownloadingPhase4Zip(true);
    setZipDownloadError(null);
    try {
      const response = await fetch('/PsychRx-Phase4-Schema-Export.zip');
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'PsychRx-Phase4-Schema-Export.zip';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setZipDownloadError(
        `Unable to download archive: ${err instanceof Error ? err.message : 'Download error'}`
      );
    } finally {
      setDownloadingPhase4Zip(false);
    }
  };

  const validateRawJson = (input: string) => {
    setImportResult(null);
    if (!input.trim()) {
      setPreview(null);
      return;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(input);
    } catch (err) {
      setPreview({
        valid: false,
        errors: [`Invalid JSON syntax: ${err instanceof Error ? err.message : 'Parse error'}`],
        parsedDrugs: [],
        parsedEntries: [],
        duplicates: [],
        entryDuplicates: [],
        missingRefsCount: 0,
        missingRefSamples: [],
      });
      return;
    }

    const parsedDrugs: Array<Omit<DrugMonograph, 'updatedByUid' | 'createdAt' | 'updatedAt'>> = [];
    const parsedEntries: Array<Omit<ClinicalEntry, 'updatedByUid' | 'createdAt' | 'updatedAt'>> = [];
    const errors: string[] = [];

    // Support 3 import shapes: (1) bulk bundle, (2) array of monographs, (3) single monograph or clinical entry
    if (Array.isArray(parsed)) {
      parsed.forEach((item, idx) => {
        if (typeof item === 'object' && item !== null && 'moduleType' in item) {
          const res = clinicalEntryImportSchema.safeParse(item);
          if (res.success) {
            parsedEntries.push({
              ...res.data,
              id: res.data.id || `${res.data.moduleType}-${toSlug(res.data.title)}`,
            });
          } else {
            errors.push(
              `Entry [${idx}]: ${res.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`
            );
          }
          return;
        }
        const res = drugMonographImportSchema.safeParse(item);
        if (res.success) {
          const slug = res.data.slug || toSlug(res.data.genericName);
          parsedDrugs.push({ ...res.data, id: res.data.id || slug, slug });
        } else {
          errors.push(
            `Item [${idx}]: ${res.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`
          );
        }
      });
    } else if (typeof parsed === 'object' && parsed !== null) {
      const obj = parsed as Record<string, unknown>;
      if ('drugs' in obj || 'clinicalEntries' in obj) {
        const rawDrugs = Array.isArray(obj.drugs) ? obj.drugs : [];
        const rawEntries = Array.isArray(obj.clinicalEntries) ? obj.clinicalEntries : [];
        if ('drugs' in obj && !Array.isArray(obj.drugs)) {
          errors.push('bundle.drugs must be an array.');
        }
        if ('clinicalEntries' in obj && !Array.isArray(obj.clinicalEntries)) {
          errors.push('bundle.clinicalEntries must be an array.');
        }
        rawDrugs.forEach((d, idx) => {
          const res = drugMonographImportSchema.safeParse(d);
          if (res.success) {
            const slug = res.data.slug || toSlug(res.data.genericName);
            parsedDrugs.push({ ...res.data, id: res.data.id || slug, slug });
          } else {
            errors.push(
              `drugs[${idx}]: ${res.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`
            );
          }
        });
        rawEntries.forEach((e, idx) => {
          const res = clinicalEntryImportSchema.safeParse(e);
          if (res.success) {
            parsedEntries.push({
              ...res.data,
              id: res.data.id || `${res.data.moduleType}-${toSlug(res.data.title)}`,
            });
          } else {
            errors.push(
              `clinicalEntries[${idx}]: ${res.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`
            );
          }
        });
      } else if ('moduleType' in obj) {
        const res = clinicalEntryImportSchema.safeParse(obj);
        if (res.success) {
          parsedEntries.push({
            ...res.data,
            id: res.data.id || `${res.data.moduleType}-${toSlug(res.data.title)}`,
          });
        } else {
          errors.push(...res.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`));
        }
      } else {
        const res = drugMonographImportSchema.safeParse(obj);
        if (res.success) {
          const slug = res.data.slug || toSlug(res.data.genericName);
          parsedDrugs.push({ ...res.data, id: res.data.id || slug, slug });
        } else {
          errors.push(...res.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`));
        }
      }
    } else {
      errors.push('JSON root must be an object or array of clinical records.');
    }

    const duplicates = detectDrugDuplicates(parsedDrugs, existingDrugs);
    const entryDuplicates = detectEntryDuplicates(parsedEntries, existingEntries);
    const missingRefSamples: MissingReferenceIssue[] = [];
    for (const d of parsedDrugs) {
      missingRefSamples.push(...detectMissingReferences({ ...d, updatedByUid: 'import' }));
    }
    for (const e of parsedEntries) {
      missingRefSamples.push(...detectEntryMissingReferences({ ...e, updatedByUid: 'import' }));
    }

    // Valid records can be committed individually when at least one record passes schema validation
    setPreview({
      valid: parsedDrugs.length > 0 || parsedEntries.length > 0,
      errors,
      parsedDrugs,
      parsedEntries,
      duplicates,
      entryDuplicates,
      missingRefsCount: missingRefSamples.length,
      missingRefSamples: missingRefSamples.slice(0, 12),
    });
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setRawJson(text);
    validateRawJson(text);
  };

  const handleCommitImport = async () => {
    if (!preview || !preview.valid) return;
    setImporting(true);
    setImportProgress({ pct: 0, label: 'Preparing bounded Firestore batches...' });
    setImportResult(null);

    try {
      const summary = await executeBulkImportBundleBatch({
        parsedDrugs: preview.parsedDrugs,
        parsedEntries: preview.parsedEntries,
        existingDrugs,
        existingEntries,
        forceDraftOnImport,
        overwriteDuplicates,
        isAdmin,
        reviewerFallbackName: reviewerName,
        validationFailuresCount: preview.errors.length,
        validationFailureMessages: preview.errors.slice(0, 25),
        onProgress: (pct, label) => setImportProgress({ pct, label }),
      });

      setLocalBatchSummary(summary);
      onBatchCommitted?.(summary);
      await onImported();
      setImportResult(
        `Batch ${summary.batchId} complete: ${summary.totalImported} record(s) saved (${summary.newlyCreatedCount} created, ${summary.updatedCount} updated, ${summary.skippedDuplicatesCount} duplicates skipped, ${summary.validationFailuresCount} validation failure(s)). All imported items remain Draft / awaiting review.`
      );
      setRawJson('');
      setPreview(null);
    } catch (err) {
      setImportResult(
        `Import error: ${err instanceof Error ? err.message : 'Unable to commit JSON records.'}`
      );
    } finally {
      setImporting(false);
      setImportProgress(null);
    }
  };

  const exportPublishedGitHubSafe = () => {
    const publishedDrugs = existingDrugs.filter((d) => d.status === 'published');
    const publishedEntries = existingEntries.filter((e) => e.status === 'published');
    downloadJson(`psychrx-published-github-safe-${new Date().toISOString().slice(0, 10)}.json`, {
      schemaVersion: '1.0.0',
      platform: 'PsychRx',
      exportScope: 'published-only-github-safe',
      exportedAt: new Date().toISOString(),
      drugs: publishedDrugs,
      clinicalEntries: publishedEntries,
    });
  };

  const exportFullAdminBackup = () => {
    downloadJson(`psychrx-admin-backup-${new Date().toISOString().slice(0, 10)}.json`, {
      schemaVersion: '1.0.0',
      platform: 'PsychRx',
      exportScope: 'admin-all-statuses-private-do-not-commit-unpublished',
      exportedAt: new Date().toISOString(),
      drugs: existingDrugs,
      clinicalEntries: existingEntries,
    });
  };

  return (
    <div className="space-y-6">
      {/* Bulk Import Review Queue Summary Card */}
      {displayedBatch && (
        <div className="rounded-lg border border-teal-700/35 bg-card p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-teal-700 dark:text-teal-400" />
                <h3 className="font-display text-base font-semibold text-foreground">
                  Bulk Import Review Queue
                </h3>
                <span className="rounded bg-muted px-2 py-0.5 font-mono text-[11px] text-muted-foreground">
                  {displayedBatch.batchId}
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                Imported records default to Draft and are never auto-verified. Review, select, or
                verify this batch below before clinical publication.
              </p>
            </div>
            <span className="font-mono text-[11px] text-muted-foreground">
              {new Date(displayedBatch.importedAt).toLocaleString()}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6 text-xs">
            <div className="rounded-md border border-border bg-muted/30 p-3">
              <p className="text-[11px] text-muted-foreground">Total Imported</p>
              <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-foreground">
                {displayedBatch.totalImported}
              </p>
            </div>
            <div className="rounded-md border border-teal-600/35 bg-teal-50/40 p-3 dark:bg-teal-950/20">
              <p className="text-[11px] text-teal-800 dark:text-teal-300">Newly Created</p>
              <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-teal-700 dark:text-teal-400">
                {displayedBatch.newlyCreatedCount}
              </p>
            </div>
            <div className="rounded-md border border-border bg-muted/30 p-3">
              <p className="text-[11px] text-muted-foreground">Updated</p>
              <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-foreground">
                {displayedBatch.updatedCount}
              </p>
            </div>
            <div className="rounded-md border border-amber-500/35 bg-amber-50/40 p-3 dark:bg-amber-950/20">
              <p className="text-[11px] text-amber-800 dark:text-amber-300">Validation Failures</p>
              <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-amber-700 dark:text-amber-400">
                {displayedBatch.validationFailuresCount}
              </p>
            </div>
            <div className="rounded-md border border-border bg-muted/30 p-3">
              <p className="text-[11px] text-muted-foreground">Awaiting Review</p>
              <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-foreground">
                {displayedBatch.awaitingReviewCount}
              </p>
            </div>
            <div className="rounded-md border border-red-500/35 bg-red-50/40 p-3 dark:bg-red-950/20">
              <p className="text-[11px] text-red-800 dark:text-red-300">Safety Warnings</p>
              <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-red-700 dark:text-red-400">
                {displayedBatch.safetyCriticalWarningsCount}
              </p>
            </div>
          </div>

          {displayedBatch.validationFailureMessages.length > 0 && (
            <div className="rounded border border-amber-500/35 bg-amber-50/40 p-3 text-xs dark:bg-amber-950/20">
              <p className="font-semibold text-amber-800 dark:text-amber-300">
                Excluded Validation Failures ({displayedBatch.validationFailuresCount})
              </p>
              <ul className="mt-1 list-disc pl-4 text-muted-foreground space-y-0.5">
                {displayedBatch.validationFailureMessages.slice(0, 6).map((msg, i) => (
                  <li key={i}>{msg}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            {onReviewImportedBatch && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => onReviewImportedBatch(displayedBatch)}
              >
                Review Imported Batch
              </Button>
            )}
            {onSelectImportedBatch && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => onSelectImportedBatch(displayedBatch)}
              >
                Select Imported Batch
              </Button>
            )}
            {onBulkActionImportedBatch && (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => onBulkActionImportedBatch(displayedBatch, 'verify')}
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" />
                  Verify Selected
                </Button>
                <Button
                  variant="accent"
                  size="sm"
                  onClick={() => onBulkActionImportedBatch(displayedBatch, 'publish')}
                >
                  <Send className="h-3.5 w-3.5" />
                  Publish Verified Batch
                </Button>
                <Button
                  variant="default"
                  size="sm"
                  onClick={() => onBulkActionImportedBatch(displayedBatch, 'verify_and_publish')}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Verify &amp; Publish Selected
                </Button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Templates & Export Row */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-lg border border-border bg-card p-5 space-y-3">
          <div className="flex items-center gap-2">
            <FileJson className="h-4 w-4 text-teal-700 dark:text-teal-400" />
            <h3 className="font-display text-sm font-semibold text-foreground">
              Empty JSON Database Templates
            </h3>
          </div>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Download clean, empty schema templates containing all 36 monograph fields and citation
            structures to author verified textbook data offline.
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                downloadJson('psychrx-monograph-template.json', createEmptyMonographTemplate())
              }
            >
              <Download className="h-3.5 w-3.5" />
              Single Monograph
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                downloadJson('psychrx-entry-template.json', createEmptyClinicalEntryTemplate())
              }
            >
              <Download className="h-3.5 w-3.5" />
              Modular Entry
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                downloadJson('psychrx-bulk-bundle-template.json', createEmptyBulkBundleTemplate())
              }
            >
              <Download className="h-3.5 w-3.5" />
              Bulk Bundle
            </Button>
          </div>
        </div>

        <div className="rounded-lg border border-border bg-card p-5 space-y-3">
          <h3 className="font-display text-sm font-semibold text-foreground">
            Export &amp; GitHub Repository Hygiene
          </h3>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Keep copyrighted textbook PDFs and unpublished clinical drafts outside public GitHub
            repositories (<span className="font-mono">.gitignore</span> blocks PDFs and local source
            folders). Export only published records for public version control.
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            <Button variant="accent" size="sm" onClick={exportPublishedGitHubSafe}>
              <Download className="h-3.5 w-3.5" />
              Export Published (GitHub-Safe)
            </Button>
            <Button variant="outline" size="sm" onClick={exportFullAdminBackup}>
              <Download className="h-3.5 w-3.5" />
              Private Admin Backup
            </Button>
          </div>
        </div>
      </div>

      {/* Phase 4 Schema Export Bundle */}
      <div className="rounded-lg border border-border bg-card p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <FileArchive className="h-4 w-4 text-teal-700 dark:text-teal-400" />
              <h3 className="font-display text-sm font-semibold text-foreground">
                Phase 4 Clinical Protocol JSON Schema Export
              </h3>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Download <span className="font-mono text-foreground">PsychRx-Phase4-Schema-Export.zip</span>{' '}
              containing all 7 production-compatible schema files: JSON Schema, TypeScript
              interfaces, 12 Draft placeholder templates, permitted reference registry, 81-medication
              slug registry, validation rules, and bulk import example bundle.
            </p>
          </div>

          <Button
            variant="accent"
            size="sm"
            disabled={downloadingPhase4Zip}
            onClick={() => void handleDownloadPhase4Zip()}
          >
            <Download className="h-3.5 w-3.5" />
            {downloadingPhase4Zip ? 'Preparing ZIP...' : 'Download Phase 4 Schema Export'}
          </Button>
        </div>
        {zipDownloadError && <p className="text-xs text-destructive">{zipDownloadError}</p>}
      </div>

      {/* JSON Importer */}
      <div className="rounded-lg border border-border bg-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-semibold text-foreground">
              Individual &amp; Bulk JSON Importer
            </h3>
            <p className="text-xs text-muted-foreground">
              Validates Zod schema compliance, detects duplicates, flags missing textbook
              references, and commits in bounded Firestore batches.
            </p>
          </div>

          <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-md border border-border bg-background px-3 text-xs font-medium text-foreground hover:bg-muted">
            <Upload className="h-3.5 w-3.5" />
            <span>Load .json File</span>
            <input
              type="file"
              accept=".json,application/json"
              onChange={(e) => void handleFileChange(e)}
              className="sr-only"
            />
          </label>
        </div>

        <Textarea
          value={rawJson}
          onChange={(e) => {
            setRawJson(e.target.value);
            validateRawJson(e.target.value);
          }}
          placeholder="Paste a single Drug Monograph JSON object, an array of monographs, a single Clinical Entry, or a PsychRx Bulk Bundle..."
          className="min-h-48 font-mono text-xs"
        />

        <div className="flex flex-wrap items-center gap-6 text-xs">
          <label className="flex items-center gap-2.5 cursor-pointer">
            <Switch checked={forceDraftOnImport} onCheckedChange={setForceDraftOnImport} />
            <span className="text-foreground">
              Force imported records to Draft status (recommended safety gate)
            </span>
          </label>
          <label className="flex items-center gap-2.5 cursor-pointer">
            <Switch checked={overwriteDuplicates} onCheckedChange={setOverwriteDuplicates} />
            <span className="text-foreground">Overwrite existing duplicate drug slugs</span>
          </label>
        </div>

        {/* Validation Preview */}
        {preview && (
          <div className="space-y-3 rounded-md border border-border bg-muted/40 p-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold">
                {preview.valid && preview.errors.length === 0 ? (
                  <>
                    <CheckCircle2 className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                    <span className="text-foreground">
                      Schema Valid — {preview.parsedDrugs.length} Monograph(s),{' '}
                      {preview.parsedEntries.length} Modular Entry(s)
                    </span>
                  </>
                ) : preview.valid ? (
                  <>
                    <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                    <span className="text-foreground">
                      Partial Bundle Valid — {preview.parsedDrugs.length} Monograph(s),{' '}
                      {preview.parsedEntries.length} Entry(s) valid · {preview.errors.length}{' '}
                      invalid item(s) excluded
                    </span>
                  </>
                ) : (
                  <>
                    <AlertTriangle className="h-4 w-4 text-destructive" />
                    <span className="text-destructive">Schema Validation Failed</span>
                  </>
                )}
              </div>
              <span className="font-mono tabular-nums text-muted-foreground">
                Duplicates: {preview.duplicates.length + preview.entryDuplicates.length} · Reference
                Warnings: {preview.missingRefsCount}
              </span>
            </div>

            {preview.errors.length > 0 && (
              <ul className="list-disc pl-5 text-destructive space-y-1">
                {preview.errors.slice(0, 10).map((e, i) => (
                  <li key={i}>{e}</li>
                ))}
              </ul>
            )}

            {(preview.duplicates.length > 0 || preview.entryDuplicates.length > 0) && (
              <div className="rounded border border-amber-500/35 bg-amber-50/40 p-3 dark:bg-amber-950/20">
                <p className="font-semibold text-amber-800 dark:text-amber-300">
                  Duplicate Clinical Records Detected (
                  {preview.duplicates.length + preview.entryDuplicates.length})
                </p>
                <ul className="mt-1 list-disc pl-4 text-muted-foreground">
                  {preview.duplicates.map((d, i) => (
                    <li key={`drug-${i}`}>
                      Monograph: {d.incomingName} (<span className="font-mono">{d.incomingSlug}</span>) —{' '}
                      {d.conflictType === 'existing_database'
                        ? 'Already exists in database'
                        : 'Repeated within import file'}
                    </li>
                  ))}
                  {preview.entryDuplicates.map((e, i) => (
                    <li key={`entry-${i}`}>
                      Entry ({e.moduleType}): {e.incomingTitle} (<span className="font-mono">{e.incomingId}</span>) —{' '}
                      {e.conflictType === 'existing_database'
                        ? 'Already exists in database'
                        : 'Repeated within import file'}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {preview.missingRefSamples.length > 0 && (
              <div className="rounded border border-amber-500/35 bg-amber-50/40 p-3 space-y-1.5 dark:bg-amber-950/20">
                <p className="font-semibold text-amber-800 dark:text-amber-300">
                  Missing or Incomplete Source References ({preview.missingRefsCount})
                </p>
                <p className="text-muted-foreground">
                  These records may be imported as Draft for reviewer completion, but cannot be
                  published until cited with permitted textbook or regulatory source metadata.
                </p>
                <ul className="list-disc pl-4 text-[11px] text-muted-foreground space-y-0.5">
                  {preview.missingRefSamples.slice(0, 5).map((sample, idx) => (
                    <li key={idx}>
                      <span className="font-medium text-foreground">{sample.fieldLabel}:</span>{' '}
                      {sample.detail}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {preview.parsedDrugs.length > 0 && (
              <div className="rounded border border-border bg-card p-3 space-y-1.5">
                <p className="font-semibold text-foreground">
                  Clinical Content Completeness Preview (Distinct from Schema Validity)
                </p>
                <div className="space-y-1">
                  {preview.parsedDrugs.slice(0, 6).map((d) => {
                    const comp = auditMonographCompleteness(d);
                    return (
                      <div
                        key={d.id || d.slug}
                        className="flex flex-wrap items-center justify-between gap-2 text-[11px]"
                      >
                        <span className="font-medium text-foreground">{d.genericName}</span>
                        <span className="font-mono tabular-nums text-muted-foreground">
                          {comp.percentage}% ({comp.populatedCount}/{comp.totalCount} populated ·{' '}
                          {comp.emptyCount} empty)
                          {comp.missingSafetyCritical.length > 0 ? (
                            <span className="ml-1.5 font-sans font-semibold text-red-700 dark:text-red-400">
                              · {comp.missingSafetyCritical.length} safety-critical missing
                            </span>
                          ) : null}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {importProgress && (
          <div className="space-y-1.5 rounded-md border border-border bg-muted/40 p-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 font-medium text-foreground">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-teal-700 dark:text-teal-400" />
                {importProgress.label}
              </span>
              <span className="font-mono font-semibold tabular-nums">{importProgress.pct}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full bg-teal-600 transition-all duration-200 dark:bg-teal-400"
                style={{ width: `${importProgress.pct}%` }}
              />
            </div>
          </div>
        )}

        {importResult && (
          <div className="rounded-md border border-teal-600/30 bg-teal-50/50 px-4 py-2.5 text-xs text-foreground dark:bg-teal-950/20">
            {importResult}
          </div>
        )}

        <div className="flex justify-end gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={importing}
            onClick={() => {
              setRawJson('');
              setPreview(null);
              setImportResult(null);
            }}
          >
            Clear
          </Button>
          <Button
            variant="default"
            size="sm"
            disabled={!preview?.valid || importing}
            onClick={() => void handleCommitImport()}
          >
            {importing ? 'Importing Batches to Firestore...' : 'Commit Validated Import'}
          </Button>
        </div>
      </div>
    </div>
  );
};
