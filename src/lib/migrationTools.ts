import {
  previewClassificationMigration,
  resolveDrugClassification,
  type ClassificationMigrationPreviewItem,
} from '@/src/data/classificationRegistry';
import {
  normalizeReceptorTarget,
  previewReceptorStandardization,
  type ReceptorMigrationPreviewItem,
} from '@/src/data/receptorRegistry';
import { saveDrugMonograph } from '@/src/lib/clinicalRepository';
import { drugMonographImportSchema } from '@/src/lib/validation';
import type {
  ClinicalEntry,
  DrugMonograph,
  PermittedTextbookRecord,
} from '@/src/types/clinical';

export interface PsychRxDatabaseBackup {
  backupVersion: string;
  platform: 'PsychRx';
  createdAt: string;
  createdBy: string;
  recordCounts: {
    drugs: number;
    clinicalEntries: number;
    textbooks: number;
  };
  drugs: DrugMonograph[];
  clinicalEntries: ClinicalEntry[];
  textbooks: PermittedTextbookRecord[];
}

export interface MigrationDryRunReport {
  generatedAt: string;
  scope: 'receptor_standardization' | 'classification_hierarchy' | 'both';
  receptorChanges: ReceptorMigrationPreviewItem[];
  classificationChanges: ClassificationMigrationPreviewItem[];
  affectedDrugIds: string[];
  affectedDrugCount: number;
  validationErrors: Array<{ drugId: string; error: string }>;
  isSafeToApply: boolean;
}

export interface RollbackRecordSnapshot {
  rollbackId: string;
  createdAt: string;
  executedBy: string;
  scope: MigrationDryRunReport['scope'];
  previousDrugs: DrugMonograph[];
}

const ROLLBACK_STORAGE_KEY = 'psychrx_phase2_rollback_snapshot';

export function buildFullDatabaseBackup(params: {
  drugs: DrugMonograph[];
  clinicalEntries: ClinicalEntry[];
  textbooks: PermittedTextbookRecord[];
  createdBy: string;
}): PsychRxDatabaseBackup {
  return {
    backupVersion: '2.0.0',
    platform: 'PsychRx',
    createdAt: new Date().toISOString(),
    createdBy: params.createdBy,
    recordCounts: {
      drugs: params.drugs.length,
      clinicalEntries: params.clinicalEntries.length,
      textbooks: params.textbooks.length,
    },
    drugs: structuredClone(params.drugs),
    clinicalEntries: structuredClone(params.clinicalEntries),
    textbooks: structuredClone(params.textbooks),
  };
}

export function buildMigrationDryRunReport(
  drugs: DrugMonograph[],
  scope: MigrationDryRunReport['scope']
): MigrationDryRunReport {
  const receptorChanges =
    scope === 'receptor_standardization' || scope === 'both'
      ? previewReceptorStandardization(drugs)
      : [];
  const classificationChanges =
    scope === 'classification_hierarchy' || scope === 'both'
      ? previewClassificationMigration(drugs)
      : [];

  const affectedDrugIds = Array.from(
    new Set([
      ...receptorChanges.map((r) => r.drugId),
      ...classificationChanges.map((c) => c.drugId),
    ])
  );

  const validationErrors: Array<{ drugId: string; error: string }> = [];
  for (const id of affectedDrugIds) {
    const drug = drugs.find((d) => d.id === id);
    if (!drug) continue;
    const candidate = applyStandardizationToDrug(drug, scope);
    const parsed = drugMonographImportSchema.safeParse(candidate);
    if (!parsed.success) {
      validationErrors.push({
        drugId: id,
        error: parsed.error.issues[0]?.message || 'Schema validation failed',
      });
    }
  }

  return {
    generatedAt: new Date().toISOString(),
    scope,
    receptorChanges,
    classificationChanges,
    affectedDrugIds,
    affectedDrugCount: affectedDrugIds.length,
    validationErrors,
    isSafeToApply: validationErrors.length === 0,
  };
}

/**
 * Produces a candidate standardized DrugMonograph in memory without modifying clinical
 * statements, Ki values, receptor actions, citations, IDs, slugs, or publication status.
 */
