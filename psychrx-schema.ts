/**
 * PsychRx — Clinical Psychopharmacology Toolkit
 * Exported Zod Validation Schemas (synced verbatim with src/lib/validation.ts)
 *
 * Covers:
 * 1. DrugMonograph (`drugMonographImportSchema`)
 * 2. ClinicalStatement (`clinicalStatementSchema`)
 * 3. TextbookReference (`textbookCitationSchema`)
 * 4. ClinicalModuleEntry (`clinicalEntryImportSchema`)
 * 5. BulkImportBundle (`bulkBundleSchema`)
 * 6. ReceptorActivity (`receptorActivitySchema`)
 * 7. CYPProfile (`cypEnzymeSchema` / `cypProfileSchema`)
 * 8. IndicationSpecificDosage (`indicationSpecificDosageItemSchema` / `indicationSpecificDosageSchema`)
 */

import { z } from 'zod';

export const contentStatusSchema = z.enum(['draft', 'pending_review', 'verified', 'published']);

export const severitySchema = z.enum(['standard', 'caution', 'high_risk', 'contraindicated']);

export const clinicalModuleTypeSchema = z.enum([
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
]);

/** 3. TextbookReference (`textbookCitationSchema`) */
export const textbookCitationSchema = z.object({
  id: z.string().min(1).max(128),
  textbookTitle: z.string().min(1, 'Textbook title is required').max(240),
  authorOrEditor: z.string().max(240).default(''),
  edition: z.string().max(60).default(''),
  publicationYear: z.string().max(20).default(''),
  chapter: z.string().max(160).default(''),
  section: z.string().max(200).default(''),
  pageNumber: z.string().max(60).default(''),
  verificationStatus: contentStatusSchema.default('draft'),
  reviewDate: z.string().max(40).default(''),
  notes: z.string().max(1000).optional(),
});

export const textbookReferenceSchema = textbookCitationSchema;

/** 2. ClinicalStatement (`clinicalStatementSchema`) */
export const clinicalStatementSchema = z.object({
  id: z.string().min(1).max(128),
  label: z.string().max(160).optional(),
  text: z.string().min(1, 'Clinical statement text cannot be empty').max(4000),
  severity: severitySchema.optional(),
  divergenceGroup: z.string().max(120).optional(),
  references: z.array(textbookCitationSchema).max(20).default([]),
});

/** 8. IndicationSpecificDosage (array of ClinicalStatement objects in DrugMonograph) */
export const indicationSpecificDosageItemSchema = clinicalStatementSchema;
export const indicationSpecificDosageSchema = z
  .array(clinicalStatementSchema)
  .max(30)
  .default([]);

/** 6. ReceptorActivity (`receptorActivitySchema`) */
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

/** 7. CYPProfile (`cypEnzymeSchema` & array `cypProfileSchema`) */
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

export const cypProfileSchema = z.array(cypEnzymeSchema).max(30).default([]);

/** 1. DrugMonograph (`drugMonographImportSchema`) */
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
  indicationSpecificDosage: indicationSpecificDosageSchema,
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
  cypProfile: cypProfileSchema,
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
});

/** 4. ClinicalModuleEntry (`clinicalEntryImportSchema`) */
export const clinicalEntryImportSchema = z.object({
  id: z
    .string()
    .min(1)
    .max(128)
    .regex(/^[a-zA-Z0-9_-]+$/)
    .optional(),
  moduleType: clinicalModuleTypeSchema,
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

export const clinicalModuleEntrySchema = clinicalEntryImportSchema;

/** 5. BulkImportBundle (`bulkBundleSchema`) */
export const bulkBundleSchema = z.object({
  schemaVersion: z.string().optional(),
  drugs: z.array(drugMonographImportSchema).max(500).optional().default([]),
  clinicalEntries: z.array(clinicalEntryImportSchema).max(500).optional().default([]),
});

export type DrugMonographInput = z.input<typeof drugMonographImportSchema>;
export type DrugMonographParsed = z.output<typeof drugMonographImportSchema>;
export type ClinicalModuleEntryInput = z.input<typeof clinicalEntryImportSchema>;
export type ClinicalModuleEntryParsed = z.output<typeof clinicalEntryImportSchema>;
export type BulkImportBundleInput = z.input<typeof bulkBundleSchema>;
export type BulkImportBundleParsed = z.output<typeof bulkBundleSchema>;
