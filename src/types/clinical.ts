export type ContentStatus = 'draft' | 'pending_review' | 'verified' | 'published';

export type ClinicalSeverity = 'standard' | 'caution' | 'high_risk' | 'contraindicated';

export type ReferenceSourceType =
  | 'textbook'
  | 'regulatory_product_information'
  | 'clinical_guideline';

export type UnsupportedSectionReason =
  | 'unsupported_in_sources'
  | 'not_applicable'
  | 'individualized_concentration_guided'
  | 'non_cyp_metabolism';

export type ReceptorTargetType = 'receptor' | 'transporter' | 'enzyme' | 'ion_channel';

export interface UnsupportedSectionAcknowledgement {
  fieldKey: string;
  reason: UnsupportedSectionReason;
  note?: string;
  acknowledgedBy: string;
  acknowledgedAt: string;
}

export interface TextbookCitation {
  id: string;
  textbookTitle: string;
  sourceType?: ReferenceSourceType;
  authorOrEditor: string;
  edition: string;
  publicationYear: string;
  chapter: string;
  section: string;
  pageNumber: string;
  publisher?: string;
  jurisdiction?: string;
  revisionDate?: string;
  officialSourceUrl?: string;
  verificationStatus: ContentStatus;
  reviewDate: string;
  verifiedBy?: string;
  notes?: string;
}

export interface ClinicalStatement {
  id: string;
  label?: string;
  text: string;
  severity?: ClinicalSeverity;
  severityReviewedBy?: string;
  severityReviewedAt?: string;
  severityReviewNote?: string;
  /** Optional group ID used when textbooks disagree so divergent recommendations render separately */
  divergenceGroup?: string;
  references: TextbookCitation[];
}

export interface ReceptorActivityItem {
  id: string;
  receptor: string;
  canonicalTarget?: string;
  targetType?: ReceptorTargetType;
  action: 'agonist' | 'partial_agonist' | 'antagonist' | 'inverse_agonist' | 'inhibitor' | 'modulator' | 'unspecified';
  affinitySummary: string;
  /** Strictly optional verified Ki value in nM; null when not verified from textbook */
  kiNm?: number | null;
  clinicalCorrelate?: string;
  occupancyDisclaimer?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  references: TextbookCitation[];
}

export interface CypEnzymeItem {
  id: string;
  enzyme: string;
  role: 'substrate' | 'inhibitor' | 'inducer';
  strength: 'major' | 'minor' | 'strong' | 'moderate' | 'weak' | 'unspecified';
  clinicalNote?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  reviewNote?: string;
  references: TextbookCitation[];
}

export interface DrugInteroperability {
  antarmanDrugCode?: string;
  linkedScaleIds?: string[];
}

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
  indicationSpecificDosage: ClinicalStatement[];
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
  unsupportedSectionAcknowledgements?: UnsupportedSectionAcknowledgement[];
  createdAt?: string;
  updatedAt?: string;
  updatedByUid: string;
}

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

