import { z } from 'zod';
import {
  findPermittedSource,
  isClinicalGuidelineSourceType,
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
  if (
    norm === 'clinical_guideline' ||
    norm === 'clinical guideline' ||
    norm === 'clinical_practice_guideline' ||
    norm === 'clinical practice guideline'
  ) {
    return 'clinical_guideline';
  }
  if (norm === 'textbook') return 'textbook';
  return val;
}, z.enum(['textbook', 'regulatory_product_information', 'clinical_guideline']));

export const receptorTargetTypeSchema = z.enum([
  'receptor',
  'transporter',
  'enzyme',
  'ion_channel',
]);

export const unsupportedSectionAcknowledgementSchema = z.object({
  fieldKey: z.string().min(1).max(80),
  reason: z.enum([
    'unsupported_in_sources',
    'not_applicable',
    'individualized_concentration_guided',
    'non_cyp_metabolism',
  ]),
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
  verifiedBy: z.string().max(160).optional(),
  notes: z.string().max(1000).optional(),
});

export const clinicalStatementSchema = z.object({
  id: z.string().min(1).max(128),
  label: z.string().max(160).optional(),
  text: z.string().min(1, 'Clinical statement text cannot be empty').max(4000),
  severity: severitySchema.optional(),
  severityReviewedBy: z.string().max(160).optional(),
  severityReviewedAt: z.string().max(40).optional(),
  severityReviewNote: z.string().max(600).optional(),
  divergenceGroup: z.string().max(120).optional(),
  references: z.array(textbookCitationSchema).max(20).default([]),
});

