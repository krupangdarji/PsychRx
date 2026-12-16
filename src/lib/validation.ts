import { z } from 'zod';
import {
  findPermittedSource,
  isRegulatorySourceType,
} from '@/src/data/permittedTextbooks';
import {
  MONOGRAPH_STATEMENT_FIELDS,
  type ClinicalEntry,
  type DrugMonograph,
  type ReferenceSourceType,
  type TextbookCitation,
} from '@/src/types/clinical';

export const contentStatusSchema = z.enum(['draft', 'pending_review', 'verified', 'published']);
export const severitySchema = z.enum(['standard', 'caution', 'high_risk', 'contraindicated']);

export const referenceSourceTypeSchema = z.preprocess((val) => {
  if (typeof val !== 'string') return val;
  const norm = val.trim().toLowerCase();
  if (
    norm === 'regulatory product information' ||
    norm === 'regulatory_product_information'
  ) {
    return 'regulatory_product_information';
  }
  if (norm === 'textbook') return 'textbook';
  return val;
}, z.enum(['textbook', 'regulatory_product_information']));

export const unsupportedSectionAcknowledgementSchema = z.object({
  fieldKey: z.string().min(1).max(80),
  reason: z.enum(['unsupported_in_sources', 'not_applicable']),
  note: z.string().max(600).optional(),
  acknowledgedBy: z.string().min(1).max(160),
  acknowledgedAt: z.string().min(1).max(40),
});

export const textbookCitationSchema = z.object({
  id: z.string().min(1).max(128),
  textbookTitle: z.string().min(1, 'Source title is required').max(240),
  sourceType: referenceSourceTypeSchema.optional(),
  authorOrEditor: z.string().max(240).default(''),
  edition: z.string().max(60).default(''),
  publicationYear: z.string().max(20).default(''),
  chapter: z.string().max(160).default(''),
  section: z.string().max(200).default(''),
  pageNumber: z.string().max(60).default(''),
  publisher: z.string().max(240).optional(),
  jurisdiction: z.string().max(120).optional(),
  revisionDate: z.string().max(40).optional(),
  officialSourceUrl: z.string().max(500).optional(),
  verificationStatus: contentStatusSchema.default('draft'),
  reviewDate: z.string().max(40).default(''),
  notes: z.string().max(1000).optional(),
});

export const clinicalStatementSchema = z.object({
  id: z.string().min(1).max(128),
  label: z.string().max(160).optional(),
  text: z.string().min(1, 'Clinical statement text cannot be empty').max(4000),
  severity: severitySchema.optional(),
  divergenceGroup: z.string().max(120).optional(),
  references: z.array(textbookCitationSchema).max(20).default([]),
});

export const receptorActivitySchema = z.object({
  id: z.string().min(1).max(128),
  receptor: z.string().min(1).max(80),
  action: z
    .enum([
      'agonist',
      'partial_agonist',
      'antagonist',
      'inverse_agonist',
      'inhibitor',
      'modulator',
      'unspecified',
    ])
    .default('unspecified'),
  affinitySummary: z.string().max(200).default(''),
  kiNm: z.number().nonnegative().nullable().optional(),
  clinicalCorrelate: z.string().max(600).optional(),
  occupancyDisclaimer: z.string().max(400).optional(),
  references: z.array(textbookCitationSchema).max(20).default([]),
});

export const cypEnzymeSchema = z.object({
  id: z.string().min(1).max(128),
  enzyme: z.string().min(1).max(60),
  role: z.enum(['substrate', 'inhibitor', 'inducer']),
  strength: z
    .enum(['major', 'minor', 'strong', 'moderate', 'weak', 'unspecified'])
    .default('unspecified'),
  clinicalNote: z.string().max(600).optional(),
  references: z.array(textbookCitationSchema).max(20).default([]),
});

