import {
  collection,
  doc,
  documentId,
  getDocs,
  limit,
  query,
  serverTimestamp,
  where,
  writeBatch,
  type DocumentData,
} from 'firebase/firestore';
import {
  isClinicalGuidelineSourceType,
  isRegulatorySourceType,
} from '@/src/data/permittedTextbooks';
import { stripUndefinedDeep } from '@/src/lib/clinicalRepository';
import { auditMonographGovernance } from '@/src/lib/completenessAudit';
import { auth, db } from '@/src/lib/firebase';
import {
  canPublishClinicalEntry,
  canPublishMonograph,
  clinicalEntryImportSchema,
  detectEntryMissingReferences,
  detectMissingReferences,
  drugMonographImportSchema,
  isValidOfficialSourceUrl,
} from '@/src/lib/validation';
import {
  MONOGRAPH_STATEMENT_FIELDS,
  type ClinicalEntry,
  type ClinicalModuleType,
  type ClinicalRevision,
  type ClinicalSeverity,
  type ContentStatus,
  type DrugMonograph,
  type PermittedTextbookRecord,
} from '@/src/types/clinical';

export type BulkActionKind =
  | 'verify'
  | 'publish'
  | 'verify_and_publish'
  | 'unpublish'
  | 'move_to_draft';

export type AdminFilterPreset =
  | 'all'
  | 'draft'
  | 'pending_review'
  | 'verified'
  | 'published'
  | 'high_risk'
  | 'contraindicated'
  | 'missing_references'
  | 'incomplete_content'
  | 'ready_to_publish'
  | 'recently_imported'
  | 'recently_modified';

export interface ImportBatchSummary {
  batchId: string;
  importedAt: string;
  totalImported: number;
  newlyCreatedCount: number;
  updatedCount: number;
  skippedDuplicatesCount: number;
  validationFailuresCount: number;
  validationFailureMessages: string[];
  awaitingReviewCount: number;
  safetyCriticalWarningsCount: number;
  importedDrugIds: string[];
  importedEntryIds: string[];
}

export interface BulkEligibleItem {
  id: string;
  title: string;
  currentStatus: ContentStatus;
  targetStatus: ContentStatus;
  warnings: string[];
  isHighRisk: boolean;
  hasMissingSafetyCritical: boolean;
}

export interface BulkBlockedItem {
  id: string;
  title: string;
  currentStatus: ContentStatus;
  reason: string;
}

export interface BulkPreflightReport {
  action: BulkActionKind;
  entityType: 'drug' | 'clinical_entry' | 'textbook';
  totalSelected: number;
  eligibleRecords: BulkEligibleItem[];
  blockedRecords: BulkBlockedItem[];
  skippedAlreadyInTargetCount: number;
  requiresClinicalVerificationCount: number;
  missingCitationsCount: number;
  incompleteSafetyCriticalCount: number;
  highRiskCount: number;
  requiresReviewerAttestation: boolean;
  requiresSafetyAttestation: boolean;
}

export interface BulkItemOutcome {
  id: string;
  title: string;
  status: 'succeeded' | 'skipped' | 'failed';
  reason?: string;
  previousStatus?: ContentStatus;
  newStatus?: ContentStatus;
  previousVersion?: number;
  newVersion?: number;
}

export interface BulkExecutionProgress {
  bulkOperationId: string;
  action: BulkActionKind;
  entityType: 'drug' | 'clinical_entry' | 'textbook';
  total: number;
  processed: number;
  succeeded: number;
  skipped: number;
  failed: number;
  percentage: number;
  completed: boolean;
  items: BulkItemOutcome[];
}

export interface SeparatedStatusCounts {
  total: number;
  draft: number;
  pendingReview: number;
  verified: number;
  published: number;
  blocked: number;
  readyToPublish: number;
}

export interface DashboardReadinessSummary {
  monographs: SeparatedStatusCounts;
  entries: SeparatedStatusCounts;
  combinedTotal: number;
  combinedPublished: number;
  combinedVerifiedReady: number;
  combinedBlocked: number;
  readinessPct: number;
}

const MAX_CHUNK_RECORDS = 15; // 15 records * 2 writes (record + revision) = 30 ops/batch (<= 500 limit)
const MAX_CHUNK_BYTES = 3_500_000; // < 10 MiB Firestore batch limit
const RECENT_WINDOW_MS = 14 * 24 * 60 * 60 * 1000;

const SEVERITY_RANK: Record<ClinicalSeverity, number> = {
  standard: 0,
  caution: 1,
  high_risk: 2,
  contraindicated: 3,
};

export function getDrugMaxSeverity(drug: DrugMonograph): ClinicalSeverity {
  let maxRank = 0;
  let maxSev: ClinicalSeverity = 'standard';
  for (const field of MONOGRAPH_STATEMENT_FIELDS) {
    const list = drug[field.key] || [];
    for (const stmt of list) {
      const sev = stmt.severity || 'standard';
      if (SEVERITY_RANK[sev] > maxRank) {
        maxRank = SEVERITY_RANK[sev];
        maxSev = sev;
      }
    }
  }
  return maxSev;
}

export function getEntryMaxSeverity(entry: ClinicalEntry): ClinicalSeverity {
  let maxRank = SEVERITY_RANK[entry.severity || 'standard'];
  let maxSev: ClinicalSeverity = entry.severity || 'standard';
  for (const stmt of entry.statements || []) {
    const sev = stmt.severity || 'standard';
    if (SEVERITY_RANK[sev] > maxRank) {
      maxRank = SEVERITY_RANK[sev];
      maxSev = sev;
    }
  }
  return maxSev;
}

export function isHighRiskClinicalEntry(entry: ClinicalEntry): boolean {
  const maxSev = getEntryMaxSeverity(entry);
  if (maxSev === 'high_risk' || maxSev === 'contraindicated') return true;
  return (
    entry.moduleType === 'switching' ||
    entry.moduleType === 'dose_equivalence' ||
    entry.moduleType === 'monitoring_protocol' ||
    entry.moduleType === 'deprescribing'
  );
}

function isWithinRecentWindow(iso?: string): boolean {
  if (!iso) return false;
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return false;
  return Date.now() - ts <= RECENT_WINDOW_MS;
}

export function buildRecentActivitySets(revisions: ClinicalRevision[]) {
  const recentlyImportedIds = new Set<string>();
  const recentlyModifiedIds = new Set<string>();
  for (const rev of revisions) {
    if (!isWithinRecentWindow(rev.createdAt)) continue;
    const key = `${rev.entityType}:${rev.entityId}`;
    recentlyModifiedIds.add(key);
    if (rev.action === 'imported') {
      recentlyImportedIds.add(key);
    }
  }
  return { recentlyImportedIds, recentlyModifiedIds };
}

export function isDrugBlockedFromPublishing(drug: DrugMonograph): {
  blocked: boolean;
  reasons: string[];
} {
  const check = canPublishMonograph(drug, { requireSafetyAcknowledgement: true });
  const schemaRes = drugMonographImportSchema.safeParse(drug);
  const reasons = [...check.reasons];
  if (!schemaRes.success) {
    reasons.unshift(
      `Schema error: ${schemaRes.error.issues[0]?.message || 'Invalid monograph structure'}`
    );
  }
  return { blocked: reasons.length > 0, reasons };
}