export const receptorActivitySchema = z.object({
  id: z.string().min(1).max(128),
  receptor: z.string().min(1).max(80),
  canonicalTarget: z.string().max(80).optional(),
  targetType: receptorTargetTypeSchema.optional(),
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
  reviewedBy: z.string().max(160).optional(),
  reviewedAt: z.string().max(40).optional(),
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
  reviewedBy: z.string().max(160).optional(),
  reviewedAt: z.string().max(40).optional(),
  reviewNote: z.string().max(600).optional(),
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
    if (matched.sourceType === 'regulatory_product_information') {
      return 'regulatory_product_information';
    }
    if (matched.sourceType === 'clinical_guideline') {
      return 'clinical_guideline';
    }
    return 'textbook';
  }
  if (isRegulatorySourceType(citation.sourceType)) {
    return 'regulatory_product_information';
  }
  if (isClinicalGuidelineSourceType(citation.sourceType)) {
    return 'clinical_guideline';
  }
  return 'textbook';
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
  } else if (sourceType === 'clinical_guideline') {
    if (!citation.textbookTitle?.trim()) missingFields.push('source title');
    if (!citation.edition?.trim()) missingFields.push('journal issue');
    if (!citation.publicationYear?.trim()) missingFields.push('publication year');
    if (!citation.section?.trim()) missingFields.push('section');
    if (!citation.pageNumber?.trim()) missingFields.push('printed page range');
    if (!isValidOfficialSourceUrl(citation.officialSourceUrl)) {
      missingFields.push('DOI URL');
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
      detail: `Source "${ref.textbookTitle}" is not in the permitted textbook, regulatory, or clinical guideline source registry.`,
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
          : details.sourceType === 'clinical_guideline'
            ? `Clinical guideline citation "${ref.textbookTitle}" is missing ${details.missingFields.join(', ')}.`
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
        detail: 'Statement has no attached textbook, regulatory, or clinical guideline citation.',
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

export const SAFETY_CRITICAL_MONOGRAPH_FIELDS: ReadonlyArray<{
  key: keyof DrugMonograph;
  label: string;
}> = [
  { key: 'indicationSpecificDosage', label: 'Indication-Specific Dosage' },
  { key: 'startingDose', label: 'Starting Dose' },
  { key: 'therapeuticDose', label: 'Therapeutic Dose' },
  { key: 'maximumDose', label: 'Maximum Dose' },
  { key: 'titration', label: 'Titration' },
  { key: 'seriousAdverseEffects', label: 'Serious Adverse Effects' },
  { key: 'contraindications', label: 'Contraindications' },
  { key: 'drugInteractions', label: 'Drug Interactions' },
  { key: 'baselineMonitoring', label: 'Baseline Monitoring' },
  { key: 'followUpMonitoring', label: 'Follow-Up Monitoring' },
];

export function isConcentrationGuidedDosingAgent(monograph: Pick<DrugMonograph, 'genericName' | 'slug' | 'therapeuticDose' | 'metabolism' | 'indicationSpecificDosage'>): boolean {
  const hay = [
    monograph.genericName,
    monograph.slug,
    ...(monograph.therapeuticDose || []).map((s) => s.text),
    ...(monograph.indicationSpecificDosage || []).map((s) => s.text),
    ...(monograph.metabolism || []).map((s) => s.text),
  ]
    .join(' ')
    .toLowerCase();
  return (
    hay.includes('lithium') ||
    hay.includes('serum concentration') ||
    hay.includes('plasma concentration') ||
    hay.includes('meq/l') ||
    hay.includes('mmol/l') ||
    hay.includes('therapeutic drug monitoring')
  );
}

export function canPublishMonograph(
  monograph: DrugMonograph,
  options: { requireSafetyAcknowledgement?: boolean } = {}
): {
  allowed: boolean;
  reasons: string[];
  unacknowledgedSafetyFields: string[];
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

  const incompleteGuidelines = missing.filter(
    (m) =>
      m.issue === 'incomplete_citation' &&
      m.sourceType === 'clinical_guideline'
  );
  if (incompleteGuidelines.length > 0) {
    reasons.push(
      `${incompleteGuidelines.length} clinical guideline citation(s) are missing source title, journal issue, publication year, section, printed page range, or DOI URL.`
    );
  }

  const ackedKeys = new Set(
    (monograph.unsupportedSectionAcknowledgements || [])
      .filter((a) => a.fieldKey && a.acknowledgedBy?.trim() && a.acknowledgedAt?.trim())
      .map((a) => a.fieldKey)
  );
  const unacknowledgedSafetyFields: string[] = [];
  for (const field of SAFETY_CRITICAL_MONOGRAPH_FIELDS) {
    const val = monograph[field.key];
    const hasEntries =
      Array.isArray(val) &&
      val.some(
        (item) =>
          typeof item === 'object' &&
          item !== null &&
          'text' in item &&
          typeof (item as { text?: string }).text === 'string' &&
          (item as { text: string }).text.trim().length > 0
      );
    if (!hasEntries && !ackedKeys.has(String(field.key))) {
      unacknowledgedSafetyFields.push(field.label);
    }
  }

  if (options.requireSafetyAcknowledgement && unacknowledgedSafetyFields.length > 0) {
    reasons.push(
      `${unacknowledgedSafetyFields.length} unacknowledged missing safety-critical field(s): ${unacknowledgedSafetyFields.join(', ')}.`
    );
  }

  return { allowed: reasons.length === 0, reasons, unacknowledgedSafetyFields };
}

/* ============================================================================
   PHASE 3: CLINICAL ENTRY PROTOCOL METADATA & VERIFICATION GATES
============================================================================ */

export const doseEquivalenceMetadataSchema = z.object({
  datasetCategory: z.enum([
    'chlorpromazine_equivalents',
    'olanzapine_equivalents',
    'diazepam_equivalents',
    'antidepressant_equivalence',
    'oral_to_lai_conversion',
  ]),
  medicationAndFormulation: z.string().min(1).max(200),
  referenceMedication: z.string().min(1).max(160),
  equivalentDose: z.string().min(1).max(160),
  equivalenceMethodology: z.string().min(1).max(240),
  clinicalContext: z.string().max(400).optional().default(''),
  evidenceLimitations: z.string().min(1).max(1000),
});

export const switchingProtocolMetadataSchema = z.object({
  startingMedication: z.string().min(1).max(160),
  targetMedication: z.string().max(160).optional().default('Discontinuation / Taper'),
  indication: z.string().max(240).optional().default(''),
  formulation: z.string().max(160).optional().default(''),
  population: z.string().max(160).optional().default('General adult'),
  switchingMethod: z.enum([
    'direct_switch',
    'cross_taper',
    'taper_and_switch',
    'washout_required',
    'formulation_transition',
    'discontinuation_taper',
    'withdrawal_monitoring',
  ]),
  protocolSteps: z.array(z.string().min(1).max(600)).min(1).max(25),
  washoutPeriod: z.string().max(240).optional().default(''),
  contraindicationsAndExceptions: z.string().max(1000).optional().default(''),
  monitoringRequirements: z.string().max(1000).optional().default(''),
});

export const treatmentAlgorithmMetadataSchema = z.object({
  diagnosis: z.string().min(1).max(160),
  illnessPhase: z.string().min(1).max(160),
  population: z.string().min(1).max(160),
  sourceGuideline: z.string().min(1).max(240),
  guidelineEditionAndYear: z.string().min(1).max(120),
  treatmentSteps: z
    .array(
      z.object({
        stepNumber: z.number().int().positive(),
        title: z.string().min(1).max(200),
        recommendations: z.string().min(1).max(1200),
      })
    )
    .min(1)
    .max(20),
  prerequisites: z.string().max(1000).optional().default(''),
  exceptions: z.string().max(1000).optional().default(''),
  contraindications: z.string().max(1000).optional().default(''),
  monitoring: z.string().max(1000).optional().default(''),
});

export function canPublishClinicalEntry(entry: ClinicalEntry): {
  allowed: boolean;
  reasons: string[];
} {
  const reasons: string[] = [];
  if (!entry.title?.trim()) reasons.push('Entry title is required.');
  if (!entry.reviewerName?.trim()) reasons.push('Clinical reviewer name is required.');
  if (!entry.lastReviewedDate?.trim()) reasons.push('Last reviewed date is required.');

  const totalRefs =
    (entry.references?.length || 0) +
    (entry.statements || []).reduce((sum, s) => sum + (s.references?.length || 0), 0);
  if (totalRefs === 0) {
    reasons.push(
      'At least one permitted textbook, regulatory, or clinical guideline citation is required.'
    );
  }

  const refIssues = detectEntryMissingReferences(entry);
  const criticalRefIssues = refIssues.filter(
    (i) => i.issue === 'no_reference' || i.issue === 'unapproved_textbook'
  );
  if (criticalRefIssues.length > 0) {
    reasons.push(
      `${criticalRefIssues.length} statement(s) or citation(s) lack a valid permitted reference.`
    );
  }

  const incompleteGuidelineIssues = refIssues.filter(
    (i) => i.issue === 'incomplete_citation' && i.sourceType === 'clinical_guideline'
  );
  if (incompleteGuidelineIssues.length > 0) {
    reasons.push(
      `${incompleteGuidelineIssues.length} clinical guideline citation(s) are missing source title, journal issue, publication year, section, printed page range, or DOI URL.`
    );
  }

  const incompleteRegulatoryIssues = refIssues.filter(
    (i) => i.issue === 'incomplete_citation' && i.sourceType === 'regulatory_product_information'
  );
  if (incompleteRegulatoryIssues.length > 0) {
    reasons.push(
      `${incompleteRegulatoryIssues.length} regulatory citation(s) are missing source title, publisher, revision date, section number, or official source URL.`
    );
  }

  if (entry.moduleType === 'dose_equivalence') {
    const parsed = doseEquivalenceMetadataSchema.safeParse(entry.metadata);
    if (!parsed.success) {
      reasons.push(
        `Dose equivalence entry requires structured methodology metadata (${parsed.error.issues[0]?.message || 'invalid metadata'}).`
      );
    }
  } else if (entry.moduleType === 'switching' || entry.moduleType === 'deprescribing') {
    if (entry.metadata) {
      const parsed = switchingProtocolMetadataSchema.safeParse(entry.metadata);
      if (!parsed.success) {
        reasons.push(
          `Switching/deprescribing metadata incomplete (${parsed.error.issues[0]?.message || 'invalid metadata'}).`
        );
      }
    }
  } else if (entry.moduleType === 'algorithm') {
    const parsed = treatmentAlgorithmMetadataSchema.safeParse(entry.metadata);
    if (!parsed.success) {
      reasons.push(
        `Treatment algorithm requires verified guideline, edition/year, population, and step metadata (${parsed.error.issues[0]?.message || 'invalid metadata'}).`
      );
    }
  }

  return { allowed: reasons.length === 0, reasons };
}

export interface EntryCitationStats {
  entryLevelTotal: number;
  entryLevelVerified: number;
  statementLevelTotal: number;
  statementLevelVerified: number;
  total: number;
  verified: number;
  unverified: number;
  unapproved: number;
  incomplete: number;
  allVerified: boolean;
}

export function getClinicalEntryCitationStats(entry: ClinicalEntry): EntryCitationStats {
  const isVerifiedCitation = (r: TextbookCitation) =>
    r.verificationStatus === 'verified' || r.verificationStatus === 'published';

  const entryRefs = entry.references || [];
  const statementRefs = (entry.statements || []).flatMap((s) => s.references || []);
  const allRefs = [...entryRefs, ...statementRefs];

  const entryLevelVerified = entryRefs.filter(isVerifiedCitation).length;
  const statementLevelVerified = statementRefs.filter(isVerifiedCitation).length;
  const verified = entryLevelVerified + statementLevelVerified;

  let unapproved = 0;
  let incomplete = 0;
  for (const ref of allRefs) {
    const details = getCitationValidationDetails(ref);
    if (details.issues.includes('unapproved_textbook')) unapproved += 1;
    if (details.issues.includes('incomplete_citation')) incomplete += 1;
  }

  return {
    entryLevelTotal: entryRefs.length,
    entryLevelVerified,
    statementLevelTotal: statementRefs.length,
    statementLevelVerified,
    total: allRefs.length,
    verified,
    unverified: allRefs.length - verified,
    unapproved,
    incomplete,
    allVerified: allRefs.length > 0 && verified === allRefs.length,
  };
}

export type EntryBlockReasonCode =
  | 'unverified_citation'
  | 'unapproved_source'
  | 'incomplete_citation'
  | 'missing_reviewer'
  | 'missing_review_date'
  | 'no_reference'
  | 'invalid_algorithm_metadata'
  | 'invalid_module_metadata'
  | 'entry_not_verified_or_published';

export interface EntryBlockReason {
  code: EntryBlockReasonCode;
  label: string;
  detail: string;
}

export function getClinicalEntryBlockReasons(entry: ClinicalEntry): EntryBlockReason[] {
  const reasons: EntryBlockReason[] = [];
  const stats = getClinicalEntryCitationStats(entry);
  const refIssues = detectEntryMissingReferences(entry);

  if (!entry.reviewerName?.trim()) {
    reasons.push({
      code: 'missing_reviewer',
      label: 'Missing reviewer',
      detail: 'Clinical reviewer name is required.',
    });
  }
  if (!entry.lastReviewedDate?.trim()) {
    reasons.push({
      code: 'missing_review_date',
      label: 'Missing review date',
      detail: 'Last reviewed date is required.',
    });
  }

  if (stats.total === 0) {
    reasons.push({
      code: 'no_reference',
      label: 'No reference',
      detail:
        'At least one permitted textbook, regulatory, or clinical guideline citation is required.',
    });
  } else {
    const unreferencedStatements = refIssues.filter((i) => i.issue === 'no_reference').length;
    if (unreferencedStatements > 0) {
      reasons.push({
        code: 'no_reference',
        label: 'Unreferenced statement',
        detail: `${unreferencedStatements} statement(s) have no attached citation.`,
      });
    }
  }

  if (stats.unapproved > 0) {
    const firstUnapproved = refIssues.find((i) => i.issue === 'unapproved_textbook');
    reasons.push({
      code: 'unapproved_source',
      label: `Unapproved source (${stats.unapproved})`,
      detail:
        firstUnapproved?.detail ||
        `${stats.unapproved} citation(s) reference a source outside the permitted registry.`,
    });
  }

  if (stats.incomplete > 0) {
    const firstIncomplete = refIssues.find((i) => i.issue === 'incomplete_citation');
    reasons.push({
      code: 'incomplete_citation',
      label: `Incomplete citation (${stats.incomplete})`,
      detail:
        firstIncomplete?.detail ||
        `${stats.incomplete} citation(s) are missing required metadata fields.`,
    });
  }

  if (stats.total > 0 && stats.unverified > 0) {
    reasons.push({
      code: 'unverified_citation',
      label: `Unverified citation (${stats.unverified}/${stats.total})`,
      detail: `${stats.unverified} of ${stats.total} citation(s) (${stats.entryLevelTotal - stats.entryLevelVerified} entry-level, ${stats.statementLevelTotal - stats.statementLevelVerified} statement-level) are not individually verified.`,
    });
  }

  if (entry.moduleType === 'algorithm') {
    const parsed = treatmentAlgorithmMetadataSchema.safeParse(entry.metadata);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const fieldPath = issue?.path?.length ? `${issue.path.join('.')}: ` : '';
      reasons.push({
        code: 'invalid_algorithm_metadata',
        label: 'Invalid algorithm metadata',
        detail: `Algorithm metadata is incomplete or invalid (${fieldPath}${issue?.message || 'missing required structure'}).`,
      });
    }
  } else if (entry.moduleType === 'dose_equivalence') {
    const parsed = doseEquivalenceMetadataSchema.safeParse(entry.metadata);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      reasons.push({
        code: 'invalid_module_metadata',
        label: 'Invalid equivalence metadata',
        detail: `Dose equivalence metadata is incomplete (${issue?.message || 'invalid metadata'}).`,
      });
    }
  } else if (entry.moduleType === 'switching' || entry.moduleType === 'deprescribing') {
    if (entry.metadata) {
      const parsed = switchingProtocolMetadataSchema.safeParse(entry.metadata);
      if (!parsed.success) {
        const issue = parsed.error.issues[0];
        reasons.push({
          code: 'invalid_module_metadata',
          label: 'Invalid switching metadata',
          detail: `Switching/deprescribing metadata is incomplete (${issue?.message || 'invalid metadata'}).`,
        });
      }
    }
  }

  if (entry.status !== 'verified' && entry.status !== 'published') {
    reasons.push({
      code: 'entry_not_verified_or_published',
      label: `Status: ${entry.status.replace('_', ' ')}`,
      detail: 'Entry status must be verified or published to appear in clinical modules.',
    });
  }

  return reasons;
}

export function isClinicalEntryClinicallyVerified(entry: ClinicalEntry): boolean {
  const gate = canPublishClinicalEntry(entry);
  if (!gate.allowed) return false;
  if (entry.status !== 'verified' && entry.status !== 'published') return false;
  const stats = getClinicalEntryCitationStats(entry);
  return stats.allVerified;
}