export const drugMonographImportSchema = z.object({
  id: z
    .string()
    .min(1)
    .max(128)
    .regex(/^[a-zA-Z0-9_-]+$/, 'ID must contain only letters, numbers, hyphens, or underscores')
    .optional(),
  slug: z
    .string()
    .min(1)
    .max(128)
    .regex(/^[a-z0-9-]+$/, 'Slug must be lowercase alphanumeric with hyphens')
    .optional(),
  genericName: z.string().min(1, 'Generic name is required').max(160),
  drugClass: z.string().min(1, 'Drug class is required').max(160),
  subClass: z.string().max(160).optional().default(''),
  formulations: z.array(z.string().max(120)).max(40).default([]),
  mechanismOfAction: z.array(clinicalStatementSchema).max(30).default([]),
  approvedIndications: z.array(clinicalStatementSchema).max(30).default([]),
  offLabelIndications: z.array(clinicalStatementSchema).max(30).default([]),
  indicationSpecificDosage: z.array(clinicalStatementSchema).max(30).default([]),
  startingDose: z.array(clinicalStatementSchema).max(20).default([]),
  therapeuticDose: z.array(clinicalStatementSchema).max(20).default([]),
  maximumDose: z.array(clinicalStatementSchema).max(20).default([]),
  titration: z.array(clinicalStatementSchema).max(20).default([]),
  pharmacokinetics: z.array(clinicalStatementSchema).max(30).default([]),
  halfLife: z.array(clinicalStatementSchema).max(20).default([]),
  halfLifeHoursNumeric: z.number().positive().nullable().optional(),
  metabolism: z.array(clinicalStatementSchema).max(20).default([]),
  activeMetabolites: z.array(clinicalStatementSchema).max(20).default([]),
  receptorActivity: z.array(receptorActivitySchema).max(40).default([]),
  cypProfile: z.array(cypEnzymeSchema).max(30).default([]),
  commonAdverseEffects: z.array(clinicalStatementSchema).max(40).default([]),
  seriousAdverseEffects: z.array(clinicalStatementSchema).max(40).default([]),
  contraindications: z.array(clinicalStatementSchema).max(30).default([]),
  precautions: z.array(clinicalStatementSchema).max(30).default([]),
  drugInteractions: z.array(clinicalStatementSchema).max(50).default([]),
  pregnancyAndLactation: z.array(clinicalStatementSchema).max(20).default([]),
  pediatricConsiderations: z.array(clinicalStatementSchema).max(20).default([]),
  geriatricConsiderations: z.array(clinicalStatementSchema).max(20).default([]),
  renalImpairment: z.array(clinicalStatementSchema).max(20).default([]),
  hepaticImpairment: z.array(clinicalStatementSchema).max(20).default([]),
  cardiacConsiderations: z.array(clinicalStatementSchema).max(20).default([]),
  seizureConsiderations: z.array(clinicalStatementSchema).max(20).default([]),
  baselineMonitoring: z.array(clinicalStatementSchema).max(30).default([]),
  followUpMonitoring: z.array(clinicalStatementSchema).max(30).default([]),
  switchingConsiderations: z.array(clinicalStatementSchema).max(30).default([]),
  deprescribingConsiderations: z.array(clinicalStatementSchema).max(30).default([]),
  clinicalPearls: z.array(clinicalStatementSchema).max(30).default([]),
  references: z.array(textbookCitationSchema).max(100).default([]),
  verificationStatus: contentStatusSchema.default('draft'),
  status: contentStatusSchema.default('draft'),
  reviewerName: z.string().max(160).default(''),
  lastReviewedDate: z.string().max(40).default(''),
  version: z.number().int().positive().default(1),
  interoperabilityCodes: z
    .object({
      antarmanDrugCode: z.string().max(80).optional(),
      linkedScaleIds: z.array(z.string().max(80)).max(20).optional(),
    })
    .optional(),
  unsupportedSectionAcknowledgements: z
    .array(unsupportedSectionAcknowledgementSchema)
    .max(40)
    .optional(),
});