export function isEntryBlockedFromPublishing(entry: ClinicalEntry): {
  blocked: boolean;
  reasons: string[];
} {
  const check = canPublishClinicalEntry(entry);
  const schemaRes = clinicalEntryImportSchema.safeParse(entry);
  const reasons = [...check.reasons];
  if (!schemaRes.success) {
    reasons.unshift(
      `Schema error: ${schemaRes.error.issues[0]?.message || 'Invalid clinical entry structure'}`
    );
  }
  return { blocked: reasons.length > 0, reasons };
}

export function matchesDrugFilter(
  drug: DrugMonograph,
  filter: AdminFilterPreset,
  recentImportedSet: Set<string>,
  recentModifiedSet: Set<string>,
  activeBatchDrugIds?: Set<string>
): boolean {
  if (filter === 'all') return true;
  if (filter === 'draft' || filter === 'pending_review' || filter === 'verified' || filter === 'published') {
    return drug.status === filter;
  }
  const maxSev = getDrugMaxSeverity(drug);
  if (filter === 'high_risk') {
    return maxSev === 'high_risk' || maxSev === 'contraindicated';
  }
  if (filter === 'contraindicated') {
    return maxSev === 'contraindicated';
  }
  if (filter === 'missing_references') {
    return detectMissingReferences(drug).length > 0;
  }
  if (filter === 'incomplete_content') {
    const audit = auditMonographGovernance(drug);
    return (
      audit.contentCompleteness.emptyCount > 0 ||
      audit.contentCompleteness.unacknowledgedMissingSafetyCritical.length > 0
    );
  }
  if (filter === 'ready_to_publish') {
    return drug.status === 'verified' && !isDrugBlockedFromPublishing(drug).blocked;
  }
  if (filter === 'recently_imported') {
    return (
      recentImportedSet.has(`drug:${drug.id}`) ||
      Boolean(activeBatchDrugIds?.has(drug.id))
    );
  }
  if (filter === 'recently_modified') {
    return (
      recentModifiedSet.has(`drug:${drug.id}`) ||
      isWithinRecentWindow(drug.updatedAt)
    );
  }
  return true;
}

export function matchesEntryFilter(
  entry: ClinicalEntry,
  filter: AdminFilterPreset,
  moduleFilter: ClinicalModuleType | 'all',
  recentImportedSet: Set<string>,
  recentModifiedSet: Set<string>,
  activeBatchEntryIds?: Set<string>
): boolean {
  if (moduleFilter !== 'all' && entry.moduleType !== moduleFilter) return false;
  if (filter === 'all') return true;
  if (filter === 'draft' || filter === 'pending_review' || filter === 'verified' || filter === 'published') {
    return entry.status === filter;
  }
  const maxSev = getEntryMaxSeverity(entry);
  if (filter === 'high_risk') {
    return maxSev === 'high_risk' || maxSev === 'contraindicated' || isHighRiskClinicalEntry(entry);
  }
  if (filter === 'contraindicated') {
    return maxSev === 'contraindicated';
  }
  if (filter === 'missing_references') {
    const totalRefs =
      (entry.references?.length || 0) +
      (entry.statements || []).reduce((sum, s) => sum + (s.references?.length || 0), 0);
    return totalRefs === 0 || detectEntryMissingReferences(entry).length > 0;
  }
  if (filter === 'incomplete_content') {
    return !entry.summary?.trim() || (entry.statements?.length || 0) === 0;
  }
  if (filter === 'ready_to_publish') {
    return entry.status === 'verified' && !isEntryBlockedFromPublishing(entry).blocked;
  }
  if (filter === 'recently_imported') {
    return (
      recentImportedSet.has(`clinical_entry:${entry.id}`) ||
      Boolean(activeBatchEntryIds?.has(entry.id))
    );
  }
  if (filter === 'recently_modified') {
    return (
      recentModifiedSet.has(`clinical_entry:${entry.id}`) ||
      isWithinRecentWindow(entry.updatedAt)
    );
  }
  return true;
}

export function computeSeparatedDashboardStats(
  allDrugs: DrugMonograph[],
  allEntries: ClinicalEntry[]
): DashboardReadinessSummary {
  const monographs: SeparatedStatusCounts = {
    total: allDrugs.length,
    draft: 0,
    pendingReview: 0,
    verified: 0,
    published: 0,
    blocked: 0,
    readyToPublish: 0,
  };

  for (const d of allDrugs) {
    if (d.status === 'draft') monographs.draft += 1;
    else if (d.status === 'pending_review') monographs.pendingReview += 1;
    else if (d.status === 'verified') monographs.verified += 1;
    else if (d.status === 'published') monographs.published += 1;

    if (d.status !== 'published') {
      const blocked = isDrugBlockedFromPublishing(d).blocked;
      if (blocked) monographs.blocked += 1;
      else if (d.status === 'verified') monographs.readyToPublish += 1;
    }
  }

  const entries: SeparatedStatusCounts = {
    total: allEntries.length,
    draft: 0,
    pendingReview: 0,
    verified: 0,
    published: 0,
    blocked: 0,
    readyToPublish: 0,
  };

  for (const e of allEntries) {
    if (e.status === 'draft') entries.draft += 1;
    else if (e.status === 'pending_review') entries.pendingReview += 1;
    else if (e.status === 'verified') entries.verified += 1;
    else if (e.status === 'published') entries.published += 1;

    if (e.status !== 'published') {
      const blocked = isEntryBlockedFromPublishing(e).blocked;
      if (blocked) entries.blocked += 1;
      else if (e.status === 'verified') entries.readyToPublish += 1;
    }
  }

  const combinedTotal = monographs.total + entries.total;
  const combinedPublished = monographs.published + entries.published;
  const combinedVerifiedReady = monographs.readyToPublish + entries.readyToPublish;
  const combinedBlocked = monographs.blocked + entries.blocked;
  const readinessPct =
    combinedTotal > 0
      ? Math.round(((combinedPublished + combinedVerifiedReady) / combinedTotal) * 100)
      : 0;

  return {
    monographs,
    entries,
    combinedTotal,
    combinedPublished,
    combinedVerifiedReady,
    combinedBlocked,
    readinessPct,
  };
}

export function getTargetStatusForBulkAction(action: BulkActionKind): ContentStatus {
  switch (action) {
    case 'verify':
      return 'verified';
    case 'publish':
    case 'verify_and_publish':
      return 'published';
    case 'unpublish':
    case 'move_to_draft':
      return 'draft';
  }
}

