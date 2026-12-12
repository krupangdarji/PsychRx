import {
  detectMissingReferences,
  drugMonographImportSchema,
  type MissingReferenceIssue,
} from '@/src/lib/validation';
import {
  MONOGRAPH_STATEMENT_FIELDS,
  type ContentStatus,
  type DrugMonograph,
} from '@/src/types/clinical';

export type SafetyCriticalCategory =
  | 'dosage'
  | 'serious_adverse_effects'
  | 'contraindications'
  | 'interactions'
  | 'monitoring';

export const SAFETY_CRITICAL_CATEGORY_LABELS: Record<SafetyCriticalCategory, string> = {
  dosage: 'Dosage',
  serious_adverse_effects: 'Serious Adverse Effects',
  contraindications: 'Contraindications',
  interactions: 'Drug Interactions',
  monitoring: 'Monitoring',
};

const SAFETY_CRITICAL_FIELD_MAP: Record<string, SafetyCriticalCategory> = {
  indicationSpecificDosage: 'dosage',
  startingDose: 'dosage',
  therapeuticDose: 'dosage',
  maximumDose: 'dosage',
  titration: 'dosage',
  seriousAdverseEffects: 'serious_adverse_effects',
  contraindications: 'contraindications',
  drugInteractions: 'interactions',
  baselineMonitoring: 'monitoring',
  followUpMonitoring: 'monitoring',
};

const SECTION_LABELS: Record<string, string> = {
  overview: 'Overview & Indications',
  dosing: 'Dosage & Titration',
  pharmacology: 'PK, CYP450 & Receptors',
  safety: 'Adverse Effects & Interactions',
  populations: 'Special Populations & Organ Systems',
  monitoring: 'Monitoring',
  transitions: 'Switching, Deprescribing & Pearls',
  references: 'References',
};

export interface ClinicalFieldAuditItem {
  key: string;
  label: string;
  section: string;
  sectionLabel: string;
  populated: boolean;
  entryCount: number;
  safetyCritical: boolean;
  safetyCategory?: SafetyCriticalCategory;
}

export interface MonographCompletenessAudit {
  populatedCount: number;
  emptyCount: number;
  totalCount: number;
  percentage: number;
  fields: ClinicalFieldAuditItem[];
  missingFields: ClinicalFieldAuditItem[];
  missingSafetyCritical: ClinicalFieldAuditItem[];
  missingSafetyCategories: SafetyCriticalCategory[];
}

export interface MonographGovernanceAudit {
  /** Pillar 1: Structural JSON / Zod schema compliance */
  schemaValidity: {
    valid: boolean;
    errorCount: number;
    errors: string[];
  };
  /** Pillar 2: Textbook citation completeness across populated statements & rows */
  citationCompleteness: {
    status: 'no_content' | 'complete' | 'issues_found';
    label: string;
    auditedItemCount: number;
    issueCount: number;
    criticalIssueCount: number;
    issues: MissingReferenceIssue[];
  };
  /** Pillar 3: Clinical content population completeness across all 33 clinical fields */
  contentCompleteness: MonographCompletenessAudit;
  /** Pillar 4: Clinical reviewer verification & workflow status */
  reviewerVerification: {
    status: ContentStatus;
    isVerifiedOrPublished: boolean;
    hasReviewerName: boolean;
    hasReviewDate: boolean;
    reviewerName: string;
    lastReviewedDate: string;
    label: string;
  };
}

function hasValidStatements(list: Array<{ text?: string }> | undefined): number {
  if (!Array.isArray(list)) return 0;
  return list.filter((item) => typeof item?.text === 'string' && item.text.trim().length > 0).length;
}

/**
 * Computes clinical content completeness across all 33 structured clinical content fields
 * of a DrugMonograph (formulations + 29 clinical statement fields + receptorActivity + cypProfile + references).
 * Never invents or mutates clinical data.
 */