export const clinicalEntryImportSchema = z.object({
  id: z
    .string()
    .min(1)
    .max(128)
    .regex(/^[a-zA-Z0-9_-]+$/)
    .optional(),
  moduleType: z.enum([
    'interaction',
    'cyp450',
    'receptor',
    'algorithm',
    'comorbidity',
    'adverse_effect',
    'monitoring_protocol',
    'deprescribing',
    'switching',
    'dose_equivalence',
    'special_population',
  ]),
  title: z.string().min(1, 'Entry title is required').max(200),
  category: z.string().max(120).optional().default(''),
  summary: z.string().max(4000).default(''),
  severity: severitySchema.default('standard'),
  relatedDrugSlugs: z.array(z.string().max(128)).max(50).default([]),
  statements: z.array(clinicalStatementSchema).max(60).default([]),
  metadata: z.record(z.string(), z.unknown()).optional(),
  references: z.array(textbookCitationSchema).max(60).default([]),
  status: contentStatusSchema.default('draft'),
  reviewerName: z.string().max(160).default(''),
  lastReviewedDate: z.string().max(40).default(''),
  version: z.number().int().positive().default(1),
});

export const bulkBundleSchema = z.object({
  schemaVersion: z.string().optional(),
  drugs: z.array(drugMonographImportSchema).max(500).optional().default([]),
  clinicalEntries: z.array(clinicalEntryImportSchema).max(500).optional().default([]),
});

export function toSlug(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
}

export interface MissingReferenceIssue {
  fieldLabel: string;
  statementPreview: string;
  issue: 'no_reference' | 'incomplete_citation' | 'unapproved_textbook';
  sourceType?: ReferenceSourceType;
  detail: string;
}

export function isPermittedTextbook(title: string): boolean {
  return Boolean(findPermittedSource(title));
}

export const isPermittedReferenceSource = isPermittedTextbook;

export function resolveCitationSourceType(
  citation: Pick<TextbookCitation, 'textbookTitle' | 'sourceType'>
): ReferenceSourceType {
  const matched = findPermittedSource(citation.textbookTitle || '');
  if (matched) {
    return matched.sourceType === 'regulatory_product_information'
      ? 'regulatory_product_information'
      : 'textbook';
  }
  return isRegulatorySourceType(citation.sourceType)
    ? 'regulatory_product_information'
    : 'textbook';
}