export function evaluateDrugBulkPreflight(
  drugs: DrugMonograph[],
  action: BulkActionKind,
  reviewerFallbackName: string
): BulkPreflightReport {
  const targetStatus = getTargetStatusForBulkAction(action);
  const eligibleRecords: BulkEligibleItem[] = [];
  const blockedRecords: BulkBlockedItem[] = [];
  let skippedAlreadyInTargetCount = 0;
  let requiresClinicalVerificationCount = 0;
  let missingCitationsCount = 0;
  let incompleteSafetyCriticalCount = 0;
  let highRiskCount = 0;

  for (const drug of drugs) {
    const audit = auditMonographGovernance(drug);
    const maxSev = getDrugMaxSeverity(drug);
    const isHighRisk = maxSev === 'high_risk' || maxSev === 'contraindicated';
    if (isHighRisk) highRiskCount += 1;

    const missingRefIssues = audit.citationCompleteness.issues;
    const hasCitationIssues = missingRefIssues.length > 0;
    if (hasCitationIssues) missingCitationsCount += 1;

    const unackedSafetyCount = audit.contentCompleteness.unacknowledgedMissingSafetyCritical.length;
    if (unackedSafetyCount > 0) incompleteSafetyCriticalCount += 1;

    if (drug.status === 'draft' || drug.status === 'pending_review') {
      requiresClinicalVerificationCount += 1;
    }

    // Already at target
    if (action === 'unpublish' && drug.status !== 'published') {
      skippedAlreadyInTargetCount += 1;
      blockedRecords.push({
        id: drug.id,
        title: drug.genericName,
        currentStatus: drug.status,
        reason: `Not published (currently ${drug.status.replace('_', ' ')}).`,
      });
      continue;
    }
    if (drug.status === targetStatus && action !== 'verify_and_publish') {
      skippedAlreadyInTargetCount += 1;
      blockedRecords.push({
        id: drug.id,
        title: drug.genericName,
        currentStatus: drug.status,
        reason: `Already ${targetStatus.replace('_', ' ')}.`,
      });
      continue;
    }
    if (action === 'verify_and_publish' && drug.status === 'published') {
      skippedAlreadyInTargetCount += 1;
      blockedRecords.push({
        id: drug.id,
        title: drug.genericName,
        currentStatus: drug.status,
        reason: 'Already verified & published.',
      });
      continue;
    }

    // Move to draft / unpublish require no clinical gates
    if (action === 'unpublish' || action === 'move_to_draft') {
      eligibleRecords.push({
        id: drug.id,
        title: drug.genericName,
        currentStatus: drug.status,
        targetStatus,
        warnings: [],
        isHighRisk,
        hasMissingSafetyCritical: unackedSafetyCount > 0,
      });
      continue;
    }

    // Verify / Publish / Verify & Publish validation
    if (action === 'publish' && drug.status !== 'verified') {
      blockedRecords.push({
        id: drug.id,
        title: drug.genericName,
        currentStatus: drug.status,
        reason: `Requires clinical verification first (status is ${drug.status.replace('_', ' ')}).`,
      });
      continue;
    }

    if (!audit.schemaValidity.valid) {
      blockedRecords.push({
        id: drug.id,
        title: drug.genericName,
        currentStatus: drug.status,
        reason: `Schema error: ${audit.schemaValidity.errors[0] || 'Invalid monograph structure'}`,
      });
      continue;
    }

    const simulatedDrug: DrugMonograph = {
      ...drug,
      reviewerName:
        action === 'verify' || action === 'verify_and_publish'
          ? drug.reviewerName?.trim() || reviewerFallbackName
          : drug.reviewerName,
      lastReviewedDate:
        action === 'verify' || action === 'verify_and_publish'
          ? drug.lastReviewedDate?.trim() || new Date().toISOString().slice(0, 10)
          : drug.lastReviewedDate,
    };

    const pubCheck = canPublishMonograph(simulatedDrug);
    if (!pubCheck.allowed) {
      blockedRecords.push({
        id: drug.id,
        title: drug.genericName,
        currentStatus: drug.status,
        reason: pubCheck.reasons.join(' '),
      });
      continue;
    }

    const warnings: string[] = [];
    if (unackedSafetyCount > 0) {
      warnings.push(
        `${unackedSafetyCount} unacknowledged missing safety-critical field(s): ${audit.contentCompleteness.unacknowledgedMissingSafetyCritical
          .map((f) => f.label)
          .join(', ')}`
      );
    }
    if (hasCitationIssues) {
      warnings.push(`${missingRefIssues.length} non-critical citation metadata flag(s).`);
    }

    eligibleRecords.push({
      id: drug.id,
      title: drug.genericName,
      currentStatus: drug.status,
      targetStatus,
      warnings,
      isHighRisk,
      hasMissingSafetyCritical: unackedSafetyCount > 0,
    });
  }

  return {
    action,
    entityType: 'drug',
    totalSelected: drugs.length,
    eligibleRecords,
    blockedRecords,
    skippedAlreadyInTargetCount,
    requiresClinicalVerificationCount,
    missingCitationsCount,
    incompleteSafetyCriticalCount,
    highRiskCount,
    requiresReviewerAttestation:
      action === 'verify' || action === 'publish' || action === 'verify_and_publish',
    requiresSafetyAttestation:
      (action === 'publish' || action === 'verify_and_publish') &&
      eligibleRecords.some((r) => r.hasMissingSafetyCritical),
  };
}

export function evaluateEntryBulkPreflight(
  entries: ClinicalEntry[],
  action: BulkActionKind,
  reviewerFallbackName: string
): BulkPreflightReport {
  const targetStatus = getTargetStatusForBulkAction(action);
  const eligibleRecords: BulkEligibleItem[] = [];
  const blockedRecords: BulkBlockedItem[] = [];
  let skippedAlreadyInTargetCount = 0;
  let requiresClinicalVerificationCount = 0;
  let missingCitationsCount = 0;
  let incompleteSafetyCriticalCount = 0;
  let highRiskCount = 0;

  for (const entry of entries) {
    const isHighRisk = isHighRiskClinicalEntry(entry);
    if (isHighRisk) highRiskCount += 1;

    const totalRefs =
      (entry.references?.length || 0) +
      (entry.statements || []).reduce((sum, s) => sum + (s.references?.length || 0), 0);
    const refIssues = detectEntryMissingReferences(entry);
    const hasCitationIssues = totalRefs === 0 || refIssues.length > 0;
    if (hasCitationIssues) missingCitationsCount += 1;

    if (!entry.summary?.trim() || (entry.statements?.length || 0) === 0) {
      incompleteSafetyCriticalCount += 1;
    }

    if (entry.status === 'draft' || entry.status === 'pending_review') {
      requiresClinicalVerificationCount += 1;
    }

    if (action === 'unpublish' && entry.status !== 'published') {
      skippedAlreadyInTargetCount += 1;
      blockedRecords.push({
        id: entry.id,
        title: entry.title,
        currentStatus: entry.status,
        reason: `Not published (currently ${entry.status.replace('_', ' ')}).`,
      });
      continue;
    }
    if (entry.status === targetStatus && action !== 'verify_and_publish') {
      skippedAlreadyInTargetCount += 1;
      blockedRecords.push({
        id: entry.id,
        title: entry.title,
        currentStatus: entry.status,
        reason: `Already ${targetStatus.replace('_', ' ')}.`,
      });
      continue;
    }
    if (action === 'verify_and_publish' && entry.status === 'published') {
      skippedAlreadyInTargetCount += 1;
      blockedRecords.push({
        id: entry.id,
        title: entry.title,
        currentStatus: entry.status,
        reason: 'Already verified & published.',
      });
      continue;
    }

    if (action === 'unpublish' || action === 'move_to_draft') {
      eligibleRecords.push({
        id: entry.id,
        title: entry.title,
        currentStatus: entry.status,
        targetStatus,
        warnings: [],
        isHighRisk,
        hasMissingSafetyCritical: false,
      });
      continue;
    }

    if (action === 'publish' && entry.status !== 'verified') {
      blockedRecords.push({
        id: entry.id,
        title: entry.title,
        currentStatus: entry.status,
        reason: `Requires clinical verification first (status is ${entry.status.replace('_', ' ')}).`,
      });
      continue;
    }

    const schemaRes = clinicalEntryImportSchema.safeParse(entry);
    if (!schemaRes.success) {
      blockedRecords.push({
        id: entry.id,
        title: entry.title,
        currentStatus: entry.status,
        reason: `Schema error: ${schemaRes.error.issues[0]?.message || 'Invalid entry structure'}`,
      });
      continue;
    }

    const simulatedEntry: ClinicalEntry = {
      ...entry,
      reviewerName:
        action === 'verify' || action === 'verify_and_publish'
          ? entry.reviewerName?.trim() || reviewerFallbackName
          : entry.reviewerName,
      lastReviewedDate:
        action === 'verify' || action === 'verify_and_publish'
          ? entry.lastReviewedDate?.trim() || new Date().toISOString().slice(0, 10)
          : entry.lastReviewedDate,
    };

    const gate = canPublishClinicalEntry(simulatedEntry);
    if (!gate.allowed) {
      blockedRecords.push({
        id: entry.id,
        title: entry.title,
        currentStatus: entry.status,
        reason: gate.reasons.join(' '),
      });
      continue;
    }

    const warnings: string[] = [];
    if (isHighRisk) {
      warnings.push(`High-risk protocol (${entry.moduleType} / ${entry.severity}).`);
    }
    const nonCritRefs = refIssues.filter((r) => r.issue === 'incomplete_citation');
    if (nonCritRefs.length > 0) {
      warnings.push(`${nonCritRefs.length} citation metadata flag(s) pending completion.`);
    }

    eligibleRecords.push({
      id: entry.id,
      title: entry.title,
      currentStatus: entry.status,
      targetStatus,
      warnings,
      isHighRisk,
      hasMissingSafetyCritical: false,
    });
  }

  return {
    action,
    entityType: 'clinical_entry',
    totalSelected: entries.length,
    eligibleRecords,
    blockedRecords,
    skippedAlreadyInTargetCount,
    requiresClinicalVerificationCount,
    missingCitationsCount,
    incompleteSafetyCriticalCount,
    highRiskCount,
    requiresReviewerAttestation:
      action === 'verify' || action === 'publish' || action === 'verify_and_publish',
    requiresSafetyAttestation: false,
  };
}