export function auditMonographCompleteness(
  monograph: Omit<DrugMonograph, 'updatedByUid' | 'createdAt' | 'updatedAt'> | DrugMonograph
): MonographCompletenessAudit {
  const fields: ClinicalFieldAuditItem[] = [];

  const formulationsCount = Array.isArray(monograph.formulations)
    ? monograph.formulations.filter((f) => typeof f === 'string' && f.trim().length > 0).length
    : 0;
  fields.push({
    key: 'formulations',
    label: 'Formulations',
    section: 'overview',
    sectionLabel: SECTION_LABELS.overview,
    populated: formulationsCount > 0,
    entryCount: formulationsCount,
    safetyCritical: false,
  });

  for (const fieldDef of MONOGRAPH_STATEMENT_FIELDS) {
    const count = hasValidStatements(monograph[fieldDef.key]);
    const safetyCategory = SAFETY_CRITICAL_FIELD_MAP[fieldDef.key];
    fields.push({
      key: fieldDef.key,
      label: fieldDef.label,
      section: fieldDef.section,
      sectionLabel: SECTION_LABELS[fieldDef.section] || fieldDef.section,
      populated: count > 0,
      entryCount: count,
      safetyCritical: Boolean(safetyCategory),
      safetyCategory,
    });
  }

  const receptorCount = Array.isArray(monograph.receptorActivity)
    ? monograph.receptorActivity.filter((r) => Boolean(r?.receptor?.trim())).length
    : 0;
  fields.push({
    key: 'receptorActivity',
    label: 'Receptor Activity',
    section: 'pharmacology',
    sectionLabel: SECTION_LABELS.pharmacology,
    populated: receptorCount > 0,
    entryCount: receptorCount,
    safetyCritical: false,
  });

  const cypCount = Array.isArray(monograph.cypProfile)
    ? monograph.cypProfile.filter((c) => Boolean(c?.enzyme?.trim())).length
    : 0;
  fields.push({
    key: 'cypProfile',
    label: 'CYP450 Profile',
    section: 'pharmacology',
    sectionLabel: SECTION_LABELS.pharmacology,
    populated: cypCount > 0,
    entryCount: cypCount,
    safetyCritical: false,
  });

  const totalCount = fields.length;
  const populatedCount = fields.filter((f) => f.populated).length;
  const emptyCount = totalCount - populatedCount;
  const percentage = totalCount > 0 ? Math.round((populatedCount / totalCount) * 100) : 0;
  const missingFields = fields.filter((f) => !f.populated);
  const missingSafetyCritical = missingFields.filter((f) => f.safetyCritical);
  const missingSafetyCategories = Array.from(
    new Set(
      missingSafetyCritical
        .map((f) => f.safetyCategory)
        .filter((c): c is SafetyCriticalCategory => Boolean(c))
    )
  );

  return {
    populatedCount,
    emptyCount,
    totalCount,
    percentage,
    fields,
    missingFields,
    missingSafetyCritical,
    missingSafetyCategories,
  };
}

/**
 * Evaluates all four distinct clinical governance dimensions for a drug monograph:
 * 1. JSON Schema Validity
 * 2. Citation Completeness (for populated statements/rows only; never claims complete when empty)
 * 3. Clinical Content Completeness
 * 4. Clinical Reviewer Verification
 */
export function auditMonographGovernance(
  monograph: Omit<DrugMonograph, 'updatedByUid' | 'createdAt' | 'updatedAt'> | DrugMonograph
): MonographGovernanceAudit {
  const fullMonograph: DrugMonograph = {
    ...monograph,
    updatedByUid: 'updatedByUid' in monograph && monograph.updatedByUid ? monograph.updatedByUid : 'audit',
  };

  // 1. JSON Schema Validity
  const schemaResult = drugMonographImportSchema.safeParse(monograph);
  const schemaErrors = schemaResult.success
    ? []
    : schemaResult.error.issues.map((i) => `${i.path.join('.') || 'root'}: ${i.message}`);

  // 2. Clinical Content Completeness
  const contentCompleteness = auditMonographCompleteness(monograph);

  // 3. Citation Completeness (distinct from content completeness)
  const auditedStatementCount = MONOGRAPH_STATEMENT_FIELDS.reduce(
    (sum, f) => sum + (monograph[f.key]?.length || 0),
    0
  );
  const auditedItemCount =
    auditedStatementCount +
    (monograph.receptorActivity?.length || 0) +
    (monograph.cypProfile?.length || 0);

  const citationIssues = detectMissingReferences(fullMonograph);
  const criticalIssueCount = citationIssues.filter(
    (i) => i.issue === 'no_reference' || i.issue === 'unapproved_textbook'
  ).length;

  let citationStatus: 'no_content' | 'complete' | 'issues_found';
  let citationLabel: string;
  if (auditedItemCount === 0) {
    citationStatus = 'no_content';
    citationLabel = 'No populated statements to cite';
  } else if (citationIssues.length === 0) {
    citationStatus = 'complete';
    citationLabel = `Cited (${auditedItemCount} populated ${auditedItemCount === 1 ? 'item' : 'items'})`;
  } else {
    citationStatus = 'issues_found';
    citationLabel = `${citationIssues.length} citation ${citationIssues.length === 1 ? 'flag' : 'flags'}`;
  }

  // 4. Clinical Reviewer Verification
  const hasReviewerName = Boolean(monograph.reviewerName?.trim());
  const hasReviewDate = Boolean(monograph.lastReviewedDate?.trim());
  const isVerifiedOrPublished =
    monograph.status === 'verified' || monograph.status === 'published';

  let verificationLabel = 'Unverified draft';
  if (monograph.status === 'published') {
    verificationLabel = hasReviewerName && hasReviewDate ? 'Published & signed off' : 'Published (metadata incomplete)';
  } else if (monograph.status === 'verified') {
    verificationLabel = 'Reviewer verified';
  } else if (monograph.status === 'pending_review') {
    verificationLabel = 'Pending reviewer sign-off';
  }

  return {
    schemaValidity: {
      valid: schemaResult.success,
      errorCount: schemaErrors.length,
      errors: schemaErrors,
    },
    citationCompleteness: {
      status: citationStatus,
      label: citationLabel,
      auditedItemCount,
      issueCount: citationIssues.length,
      criticalIssueCount,
      issues: citationIssues,
    },
    contentCompleteness,
    reviewerVerification: {
      status: monograph.status,
      isVerifiedOrPublished,
      hasReviewerName,
      hasReviewDate,
      reviewerName: monograph.reviewerName || '',
      lastReviewedDate: monograph.lastReviewedDate || '',
      label: verificationLabel,
    },
  };
}
