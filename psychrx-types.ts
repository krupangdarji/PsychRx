/**
 * PsychRx — Clinical Psychopharmacology Toolkit
 * Exported TypeScript Interfaces & Types (synced verbatim with src/types/clinical.ts)
 *
 * Covers:
 * 1. DrugMonograph
 * 2. ClinicalStatement
 * 3. TextbookReference (TextbookCitation & PermittedTextbookRecord)
 * 4. ClinicalModuleEntry (ClinicalEntry)
 * 5. BulkImportBundle
 * 6. ReceptorActivity (ReceptorActivityItem)
 * 7. CYPProfile (CypEnzymeItem)
 * 8. IndicationSpecificDosage (ClinicalStatement alias used by DrugMonograph.indicationSpecificDosage)
 */

export type ContentStatus = 'draft' | 'pending_review' | 'verified' | 'published';

export type ClinicalSeverity = 'standard' | 'caution' | 'high_risk' | 'contraindicated';

export type ReceptorAction =
  | 'agonist'
  | 'partial_agonist'
  | 'antagonist'
  | 'inverse_agonist'
  | 'inhibitor'
  | 'modulator'
  | 'unspecified';

export type CypRole = 'substrate' | 'inhibitor' | 'inducer';

export type CypStrength =
  | 'major'
  | 'minor'
  | 'strong'
  | 'moderate'
  | 'weak'
  | 'unspecified';

export type ClinicalModuleType =
  | 'interaction'
  | 'cyp450'
  | 'receptor'
  | 'algorithm'
  | 'comorbidity'
  | 'adverse_effect'
  | 'monitoring_protocol'
  | 'deprescribing'
  | 'switching'
  | 'dose_equivalence'
  | 'special_population';

/**
 * 3. TextbookReference (statement-level and monograph-level structured citation)
 * Defined in PsychRx codebase as `TextbookCitation`.
 */
export interface TextbookCitation {
  id: string;
  textbookTitle: string;
  authorOrEditor: string;
  edition: string;
  publicationYear: string;
  chapter: string;
  section: string;
  pageNumber: string;
  verificationStatus: ContentStatus;
  reviewDate: string;
  notes?: string;
}

/** Alias matching prompt naming for structured textbook references */
export type TextbookReference = TextbookCitation;

/**
 * Library-level permitted textbook catalog record stored in Firestore `/textbooks/{textbookId}`.
 */
export interface PermittedTextbookRecord {
  id: string;
  title: string;
  shortCode: string;
  authorsOrEditors: string;
  edition: string;
  publicationYear: string;
  publisher: string;
  permitted: boolean;
  status: ContentStatus;
  notes?: string;
  updatedByUid?: string;
  createdAt?: string;
  updatedAt?: string;
}

/**
 * 2. ClinicalStatement
 * Individual textbook-paraphrased clinical statement supporting multiple references
 * and side-by-side display of conflicting textbook recommendations via `divergenceGroup`.
 */
export interface ClinicalStatement {
  id: string;
  label?: string;
  text: string;
  severity?: ClinicalSeverity;
  /** Optional group ID used when textbooks disagree so divergent recommendations render separately */
  divergenceGroup?: string;
  references: TextbookCitation[];
}

/**
 * 8. IndicationSpecificDosage
 * In PsychRx, `DrugMonograph.indicationSpecificDosage` is an array of `ClinicalStatement` objects
 * where `label` identifies the indication and `text` holds the textbook-derived dosage statement.
 */
export type IndicationSpecificDosage = ClinicalStatement;

/**
 * 6. ReceptorActivity
 * Defined in PsychRx codebase as `ReceptorActivityItem`.
 */
export interface ReceptorActivityItem {
  id: string;
  receptor: string;
  action: ReceptorAction;
  affinitySummary: string;
  /** Strictly optional verified Ki value in nM; null when not verified from textbook */
  kiNm?: number | null;
  clinicalCorrelate?: string;
  occupancyDisclaimer?: string;
  references: TextbookCitation[];
}

export type ReceptorActivity = ReceptorActivityItem;