export function evaluateTextbookBulkPreflight(
  books: PermittedTextbookRecord[],
  action: BulkActionKind
): BulkPreflightReport {
  const targetStatus = getTargetStatusForBulkAction(action);
  const eligibleRecords: BulkEligibleItem[] = [];
  const blockedRecords: BulkBlockedItem[] = [];
  let skippedAlreadyInTargetCount = 0;
  let missingCitationsCount = 0;
  let requiresClinicalVerificationCount = 0;

  for (const book of books) {
    const isReg = isRegulatorySourceType(book.sourceType);
    const isGuideline = isClinicalGuidelineSourceType(book.sourceType);
    const hasMetadataWarning = isReg
      ? !book.publisher?.trim() || !isValidOfficialSourceUrl(book.officialSourceUrl)
      : isGuideline
        ? !book.edition?.trim() ||
          !book.publicationYear?.trim() ||
          !isValidOfficialSourceUrl(book.officialSourceUrl)
        : !book.edition?.trim() || !book.publicationYear?.trim();
    if (hasMetadataWarning) missingCitationsCount += 1;
    if (book.status === 'draft' || book.status === 'pending_review') {
      requiresClinicalVerificationCount += 1;
    }

    if (action === 'unpublish' && book.status !== 'published') {
      skippedAlreadyInTargetCount += 1;
      blockedRecords.push({
        id: book.id,
        title: book.title,
        currentStatus: book.status,
        reason: `Not published (currently ${book.status.replace('_', ' ')}).`,
      });
      continue;
    }
    if (book.status === targetStatus && action !== 'verify_and_publish') {
      skippedAlreadyInTargetCount += 1;
      blockedRecords.push({
        id: book.id,
        title: book.title,
        currentStatus: book.status,
        reason: `Already ${targetStatus.replace('_', ' ')}.`,
      });
      continue;
    }
    if (action === 'verify_and_publish' && book.status === 'published') {
      skippedAlreadyInTargetCount += 1;
      blockedRecords.push({
        id: book.id,
        title: book.title,
        currentStatus: book.status,
        reason: 'Already published.',
      });
      continue;
    }

    if (action === 'publish' && book.status !== 'verified') {
      blockedRecords.push({
        id: book.id,
        title: book.title,
        currentStatus: book.status,
        reason: `Requires source verification first (currently ${book.status.replace('_', ' ')}).`,
      });
      continue;
    }

    if (
      (action === 'verify' || action === 'publish' || action === 'verify_and_publish') &&
      isReg &&
      (!book.publisher?.trim() || !isValidOfficialSourceUrl(book.officialSourceUrl))
    ) {
      blockedRecords.push({
        id: book.id,
        title: book.title,
        currentStatus: book.status,
        reason: 'Regulatory source requires publisher and valid officialSourceUrl.',
      });
      continue;
    }

    if (
      (action === 'verify' || action === 'publish' || action === 'verify_and_publish') &&
      isGuideline &&
      (!book.edition?.trim() ||
        !book.publicationYear?.trim() ||
        !isValidOfficialSourceUrl(book.officialSourceUrl))
    ) {
      blockedRecords.push({
        id: book.id,
        title: book.title,
        currentStatus: book.status,
        reason:
          'Clinical guideline source requires journal issue, publication year, and valid DOI URL.',
      });
      continue;
    }

    eligibleRecords.push({
      id: book.id,
      title: book.title,
      currentStatus: book.status,
      targetStatus,
      warnings: hasMetadataWarning
        ? ['Source metadata (edition/year or revisionDate) is incomplete.']
        : [],
      isHighRisk: false,
      hasMissingSafetyCritical: false,
    });
  }

  return {
    action,
    entityType: 'textbook',
    totalSelected: books.length,
    eligibleRecords,
    blockedRecords,
    skippedAlreadyInTargetCount,
    requiresClinicalVerificationCount,
    missingCitationsCount,
    incompleteSafetyCriticalCount: 0,
    highRiskCount: 0,
    requiresReviewerAttestation:
      action === 'verify' || action === 'publish' || action === 'verify_and_publish',
    requiresSafetyAttestation: false,
  };
}

const ALLOWED_DRUG_KEYS = new Set<string>([
  'id',
  'slug',
  'genericName',
  'drugClass',
  'subClass',
  'formulations',
  'mechanismOfAction',
  'approvedIndications',
  'offLabelIndications',
  'indicationSpecificDosage',
  'startingDose',
  'therapeuticDose',
  'maximumDose',
  'titration',
  'pharmacokinetics',
  'halfLife',
  'halfLifeHoursNumeric',
  'metabolism',
  'activeMetabolites',
  'receptorActivity',
  'cypProfile',
  'commonAdverseEffects',
  'seriousAdverseEffects',
  'contraindications',
  'precautions',
  'drugInteractions',
  'pregnancyAndLactation',
  'pediatricConsiderations',
  'geriatricConsiderations',
  'renalImpairment',
  'hepaticImpairment',
  'cardiacConsiderations',
  'seizureConsiderations',
  'baselineMonitoring',
  'followUpMonitoring',
  'switchingConsiderations',
  'deprescribingConsiderations',
  'clinicalPearls',
  'references',
  'verificationStatus',
  'status',
  'reviewerName',
  'lastReviewedDate',
  'version',
  'interoperabilityCodes',
  'unsupportedSectionAcknowledgements',
]);

const ALLOWED_ENTRY_KEYS = new Set<string>([
  'id',
  'moduleType',
  'title',
  'category',
  'summary',
  'severity',
  'relatedDrugSlugs',
  'statements',
  'metadata',
  'references',
  'status',
  'reviewerName',
  'lastReviewedDate',
  'version',
]);

