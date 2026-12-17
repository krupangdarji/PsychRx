import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  DatabaseBackup,
  Download,
  RotateCcw,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { Button } from '@/src/components/ui/button';
import {
  buildFullDatabaseBackup,
  buildMigrationDryRunReport,
  executeControlledMigration,
  executeRollbackFromSnapshot,
  loadLocalRollbackSnapshot,
  type MigrationDryRunReport,
  type RollbackRecordSnapshot,
} from '@/src/lib/migrationTools';
import type {
  ClinicalEntry,
  DrugMonograph,
  PermittedTextbookRecord,
} from '@/src/types/clinical';

interface MigrationBackupPanelProps {
  allDrugs: DrugMonograph[];
  allEntries: ClinicalEntry[];
  textbooks: PermittedTextbookRecord[];
  reviewerDefaultName: string;
  onRefresh: () => Promise<void>;
}

function downloadJson(filename: string, payload: unknown) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export const MigrationBackupPanel: React.FC<MigrationBackupPanelProps> = ({
  allDrugs,
  allEntries,
  textbooks,
  reviewerDefaultName,
  onRefresh,
}) => {
  const [scope, setScope] = useState<MigrationDryRunReport['scope']>('both');
  const [backupVerified, setBackupVerified] = useState(false);
  const [adminApproved, setAdminApproved] = useState(false);
  const [rollbackApproved, setRollbackApproved] = useState(false);
  const [migrating, setMigrating] = useState(false);
  const [rollingBack, setRollingBack] = useState(false);
  const [localSnapshot, setLocalSnapshot] = useState<RollbackRecordSnapshot | null>(() =>
    loadLocalRollbackSnapshot()
  );
  const [uploadedSnapshot, setUploadedSnapshot] = useState<RollbackRecordSnapshot | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const dryRunReport = useMemo(
    () => buildMigrationDryRunReport(allDrugs, scope),
    [allDrugs, scope]
  );

  const activeRollbackSnapshot = uploadedSnapshot || localSnapshot;

  const handleExportFullBackup = () => {
    setErrorMsg(null);
    const backup = buildFullDatabaseBackup({
      drugs: allDrugs,
      clinicalEntries: allEntries,
      textbooks,
      createdBy: reviewerDefaultName,
    });
    const stamp = new Date().toISOString().slice(0, 10);
    downloadJson(`psychrx-pre-migration-backup-${stamp}.json`, backup);
    setBackupVerified(true);
    setNotice(
      `Exported full JSON backup (${backup.recordCounts.drugs} drugs, ${backup.recordCounts.clinicalEntries} clinical entries, ${backup.recordCounts.textbooks} reference sources).`
    );
  };

  const handleDownloadDryRun = () => {
    const stamp = new Date().toISOString().slice(0, 10);
    downloadJson(`psychrx-dry-run-migration-${scope}-${stamp}.json`, dryRunReport);
  };

  const handleExecuteMigration = async () => {
    setNotice(null);
    setErrorMsg(null);
    setMigrating(true);
    try {
      const { migratedCount, rollbackSnapshot } = await executeControlledMigration({
        drugs: allDrugs,
        scope,
        adminApprovalConfirmed: adminApproved,
        backupDownloadedOrVerified: backupVerified,
        executedBy: reviewerDefaultName,
      });
      setLocalSnapshot(rollbackSnapshot);
      downloadJson(`psychrx-rollback-${rollbackSnapshot.rollbackId}.json`, rollbackSnapshot);
      await onRefresh();
      setAdminApproved(false);
      setNotice(
        `Controlled migration completed: updated ${migratedCount} monograph(s) with preserved IDs, slugs, citations, and clinical statements. Rollback snapshot downloaded.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Controlled migration failed.');
    } finally {
      setMigrating(false);
    }
  };

  const handleUploadRollbackFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMsg(null);
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const raw = await file.text();
      const parsed = JSON.parse(raw) as Partial<RollbackRecordSnapshot> & { drugs?: DrugMonograph[] };
      if (Array.isArray(parsed.previousDrugs)) {
        setUploadedSnapshot(parsed as RollbackRecordSnapshot);
        setNotice(
          `Loaded rollback snapshot (${parsed.previousDrugs.length} monographs from ${parsed.createdAt || file.name}).`
        );
      } else if (Array.isArray(parsed.drugs)) {
        setUploadedSnapshot({
          rollbackId: `backup_${Date.now()}`,
          createdAt: new Date().toISOString(),
          executedBy: reviewerDefaultName,
          scope: 'both',
          previousDrugs: parsed.drugs,
        });
        setNotice(
          `Loaded full database backup as rollback target (${parsed.drugs.length} monographs).`
        );
      } else {
        setErrorMsg('Invalid rollback or backup JSON file.');
      }
    } catch {
      setErrorMsg('Unable to parse uploaded JSON file.');
    }
  };

  const handleExecuteRollback = async () => {
    if (!activeRollbackSnapshot) return;
    setNotice(null);
    setErrorMsg(null);
    setRollingBack(true);
    try {
      const restoredCount = await executeRollbackFromSnapshot({
        snapshot: activeRollbackSnapshot,
        currentDrugs: allDrugs,
        adminApprovalConfirmed: rollbackApproved,
      });
      await onRefresh();
      setRollbackApproved(false);
      setNotice(
        `Rollback completed: restored ${restoredCount} monograph(s) to pre-migration state.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Rollback execution failed.');
    } finally {
      setRollingBack(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Backup Header */}
      <div className="rounded-lg border border-border bg-card p-5 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <DatabaseBackup className="h-4 w-4 text-teal-700 dark:text-teal-400" />
              <h2 className="font-display text-base font-semibold text-foreground">
                Controlled Migration, Backup &amp; Rollback Center
              </h2>
            </div>
            <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
              Firestore records are never modified automatically. Every standardization migration
              requires an exportable pre-migration JSON backup, dry-run validation preview, explicit
              administrator approval, and saves a recoverable rollback snapshot.
            </p>
          </div>
          <Button variant="accent" size="sm" onClick={handleExportFullBackup}>
            <Download className="h-3.5 w-3.5" />
            Export Pre-Migration JSON Backup
          </Button>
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

      {/* Dry-Run Preview Report */}
      <div className="rounded-lg border border-border bg-card p-5 space-y-4 text-xs">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="font-display text-sm font-semibold text-foreground">
              Dry-Run Migration Preview Report
            </h3>
            <p className="text-muted-foreground">
              Inspect exact affected records before writing to Firestore. Original text, citations, IDs, and slugs remain untouched.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Select migration scope"
              value={scope}
              onChange={(e) => setScope(e.target.value as MigrationDryRunReport['scope'])}
              className="h-9 rounded-md border border-input bg-card px-2.5 text-xs text-foreground"
            >
              <option value="both">Scope: Receptors + Drug Classification</option>
              <option value="receptor_standardization">Scope: Receptor Standardization Only</option>
              <option value="classification_hierarchy">Scope: Classification Hierarchy Only</option>
            </select>
            <Button variant="outline" size="sm" onClick={handleDownloadDryRun}>
              <Download className="h-3.5 w-3.5" />
              Export Dry-Run Report
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded border border-border bg-muted/30 p-3">
            <p className="text-[11px] text-muted-foreground">Affected Monographs</p>
            <p className="mt-0.5 font-mono text-xl font-semibold tabular-nums text-foreground">
              {dryRunReport.affectedDrugCount}
            </p>
          </div>
          <div className="rounded border border-border bg-muted/30 p-3">
            <p className="text-[11px] text-muted-foreground">Receptor Canonical Tags</p>
            <p className="mt-0.5 font-mono text-xl font-semibold tabular-nums text-foreground">
              {dryRunReport.receptorChanges.filter((r) => r.willChangeCanonicalField).length}
            </p>
          </div>
          <div className="rounded border border-border bg-muted/30 p-3">
            <p className="text-[11px] text-muted-foreground">Classification Hierarchy Updates</p>
            <p className="mt-0.5 font-mono text-xl font-semibold tabular-nums text-foreground">
              {dryRunReport.classificationChanges.length}
            </p>
          </div>
          <div className="rounded border border-border bg-muted/30 p-3">
            <p className="text-[11px] text-muted-foreground">Schema Pre-Check</p>
            <p className="mt-0.5 font-semibold text-foreground">
              {dryRunReport.isSafeToApply ? (
                <span className="inline-flex items-center gap-1 text-teal-700 dark:text-teal-400">
                  <CheckCircle2 className="h-4 w-4" />
                  0 Validation Errors
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-destructive">
                  <AlertTriangle className="h-4 w-4" />
                  {dryRunReport.validationErrors.length} Errors
                </span>
              )}
            </p>
          </div>
        </div>

        {dryRunReport.affectedDrugCount === 0 ? (
          <div className="rounded border border-border bg-muted/20 p-4 text-center text-muted-foreground">
            All database records already carry standardized canonical receptor metadata and hierarchical classifications for this scope.
          </div>
        ) : (
          <div className="space-y-2">
            <p className="font-semibold text-foreground">
              Affected Drug IDs ({dryRunReport.affectedDrugCount}):
            </p>
            <p className="rounded border border-border bg-muted/20 p-2.5 font-mono text-[11px] text-muted-foreground leading-relaxed">
              {dryRunReport.affectedDrugIds.join(', ')}
            </p>
          </div>
        )}

        {/* Approval Gate */}
        <div className="rounded-md border border-border bg-muted/25 p-4 space-y-2.5">
          <div className="flex items-center gap-2 font-semibold text-foreground">
            <ShieldCheck className="h-4 w-4 text-teal-700 dark:text-teal-400" />
            Administrator Execution Approval Gate
          </div>
          <label className="flex items-start gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={backupVerified}
              onChange={(e) => setBackupVerified(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-border accent-teal-700"
            />
            <span>I have exported and verified the pre-migration full database JSON backup.</span>
          </label>
          <label className="flex items-start gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={adminApproved}
              onChange={(e) => setAdminApproved(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-border accent-teal-700"
            />
            <span>
              I explicitly approve applying this standardization migration to{' '}
              <strong>{dryRunReport.affectedDrugCount}</strong> affected monograph(s) in Firestore.
            </span>
          </label>
          <div className="pt-1 flex justify-end">
            <Button
              variant="default"
              size="sm"
              disabled={
                migrating ||
                dryRunReport.affectedDrugCount === 0 ||
                !dryRunReport.isSafeToApply ||
                !backupVerified ||
                !adminApproved
              }
              onClick={() => void handleExecuteMigration()}
            >
              {migrating ? 'Migrating & Logging Revisions...' : 'Approve & Execute Controlled Migration'}
            </Button>
          </div>
        </div>
      </div>

      {/* Rollback Recovery Section */}
      <div className="rounded-lg border border-border bg-card p-5 space-y-3 text-xs">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <RotateCcw className="h-4 w-4 text-teal-700 dark:text-teal-400" />
              <h3 className="font-display text-sm font-semibold text-foreground">
                Rollback &amp; Snapshot Restoration
              </h3>
            </div>
            <p className="text-muted-foreground">
              Restore pre-migration drugClass, subClass, and receptorActivity from a saved rollback snapshot or full backup JSON.
            </p>
          </div>
          <label className="inline-flex items-center gap-1.5 rounded-md border border-input bg-card px-3 py-1.5 font-medium text-foreground hover:bg-muted cursor-pointer">
            <Upload className="h-3.5 w-3.5" />
            <span>Load Rollback / Backup JSON</span>
            <input
              type="file"
              accept=".json,application/json"
              onChange={(e) => void handleUploadRollbackFile(e)}
              className="hidden"
            />
          </label>
        </div>

        {activeRollbackSnapshot ? (
          <div className="rounded border border-border bg-muted/25 p-3.5 space-y-2.5">
            <p className="text-foreground">
              <strong>Loaded Snapshot:</strong>{' '}
              <span className="font-mono">{activeRollbackSnapshot.rollbackId}</span> ·{' '}
              <span className="font-mono">{activeRollbackSnapshot.previousDrugs.length}</span>{' '}
              monograph(s) · Created{' '}
              <span className="font-mono">
                {new Date(activeRollbackSnapshot.createdAt).toLocaleString()}
              </span>
            </p>
            <label className="flex items-start gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={rollbackApproved}
                onChange={(e) => setRollbackApproved(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-border accent-teal-700"
              />
              <span>
                I confirm restoring these {activeRollbackSnapshot.previousDrugs.length} monograph(s) to
                their pre-migration snapshot state and logging immutable rollback revisions.
              </span>
            </label>
            <div className="flex justify-end">
              <Button
                variant="destructive"
                size="sm"
                disabled={rollingBack || !rollbackApproved}
                onClick={() => void handleExecuteRollback()}
              >
                {rollingBack ? 'Restoring...' : 'Execute Rollback'}
              </Button>
            </div>
          </div>
        ) : (
          <p className="text-muted-foreground">
            No local rollback snapshot recorded in this browser yet. Exported rollback or backup JSON files can be uploaded above at any time.
          </p>
        )}
      </div>
    </div>
  );
};