export function applyStandardizationToDrug(
  drug: DrugMonograph,
  scope: MigrationDryRunReport['scope']
): DrugMonograph {
  const next: DrugMonograph = structuredClone(drug);

  if (scope === 'receptor_standardization' || scope === 'both') {
    next.receptorActivity = (next.receptorActivity || []).map((r) => {
      const norm = normalizeReceptorTarget(r.receptor);
      return {
        ...r,
        canonicalTarget: norm.canonicalName,
        targetType: norm.targetType,
      };
    });
  }

  if (scope === 'classification_hierarchy' || scope === 'both') {
    const resolved = resolveDrugClassification(next);
    next.drugClass = resolved.primaryClass;
    next.subClass = resolved.pharmacologicalSubclass;
  }

  return next;
}

export function saveRollbackSnapshotLocally(snapshot: RollbackRecordSnapshot): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ROLLBACK_STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore storage quota errors; downloadable JSON remains primary recovery artifact
  }
}

export function loadLocalRollbackSnapshot(): RollbackRecordSnapshot | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(ROLLBACK_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as RollbackRecordSnapshot;
  } catch {
    return null;
  }
}

export async function executeControlledMigration(params: {
  drugs: DrugMonograph[];
  scope: MigrationDryRunReport['scope'];
  adminApprovalConfirmed: boolean;
  backupDownloadedOrVerified: boolean;
  executedBy: string;
}): Promise<{
  migratedCount: number;
  rollbackSnapshot: RollbackRecordSnapshot;
}> {
  if (!params.adminApprovalConfirmed || !params.backupDownloadedOrVerified) {
    throw new Error(
      'Explicit administrator approval and pre-migration JSON backup verification are mandatory before modifying database records.'
    );
  }

  const dryRun = buildMigrationDryRunReport(params.drugs, params.scope);
  if (!dryRun.isSafeToApply) {
    throw new Error(
      `Migration blocked by schema validation error on ${dryRun.validationErrors[0]?.drugId}: ${dryRun.validationErrors[0]?.error}`
    );
  }

  const affectedDrugs = params.drugs.filter((d) => dryRun.affectedDrugIds.includes(d.id));
  const rollbackSnapshot: RollbackRecordSnapshot = {
    rollbackId: `rb_${Date.now()}`,
    createdAt: new Date().toISOString(),
    executedBy: params.executedBy,
    scope: params.scope,
    previousDrugs: structuredClone(affectedDrugs),
  };

  saveRollbackSnapshotLocally(rollbackSnapshot);

  let migratedCount = 0;
  for (const drug of affectedDrugs) {
    const standardized = applyStandardizationToDrug(drug, params.scope);
    await saveDrugMonograph(standardized, {
      action: 'updated',
      previousStatus: drug.status,
      changeSummary: `[Migration ${rollbackSnapshot.rollbackId}] Applied ${params.scope} standardization preserving ID, slug, citations, and clinical statements.`,
    });
    migratedCount += 1;
  }

  return { migratedCount, rollbackSnapshot };
}

export async function executeRollbackFromSnapshot(params: {
  snapshot: RollbackRecordSnapshot;
  currentDrugs: DrugMonograph[];
  adminApprovalConfirmed: boolean;
}): Promise<number> {
  if (!params.adminApprovalConfirmed) {
    throw new Error('Explicit administrator confirmation is required to execute rollback.');
  }

  const currentById = new Map(params.currentDrugs.map((d) => [d.id, d]));
  let restoredCount = 0;

  for (const prev of params.snapshot.previousDrugs) {
    const live = currentById.get(prev.id);
    const restored: DrugMonograph = {
      ...prev,
      version: live ? live.version : prev.version,
    };
    await saveDrugMonograph(restored, {
      action: 'updated',
      previousStatus: live?.status || prev.status,
      changeSummary: `[Rollback ${params.snapshot.rollbackId}] Restored pre-migration drugClass, subClass, and receptorActivity from backup.`,
    });
    restoredCount += 1;
  }

  return restoredCount;
}