const ALLOWED_TEXTBOOK_KEYS = new Set<string>([
  'id',
  'title',
  'shortCode',
  'sourceType',
  'authorsOrEditors',
  'edition',
  'publicationYear',
  'publisher',
  'jurisdiction',
  'revisionDate',
  'officialSourceUrl',
  'permitted',
  'status',
  'notes',
]);

function pickAllowedKeys(
  obj: Record<string, unknown>,
  allowlist: Set<string>
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (allowlist.has(k) && v !== undefined) {
      out[k] = v;
    }
  }
  return out;
}

function makeBulkRevisionId(bulkOpId: string, entityId: string, index: number): string {
  const safeEntity = entityId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48);
  return `rev_${bulkOpId}_${index}_${safeEntity}`.slice(0, 128);
}

export function splitIdsIntoBoundedChunks(
  ids: string[],
  estimateBytes: (id: string) => number,
  maxRecords = MAX_CHUNK_RECORDS,
  maxBytes = MAX_CHUNK_BYTES
): string[][] {
  const chunks: string[][] = [];
  let currentChunk: string[] = [];
  let currentBytes = 0;

  for (const id of ids) {
    const estBytes = Math.max(128, estimateBytes(id));
    if (
      currentChunk.length >= maxRecords ||
      (currentChunk.length > 0 && currentBytes + estBytes > maxBytes)
    ) {
      chunks.push(currentChunk);
      currentChunk = [];
      currentBytes = 0;
    }
    currentChunk.push(id);
    currentBytes += estBytes;
  }
  if (currentChunk.length > 0) chunks.push(currentChunk);
  return chunks;
}

export function buildSelectedExportPayload(params: {
  entityType: 'drug' | 'clinical_entry' | 'textbook';
  drugs?: DrugMonograph[];
  entries?: ClinicalEntry[];
  textbooks?: PermittedTextbookRecord[];
}) {
  if (params.entityType === 'textbook') {
    return {
      schemaVersion: '1.0.0',
      platform: 'PsychRx',
      exportScope: 'selected-reference-sources',
      exportedAt: new Date().toISOString(),
      referenceSources: params.textbooks || [],
    };
  }
  return {
    schemaVersion: '1.0.0',
    platform: 'PsychRx',
    exportScope: `selected-${params.entityType}-records`,
    exportedAt: new Date().toISOString(),
    drugs: params.entityType === 'drug' ? params.drugs || [] : [],
    clinicalEntries: params.entityType === 'clinical_entry' ? params.entries || [] : [],
  };
}

/**
 * Executes chunked Firestore batch writes with:
 * - Strict authorization check
 * - Pre-write concurrent modification check via documentId() 'in' queries
 * - Bounded chunk sizes (<= 15 records / 30 writes and < 3.5 MiB per batch)
 * - Atomic per-chunk record + individual immutable audit revision writes
 * - Accurate live progress reporting strictly after Firestore batch.commit() succeeds
 */