/**
 * 7. CYPProfile
 * Defined in PsychRx codebase as `CypEnzymeItem` (stored as `cypProfile: CypEnzymeItem[]`).
 */
export interface CypEnzymeItem {
  id: string;
  enzyme: string;
  role: CypRole;
  strength: CypStrength;
  clinicalNote?: string;
  references: TextbookCitation[];
}

export type CYPProfileItem = CypEnzymeItem;
export type CYPProfile = CypEnzymeItem[];

export interface DrugInteroperability {
  antarmanDrugCode?: string;
  linkedScaleIds?: string[];
}

/**
 * 1. DrugMonograph
 * Full persisted Firestore record shape (all 36 required clinical fields + audit metadata).
 */
export interface DrugMonograph {
  id: string;
  slug: string;
  genericName: string;
  drugClass: string;
  subClass?: string;
  formulations: string[];
  mechanismOfAction: ClinicalStatement[];
  approvedIndications: ClinicalStatement[];
  offLabelIndications: ClinicalStatement[];
  indicationSpecificDosage: IndicationSpecificDosage[];
  startingDose: ClinicalStatement[];
  therapeuticDose: ClinicalStatement[];
  maximumDose: ClinicalStatement[];
  titration: ClinicalStatement[];
  pharmacokinetics: ClinicalStatement[];
  halfLife: ClinicalStatement[];
  /** Strictly optional numeric half-life (hours) for visualization only when verified */
  halfLifeHoursNumeric?: number | null;
  metabolism: ClinicalStatement[];
  activeMetabolites: ClinicalStatement[];
  receptorActivity: ReceptorActivityItem[];
  cypProfile: CypEnzymeItem[];
  commonAdverseEffects: ClinicalStatement[];
  seriousAdverseEffects: ClinicalStatement[];
  contraindications: ClinicalStatement[];
  precautions: ClinicalStatement[];
  drugInteractions: ClinicalStatement[];
  pregnancyAndLactation: ClinicalStatement[];
  pediatricConsiderations: ClinicalStatement[];
  geriatricConsiderations: ClinicalStatement[];
  renalImpairment: ClinicalStatement[];
  hepaticImpairment: ClinicalStatement[];
  cardiacConsiderations: ClinicalStatement[];
  seizureConsiderations: ClinicalStatement[];
  baselineMonitoring: ClinicalStatement[];
  followUpMonitoring: ClinicalStatement[];
  switchingConsiderations: ClinicalStatement[];
  deprescribingConsiderations: ClinicalStatement[];
  clinicalPearls: ClinicalStatement[];
  references: TextbookCitation[];
  verificationStatus: ContentStatus;
  status: ContentStatus;
  reviewerName: string;
  lastReviewedDate: string;
  version: number;
  interoperabilityCodes?: DrugInteroperability;
  createdAt?: string;
  updatedAt?: string;
  updatedByUid: string;
}

/**
 * 4. ClinicalModuleEntry
 * Defined in PsychRx codebase as `ClinicalEntry`.
 */
export interface ClinicalEntry {
  id: string;
  moduleType: ClinicalModuleType;
  title: string;
  category?: string;
  summary: string;
  severity: ClinicalSeverity;
  relatedDrugSlugs: string[];
  statements: ClinicalStatement[];
  metadata?: Record<string, unknown>;
  references: TextbookCitation[];
  status: ContentStatus;
  reviewerName: string;
  lastReviewedDate: string;
  version: number;
  createdAt?: string;
  updatedAt?: string;
  updatedByUid: string;
}

export type ClinicalModuleEntry = ClinicalEntry;

/**
 * 5. BulkImportBundle
 * Import payload accepted by PsychRx Admin Import Studio (`bulkBundleSchema`).
 */
export interface BulkImportBundle {
  schemaVersion?: string;
  drugs?: Array<Omit<DrugMonograph, 'id' | 'slug' | 'updatedByUid' | 'createdAt' | 'updatedAt'> & {
    id?: string;
    slug?: string;
  }>;
  clinicalEntries?: Array<Omit<ClinicalEntry, 'id' | 'updatedByUid' | 'createdAt' | 'updatedAt'> & {
    id?: string;
  }>;
}