export interface PermittedTextbookRecord {
  id: string;
  title: string;
  shortCode: string;
  sourceType?: ReferenceSourceType;
  authorsOrEditors: string;
  edition: string;
  publicationYear: string;
  publisher: string;
  jurisdiction?: string;
  revisionDate?: string;
  officialSourceUrl?: string;
  permitted: boolean;
  status: ContentStatus;
  notes?: string;
  updatedByUid?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface ClinicalRevision {
  id: string;
  entityType: 'drug' | 'clinical_entry' | 'textbook';
  entityId: string;
  entityTitle: string;
  version: number;
  action: 'created' | 'updated' | 'status_changed' | 'imported' | 'deleted';
  previousStatus?: string;
  newStatus?: string;
  reviewerName: string;
  reviewerUid: string;
  changeSummary: string;
  snapshot: Record<string, unknown>;
  createdAt?: string;
}

export interface UserPreferences {
  uid: string;
  displayName?: string;
  favourites: string[];
  recentlyViewed: string[];
  createdAt?: string;
  updatedAt?: string;
}

export type MonographStatementFieldKey =
  | 'mechanismOfAction'
  | 'approvedIndications'
  | 'offLabelIndications'
  | 'indicationSpecificDosage'
  | 'startingDose'
  | 'therapeuticDose'
  | 'maximumDose'
  | 'titration'
  | 'pharmacokinetics'
  | 'halfLife'
  | 'metabolism'
  | 'activeMetabolites'
  | 'commonAdverseEffects'
  | 'seriousAdverseEffects'
  | 'contraindications'
  | 'precautions'
  | 'drugInteractions'
  | 'pregnancyAndLactation'
  | 'pediatricConsiderations'
  | 'geriatricConsiderations'
  | 'renalImpairment'
  | 'hepaticImpairment'
  | 'cardiacConsiderations'
  | 'seizureConsiderations'
  | 'baselineMonitoring'
  | 'followUpMonitoring'
  | 'switchingConsiderations'
  | 'deprescribingConsiderations'
  | 'clinicalPearls';

export interface MonographFieldDefinition {
  key: MonographStatementFieldKey;
  label: string;
  section: 'overview' | 'dosing' | 'pharmacology' | 'safety' | 'populations' | 'monitoring' | 'transitions';
  highRisk?: boolean;
}

export const MONOGRAPH_STATEMENT_FIELDS: MonographFieldDefinition[] = [
  { key: 'mechanismOfAction', label: 'Mechanism of Action', section: 'overview' },
  { key: 'approvedIndications', label: 'Approved Indications', section: 'overview' },
  { key: 'offLabelIndications', label: 'Off-Label Indications', section: 'overview' },
  { key: 'indicationSpecificDosage', label: 'Indication-Specific Dosage', section: 'dosing' },
  { key: 'startingDose', label: 'Starting Dose', section: 'dosing' },
  { key: 'therapeuticDose', label: 'Therapeutic Dose', section: 'dosing' },
  { key: 'maximumDose', label: 'Maximum Dose', section: 'dosing' },
  { key: 'titration', label: 'Titration', section: 'dosing' },
  { key: 'pharmacokinetics', label: 'Pharmacokinetics', section: 'pharmacology' },
  { key: 'halfLife', label: 'Half-Life', section: 'pharmacology' },
  { key: 'metabolism', label: 'Metabolism', section: 'pharmacology' },
  { key: 'activeMetabolites', label: 'Active Metabolites', section: 'pharmacology' },
  { key: 'commonAdverseEffects', label: 'Common Adverse Effects', section: 'safety' },
  { key: 'seriousAdverseEffects', label: 'Serious Adverse Effects', section: 'safety', highRisk: true },
  { key: 'contraindications', label: 'Contraindications', section: 'safety', highRisk: true },
  { key: 'precautions', label: 'Precautions', section: 'safety' },
  { key: 'drugInteractions', label: 'Drug Interactions', section: 'safety', highRisk: true },
  { key: 'pregnancyAndLactation', label: 'Pregnancy and Lactation', section: 'populations' },
  { key: 'pediatricConsiderations', label: 'Pediatric Considerations', section: 'populations' },
  { key: 'geriatricConsiderations', label: 'Geriatric Considerations', section: 'populations' },
  { key: 'renalImpairment', label: 'Renal Impairment', section: 'populations' },
  { key: 'hepaticImpairment', label: 'Hepatic Impairment', section: 'populations' },
  { key: 'cardiacConsiderations', label: 'Cardiac Considerations', section: 'populations', highRisk: true },
  { key: 'seizureConsiderations', label: 'Seizure Considerations', section: 'populations', highRisk: true },
  { key: 'baselineMonitoring', label: 'Baseline Monitoring', section: 'monitoring' },
  { key: 'followUpMonitoring', label: 'Follow-Up Monitoring', section: 'monitoring' },
  { key: 'switchingConsiderations', label: 'Switching Considerations', section: 'transitions' },
  { key: 'deprescribingConsiderations', label: 'Deprescribing Considerations', section: 'transitions' },
  { key: 'clinicalPearls', label: 'Clinical Pearls', section: 'transitions' },
];