export async function executeBulkFirestoreBatch(params: {
  entityType: 'drug' | 'clinical_entry' | 'textbook';
  action: BulkActionKind;
  isAdmin: boolean;
  reviewerName: string;
  revisionReason: string;
  drugsById?: Map<string, DrugMonograph>;
  entriesById?: Map<string, ClinicalEntry>;
  textbooksById?: Map<string, PermittedTextbookRecord>;
  targetIds: string[];
  preflight: BulkPreflightReport;
  onProgress: (progress: BulkExecutionProgress) => void;
}): Promise<BulkExecutionProgress> {
  const currentUser = auth.currentUser;
  if (!currentUser || !params.isAdmin || !currentUser.emailVerified) {
    throw new Error('Authorized verified clinical administrator session required for bulk operations.');
  }

  const uid = currentUser.uid;
  const bulkOperationId = `bulk_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const targetStatus = getTargetStatusForBulkAction(params.action);
  const opDate = new Date().toISOString().slice(0, 10);
  const opTimestampIso = new Date().toISOString();

  const eligibleMap = new Map(params.preflight.eligibleRecords.map((r) => [r.id, r]));
  const blockedMap = new Map(params.preflight.blockedRecords.map((r) => [r.id, r]));

  const outcomes: BulkItemOutcome[] = [];
  const total = params.targetIds.length;
  let processed = 0;
  let succeeded = 0;
  let skipped = 0;
  let failed = 0;

  const emit = (completed = false) => {
    const progress: BulkExecutionProgress = {
      bulkOperationId,
      action: params.action,
      entityType: params.entityType,
      total,
      processed,
      succeeded,
      skipped,
      failed,
      percentage: total > 0 ? Math.round((processed / total) * 100) : 100,
      completed,
      items: [...outcomes],
    };
    params.onProgress(progress);
    return progress;
  };

  emit(false);

  // Separate immediately-blocked / already-at-target items first
  const idsToProcess: string[] = [];
  for (const id of params.targetIds) {
    const blocked = blockedMap.get(id);
    if (blocked) {
      skipped += 1;
      processed += 1;
      outcomes.push({
        id,
        title: blocked.title,
        status: 'skipped',
        reason: blocked.reason,
        previousStatus: blocked.currentStatus,
      });
      continue;
    }
    if (eligibleMap.has(id)) {
      idsToProcess.push(id);
    }
  }

  emit(idsToProcess.length === 0);
  if (idsToProcess.length === 0) {
    return emit(true);
  }

  const collectionName =
    params.entityType === 'drug'
      ? 'drugs'
      : params.entityType === 'clinical_entry'
        ? 'clinical_entries'
        : 'textbooks';

  // Build bounded chunks respecting both MAX_CHUNK_RECORDS and MAX_CHUNK_BYTES
  const chunks = splitIdsIntoBoundedChunks(idsToProcess, (id) => {
    const rawRec =
      params.entityType === 'drug'
        ? params.drugsById?.get(id)
        : params.entityType === 'clinical_entry'
          ? params.entriesById?.get(id)
          : params.textbooksById?.get(id);
    return rawRec ? JSON.stringify(rawRec).length : 2048;
  });

  let revisionCounter = 0;

  for (const chunkIds of chunks) {
    // 1. Pre-fetch live Firestore docs for chunk in a single query for optimistic concurrency check + immutable createdAt
    const liveDocsMap = new Map<string, DocumentData>();
    try {
      const liveSnap = await getDocs(
        query(
          collection(db, collectionName),
          where(documentId(), 'in', chunkIds),
          limit(chunkIds.length)
        )
      );
      for (const d of liveSnap.docs) {
        liveDocsMap.set(d.id, d.data());
      }
    } catch (readErr) {
      const errMsg = readErr instanceof Error ? readErr.message : 'Unable to verify current database state';
      for (const id of chunkIds) {
        const meta = eligibleMap.get(id)!;
        failed += 1;
        processed += 1;
        outcomes.push({
          id,
          title: meta.title,
          status: 'failed',
          reason: `Pre-write concurrency check failed: ${errMsg}`,
          previousStatus: meta.currentStatus,
        });
      }
      emit(false);
      continue;
    }

    // 2. Construct Firestore batch with both record update and individual audit revision
    const batch = writeBatch(db);
    const stagedInBatch: Array<{
      id: string;
      title: string;
      previousStatus: ContentStatus;
      newStatus: ContentStatus;
      previousVersion: number;
      newVersion: number;
    }> = [];

    for (const id of chunkIds) {
      const meta = eligibleMap.get(id)!;
      const liveData = liveDocsMap.get(id);

      if (params.entityType === 'drug') {
        const localDrug = params.drugsById?.get(id);
        if (!localDrug || !liveData) {
          failed += 1;
          processed += 1;
          outcomes.push({
            id,
            title: meta.title,
            status: 'failed',
            reason: !liveData ? 'Record no longer exists in Firestore.' : 'Local record missing.',
            previousStatus: meta.currentStatus,
          });
          continue;
        }
        const liveVersion = Number(liveData.version || 1);
        if (liveVersion !== localDrug.version) {
          failed += 1;
          processed += 1;
          outcomes.push({
            id,
            title: meta.title,
            status: 'failed',
            reason: `Concurrent modification detected (live v${liveVersion} vs local v${localDrug.version}). Sync and retry.`,
            previousStatus: liveData.status as ContentStatus,
            previousVersion: liveVersion,
          });
          continue;
        }
        if (liveData.status === targetStatus) {
          skipped += 1;
          processed += 1;
          outcomes.push({
            id,
            title: meta.title,
            status: 'skipped',
            reason: `Already ${targetStatus} in live database.`,
            previousStatus: liveData.status as ContentStatus,
          });
          continue;
        }

        const nextVersion = liveVersion + 1;
        const resolvedReviewer =
          localDrug.reviewerName?.trim() || params.reviewerName || 'Dr. Krupang Darji';
        const resolvedReviewDate =
          params.action === 'verify' || params.action === 'verify_and_publish'
            ? localDrug.lastReviewedDate?.trim() || opDate
            : localDrug.lastReviewedDate || '';

        const cleanBase = pickAllowedKeys(
          localDrug as unknown as Record<string, unknown>,
          ALLOWED_DRUG_KEYS
        );
        const payload = stripUndefinedDeep<Record<string, unknown>>({
          ...cleanBase,
          id: localDrug.id,
          slug: localDrug.slug,
          status: targetStatus,
          verificationStatus: targetStatus,
          reviewerName: resolvedReviewer.slice(0, 160),
          lastReviewedDate: resolvedReviewDate.slice(0, 40),
          version: nextVersion,
          updatedByUid: uid,
          updatedAt: serverTimestamp(),
          createdAt: liveData.createdAt || serverTimestamp(),
        });

        batch.set(doc(db, 'drugs', id), payload);

        revisionCounter += 1;
        const revId = makeBulkRevisionId(bulkOperationId, id, revisionCounter);
        const revPayload = stripUndefinedDeep<Record<string, unknown>>({
          id: revId,
          entityType: 'drug',
          entityId: id,
          entityTitle: localDrug.genericName.slice(0, 240),
          version: nextVersion,
          action: 'status_changed',
          previousStatus: String(liveData.status || localDrug.status).slice(0, 40),
          newStatus: targetStatus,
          reviewerName: resolvedReviewer.slice(0, 160),
          reviewerUid: uid,
          changeSummary: `[${bulkOperationId}] ${params.revisionReason} (${liveData.status} → ${targetStatus})`.slice(
            0,
            1000
          ),
          snapshot: {
            recordId: id,
            recordType: 'drug',
            slug: localDrug.slug,
            previousStatus: liveData.status,
            newStatus: targetStatus,
            reviewerIdentity: `${resolvedReviewer} (${uid})`,
            reviewerName: resolvedReviewer,
            reviewerUid: uid,
            reviewDate: resolvedReviewDate,
            publicationTimestamp: targetStatus === 'published' ? opTimestampIso : '',
            previousVersion: liveVersion,
            newVersion: nextVersion,
            bulkOperationId,
            revisionReason: params.revisionReason,
          },
          createdAt: serverTimestamp(),
        });
        batch.set(doc(db, 'revisions', revId), revPayload);

        stagedInBatch.push({
          id,
          title: localDrug.genericName,
          previousStatus: liveData.status as ContentStatus,
          newStatus: targetStatus,
          previousVersion: liveVersion,
          newVersion: nextVersion,
        });
      } else if (params.entityType === 'clinical_entry') {
        const localEntry = params.entriesById?.get(id);
        if (!localEntry || !liveData) {
          failed += 1;
          processed += 1;
          outcomes.push({
            id,
            title: meta.title,
            status: 'failed',
            reason: !liveData ? 'Entry no longer exists in Firestore.' : 'Local entry missing.',
            previousStatus: meta.currentStatus,
          });
          continue;
        }
        const liveVersion = Number(liveData.version || 1);
        if (liveVersion !== localEntry.version) {
          failed += 1;
          processed += 1;
          outcomes.push({
            id,
            title: meta.title,
            status: 'failed',
            reason: `Concurrent modification detected (live v${liveVersion} vs local v${localEntry.version}). Sync and retry.`,
            previousStatus: liveData.status as ContentStatus,
            previousVersion: liveVersion,
          });
          continue;
        }
        if (liveData.status === targetStatus) {
          skipped += 1;
          processed += 1;
          outcomes.push({
            id,
            title: meta.title,
            status: 'skipped',
            reason: `Already ${targetStatus} in live database.`,
            previousStatus: liveData.status as ContentStatus,
          });
          continue;
        }

        const nextVersion = liveVersion + 1;
        const resolvedReviewer =
          localEntry.reviewerName?.trim() || params.reviewerName || 'Dr. Krupang Darji';
        const resolvedReviewDate =
          params.action === 'verify' || params.action === 'verify_and_publish'
            ? localEntry.lastReviewedDate?.trim() || opDate
            : localEntry.lastReviewedDate || '';

        const cleanBase = pickAllowedKeys(
          localEntry as unknown as Record<string, unknown>,
          ALLOWED_ENTRY_KEYS
        );
        const payload = stripUndefinedDeep<Record<string, unknown>>({
          ...cleanBase,
          id: localEntry.id,
          status: targetStatus,
          reviewerName: resolvedReviewer.slice(0, 160),
          lastReviewedDate: resolvedReviewDate.slice(0, 40),
          version: nextVersion,
          updatedByUid: uid,
          updatedAt: serverTimestamp(),
          createdAt: liveData.createdAt || serverTimestamp(),
        });

        batch.set(doc(db, 'clinical_entries', id), payload);

        revisionCounter += 1;
        const revId = makeBulkRevisionId(bulkOperationId, id, revisionCounter);
        const revPayload = stripUndefinedDeep<Record<string, unknown>>({
          id: revId,
          entityType: 'clinical_entry',
          entityId: id,
          entityTitle: localEntry.title.slice(0, 240),
          version: nextVersion,
          action: 'status_changed',
          previousStatus: String(liveData.status || localEntry.status).slice(0, 40),
          newStatus: targetStatus,
          reviewerName: resolvedReviewer.slice(0, 160),
          reviewerUid: uid,
          changeSummary: `[${bulkOperationId}] ${params.revisionReason} (${liveData.status} → ${targetStatus})`.slice(
            0,
            1000
          ),
          snapshot: {
            recordId: id,
            recordType: 'clinical_entry',
            moduleType: localEntry.moduleType,
            previousStatus: liveData.status,
            newStatus: targetStatus,
            reviewerIdentity: `${resolvedReviewer} (${uid})`,
            reviewerName: resolvedReviewer,
            reviewerUid: uid,
            reviewDate: resolvedReviewDate,
            publicationTimestamp: targetStatus === 'published' ? opTimestampIso : '',
            previousVersion: liveVersion,
            newVersion: nextVersion,
            bulkOperationId,
            revisionReason: params.revisionReason,
          },
          createdAt: serverTimestamp(),
        });
        batch.set(doc(db, 'revisions', revId), revPayload);

        stagedInBatch.push({
          id,
          title: localEntry.title,
          previousStatus: liveData.status as ContentStatus,
          newStatus: targetStatus,
          previousVersion: liveVersion,
          newVersion: nextVersion,
        });
      } else {
        // textbook / reference source
        const localBook = params.textbooksById?.get(id);
        if (!localBook) {
          failed += 1;
          processed += 1;
          outcomes.push({
            id,
            title: meta.title,
            status: 'failed',
            reason: 'Local reference source missing.',
            previousStatus: meta.currentStatus,
          });
          continue;
        }
        const liveStatus = (liveData?.status as ContentStatus | undefined) || localBook.status;
        if (liveData && liveStatus === targetStatus) {
          skipped += 1;
          processed += 1;
          outcomes.push({
            id,
            title: meta.title,
            status: 'skipped',
            reason: `Already ${targetStatus} in live database.`,
            previousStatus: liveStatus,
          });
          continue;
        }

        const cleanBase = pickAllowedKeys(
          localBook as unknown as Record<string, unknown>,
          ALLOWED_TEXTBOOK_KEYS
        );
        const payload = stripUndefinedDeep<Record<string, unknown>>({
          ...cleanBase,
          id: localBook.id,
          status: targetStatus,
          updatedByUid: uid,
          updatedAt: serverTimestamp(),
          createdAt: liveData?.createdAt || serverTimestamp(),
        });

        batch.set(doc(db, 'textbooks', id), payload);

        revisionCounter += 1;
        const revId = makeBulkRevisionId(bulkOperationId, id, revisionCounter);
        const revPayload = stripUndefinedDeep<Record<string, unknown>>({
          id: revId,
          entityType: 'textbook',
          entityId: id,
          entityTitle: localBook.title.slice(0, 240),
          version: 1,
          action: 'status_changed',
          previousStatus: liveStatus,
          newStatus: targetStatus,
          reviewerName: params.reviewerName.slice(0, 160),
          reviewerUid: uid,
          changeSummary: `[${bulkOperationId}] ${params.revisionReason} (${liveStatus} → ${targetStatus})`.slice(
            0,
            1000
          ),
          snapshot: {
            recordId: id,
            recordType: 'textbook',
            previousStatus: liveStatus,
            newStatus: targetStatus,
            reviewerIdentity: `${params.reviewerName} (${uid})`,
            reviewerName: params.reviewerName,
            reviewerUid: uid,
            reviewDate: opDate,
            publicationTimestamp: targetStatus === 'published' ? opTimestampIso : '',
            previousVersion: 1,
            newVersion: 1,
            bulkOperationId,
            revisionReason: params.revisionReason,
          },
          createdAt: serverTimestamp(),
        });
        batch.set(doc(db, 'revisions', revId), revPayload);

        stagedInBatch.push({
          id,
          title: localBook.title,
          previousStatus: liveStatus,
          newStatus: targetStatus,
          previousVersion: 1,
          newVersion: 1,
        });
      }
    }

    if (stagedInBatch.length === 0) {
      emit(false);
      continue;
    }

    // 3. Commit batch and report success strictly AFTER Firestore confirms
    try {
      await batch.commit();
      for (const item of stagedInBatch) {
        succeeded += 1;
        processed += 1;
        outcomes.push({
          id: item.id,
          title: item.title,
          status: 'succeeded',
          previousStatus: item.previousStatus,
          newStatus: item.newStatus,
          previousVersion: item.previousVersion,
          newVersion: item.newVersion,
        });
      }
    } catch (commitErr) {
      const msg = commitErr instanceof Error ? commitErr.message : 'Firestore batch commit failed';
      for (const item of stagedInBatch) {
        failed += 1;
        processed += 1;
        outcomes.push({
          id: item.id,
          title: item.title,
          status: 'failed',
          reason: msg,
          previousStatus: item.previousStatus,
          previousVersion: item.previousVersion,
        });
      }
    }
    emit(false);
  }

  return emit(true);
}

/**
 * Chunked batch JSON importer supporting hundreds of drugs & clinical entries efficiently,
 * maintaining draft as default and creating individual audit revisions per record.
 */
export async function executeBulkImportBundleBatch(params: {
  parsedDrugs: Array<Omit<DrugMonograph, 'updatedByUid' | 'createdAt' | 'updatedAt'>>;
  parsedEntries: Array<Omit<ClinicalEntry, 'updatedByUid' | 'createdAt' | 'updatedAt'>>;
  existingDrugs: DrugMonograph[];
  existingEntries: ClinicalEntry[];
  forceDraftOnImport: boolean;
  overwriteDuplicates: boolean;
  isAdmin: boolean;
  reviewerFallbackName: string;
  validationFailuresCount?: number;
  validationFailureMessages?: string[];
  onProgress?: (pct: number, label: string) => void;
}): Promise<ImportBatchSummary> {
  const currentUser = auth.currentUser;
  if (!currentUser || !params.isAdmin || !currentUser.emailVerified) {
    throw new Error('Authorized verified clinical administrator session required to commit imports.');
  }

  const uid = currentUser.uid;
  const batchId = `imp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

  const existingDrugBySlug = new Map(params.existingDrugs.map((d) => [d.slug.toLowerCase(), d]));
  const existingEntryById = new Map(params.existingEntries.map((e) => [e.id.toLowerCase(), e]));
  const existingEntryByKey = new Map(
    params.existingEntries.map((e) => [`${e.moduleType}::${e.title.trim().toLowerCase()}`, e])
  );

  const seenBatchDrugSlugs = new Set<string>();
  const seenBatchEntryKeys = new Set<string>();

  type StagedImport =
    | {
        kind: 'drug';
        id: string;
        title: string;
        isNew: boolean;
        previousStatus?: string;
        nextVersion: number;
        payload: Record<string, unknown>;
        safetyWarningsCount: number;
      }
    | {
        kind: 'clinical_entry';
        id: string;
        title: string;
        isNew: boolean;
        previousStatus?: string;
        nextVersion: number;
        payload: Record<string, unknown>;
        safetyWarningsCount: number;
      };

  const staged: StagedImport[] = [];
  let skippedDuplicatesCount = 0;

  for (const drug of params.parsedDrugs) {
    const slugLower = drug.slug.toLowerCase();
    const existingMatch = existingDrugBySlug.get(slugLower);
    const isDbDup = Boolean(existingMatch);
    const isBatchDup = seenBatchDrugSlugs.has(slugLower);
    if ((isDbDup || isBatchDup) && !params.overwriteDuplicates) {
      skippedDuplicatesCount += 1;
      continue;
    }
    seenBatchDrugSlugs.add(slugLower);

    // Never automatically declare imported content clinically verified or published
    const safeStatus: ContentStatus = params.forceDraftOnImport
      ? 'draft'
      : drug.status === 'published' || drug.status === 'verified'
        ? 'pending_review'
        : drug.status;

    const targetId = existingMatch?.id || drug.id || slugLower;
    const nextVersion = existingMatch ? Number(existingMatch.version || 1) + 1 : drug.version || 1;
    const audit = auditMonographGovernance({ ...drug, id: targetId });
    const safetyWarningsCount =
      audit.contentCompleteness.unacknowledgedMissingSafetyCritical.length > 0 ? 1 : 0;

    const cleanBase = pickAllowedKeys(drug as unknown as Record<string, unknown>, ALLOWED_DRUG_KEYS);
    staged.push({
      kind: 'drug',
      id: targetId,
      title: drug.genericName,
      isNew: !isDbDup,
      previousStatus: existingMatch?.status,
      nextVersion,
      safetyWarningsCount,
      payload: stripUndefinedDeep({
        ...cleanBase,
        id: targetId,
        slug: drug.slug,
        status: safeStatus,
        verificationStatus: safeStatus,
        version: nextVersion,
        updatedByUid: uid,
      }),
    });
  }

  for (const entry of params.parsedEntries) {
    const idLower = entry.id.toLowerCase();
    const compositeKey = `${entry.moduleType}::${entry.title.trim().toLowerCase()}`;
    const existingMatch = existingEntryById.get(idLower) || existingEntryByKey.get(compositeKey);
    const isDbDup = Boolean(existingMatch);
    const isBatchDup = seenBatchEntryKeys.has(idLower) || seenBatchEntryKeys.has(compositeKey);
    if ((isDbDup || isBatchDup) && !params.overwriteDuplicates) {
      skippedDuplicatesCount += 1;
      continue;
    }
    seenBatchEntryKeys.add(idLower);
    seenBatchEntryKeys.add(compositeKey);

    // Never automatically declare imported content clinically verified or published
    const safeStatus: ContentStatus = params.forceDraftOnImport
      ? 'draft'
      : entry.status === 'published' || entry.status === 'verified'
        ? 'pending_review'
        : entry.status;

    const targetId = existingMatch?.id || entry.id;
    const nextVersion = existingMatch ? Number(existingMatch.version || 1) + 1 : entry.version || 1;
    const safetyWarningsCount = isHighRiskClinicalEntry(entry as ClinicalEntry) ? 1 : 0;

    const cleanBase = pickAllowedKeys(
      entry as unknown as Record<string, unknown>,
      ALLOWED_ENTRY_KEYS
    );
    staged.push({
      kind: 'clinical_entry',
      id: targetId,
      title: entry.title,
      isNew: !isDbDup,
      previousStatus: existingMatch?.status,
      nextVersion,
      safetyWarningsCount,
      payload: stripUndefinedDeep({
        ...cleanBase,
        id: targetId,
        status: safeStatus,
        version: nextVersion,
        updatedByUid: uid,
      }),
    });
  }

  // Fetch existing createdAt timestamps in chunks for overwritten records so immutable createdAt rule holds
  const overwriteDrugIds = staged.filter((s) => s.kind === 'drug' && !s.isNew).map((s) => s.id);
  const overwriteEntryIds = staged
    .filter((s) => s.kind === 'clinical_entry' && !s.isNew)
    .map((s) => s.id);

  const createdAtMap = new Map<string, unknown>();
  const fetchExistingCreatedAt = async (colName: 'drugs' | 'clinical_entries', ids: string[]) => {
    for (let i = 0; i < ids.length; i += 25) {
      const slice = ids.slice(i, i + 25);
      const snap = await getDocs(
        query(collection(db, colName), where(documentId(), 'in', slice), limit(slice.length))
      );
      for (const d of snap.docs) {
        const data = d.data();
        if (data.createdAt) createdAtMap.set(`${colName}:${d.id}`, data.createdAt);
      }
    }
  };
  await Promise.all([
    overwriteDrugIds.length > 0 ? fetchExistingCreatedAt('drugs', overwriteDrugIds) : Promise.resolve(),
    overwriteEntryIds.length > 0
      ? fetchExistingCreatedAt('clinical_entries', overwriteEntryIds)
      : Promise.resolve(),
  ]);

  // Commit in bounded chunks
  const importedDrugIds: string[] = [];
  const importedEntryIds: string[] = [];
  let newlyCreatedCount = 0;
  let updatedCount = 0;
  let awaitingReviewCount = 0;
  let safetyCriticalWarningsCount = 0;

  const chunks: StagedImport[][] = [];
  let cur: StagedImport[] = [];
  let curBytes = 0;
  for (const item of staged) {
    const est = JSON.stringify(item.payload).length;
    if (cur.length >= MAX_CHUNK_RECORDS || (cur.length > 0 && curBytes + est > MAX_CHUNK_BYTES)) {
      chunks.push(cur);
      cur = [];
      curBytes = 0;
    }
    cur.push(item);
    curBytes += est;
  }
  if (cur.length > 0) chunks.push(cur);

  let revIdx = 0;
  for (let cIdx = 0; cIdx < chunks.length; cIdx += 1) {
    const chunk = chunks[cIdx];
    const batch = writeBatch(db);
    for (const item of chunk) {
      const col = item.kind === 'drug' ? 'drugs' : 'clinical_entries';
      const existingCreatedAt = createdAtMap.get(`${col}:${item.id}`);
      const finalPayload = {
        ...item.payload,
        updatedAt: serverTimestamp(),
        createdAt: existingCreatedAt || serverTimestamp(),
      };
      batch.set(doc(db, col, item.id), finalPayload);

      revIdx += 1;
      const revId = makeBulkRevisionId(batchId, item.id, revIdx);
      const itemStatus = String(item.payload.status || 'draft');
      const revReviewer = String(
        item.payload.reviewerName || params.reviewerFallbackName || 'Admin'
      ).slice(0, 160);
      batch.set(
        doc(db, 'revisions', revId),
        stripUndefinedDeep({
          id: revId,
          entityType: item.kind,
          entityId: item.id,
          entityTitle: item.title.slice(0, 240),
          version: item.nextVersion,
          action: 'imported',
          previousStatus: (item.previousStatus || '').slice(0, 40),
          newStatus: itemStatus.slice(0, 40),
          reviewerName: revReviewer,
          reviewerUid: uid,
          changeSummary: `[${batchId}] Imported via JSON Studio (${itemStatus})`.slice(0, 1000),
          snapshot: {
            recordId: item.id,
            recordType: item.kind,
            importBatchId: batchId,
            previousStatus: item.previousStatus || '',
            newStatus: itemStatus,
            reviewerIdentity: `${revReviewer} (${uid})`,
            newVersion: item.nextVersion,
            revisionReason: 'Bulk JSON import (awaiting clinical verification)',
          },
          createdAt: serverTimestamp(),
        })
      );
    }

    await batch.commit();
    for (const item of chunk) {
      if (item.kind === 'drug') importedDrugIds.push(item.id);
      else importedEntryIds.push(item.id);
      if (item.isNew) newlyCreatedCount += 1;
      else updatedCount += 1;
      const st = String(item.payload.status || 'draft');
      if (st === 'draft' || st === 'pending_review') awaitingReviewCount += 1;
      safetyCriticalWarningsCount += item.safetyWarningsCount;
    }

    const pct = Math.round(((cIdx + 1) / chunks.length) * 100);
    params.onProgress?.(pct, `Committed batch ${cIdx + 1}/${chunks.length}...`);
  }

  return {
    batchId,
    importedAt: new Date().toISOString(),
    totalImported: importedDrugIds.length + importedEntryIds.length,
    newlyCreatedCount,
    updatedCount,
    skippedDuplicatesCount,
    validationFailuresCount: params.validationFailuresCount || 0,
    validationFailureMessages: params.validationFailureMessages || [],
    awaitingReviewCount,
    safetyCriticalWarningsCount,
    importedDrugIds,
    importedEntryIds,
  };
}