export function isValidOfficialSourceUrl(url?: string): boolean {
  if (!url || !url.trim()) return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export interface CitationValidationDetails {
  sourceType: ReferenceSourceType;
  isPermitted: boolean;
  missingFields: string[];
  issues: MissingReferenceIssue['issue'][];
}

export function getCitationValidationDetails(
  citation: TextbookCitation
): CitationValidationDetails {
  const matched = findPermittedSource(citation.textbookTitle || '');
  const sourceType = resolveCitationSourceType(citation);
  const isPermitted = Boolean(matched);
  const issues: MissingReferenceIssue['issue'][] = [];
  const missingFields: string[] = [];

  if (!isPermitted) {
    issues.push('unapproved_textbook');
  }

  if (sourceType === 'regulatory_product_information') {
    if (!citation.textbookTitle?.trim()) missingFields.push('source title');
    if (!citation.publisher?.trim()) missingFields.push('publisher');
    if (!citation.revisionDate?.trim()) missingFields.push('revision date');
    if (!citation.section?.trim()) missingFields.push('document section number');
    if (!isValidOfficialSourceUrl(citation.officialSourceUrl)) {
      missingFields.push('official source URL');
    }
  } else {
    if (!citation.edition?.trim()) missingFields.push('edition');
    if (!citation.publicationYear?.trim()) missingFields.push('publication year');
    if (!citation.pageNumber?.trim()) missingFields.push('printed page number');
  }

  if (missingFields.length > 0) {
    issues.push('incomplete_citation');
  }

  return { sourceType, isPermitted, missingFields, issues };
}

export function auditCitationCompleteness(
  citation: TextbookCitation
): MissingReferenceIssue['issue'][] {
  return getCitationValidationDetails(citation).issues;
}

function collectCitationIssues(
  ref: TextbookCitation,
  fieldLabel: string,
  statementPreview: string,
  out: MissingReferenceIssue[]
) {
  const details = getCitationValidationDetails(ref);
  if (details.issues.includes('unapproved_textbook')) {
    out.push({
      fieldLabel,
      statementPreview,
      issue: 'unapproved_textbook',
      sourceType: details.sourceType,
      detail: `Source "${ref.textbookTitle}" is not in the permitted textbook or regulatory source registry.`,
    });
  }
  if (details.issues.includes('incomplete_citation')) {
    out.push({
      fieldLabel,
      statementPreview,
      issue: 'incomplete_citation',
      sourceType: details.sourceType,
      detail:
        details.sourceType === 'regulatory_product_information'
          ? `Regulatory citation "${ref.textbookTitle}" is missing ${details.missingFields.join(', ')}.`
          : `Textbook citation "${ref.textbookTitle}" is missing ${details.missingFields.join(', ')}.`,
    });
  }
}

export function detectMissingReferences(monograph: DrugMonograph): MissingReferenceIssue[] {
  const issues: MissingReferenceIssue[] = [];

  for (const field of MONOGRAPH_STATEMENT_FIELDS) {
    const list = monograph[field.key] ?? [];
    for (const stmt of list) {
      if (!stmt.references || stmt.references.length === 0) {
        issues.push({
          fieldLabel: field.label,
          statementPreview: stmt.text.slice(0, 90),
          issue: 'no_reference',
          detail: 'Clinical statement has no attached textbook or regulatory reference.',
        });
      } else {
        for (const ref of stmt.references) {
          collectCitationIssues(ref, field.label, stmt.text.slice(0, 90), issues);
        }
      }
    }
  }

  for (const r of monograph.receptorActivity ?? []) {
    if (!r.references || r.references.length === 0) {
      issues.push({
        fieldLabel: 'Receptor Activity',
        statementPreview: `${r.receptor} (${r.action})`,
        issue: 'no_reference',
        detail: 'Receptor activity entry requires a permitted textbook or regulatory reference.',
      });
    } else {
      for (const ref of r.references) {
        collectCitationIssues(
          ref,
          'Receptor Activity',
          `${r.receptor} (${r.action})`,
          issues
        );
      }
    }
  }

  for (const c of monograph.cypProfile ?? []) {
    if (!c.references || c.references.length === 0) {
      issues.push({
        fieldLabel: 'CYP450 Profile',
        statementPreview: `${c.enzyme} (${c.role})`,
        issue: 'no_reference',
        detail: 'CYP450 interaction pathway requires a permitted textbook or regulatory reference.',
      });
    } else {
      for (const ref of c.references) {
        collectCitationIssues(ref, 'CYP450 Profile', `${c.enzyme} (${c.role})`, issues);
      }
    }
  }

  if ((monograph.references ?? []).length === 0) {
    const hasAnyClinicalContent = MONOGRAPH_STATEMENT_FIELDS.some(
      (f) => (monograph[f.key] ?? []).length > 0
    );
    if (hasAnyClinicalContent && issues.length === 0) {
      issues.push({
        fieldLabel: 'Monograph References',
        statementPreview: monograph.genericName,
        issue: 'no_reference',
        detail: 'Attach at least one monograph-level permitted textbook or regulatory reference summary.',
      });
    }
  } else {
    for (const ref of monograph.references ?? []) {
      collectCitationIssues(ref, 'Monograph References', monograph.genericName, issues);
    }
  }

  return issues;
}

export function detectEntryMissingReferences(entry: ClinicalEntry): MissingReferenceIssue[] {
  const issues: MissingReferenceIssue[] = [];
  for (const stmt of entry.statements ?? []) {
    if (!stmt.references || stmt.references.length === 0) {
      issues.push({
        fieldLabel: entry.moduleType,
        statementPreview: stmt.text.slice(0, 90),
        issue: 'no_reference',
        detail: 'Statement has no attached textbook or regulatory citation.',
      });
    } else {
      for (const ref of stmt.references) {
        collectCitationIssues(ref, entry.moduleType, stmt.text.slice(0, 90), issues);
      }
    }
  }
  for (const ref of entry.references ?? []) {
    collectCitationIssues(ref, entry.moduleType, entry.title.slice(0, 90), issues);
  }
  return issues;
}

export interface DuplicateMatch {
  incomingName: string;
  incomingSlug: string;
  conflictType: 'existing_database' | 'within_import_batch';
  existingId?: string;
}

export function detectDrugDuplicates(
  incoming: Array<{ id?: string; slug?: string; genericName: string }>,
  existing: DrugMonograph[]
): DuplicateMatch[] {
  const matches: DuplicateMatch[] = [];
  const existingBySlug = new Map(existing.map((d) => [d.slug.toLowerCase(), d]));
  const existingByName = new Map(existing.map((d) => [d.genericName.trim().toLowerCase(), d]));
  const seenInBatch = new Set<string>();

  for (const item of incoming) {
    const slug = (item.slug || toSlug(item.genericName)).toLowerCase();
    const normName = item.genericName.trim().toLowerCase();

    if (seenInBatch.has(slug) || seenInBatch.has(normName)) {
      matches.push({
        incomingName: item.genericName,
        incomingSlug: slug,
        conflictType: 'within_import_batch',
      });
    } else {
      seenInBatch.add(slug);
      seenInBatch.add(normName);
    }

    const dbConflict = existingBySlug.get(slug) || existingByName.get(normName);
    if (dbConflict) {
      matches.push({
        incomingName: item.genericName,
        incomingSlug: slug,
        conflictType: 'existing_database',
        existingId: dbConflict.id,
      });
    }
  }

  return matches;
}

export interface EntryDuplicateMatch {
  incomingTitle: string;
  incomingId: string;
  moduleType: string;
  conflictType: 'existing_database' | 'within_import_batch';
  existingId?: string;
}

export function detectEntryDuplicates(
  incoming: Array<{ id?: string; moduleType: string; title: string }>,
  existing: ClinicalEntry[]
): EntryDuplicateMatch[] {
  const matches: EntryDuplicateMatch[] = [];
  const existingById = new Map(existing.map((e) => [e.id.toLowerCase(), e]));
  const existingByKey = new Map(
    existing.map((e) => [`${e.moduleType}::${e.title.trim().toLowerCase()}`, e])
  );
  const seenIds = new Set<string>();
  const seenKeys = new Set<string>();

  for (const item of incoming) {
    const resolvedId = (item.id || `${item.moduleType}-${toSlug(item.title)}`).toLowerCase();
    const compositeKey = `${item.moduleType}::${item.title.trim().toLowerCase()}`;

    if (seenIds.has(resolvedId) || seenKeys.has(compositeKey)) {
      matches.push({
        incomingTitle: item.title,
        incomingId: resolvedId,
        moduleType: item.moduleType,
        conflictType: 'within_import_batch',
      });
    } else {
      seenIds.add(resolvedId);
      seenKeys.add(compositeKey);
    }

    const dbConflict = existingById.get(resolvedId) || existingByKey.get(compositeKey);
    if (dbConflict) {
      matches.push({
        incomingTitle: item.title,
        incomingId: resolvedId,
        moduleType: item.moduleType,
        conflictType: 'existing_database',
        existingId: dbConflict.id,
      });
    }
  }

  return matches;
}

export function canPublishMonograph(monograph: DrugMonograph): {
  allowed: boolean;
  reasons: string[];
} {
  const reasons: string[] = [];
  if (!monograph.genericName.trim()) reasons.push('Generic name is required.');
  if (!monograph.drugClass.trim()) reasons.push('Drug class is required.');
  if (!monograph.reviewerName.trim()) reasons.push('Clinical reviewer name is required before publishing.');
  if (!monograph.lastReviewedDate.trim()) reasons.push('Last reviewed date is required before publishing.');

  const missing = detectMissingReferences(monograph);
  const criticalMissing = missing.filter(
    (m) => m.issue === 'no_reference' || m.issue === 'unapproved_textbook'
  );
  if (criticalMissing.length > 0) {
    reasons.push(
      `${criticalMissing.length} clinical statement(s) or item(s) lack a permitted textbook or regulatory reference.`
    );
  }

  const incompleteRegulatory = missing.filter(
    (m) =>
      m.issue === 'incomplete_citation' &&
      m.sourceType === 'regulatory_product_information'
  );
  if (incompleteRegulatory.length > 0) {
    reasons.push(
      `${incompleteRegulatory.length} regulatory citation(s) are missing source title, publisher, revision date, section number, or official source URL.`
    );
  }

  return { allowed: reasons.length === 0, reasons };
}
