import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, Download, FileJson, Upload } from 'lucide-react';
import { Button } from '@/src/components/ui/button';
import { Switch } from '@/src/components/ui/switch';
import { Textarea } from '@/src/components/ui/textarea';
import {
  createEmptyBulkBundleTemplate,
  createEmptyClinicalEntryTemplate,
  createEmptyMonographTemplate,
} from '@/src/data/templates';
import { saveClinicalEntry, saveDrugMonograph } from '@/src/lib/clinicalRepository';
import { auditMonographCompleteness } from '@/src/lib/completenessAudit';
import {
  bulkBundleSchema,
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
  onImported: () => Promise<void>;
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
  onImported,
}) => {
  const [rawJson, setRawJson] = useState('');
  const [forceDraftOnImport, setForceDraftOnImport] = useState(true);
  const [overwriteDuplicates, setOverwriteDuplicates] = useState(false);
  const [preview, setPreview] = useState<ValidationPreview | null>(null);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<string | null>(null);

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
        const res = bulkBundleSchema.safeParse(obj);
        if (res.success) {
          for (const d of res.data.drugs) {
            const slug = d.slug || toSlug(d.genericName);
            parsedDrugs.push({ ...d, id: d.id || slug, slug });
          }
          for (const e of res.data.clinicalEntries) {
            parsedEntries.push({
              ...e,
              id: e.id || `${e.moduleType}-${toSlug(e.title)}`,
            });
          }
        } else {
          errors.push(
            ...res.error.issues.map((i) => `${i.path.join('.') || 'bundle'}: ${i.message}`)
          );
        }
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

    setPreview({
      valid: errors.length === 0 && (parsedDrugs.length > 0 || parsedEntries.length > 0),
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
    setImportResult(null);

    try {
      const existingSlugs = new Set(existingDrugs.map((d) => d.slug.toLowerCase()));
      const existingEntryIds = new Set(existingEntries.map((e) => e.id.toLowerCase()));
      const existingEntryKeys = new Set(
        existingEntries.map((e) => `${e.moduleType}::${e.title.trim().toLowerCase()}`)
      );
      const seenBatchDrugSlugs = new Set<string>();
      const seenBatchEntryKeys = new Set<string>();

      let drugsImported = 0;
      let drugsSkipped = 0;
      let entriesImported = 0;
      let entriesSkipped = 0;

      for (const drug of preview.parsedDrugs) {
        const slugLower = drug.slug.toLowerCase();
        const isDbDup = existingSlugs.has(slugLower);
        const isBatchDup = seenBatchDrugSlugs.has(slugLower);
        if ((isDbDup || isBatchDup) && !overwriteDuplicates) {
          drugsSkipped++;
          continue;
        }
        seenBatchDrugSlugs.add(slugLower);
        const safeStatus = forceDraftOnImport ? 'draft' : drug.status === 'published' ? 'pending_review' : drug.status;
        await saveDrugMonograph(
          {
            ...drug,
            status: safeStatus,
            verificationStatus: safeStatus,
          },
          {
            isNew: !isDbDup,
            action: 'imported',
            changeSummary: `Imported via JSON studio (${safeStatus})`,
          }
        );
        drugsImported++;
      }

      for (const entry of preview.parsedEntries) {
        const idLower = entry.id.toLowerCase();
        const compositeKey = `${entry.moduleType}::${entry.title.trim().toLowerCase()}`;
        const isDbDup = existingEntryIds.has(idLower) || existingEntryKeys.has(compositeKey);
        const isBatchDup = seenBatchEntryKeys.has(idLower) || seenBatchEntryKeys.has(compositeKey);
        if ((isDbDup || isBatchDup) && !overwriteDuplicates) {
          entriesSkipped++;
          continue;
        }
        seenBatchEntryKeys.add(idLower);
        seenBatchEntryKeys.add(compositeKey);
        const safeStatus = forceDraftOnImport ? 'draft' : entry.status === 'published' ? 'pending_review' : entry.status;
        await saveClinicalEntry(
          {
            ...entry,
            status: safeStatus,
          },
          {
            action: 'imported',
            changeSummary: `Imported ${entry.moduleType} via JSON studio`,
          }
        );
        entriesImported++;
      }

      await onImported();
      setImportResult(
        `Import complete: ${drugsImported} monograph(s) saved (${drugsSkipped} duplicate(s) skipped), ${entriesImported} modular entry(s) saved (${entriesSkipped} duplicate(s) skipped).`
      );
      setRawJson('');
      setPreview(null);
    } catch (err) {
      setImportResult(
        `Import error: ${err instanceof Error ? err.message : 'Unable to commit JSON records.'}`
      );
    } finally {
      setImporting(false);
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
            Export & GitHub Repository Hygiene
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

      {/* JSON Importer */}
      <div className="rounded-lg border border-border bg-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-semibold text-foreground">
              Individual & Bulk JSON Importer
            </h3>
            <p className="text-xs text-muted-foreground">
              Validates Zod schema compliance, detects duplicates, and flags missing textbook
              references before writing to Firestore.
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
                {preview.valid ? (
                  <>
                    <CheckCircle2 className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                    <span className="text-foreground">
                      Schema Valid — {preview.parsedDrugs.length} Monograph(s),{' '}
                      {preview.parsedEntries.length} Modular Entry(s)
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

        {importResult && (
          <div className="rounded-md border border-teal-600/30 bg-teal-50/50 px-4 py-2.5 text-xs text-foreground dark:bg-teal-950/20">
            {importResult}
          </div>
        )}

        <div className="flex justify-end gap-2">
          <Button
            variant="outline"
            size="sm"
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
            {importing ? 'Importing to Firestore...' : 'Commit Validated Import'}
          </Button>
        </div>
      </div>
    </div>
  );
};
