import { resolveDrugClassification } from '@/src/data/classificationRegistry';
import { NO_REFERENCED_DATA_MESSAGE } from '@/src/data/permittedTextbooks';
import {
  normalizeReceptorTarget,
  TARGET_TYPE_LABELS,
} from '@/src/data/receptorRegistry';
import { auditMonographGovernance } from '@/src/lib/completenessAudit';
import {
  formatClinicalSeverity,
  formatCypRole,
  formatCypStrength,
  formatReceptorAction,
} from '@/src/lib/clinicalFormatters';
import {
  ALL_CLINICAL_MODULE_TYPES,
  CLINICAL_MODULE_TYPE_LABELS,
} from '@/src/lib/moduleCoverage';
import {
  canPublishClinicalEntry,
  doseEquivalenceMetadataSchema,
  getClinicalEntryBlockReasons,
  getClinicalEntryCitationStats,
  isClinicalEntryClinicallyVerified,
  resolveCitationSourceType,
  switchingProtocolMetadataSchema,
  treatmentAlgorithmMetadataSchema,
  type EntryBlockReason,
  type EntryCitationStats,
} from '@/src/lib/validation';
import type {
  ClinicalEntry,
  ClinicalModuleType,
  ClinicalSeverity,
  ClinicalStatement,
  ContentStatus,
  CypEnzymeItem,
  DrugMonograph,
  ReceptorActivityItem,
  ReceptorTargetType,
  TextbookCitation,
} from '@/src/types/clinical';

/* ============================================================================
   CORE CONSTANTS & SAFETY MESSAGES
============================================================================ */

export const NO_DOCUMENTED_INTERACTION_MESSAGE =
  'No interaction documented in the current PsychRx database. This does not establish that the combination is safe.';

export const MAX_COMPARISON_MEDICATIONS = 5;
export const MIN_COMPARISON_MEDICATIONS = 2;

export type VerificationBadgeState =
  | 'clinically_verified'
  | 'published_pending_signoff'
  | 'unverified';

export type SourceAuthorityKind =
  | 'regulatory'
  | 'guideline'
  | 'textbook'
  | 'mixed'
  | 'unreferenced';

export interface VerificationSummary {
  state: VerificationBadgeState;
  label: string;
  authorityKind: SourceAuthorityKind;
  authorityLabel: string;
  reviewerName: string;
  lastReviewedDate: string;
  parentStatus: ContentStatus;
  verifiedCitationCount: number;
  totalCitationCount: number;
}

export function evaluateVerificationSummary(
  references: TextbookCitation[] | undefined,
  parent: {
    status: ContentStatus;
    reviewerName?: string;
    lastReviewedDate?: string;
  },
  itemReviewedBy?: string
): VerificationSummary {
  const refs = references || [];
  const verifiedCitationCount = refs.filter(
    (r) => r.verificationStatus === 'verified' || r.verificationStatus === 'published'
  ).length;

  let regCount = 0;
  let guideCount = 0;
  let tbCount = 0;
  for (const r of refs) {
    const type = resolveCitationSourceType(r);
    if (type === 'regulatory_product_information') {
      regCount += 1;
    } else if (type === 'clinical_guideline') {
      guideCount += 1;
    } else {
      tbCount += 1;
    }
  }

  const presentKinds = [
    regCount > 0 ? 'Regulatory' : null,
    guideCount > 0 ? 'Guideline' : null,
    tbCount > 0 ? 'Textbook' : null,
  ].filter(Boolean) as string[];

  let authorityKind: SourceAuthorityKind = 'unreferenced';
  let authorityLabel = 'Unreferenced';
  if (presentKinds.length > 1) {
    authorityKind = 'mixed';
    authorityLabel = presentKinds.join(' + ');
  } else if (regCount > 0) {
    authorityKind = 'regulatory';
    authorityLabel = 'Regulatory Prescribing Info';
  } else if (guideCount > 0) {
    authorityKind = 'guideline';
    authorityLabel = 'Clinical Guideline';
  } else if (tbCount > 0) {
    authorityKind = 'textbook';
    authorityLabel = 'Approved Textbook';
  }

  const hasParentReviewer = Boolean(
    parent.reviewerName?.trim() && parent.lastReviewedDate?.trim()
  );

  let state: VerificationBadgeState = 'unverified';
  let label = 'Unverified / Draft';

  if (parent.status === 'verified' || parent.status === 'published') {
    if (
      refs.length > 0 &&
      (verifiedCitationCount === refs.length || Boolean(itemReviewedBy?.trim())) &&
      hasParentReviewer
    ) {
      state = 'clinically_verified';
      label = parent.status === 'published' ? 'Verified & Published' : 'Clinically Verified';
    } else if (refs.length > 0 && parent.status === 'published') {
      state = 'published_pending_signoff';
      label = 'Published (Citation Sign-Off Pending)';
    } else if (parent.status === 'published') {
      state = 'unverified';
      label = 'Published (Unverified Source)';
    }
  }

  return {
    state,
    label,
    authorityKind,
    authorityLabel,
    reviewerName: parent.reviewerName || '',
    lastReviewedDate: parent.lastReviewedDate || '',
    parentStatus: parent.status,
    verifiedCitationCount,
    totalCitationCount: refs.length,
  };
}

/* ============================================================================
   CENTRAL CLINICAL KNOWLEDGE INDEX
============================================================================ */

export interface ClinicalKnowledgeEngine {
  drugs: DrugMonograph[];
  entries: ClinicalEntry[];
  drugsById: Map<string, DrugMonograph>;
  drugsBySlug: Map<string, DrugMonograph>;
  entriesByModule: Map<ClinicalModuleType, ClinicalEntry[]>;
  lookupDrug: (idOrSlug: string) => DrugMonograph | undefined;
}

export function createClinicalKnowledgeEngine(params: {
  drugs: DrugMonograph[];
  entries: ClinicalEntry[];
  includeUnpublished?: boolean;
}): ClinicalKnowledgeEngine {
  const { includeUnpublished = false } = params;
  const drugs = includeUnpublished
    ? [...params.drugs]
    : params.drugs.filter((d) => d.status === 'published');
  const entries = includeUnpublished
    ? [...params.entries]
    : params.entries.filter((e) => e.status === 'published');

  const drugsById = new Map<string, DrugMonograph>();
  const drugsBySlug = new Map<string, DrugMonograph>();
  for (const d of drugs) {
    if (d.id) drugsById.set(d.id.toLowerCase(), d);
    if (d.slug) drugsBySlug.set(d.slug.toLowerCase(), d);
  }

  const entriesByModule = new Map<ClinicalModuleType, ClinicalEntry[]>();
  for (const mt of ALL_CLINICAL_MODULE_TYPES) {
    entriesByModule.set(mt, []);
  }
  for (const e of entries) {
    const arr = entriesByModule.get(e.moduleType) || [];
    arr.push(e);
    entriesByModule.set(e.moduleType, arr);
  }

  const lookupDrug = (idOrSlug: string) => {
    const k = (idOrSlug || '').trim().toLowerCase();
    return drugsById.get(k) || drugsBySlug.get(k);
  };

  return {
    drugs,
    entries,
    drugsById,
    drugsBySlug,
    entriesByModule,
    lookupDrug,
  };
}

/* ============================================================================
   SECTION B: ADVANCED DRUG COMPARISON ENGINE (2 TO 5 MEDICATIONS, 25+ FIELDS)
============================================================================ */

export type ComparisonDomain =
  | 'all'
  | 'overview_dosing'
  | 'pharmacology'
  | 'safety'
  | 'populations'
  | 'monitoring_transitions';

export interface ComparisonCategoryDef {
  id: string;
  label: string;
  domain: Exclude<ComparisonDomain, 'all'>;
  isCore25: boolean;
  extractStatements: (d: DrugMonograph) => ClinicalStatement[];
  extractSummaryText: (d: DrugMonograph) => string;
  extractCitations: (d: DrugMonograph) => TextbookCitation[];
}

const joinStatementTexts = (items?: ClinicalStatement[]): string => {
  if (!items || items.length === 0) return NO_REFERENCED_DATA_MESSAGE;
  const txt = items
    .map((s) => (s.label ? `${s.label}: ${s.text}` : s.text))
    .filter(Boolean)
    .join(' • ');
  return txt || NO_REFERENCED_DATA_MESSAGE;
};

const collectRefs = (items?: Array<{ references?: TextbookCitation[] }>): TextbookCitation[] => {
  const seen = new Set<string>();
  const out: TextbookCitation[] = [];
  for (const item of items || []) {
    for (const r of item.references || []) {
      const k = `${r.id}|${r.textbookTitle}|${r.pageNumber}|${r.section}`;
      if (!seen.has(k)) {
        seen.add(k);
        out.push(r);
      }
    }
  }
  return out;
};

function makeStatementCategory(
  id: string,
  label: string,
  domain: Exclude<ComparisonDomain, 'all'>,
  fieldKey: keyof DrugMonograph,
  isCore25 = true
): ComparisonCategoryDef {
  return {
    id,
    label,
    domain,
    isCore25,
    extractStatements: (d) => (d[fieldKey] as ClinicalStatement[]) || [],
    extractSummaryText: (d) => joinStatementTexts(d[fieldKey] as ClinicalStatement[]),
    extractCitations: (d) => collectRefs((d[fieldKey] as ClinicalStatement[]) || []),
  };
}

export const COMPARISON_CATEGORIES: ComparisonCategoryDef[] = [
  {
    id: 'drug_class_subclass',
    label: 'Drug Class & Subclass',
    domain: 'overview_dosing',
    isCore25: true,
    extractStatements: () => [],
    extractSummaryText: (d) => {
      const cls = resolveDrugClassification(d);
      const hierarchy = [cls.primaryClass, cls.pharmacologicalSubclass].filter(Boolean).join(' / ');
      return cls.isFragmentedRawClass
        ? `${hierarchy} (Source: ${cls.rawDrugClass})`
        : hierarchy || NO_REFERENCED_DATA_MESSAGE;
    },
    extractCitations: (d) => d.references || [],
  },
  {
    id: 'formulations',
    label: 'Formulations',
    domain: 'overview_dosing',
    isCore25: false,
    extractStatements: () => [],
    extractSummaryText: (d) =>
      d.formulations?.length ? d.formulations.join(', ') : NO_REFERENCED_DATA_MESSAGE,
    extractCitations: (d) => d.references || [],
  },
  makeStatementCategory('mechanism_of_action', 'Mechanism of Action', 'pharmacology', 'mechanismOfAction'),
  makeStatementCategory('approved_indications', 'Approved Indications', 'overview_dosing', 'approvedIndications'),
  makeStatementCategory('off_label_indications', 'Off-Label Indications', 'overview_dosing', 'offLabelIndications'),
  makeStatementCategory('starting_dose', 'Starting Dose', 'overview_dosing', 'startingDose'),
  makeStatementCategory('therapeutic_dose', 'Therapeutic Dose', 'overview_dosing', 'therapeuticDose'),
  {
    id: 'maximum_dose',
    label: 'Maximum Dose',
    domain: 'overview_dosing',
    isCore25: true,
    extractStatements: (d) => [
      ...(d.maximumDose || []),
      ...(d.indicationSpecificDosage || []),
    ],
    extractSummaryText: (d) => {
      const maxTxt = joinStatementTexts(d.maximumDose);
      if (maxTxt !== NO_REFERENCED_DATA_MESSAGE) return maxTxt;
      if (d.indicationSpecificDosage?.length) {
        return `See indication-specific dosing: ${joinStatementTexts(d.indicationSpecificDosage)}`;
      }
      return NO_REFERENCED_DATA_MESSAGE;
    },
    extractCitations: (d) => collectRefs([...(d.maximumDose || []), ...(d.indicationSpecificDosage || [])]),
  },
  makeStatementCategory('titration', 'Titration Schedule', 'overview_dosing', 'titration', false),
  {
    id: 'elimination_half_life',
    label: 'Elimination Half-Life',
    domain: 'pharmacology',
    isCore25: true,
    extractStatements: (d) => d.halfLife || [],
    extractSummaryText: (d) => {
      const txt = joinStatementTexts(d.halfLife);
      if (txt !== NO_REFERENCED_DATA_MESSAGE && typeof d.halfLifeHoursNumeric === 'number') {
        return `${txt} (Numeric ref: ${d.halfLifeHoursNumeric} h)`;
      }
      return txt;
    },
    extractCitations: (d) => collectRefs(d.halfLife),
  },
  makeStatementCategory('active_metabolites', 'Active Metabolites', 'pharmacology', 'activeMetabolites'),
  makeStatementCategory('metabolism', 'Metabolism Pathway', 'pharmacology', 'metabolism', false),
  {
    id: 'receptor_activity',
    label: 'Receptor Activity',
    domain: 'pharmacology',
    isCore25: true,
    extractStatements: () => [],
    extractSummaryText: (d) =>
      d.receptorActivity?.length
        ? d.receptorActivity
            .map((r) => {
              const norm = normalizeReceptorTarget(r.receptor);
              const kiPart = typeof r.kiNm === 'number' ? `, Ki ${r.kiNm} nM` : '';
              return `${norm.canonicalName} (${formatReceptorAction(r.action)}${kiPart})`;
            })
            .join(', ')
        : NO_REFERENCED_DATA_MESSAGE,
    extractCitations: (d) => collectRefs(d.receptorActivity),
  },
  {
    id: 'cyp450_profile',
    label: 'CYP450 Profile',
    domain: 'pharmacology',
    isCore25: true,
    extractStatements: () => [],
    extractSummaryText: (d) =>
      d.cypProfile?.length
        ? d.cypProfile
            .map(
              (c) =>
                `${c.enzyme} ${formatCypRole(c.role)} (${formatCypStrength(c.strength)})`
            )
            .join(', ')
        : NO_REFERENCED_DATA_MESSAGE,
    extractCitations: (d) => collectRefs(d.cypProfile),
  },
  makeStatementCategory('common_adverse_effects', 'Common Adverse Effects', 'safety', 'commonAdverseEffects'),
  makeStatementCategory('serious_adverse_effects', 'Serious Adverse Effects', 'safety', 'seriousAdverseEffects'),
  makeStatementCategory('contraindications', 'Contraindications', 'safety', 'contraindications'),
  makeStatementCategory('precautions', 'Clinical Precautions', 'safety', 'precautions', false),
  makeStatementCategory('drug_interactions', 'Drug Interactions', 'safety', 'drugInteractions'),
  makeStatementCategory('pregnancy_and_lactation', 'Pregnancy & Lactation', 'populations', 'pregnancyAndLactation'),
  makeStatementCategory('pediatric_considerations', 'Pediatric Considerations', 'populations', 'pediatricConsiderations'),
  makeStatementCategory('geriatric_considerations', 'Geriatric Considerations', 'populations', 'geriatricConsiderations'),
  makeStatementCategory('renal_impairment', 'Renal Impairment', 'populations', 'renalImpairment'),
  makeStatementCategory('hepatic_impairment', 'Hepatic Impairment', 'populations', 'hepaticImpairment'),
  makeStatementCategory('cardiac_considerations', 'Cardiac Considerations', 'populations', 'cardiacConsiderations'),
  makeStatementCategory('seizure_considerations', 'Seizure Considerations', 'populations', 'seizureConsiderations'),
  {
    id: 'baseline_and_followup_monitoring',
    label: 'Baseline & Follow-Up Monitoring',
    domain: 'monitoring_transitions',
    isCore25: true,
    extractStatements: (d) => [
      ...(d.baselineMonitoring || []).map((s) => ({
        ...s,
        label: s.label ? `Baseline — ${s.label}` : 'Baseline Monitoring',
      })),
      ...(d.followUpMonitoring || []).map((s) => ({
        ...s,
        label: s.label ? `Follow-Up — ${s.label}` : 'Follow-Up Monitoring',
      })),
    ],
    extractSummaryText: (d) => {
      const base = d.baselineMonitoring?.map((s) => s.text).filter(Boolean).join('; ');
      const fu = d.followUpMonitoring?.map((s) => s.text).filter(Boolean).join('; ');
      const parts = [
        base ? `Baseline: ${base}` : '',
        fu ? `Follow-Up: ${fu}` : '',
      ].filter(Boolean);
      return parts.length > 0 ? parts.join(' | ') : NO_REFERENCED_DATA_MESSAGE;
    },
    extractCitations: (d) =>
      collectRefs([...(d.baselineMonitoring || []), ...(d.followUpMonitoring || [])]),
  },
  makeStatementCategory('switching_considerations', 'Switching Considerations', 'monitoring_transitions', 'switchingConsiderations'),
  makeStatementCategory('deprescribing_considerations', 'Deprescribing Considerations', 'monitoring_transitions', 'deprescribingConsiderations'),
  makeStatementCategory('clinical_pearls', 'Clinical Pearls', 'monitoring_transitions', 'clinicalPearls', false),
];

export interface EvaluatedComparisonRow {
  category: ComparisonCategoryDef;
  hasMeaningfulDifference: boolean;
  cells: Array<{
    drugId: string;
    text: string;
    isEmpty: boolean;
    statements: ClinicalStatement[];
    citations: TextbookCitation[];
    verification: VerificationSummary;
  }>;
}

export interface ComparisonReceptorMatrixRow {
  canonicalTarget: string;
  targetType: ReceptorTargetType;
  targetTypeLabel: string;
  byDrugId: Map<
    string,
    Array<{
      action: ReceptorActivityItem['action'];
      affinitySummary: string;
      kiNm?: number | null;
      references: TextbookCitation[];
    }>
  >;
}

export interface ComparisonAdverseEffectMatrixRow {
  effectId: string;
  effectLabel: string;
  byDrugId: Map<
    string,
    {
      presentSerious: boolean;
      presentCommon: boolean;
      matchedTexts: string[];
    }
  >;
}

export const ADVERSE_EFFECT_INDEX_TERMS: ReadonlyArray<{
  id: string;
  label: string;
  keywords: string[];
}> = [
  { id: 'sedation', label: 'Sedation / Somnolence', keywords: ['sedation', 'somnolence', 'drowsiness', 'sedative'] },
  { id: 'insomnia', label: 'Insomnia', keywords: ['insomnia', 'sleep disturbance', 'agitation'] },
  { id: 'weight_gain', label: 'Weight Gain', keywords: ['weight gain', 'weight increase', 'metabolic', 'obesity'] },
  { id: 'sexual_dysfunction', label: 'Sexual Dysfunction', keywords: ['sexual', 'erectile', 'libido', 'anorgasmia', 'priapism'] },
  { id: 'hyperprolactinemia', label: 'Hyperprolactinemia', keywords: ['prolactin', 'hyperprolactin', 'galactorrhea', 'amenorrhea', 'gynecomastia'] },
  { id: 'eps', label: 'Extrapyramidal Symptoms (EPS)', keywords: ['extrapyramidal', 'eps', 'dystonia', 'parkinsonism', 'rigidity', 'bradykinesia'] },
  { id: 'akathisia', label: 'Akathisia', keywords: ['akathisia', 'restlessness'] },
  { id: 'tardive_dyskinesia', label: 'Tardive Dyskinesia', keywords: ['tardive dyskinesia', 'dyskinesia', 'abnormal involuntary'] },
  { id: 'orthostatic_hypotension', label: 'Orthostatic Hypotension', keywords: ['orthostatic', 'postural hypotension', 'hypotension', 'syncope'] },
  { id: 'qt_prolongation', label: 'QT Prolongation', keywords: ['qtc', 'qt prolongation', 'torsade', 'arrhythmia'] },
  { id: 'hyponatremia', label: 'Hyponatremia / SIADH', keywords: ['hyponatremia', 'siadh', 'sodium'] },
  { id: 'anticholinergic', label: 'Anticholinergic Effects', keywords: ['anticholinergic', 'dry mouth', 'blurred vision', 'urinary retention', 'delirium'] },
  { id: 'constipation', label: 'Constipation / GI Hypomotility', keywords: ['constipation', 'ileus', 'hypomotility', 'bowel obstruction'] },
  { id: 'seizures', label: 'Seizures / Lowered Threshold', keywords: ['seizure', 'convulsion'] },
  { id: 'hepatic_toxicity', label: 'Hepatic Toxicity', keywords: ['hepatotox', 'liver failure', 'transaminase', 'hepatic injury', 'jaundice', 'hepatitis'] },
  { id: 'hematological', label: 'Hematological Adverse Effects', keywords: ['agranulocytosis', 'neutropenia', 'leukopenia', 'thrombocytopenia', 'bleeding', 'aplastic'] },
];

export function buildComparisonReport(drugs: DrugMonograph[]): {
  rows: EvaluatedComparisonRow[];
  receptorMatrix: ComparisonReceptorMatrixRow[];
  adverseEffectMatrix: ComparisonAdverseEffectMatrixRow[];
} {
  const rows: EvaluatedComparisonRow[] = COMPARISON_CATEGORIES.map((category) => {
    const cells = drugs.map((drug) => {
      const text = category.extractSummaryText(drug);
      const statements = category.extractStatements(drug);
      const citations = category.extractCitations(drug);
      const verification = evaluateVerificationSummary(citations, drug);
      return {
        drugId: drug.id,
        text,
        isEmpty: text === NO_REFERENCED_DATA_MESSAGE,
        statements,
        citations,
        verification,
      };
    });

    const nonEmptyNormalized = cells
      .filter((c) => !c.isEmpty)
      .map((c) => c.text.trim().toLowerCase());
    const distinctCount = new Set(nonEmptyNormalized).size;
    const hasPartialMissing = cells.some((c) => c.isEmpty) && cells.some((c) => !c.isEmpty);
    const hasMeaningfulDifference = distinctCount > 1 || hasPartialMissing;

    return {
      category,
      hasMeaningfulDifference,
      cells,
    };
  });

  // Receptor Comparison Matrix
  const recMap = new Map<string, ComparisonReceptorMatrixRow>();
  for (const drug of drugs) {
    for (const r of drug.receptorActivity || []) {
      const norm = normalizeReceptorTarget(r.receptor);
      const targetKey = r.canonicalTarget || norm.canonicalName;
      if (!targetKey) continue;
      let row = recMap.get(targetKey);
      if (!row) {
        row = {
          canonicalTarget: targetKey,
          targetType: r.targetType || norm.targetType,
          targetTypeLabel: TARGET_TYPE_LABELS[r.targetType || norm.targetType],
          byDrugId: new Map(),
        };
        recMap.set(targetKey, row);
      }
      const list = row.byDrugId.get(drug.id) || [];
      list.push({
        action: r.action,
        affinitySummary: r.affinitySummary,
        kiNm: r.kiNm,
        references: r.references || [],
      });
      row.byDrugId.set(drug.id, list);
    }
  }

  const receptorMatrix = Array.from(recMap.values()).sort((a, b) =>
    a.canonicalTarget.localeCompare(b.canonicalTarget)
  );

  // Side-Effect Comparison Matrix across the 16 canonical AE domains
  const adverseEffectMatrix: ComparisonAdverseEffectMatrixRow[] = ADVERSE_EFFECT_INDEX_TERMS.map(
    (term) => {
      const byDrugId = new Map<
        string,
        { presentSerious: boolean; presentCommon: boolean; matchedTexts: string[] }
      >();
      for (const drug of drugs) {
        const matchedTexts: string[] = [];
        let presentSerious = false;
        let presentCommon = false;
        for (const s of drug.seriousAdverseEffects || []) {
          const hay = `${s.label || ''} ${s.text}`.toLowerCase();
          if (term.keywords.some((kw) => hay.includes(kw))) {
            presentSerious = true;
            matchedTexts.push(`[Serious] ${s.text}`);
          }
        }
        for (const s of drug.commonAdverseEffects || []) {
          const hay = `${s.label || ''} ${s.text}`.toLowerCase();
          if (term.keywords.some((kw) => hay.includes(kw))) {
            presentCommon = true;
            matchedTexts.push(`[Common] ${s.text}`);
          }
        }
        byDrugId.set(drug.id, { presentSerious, presentCommon, matchedTexts });
      }
      return {
        effectId: term.id,
        effectLabel: term.label,
        byDrugId,
      };
    }
  ).filter((row) =>
    drugs.some((d) => {
      const cell = row.byDrugId.get(d.id);
      return cell && (cell.presentSerious || cell.presentCommon);
    })
  );

  return { rows, receptorMatrix, adverseEffectMatrix };
}

export function exportComparisonMarkdown(
  drugs: DrugMonograph[],
  rows: EvaluatedComparisonRow[]
): string {
  const header = `| Clinical Domain | ${drugs.map((d) => d.genericName).join(' | ')} |`;
  const sep = `| --- | ${drugs.map(() => '---').join(' | ')} |`;
  const body = rows.map((row) => {
    const vals = row.cells.map((c) => c.text.replace(/\|/g, '/').replace(/\n+/g, ' '));
    return `| **${row.category.label}** | ${vals.join(' | ')} |`;
  });
  return [
    `# PsychRx Medication Comparison Report`,
    `Generated: ${new Date().toISOString()}`,
    `Medications: ${drugs.map((d) => `${d.genericName} (${resolveDrugClassification(d).primaryClass})`).join(', ')}`,
    ``,
    `> **Clinical Notice:** Empty cells indicate unavailable referenced data and do not imply clinical equivalence or safety. PsychRx assigns no numerical risk scores.`,
    ``,
    header,
    sep,
    ...body,
  ].join('\n');
}

/* ============================================================================
   SECTION C: MULTI-MEDICATION DRUG INTERACTION ENGINE
============================================================================ */

export type InteractionSyndromeKey =
  | 'serotonin_toxicity'
  | 'qt_prolongation'
  | 'cyp_mediated'
  | 'cns_depression'
  | 'respiratory_depression'
  | 'anticholinergic_burden'
  | 'lithium_toxicity'
  | 'bleeding_risk'
  | 'seizure_threshold_reduction'
  | 'hypotension'
  | 'nms';

export const INTERACTION_SYNDROME_CATEGORIES: ReadonlyArray<{
  key: InteractionSyndromeKey;
  label: string;
  keywords: string[];
}> = [
  {
    key: 'serotonin_toxicity',
    label: 'Serotonin Toxicity',
    keywords: ['serotonin syndrome', 'serotonin toxicity', 'serotonergic', 'maoi'],
  },
  {
    key: 'qt_prolongation',
    label: 'QT Prolongation',
    keywords: ['qt prolongation', 'qtc', 'torsade', 'arrhythmia'],
  },
  {
    key: 'cyp_mediated',
    label: 'CYP-Mediated Interactions',
    keywords: ['cyp1a2', 'cyp2b6', 'cyp2c8', 'cyp2c9', 'cyp2c19', 'cyp2d6', 'cyp3a4', 'cyp3a5', 'cyp', 'inducer', 'inhibitor', 'ugt'],
  },
  {
    key: 'cns_depression',
    label: 'CNS Depression',
    keywords: ['cns depression', 'sedation', 'somnolence', 'sedative', 'additive cns', 'alcohol'],
  },
  {
    key: 'respiratory_depression',
    label: 'Respiratory Depression',
    keywords: ['respiratory depression', 'opioid', 'hypoventilation'],
  },
  {
    key: 'anticholinergic_burden',
    label: 'Anticholinergic Burden',
    keywords: ['anticholinergic', 'muscarinic', 'delirium', 'ileus', 'urinary retention'],
  },
  {
    key: 'lithium_toxicity',
    label: 'Lithium Toxicity',
    keywords: ['lithium', 'nsaid', 'thiazide', 'ace inhibitor', 'arb', 'renal clearance'],
  },
  {
    key: 'bleeding_risk',
    label: 'Bleeding Risk',
    keywords: ['bleeding', 'hemorrhage', 'anticoagulant', 'warfarin', 'antiplatelet', 'nsaid'],
  },
  {
    key: 'seizure_threshold_reduction',
    label: 'Seizure Threshold Reduction',
    keywords: ['seizure', 'lower seizure threshold', 'convulsion'],
  },
  {
    key: 'hypotension',
    label: 'Hypotension',
    keywords: ['hypotension', 'orthostatic', 'alpha-1', 'syncope', 'antihypertensive'],
  },
  {
    key: 'nms',
    label: 'Neuroleptic Malignant Syndrome',
    keywords: ['neuroleptic malignant', 'nms', 'dopamine blockade'],
  },
];

export type InteractionMechanismClass =
  | 'Pharmacokinetic'
  | 'Pharmacodynamic'
  | 'Pharmacokinetic + Pharmacodynamic'
  | 'Mechanism Unspecified in Source';

export interface DocumentedInteractionFinding {
  id: string;
  sourceKind: 'independent_entry' | 'direct_monograph_pair' | 'class_matched_monograph';
  drugA: DrugMonograph;
  drugB: DrugMonograph;
  title: string;
  mechanismSummary: string;
  pkPdClass: InteractionMechanismClass;
  clinicalConsequence: string;
  severity: ClinicalSeverity;
  managementGuidance: string | null;
  monitoringRequirement: string | null;
  syndromeTags: InteractionSyndromeKey[];
  references: TextbookCitation[];
  verification: VerificationSummary;
}

export interface TheoreticalInteractionOverlap {
  pairLabel: string;
  drugA: DrugMonograph;
  drugB: DrugMonograph;
  cypOverlaps: Array<{
    enzyme: string;
    drugARoles: string;
    drugBRoles: string;
    potentialDirection: string;
  }>;
  receptorOverlaps: Array<{
    canonicalTarget: string;
    drugAAction: string;
    drugBAction: string;
  }>;
}

export function classifyInteractionSyndromeKeys(text: string): InteractionSyndromeKey[] {
  const lower = text.toLowerCase();
  return INTERACTION_SYNDROME_CATEGORIES.filter((cat) =>
    cat.keywords.some((kw) => lower.includes(kw))
  ).map((cat) => cat.key);
}

export function classifyPkPdMechanism(text: string): InteractionMechanismClass {
  const lower = text.toLowerCase();
  const hasPk =
    /\bcyp|ugt|metaboli|clearance|inhibit|induc|serum concentration|plasma level|renal excretion|glucuronid/.test(
      lower
    );
  const hasPd =
    /serotonin|qtc|qt prolongation|cns depress|respiratory|anticholinergic|hypotension|seizure|nms|bleeding|additive|antagoni|agoni/.test(
      lower
    );
  if (hasPk && hasPd) return 'Pharmacokinetic + Pharmacodynamic';
  if (hasPk) return 'Pharmacokinetic';
  if (hasPd) return 'Pharmacodynamic';
  return 'Mechanism Unspecified in Source';
}

function getClassMatchKeywords(drug: DrugMonograph): string[] {
  const cls = resolveDrugClassification(drug);
  const tokens = new Set<string>();
  const addIfSpecific = (t: string) => {
    const clean = t.trim().toLowerCase();
    if (clean.length >= 4) tokens.add(clean);
  };
  addIfSpecific(cls.primaryClass);
  for (const alias of cls.searchAliases) {
    if (alias.trim().length >= 3) tokens.add(alias.trim().toLowerCase());
  }
  // Plural variants commonly found in monographs (e.g., SSRIs, MAOIs, benzodiazepines)
  for (const t of Array.from(tokens)) {
    tokens.add(`${t}s`);
  }
  return Array.from(tokens);
}

export function checkMultiDrugInteractions(
  selectedDrugs: DrugMonograph[],
  interactionEntries: ClinicalEntry[]
): {
  documented: DocumentedInteractionFinding[];
  theoretical: TheoreticalInteractionOverlap[];
  syndromeHits: InteractionSyndromeKey[];
  pairCount: number;
} {
  const documented: DocumentedInteractionFinding[] = [];
  const theoretical: TheoreticalInteractionOverlap[] = [];
  const seenFindingIds = new Set<string>();
  let pairCount = 0;

  for (let i = 0; i < selectedDrugs.length; i += 1) {
    for (let j = i + 1; j < selectedDrugs.length; j += 1) {
      pairCount += 1;
      const drugA = selectedDrugs[i];
      const drugB = selectedDrugs[j];
      const aNames = [drugA.slug.toLowerCase(), drugA.genericName.toLowerCase()];
      const bNames = [drugB.slug.toLowerCase(), drugB.genericName.toLowerCase()];
      const aClassTokens = getClassMatchKeywords(drugA);
      const bClassTokens = getClassMatchKeywords(drugB);

      // 1. Independent verified interaction ClinicalEntry pairs
      for (const entry of interactionEntries) {
        const hay = [
          entry.title,
          entry.summary,
          ...entry.relatedDrugSlugs,
          ...entry.statements.map((s) => `${s.label || ''} ${s.text}`),
        ]
          .join(' ')
          .toLowerCase();
        const matchesBoth =
          aNames.some((k) => hay.includes(k)) && bNames.some((k) => hay.includes(k));
        if (matchesBoth) {
          const allText = [entry.summary, ...entry.statements.map((s) => s.text)]
            .filter(Boolean)
            .join(' ');
          const refs = [
            ...(entry.references || []),
            ...entry.statements.flatMap((s) => s.references || []),
          ];
          const fid = `entry:${entry.id}:${drugA.id}:${drugB.id}`;
          if (!seenFindingIds.has(fid)) {
            seenFindingIds.add(fid);
            documented.push({
              id: fid,
              sourceKind: 'independent_entry',
              drugA,
              drugB,
              title: entry.title,
              mechanismSummary:
                typeof entry.metadata?.mechanism === 'string'
                  ? entry.metadata.mechanism
                  : allText.slice(0, 220),
              pkPdClass: classifyPkPdMechanism(allText),
              clinicalConsequence: allText,
              severity: entry.severity || 'standard',
              managementGuidance:
                typeof entry.metadata?.management === 'string'
                  ? entry.metadata.management
                  : null,
              monitoringRequirement:
                typeof entry.metadata?.monitoring === 'string'
                  ? entry.metadata.monitoring
                  : null,
              syndromeTags: classifyInteractionSyndromeKeys(allText),
              references: refs,
              verification: evaluateVerificationSummary(refs, entry),
            });
          }
        }
      }

      // 2. Monograph drugInteractions statements (direct drug match + explicit class match)
      const inspectDirection = (
        sourceDrug: DrugMonograph,
        targetDrug: DrugMonograph,
        targetDirectKeys: string[],
        targetClassTokens: string[]
      ) => {
        for (const stmt of sourceDrug.drugInteractions || []) {
          const hay = `${stmt.label || ''} ${stmt.text}`.toLowerCase();
          const directHit = targetDirectKeys.some((k) => hay.includes(k));
          const classHit =
            !directHit &&
            targetClassTokens.some((tok) => {
              const escaped = tok.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
              return new RegExp(`\\b${escaped}\\b`, 'i').test(hay);
            });
          if (!directHit && !classHit) continue;

          const fid = `stmt:${sourceDrug.id}:${targetDrug.id}:${stmt.id}`;
          if (seenFindingIds.has(fid)) continue;
          seenFindingIds.add(fid);

          const hasMonitoringMention = /monitor|ecg|qtc|serum|level|check|assess/i.test(stmt.text);
          const hasManageMention = /avoid|contraindicat|reduce|adjust|washout|caution|substitute|do not combine/i.test(
            stmt.text
          );

          documented.push({
            id: fid,
            sourceKind: directHit ? 'direct_monograph_pair' : 'class_matched_monograph',
            drugA: sourceDrug,
            drugB: targetDrug,
            title: `${sourceDrug.genericName} + ${targetDrug.genericName}${
              stmt.label ? ` (${stmt.label})` : ''
            }`,
            mechanismSummary: directHit
              ? `Referenced directly in ${sourceDrug.genericName} monograph`
              : `Class-level interaction notice in ${sourceDrug.genericName} monograph`,
            pkPdClass: classifyPkPdMechanism(`${stmt.label || ''} ${stmt.text}`),
            clinicalConsequence: stmt.text,
            severity: stmt.severity || 'standard',
            managementGuidance: hasManageMention
              ? `Source statement guidance: ${stmt.text}`
              : null,
            monitoringRequirement: hasMonitoringMention
              ? 'Monitoring indicated in interaction statement; inspect full monograph Monitoring section.'
              : null,
            syndromeTags: classifyInteractionSyndromeKeys(`${stmt.label || ''} ${stmt.text}`),
            references: stmt.references || [],
            verification: evaluateVerificationSummary(
              stmt.references,
              sourceDrug,
              stmt.severityReviewedBy
            ),
          });
        }
      };

      inspectDirection(drugA, drugB, bNames, bClassTokens);
      inspectDirection(drugB, drugA, aNames, aClassTokens);

      // 3. Theoretical mechanistic overlaps (STRICTLY separated from documented interactions)
      const cypMapA = new Map<string, CypEnzymeItem[]>();
      for (const c of drugA.cypProfile || []) {
        const key = c.enzyme.trim().toUpperCase();
        const arr = cypMapA.get(key) || [];
        arr.push(c);
        cypMapA.set(key, arr);
      }
      const cypOverlaps: TheoreticalInteractionOverlap['cypOverlaps'] = [];
      const seenEnzymes = new Set<string>();
      for (const cB of drugB.cypProfile || []) {
        const key = cB.enzyme.trim().toUpperCase();
        if (cypMapA.has(key) && !seenEnzymes.has(key)) {
          seenEnzymes.add(key);
          const itemsA = cypMapA.get(key) || [];
          const itemsB = (drugB.cypProfile || []).filter(
            (item) => item.enzyme.trim().toUpperCase() === key
          );
          const aPerpetrator = itemsA.some((x) => x.role === 'inhibitor' || x.role === 'inducer');
          const bSubstrate = itemsB.some((x) => x.role === 'substrate');
          const bPerpetrator = itemsB.some((x) => x.role === 'inhibitor' || x.role === 'inducer');
          const aSubstrate = itemsA.some((x) => x.role === 'substrate');
          let potentialDirection = 'Shared enzyme pathway';
          if (aPerpetrator && bSubstrate) {
            potentialDirection = `${drugA.genericName} modifier / ${drugB.genericName} substrate`;
          } else if (bPerpetrator && aSubstrate) {
            potentialDirection = `${drugB.genericName} modifier / ${drugA.genericName} substrate`;
          }
          cypOverlaps.push({
            enzyme: cB.enzyme,
            drugARoles: itemsA
              .map((x) => `${formatCypRole(x.role)} (${formatCypStrength(x.strength)})`)
              .join(', '),
            drugBRoles: itemsB
              .map((x) => `${formatCypRole(x.role)} (${formatCypStrength(x.strength)})`)
              .join(', '),
            potentialDirection,
          });
        }
      }

      const recMapA = new Map<string, ReceptorActivityItem>();
      for (const r of drugA.receptorActivity || []) {
        const canon = r.canonicalTarget || normalizeReceptorTarget(r.receptor).canonicalName;
        if (canon) recMapA.set(canon, r);
      }
      const receptorOverlaps: TheoreticalInteractionOverlap['receptorOverlaps'] = [];
      const seenTargets = new Set<string>();
      for (const rB of drugB.receptorActivity || []) {
        const canon = rB.canonicalTarget || normalizeReceptorTarget(rB.receptor).canonicalName;
        const rA = canon ? recMapA.get(canon) : undefined;
        if (rA && !seenTargets.has(canon)) {
          seenTargets.add(canon);
          receptorOverlaps.push({
            canonicalTarget: canon,
            drugAAction: formatReceptorAction(rA.action),
            drugBAction: formatReceptorAction(rB.action),
          });
        }
      }

      if (cypOverlaps.length > 0 || receptorOverlaps.length > 0) {
        theoretical.push({
          pairLabel: `${drugA.genericName} + ${drugB.genericName}`,
          drugA,
          drugB,
          cypOverlaps,
          receptorOverlaps,
        });
      }
    }
  }

  const severityOrder: Record<ClinicalSeverity, number> = {
    contraindicated: 0,
    high_risk: 1,
    caution: 2,
    standard: 3,
  };
  documented.sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity]);

  const syndromeHits = Array.from(
    new Set(documented.flatMap((d) => d.syndromeTags))
  );

  return { documented, theoretical, syndromeHits, pairCount };
}

/* ============================================================================
   SECTION D: CYP450 EXPLORER HELPERS (8 CYPS + UGT, NON-CYP DISTINCTION)
============================================================================ */

export const PHASE3_CYP_ENZYME_TABS = [
  'ALL',
  'CYP1A2',
  'CYP2B6',
  'CYP2C8',
  'CYP2C9',
  'CYP2C19',
  'CYP2D6',
  'CYP3A4',
  'CYP3A5',
  'UGT',
] as const;

export interface MedicationCypStatusSummary {
  drug: DrugMonograph;
  pathwayCount: number;
  hasNonCypAck: boolean;
  nonCypNote: string;
  hasMetabolismStatements: boolean;
  metabolismSummary: string;
  statusCategory: 'cyp_documented' | 'non_cyp_metabolism' | 'cyp_data_unavailable';
}

export function classifyMedicationCypStatuses(
  drugs: DrugMonograph[]
): MedicationCypStatusSummary[] {
  return drugs.map((drug) => {
    const pathwayCount = (drug.cypProfile || []).length;
    const nonCypAck = (drug.unsupportedSectionAcknowledgements || []).find(
      (a) => a.reason === 'non_cyp_metabolism'
    );
    const metabolismSummary = (drug.metabolism || []).map((s) => s.text).join(' ');
    const metabolismIndicatesNonCyp =
      /renal(?:ly)? excreted|unchanged in urine|non-cyp|minimal hepatic metabolism|not metabolized/i.test(
        metabolismSummary
      );
    const hasNonCypAck = Boolean(nonCypAck) || (pathwayCount === 0 && metabolismIndicatesNonCyp);

    let statusCategory: MedicationCypStatusSummary['statusCategory'] = 'cyp_data_unavailable';
    if (pathwayCount > 0) statusCategory = 'cyp_documented';
    else if (hasNonCypAck) statusCategory = 'non_cyp_metabolism';

    return {
      drug,
      pathwayCount,
      hasNonCypAck,
      nonCypNote: nonCypAck?.note || (metabolismIndicatesNonCyp ? metabolismSummary : ''),
      hasMetabolismStatements: (drug.metabolism || []).length > 0,
      metabolismSummary,
      statusCategory,
    };
  });
}

/* ============================================================================
   SECTION F: MEDICATION MONITORING PATHWAYS ENGINE
============================================================================ */

export type MonitoringPriorityCohort =
  | 'all'
  | 'lithium'
  | 'clozapine'
  | 'valproate'
  | 'carbamazepine'
  | 'lamotrigine'
  | 'antipsychotic_metabolic'
  | 'qt_prolonging';

export const MONITORING_PRIORITY_COHORTS: ReadonlyArray<{
  id: MonitoringPriorityCohort;
  label: string;
}> = [
  { id: 'all', label: 'All Medications' },
  { id: 'lithium', label: 'Lithium' },
  { id: 'clozapine', label: 'Clozapine' },
  { id: 'valproate', label: 'Valproate' },
  { id: 'carbamazepine', label: 'Carbamazepine' },
  { id: 'lamotrigine', label: 'Lamotrigine' },
  { id: 'antipsychotic_metabolic', label: 'Antipsychotic Metabolic Monitoring' },
  { id: 'qt_prolonging', label: 'QT-Prolonging Medications' },
];

export interface StructuredMonitoringPathway {
  drug: DrugMonograph;
  cohorts: MonitoringPriorityCohort[];
  baselineInvestigations: ClinicalStatement[];
  followUpInvestigations: ClinicalStatement[];
  explicitIntervalsFound: string[];
  serumConcentrationMonitoring: string[];
  actionThresholdsFound: string[];
  warningSigns: ClinicalStatement[];
  specialPopulationModifications: string[];
  authorityKind: SourceAuthorityKind;
  authorityLabel: string;
  verification: VerificationSummary;
}

export function extractStructuredMonitoringPathways(
  drugs: DrugMonograph[]
): StructuredMonitoringPathway[] {
  const out: StructuredMonitoringPathway[] = [];

  for (const drug of drugs) {
    const baseline = drug.baselineMonitoring || [];
    const followUp = drug.followUpMonitoring || [];
    if (baseline.length === 0 && followUp.length === 0) continue;

    const cohorts: MonitoringPriorityCohort[] = [];
    const nameLower = drug.genericName.toLowerCase();
    const slugLower = drug.slug.toLowerCase();
    const cls = resolveDrugClassification(drug);

    if (slugLower === 'lithium' || nameLower.includes('lithium')) cohorts.push('lithium');
    if (slugLower === 'clozapine' || nameLower.includes('clozapine')) cohorts.push('clozapine');
    if (
      slugLower.includes('valpro') ||
      nameLower.includes('valpro') ||
      nameLower.includes('divalproex')
    ) {
      cohorts.push('valproate');
    }
    if (slugLower === 'carbamazepine' || nameLower.includes('carbamazepine')) {
      cohorts.push('carbamazepine');
    }
    if (slugLower === 'lamotrigine' || nameLower.includes('lamotrigine')) {
      cohorts.push('lamotrigine');
    }
    if (cls.primaryClass === 'Antipsychotic') {
      cohorts.push('antipsychotic_metabolic');
    }

    const qtHay = [
      ...drug.cardiacConsiderations.map((s) => s.text),
      ...drug.seriousAdverseEffects.map((s) => s.text),
      ...baseline.map((s) => s.text),
      ...followUp.map((s) => s.text),
    ]
      .join(' ')
      .toLowerCase();
    if (/qtc|qt prolongation|torsade|ecg/.test(qtHay)) {
      cohorts.push('qt_prolonging');
    }

    const allMonText = [...baseline, ...followUp].map((s) => s.text);
    const intervalPattern =
      /\b(?:weekly|every \d+\s*(?:days?|weeks?|months?)|monthly|quarterly|annually|at \d+\s*(?:weeks?|months?)|baseline|day \d+|week \d+)\b/gi;
    const explicitIntervalsFound = Array.from(
      new Set(allMonText.flatMap((t) => t.match(intervalPattern) || []))
    ).slice(0, 8);

    const serumConcentrationMonitoring = allMonText.filter((t) =>
      /serum|plasma|trough|level|meq\/l|mmol\/l|mcg\/ml|ng\/ml|concentration/i.test(t)
    );

    const actionThresholdsFound = [...baseline, ...followUp, ...(drug.precautions || [])]
      .map((s) => s.text)
      .filter((t) =>
        /discontinue|hold|withhold|stop|threshold|anc|neutropenia|qtc\s*[>≥]|creatinine|transaminase|ast\/alt|rash/i.test(
          t
        )
      )
      .slice(0, 4);

    const warningSigns = (drug.seriousAdverseEffects || []).slice(0, 4);

    const specialPopulationModifications: string[] = [];
    if (drug.renalImpairment?.length) {
      specialPopulationModifications.push(`Renal: ${drug.renalImpairment[0].text}`);
    }
    if (drug.hepaticImpairment?.length) {
      specialPopulationModifications.push(`Hepatic: ${drug.hepaticImpairment[0].text}`);
    }
    if (drug.geriatricConsiderations?.length) {
      specialPopulationModifications.push(`Older adults: ${drug.geriatricConsiderations[0].text}`);
    }
    if (drug.pregnancyAndLactation?.length) {
      specialPopulationModifications.push(
        `Pregnancy/Lactation: ${drug.pregnancyAndLactation[0].text}`
      );
    }

    const refs = collectRefs([...baseline, ...followUp]);
    const verification = evaluateVerificationSummary(refs, drug);

    out.push({
      drug,
      cohorts,
      baselineInvestigations: baseline,
      followUpInvestigations: followUp,
      explicitIntervalsFound,
      serumConcentrationMonitoring,
      actionThresholdsFound,
      warningSigns,
      specialPopulationModifications,
      authorityKind: verification.authorityKind,
      authorityLabel:
        verification.authorityKind === 'regulatory'
          ? 'Mandatory Regulatory Monitoring'
          : verification.authorityKind === 'mixed'
            ? 'Regulatory + Textbook Monitoring'
            : verification.authorityKind === 'textbook'
              ? 'Textbook-Recommended Monitoring'
              : 'Unreferenced',
      verification,
    });
  }

  return out;
}

/* ============================================================================
   SECTION G & H: SPECIAL POPULATIONS (6 CATEGORIES) & COMORBIDITIES (15)
============================================================================ */

export type SpecialPopulationCategory =
  | 'pregnancy'
  | 'lactation'
  | 'pediatric'
  | 'geriatric'
  | 'renal'
  | 'hepatic';

export const SPECIAL_POPULATION_CATEGORIES: ReadonlyArray<{
  id: SpecialPopulationCategory;
  label: string;
  keywords: string[];
}> = [
  { id: 'pregnancy', label: 'Pregnancy', keywords: ['pregnan', 'teratogen', 'trimester', 'fetal', 'neonatal', 'congenital', 'perinatal'] },
  { id: 'lactation', label: 'Lactation', keywords: ['lactation', 'breastfeed', 'breast milk', 'nursing', 'milk', 'infant exposure'] },
  { id: 'pediatric', label: 'Children & Adolescents', keywords: ['pediatric', 'child', 'adolescent', 'youth'] },
  { id: 'geriatric', label: 'Older Adults', keywords: ['geriatric', 'elderly', 'older adult', 'dementia'] },
  { id: 'renal', label: 'Renal Impairment', keywords: ['renal', 'kidney', 'creatinine', 'egfr', 'dialysis'] },
  { id: 'hepatic', label: 'Hepatic Impairment', keywords: ['hepatic', 'liver', 'cirrhosis', 'child-pugh', 'transaminase'] },
];

export function extractDrugStatementsForSpecialPopulation(
  drug: DrugMonograph,
  popId: SpecialPopulationCategory
): ClinicalStatement[] {
  if (popId === 'pediatric') return drug.pediatricConsiderations || [];
  if (popId === 'geriatric') return drug.geriatricConsiderations || [];
  if (popId === 'renal') return drug.renalImpairment || [];
  if (popId === 'hepatic') return drug.hepaticImpairment || [];

  const allPregLact = drug.pregnancyAndLactation || [];
  if (allPregLact.length === 0) return [];

  if (popId === 'lactation') {
    const specific = allPregLact.filter((s) =>
      /lactation|breastfeed|breast[\s-]*milk|human milk|nursing|infant/i.test(
        `${s.label || ''} ${s.text}`
      )
    );
    return specific;
  }

  // Pregnancy: include pregnancy-specific OR general perinatal statements not solely lactation
  return allPregLact.filter((s) => {
    const hay = `${s.label || ''} ${s.text}`.toLowerCase();
    const isOnlyLactation =
      /lactation|breastfeed|breast milk|nursing/.test(hay) &&
      !/pregnan|teratogen|trimester|fetal|neonatal|in utero/.test(hay);
    return !isOnlyLactation;
  });
}

export interface MedicalComorbidityConditionDef {
  id: string;
  label: string;
  keywords: string[];
  monographFields: Array<keyof DrugMonograph>;
}

export const MEDICAL_COMORBIDITY_CONDITIONS: MedicalComorbidityConditionDef[] = [
  {
    id: 'diabetes',
    label: 'Diabetes Mellitus',
    keywords: ['diabetes', 'hyperglycemia', 'glucose', 'hba1c', 'insulin', 'ketoacidosis'],
    monographFields: ['seriousAdverseEffects', 'commonAdverseEffects', 'precautions', 'baselineMonitoring', 'followUpMonitoring'],
  },
  {
    id: 'obesity',
    label: 'Obesity',
    keywords: ['obesity', 'weight gain', 'weight increase', 'bmi'],
    monographFields: ['commonAdverseEffects', 'seriousAdverseEffects', 'precautions', 'baselineMonitoring', 'followUpMonitoring'],
  },
  {
    id: 'metabolic_syndrome',
    label: 'Metabolic Syndrome',
    keywords: ['metabolic', 'dyslipidemia', 'lipid', 'triglyceride', 'cholesterol', 'glucose', 'waist'],
    monographFields: ['seriousAdverseEffects', 'commonAdverseEffects', 'precautions', 'baselineMonitoring', 'followUpMonitoring'],
  },
  {
    id: 'cardiovascular_disease',
    label: 'Cardiovascular Disease',
    keywords: ['cardiac', 'cardiovascular', 'myocarditis', 'cardiomyopathy', 'heart failure', 'coronary', 'myocardial', 'arrhythmia'],
    monographFields: ['cardiacConsiderations', 'contraindications', 'seriousAdverseEffects', 'precautions'],
  },
  {
    id: 'hypertension',
    label: 'Hypertension',
    keywords: ['hypertension', 'blood pressure', 'hypertensive crisis', 'orthostatic hypotension'],
    monographFields: ['cardiacConsiderations', 'commonAdverseEffects', 'seriousAdverseEffects', 'precautions', 'baselineMonitoring', 'followUpMonitoring'],
  },
  {
    id: 'qt_prolongation',
    label: 'QT Prolongation',
    keywords: ['qtc', 'qt prolongation', 'torsade', 'ecg'],
    monographFields: ['cardiacConsiderations', 'contraindications', 'seriousAdverseEffects', 'drugInteractions', 'baselineMonitoring'],
  },
  {
    id: 'epilepsy',
    label: 'Epilepsy / Seizure Disorders',
    keywords: ['epilepsy', 'seizure', 'convulsion', 'anticonvulsant'],
    monographFields: ['seizureConsiderations', 'contraindications', 'precautions', 'seriousAdverseEffects', 'approvedIndications'],
  },
  {
    id: 'ckd',
    label: 'Chronic Kidney Disease',
    keywords: ['renal', 'kidney', 'creatinine', 'egfr', 'dialysis'],
    monographFields: ['renalImpairment', 'contraindications', 'precautions', 'baselineMonitoring'],
  },
  {
    id: 'cld',
    label: 'Chronic Liver Disease',
    keywords: ['hepatic', 'liver', 'cirrhosis', 'child-pugh', 'hepatotox', 'transaminase'],
    monographFields: ['hepaticImpairment', 'contraindications', 'precautions', 'seriousAdverseEffects', 'baselineMonitoring'],
  },
  {
    id: 'thyroid',
    label: 'Thyroid Disorders',
    keywords: ['thyroid', 'tsh', 'hypothyroid', 'hyperthyroid'],
    monographFields: ['seriousAdverseEffects', 'commonAdverseEffects', 'precautions', 'baselineMonitoring', 'followUpMonitoring'],
  },
  {
    id: 'parkinsonism',
    label: 'Parkinsonism',
    keywords: ['parkinson', 'extrapyramidal', 'dopamine blockade', 'lewy body'],
    monographFields: ['contraindications', 'precautions', 'seriousAdverseEffects', 'commonAdverseEffects'],
  },
  {
    id: 'dementia',
    label: 'Dementia / Cognitive Vulnerability',
    keywords: ['dementia', 'dementia-related psychosis', 'cognitive', 'anticholinergic', 'delirium', 'elderly'],
    monographFields: ['geriatricConsiderations', 'contraindications', 'precautions', 'seriousAdverseEffects'],
  },
  {
    id: 'osa',
    label: 'Obstructive Sleep Apnea',
    keywords: ['sleep apnea', 'respiratory depression', 'airway', 'sedation', 'somnolence'],
    monographFields: ['precautions', 'contraindications', 'seriousAdverseEffects'],
  },
  {
    id: 'sexual_dysfunction',
    label: 'Sexual Dysfunction',
    keywords: ['sexual', 'erectile', 'libido', 'anorgasmia', 'priapism'],
    monographFields: ['commonAdverseEffects', 'seriousAdverseEffects', 'precautions'],
  },
  {
    id: 'hyperprolactinemia',
    label: 'Hyperprolactinemia',
    keywords: ['prolactin', 'hyperprolactin', 'galactorrhea', 'amenorrhea', 'gynecomastia'],
    monographFields: ['commonAdverseEffects', 'seriousAdverseEffects', 'precautions', 'followUpMonitoring'],
  },
];

export interface ComorbidityMedicationMatch {
  drug: DrugMonograph;
  matchedStatements: Array<ClinicalStatement & { sourceSection: string }>;
}

export function findMedicationsForComorbidity(
  drugs: DrugMonograph[],
  condition: MedicalComorbidityConditionDef,
  searchQuery = ''
): ComorbidityMedicationMatch[] {
  const q = searchQuery.trim().toLowerCase();
  const matches: ComorbidityMedicationMatch[] = [];

  for (const drug of drugs) {
    const matchedStatements: Array<ClinicalStatement & { sourceSection: string }> = [];
    for (const fieldKey of condition.monographFields) {
      const stmts = (drug[fieldKey] as ClinicalStatement[]) || [];
      for (const s of stmts) {
        const hay = `${s.label || ''} ${s.text}`.toLowerCase();
        // For organ-specific primary fields (renalImpairment, hepaticImpairment, cardiacConsiderations, seizureConsiderations), include all statements when condition maps directly
        const isPrimaryOrganField =
          (condition.id === 'ckd' && fieldKey === 'renalImpairment') ||
          (condition.id === 'cld' && fieldKey === 'hepaticImpairment') ||
          (condition.id === 'epilepsy' && fieldKey === 'seizureConsiderations') ||
          ((condition.id === 'cardiovascular_disease' || condition.id === 'qt_prolongation') &&
            fieldKey === 'cardiacConsiderations');

        if (isPrimaryOrganField || condition.keywords.some((kw) => hay.includes(kw))) {
          matchedStatements.push({ ...s, sourceSection: String(fieldKey) });
        }
      }
    }
    if (matchedStatements.length === 0) continue;
    if (
      q &&
      !drug.genericName.toLowerCase().includes(q) &&
      !drug.drugClass.toLowerCase().includes(q) &&
      !matchedStatements.some((s) => s.text.toLowerCase().includes(q))
    ) {
      continue;
    }
    matches.push({ drug, matchedStatements });
  }

  return matches;
}

/* ============================================================================
   SECTIONS J, K, L: STRUCTURED PROTOCOL EXTRACTORS
============================================================================ */

export type DoseEquivalenceCategory =
  | 'chlorpromazine_equivalents'
  | 'olanzapine_equivalents'
  | 'diazepam_equivalents'
  | 'antidepressant_equivalence'
  | 'oral_to_lai_conversion';

export const DOSE_EQUIVALENCE_CATEGORIES: ReadonlyArray<{
  id: DoseEquivalenceCategory;
  label: string;
}> = [
  { id: 'chlorpromazine_equivalents', label: 'Antipsychotic Chlorpromazine Equivalents' },
  { id: 'olanzapine_equivalents', label: 'Antipsychotic Olanzapine Equivalents' },
  { id: 'diazepam_equivalents', label: 'Benzodiazepine Diazepam Equivalents' },
  { id: 'antidepressant_equivalence', label: 'Antidepressant Dose Equivalence' },
  { id: 'oral_to_lai_conversion', label: 'Oral-to-LAI Conversion Protocols' },
];

export interface ParsedDoseEquivalenceRecord {
  entry: ClinicalEntry;
  isVerifiedDataset: boolean;
  datasetCategory?: DoseEquivalenceCategory;
  medicationAndFormulation?: string;
  referenceMedication?: string;
  equivalentDose?: string;
  equivalenceMethodology?: string;
  clinicalContext?: string;
  evidenceLimitations?: string;
  gateReasons: string[];
}

export function extractDoseEquivalenceRecords(
  entries: ClinicalEntry[]
): ParsedDoseEquivalenceRecord[] {
  return entries
    .filter((e) => e.moduleType === 'dose_equivalence')
    .map((entry) => {
      const parsed = doseEquivalenceMetadataSchema.safeParse(entry.metadata);
      const gate = canPublishClinicalEntry(entry);
      const isVerifiedDataset = isClinicalEntryClinicallyVerified(entry);
      return {
        entry,
        isVerifiedDataset,
        datasetCategory: parsed.success ? parsed.data.datasetCategory : undefined,
        medicationAndFormulation: parsed.success
          ? parsed.data.medicationAndFormulation
          : undefined,
        referenceMedication: parsed.success ? parsed.data.referenceMedication : undefined,
        equivalentDose: parsed.success ? parsed.data.equivalentDose : undefined,
        equivalenceMethodology: parsed.success ? parsed.data.equivalenceMethodology : undefined,
        clinicalContext: parsed.success ? parsed.data.clinicalContext : undefined,
        evidenceLimitations: parsed.success ? parsed.data.evidenceLimitations : undefined,
        gateReasons: gate.reasons,
      };
    });
}

export const SWITCHING_METHOD_LABELS: Record<string, string> = {
  direct_switch: 'Direct Switch',
  cross_taper: 'Cross-Taper',
  taper_and_switch: 'Taper & Switch',
  washout_required: 'Required Washout Period',
  formulation_transition: 'Formulation Transition',
  discontinuation_taper: 'Drug Discontinuation Taper',
  withdrawal_monitoring: 'Withdrawal Monitoring',
};

export interface ParsedSwitchingOrDeprescribingRecord {
  entry: ClinicalEntry;
  isVerifiedProtocol: boolean;
  structured: ReturnType<typeof switchingProtocolMetadataSchema.safeParse>['data'] | null;
  gateReasons: string[];
}

export function extractSwitchingProtocols(
  entries: ClinicalEntry[],
  moduleFilter: 'switching' | 'deprescribing' | 'both' = 'both'
): ParsedSwitchingOrDeprescribingRecord[] {
  return entries
    .filter((e) =>
      moduleFilter === 'both'
        ? e.moduleType === 'switching' || e.moduleType === 'deprescribing'
        : e.moduleType === moduleFilter
    )
    .map((entry) => {
      const parsed = entry.metadata
        ? switchingProtocolMetadataSchema.safeParse(entry.metadata)
        : null;
      const gate = canPublishClinicalEntry(entry);
      return {
        entry,
        isVerifiedProtocol: isClinicalEntryClinicallyVerified(entry),
        structured: parsed && parsed.success ? parsed.data : null,
        gateReasons: gate.reasons,
      };
    });
}

export const PRIORITY_ALGORITHM_DISORDERS: ReadonlyArray<string> = [
  'Schizophrenia',
  'Treatment-resistant schizophrenia',
  'Acute mania',
  'Bipolar depression',
  'Bipolar maintenance',
  'Major depressive disorder',
  'Treatment-resistant depression',
  'OCD',
  'Generalized anxiety disorder',
  'Panic disorder',
  'Catatonia',
  'Insomnia',
  'ADHD',
];

export interface ParsedTreatmentAlgorithmRecord {
  entry: ClinicalEntry;
  isVerifiedAlgorithm: boolean;
  structured: ReturnType<typeof treatmentAlgorithmMetadataSchema.safeParse>['data'] | null;
  citationStats: EntryCitationStats;
  blockReasons: EntryBlockReason[];
  gateReasons: string[];
}

export function extractTreatmentAlgorithms(
  entries: ClinicalEntry[]
): ParsedTreatmentAlgorithmRecord[] {
  return entries
    .filter((e) => e.moduleType === 'algorithm')
    .map((entry) => {
      const parsed = entry.metadata
        ? treatmentAlgorithmMetadataSchema.safeParse(entry.metadata)
        : null;
      const gate = canPublishClinicalEntry(entry);
      const citationStats = getClinicalEntryCitationStats(entry);
      const blockReasons = getClinicalEntryBlockReasons(entry);
      const isVerifiedAlgorithm =
        isClinicalEntryClinicallyVerified(entry) && Boolean(parsed && parsed.success);
      return {
        entry,
        isVerifiedAlgorithm,
        structured: parsed && parsed.success ? parsed.data : null,
        citationStats,
        blockReasons,
        gateReasons: blockReasons.length > 0 ? blockReasons.map((r) => r.detail) : gate.reasons,
      };
    });
}

/* ============================================================================
   SECTION M: MODULE INTEGRATION & GOVERNANCE REPORT GENERATOR
============================================================================ */

export interface Phase3ModuleStatusRow {
  moduleId: string;
  moduleName: string;
  linkedMedications: number;
  totalPublishedMedications: number;
  availableStatements: number;
  clinicallyVerifiedStatements: number;
  unverifiedOrPendingSignoffStatements: number;
  missingSourceDataCount: number;
  citationCoveragePct: number;
  publishedProtocols: number;
  verifiedProtocols: number;
  unresolvedSafetyCriticalIssues: number;
  unavailableFunctions: string[];
  verificationGateStatus:
    | 'operational_monograph_driven'
    | 'operational_with_gated_calculators'
    | 'awaiting_verified_datasets';
}

export interface Phase3IntegrationGovernanceReport {
  generatedAt: string;
  baselineSummary: {
    publishedMedications: number;
    draftOrNonPublicMedications: number;
    publishedClinicalEntries: number;
    totalClinicalEntries: number;
    overallSafetyCriticalUnresolvedMeds: number;
  };
  moduleRows: Phase3ModuleStatusRow[];
  verificationGateSummary: {
    publishedVsVerifiedClarification: string;
    gatedModules: string[];
    monographNestedCitationSignOffPendingCount: number;
  };
}

function summarizeFieldStatements(
  drugs: DrugMonograph[],
  extractor: (d: DrugMonograph) => ClinicalStatement[]
) {
  let available = 0;
  let fullyVerified = 0;
  let pendingOrUnverified = 0;
  let citedCount = 0;

  for (const d of drugs) {
    const stmts = extractor(d);
    for (const s of stmts) {
      available += 1;
      const refs = s.references || [];
      if (refs.length > 0) citedCount += 1;
      const ver = evaluateVerificationSummary(refs, d, s.severityReviewedBy);
      if (ver.state === 'clinically_verified') fullyVerified += 1;
      else pendingOrUnverified += 1;
    }
  }

  return {
    available,
    fullyVerified,
    pendingOrUnverified,
    citationCoveragePct: available > 0 ? Math.round((citedCount / available) * 100) : 0,
  };
}

export function buildPhase3ModuleIntegrationReport(params: {
  allDrugs: DrugMonograph[];
  publishedDrugs: DrugMonograph[];
  allEntries: ClinicalEntry[];
  publishedEntries: ClinicalEntry[];
}): Phase3IntegrationGovernanceReport {
  const { allDrugs, publishedDrugs, allEntries, publishedEntries } = params;
  const pubTotal = publishedDrugs.length;

  const audits = publishedDrugs.map((d) => ({
    drug: d,
    audit: auditMonographGovernance(d),
  }));
  const unresolvedSafetyMeds = audits.filter(
    (a) => a.audit.contentCompleteness.unacknowledgedMissingSafetyCritical.length > 0
  ).length;

  let monographPendingNestedRefs = 0;
  for (const d of publishedDrugs) {
    for (const r of d.references || []) {
      if (r.verificationStatus !== 'verified' && r.verificationStatus !== 'published') {
        monographPendingNestedRefs += 1;
      }
    }
  }

  const countPubEntries = (mt: ClinicalModuleType) =>
    publishedEntries.filter((e) => e.moduleType === mt).length;
  const countVerifiedEntries = (mt: ClinicalModuleType) =>
    publishedEntries.filter((e) => e.moduleType === mt && isClinicalEntryClinicallyVerified(e))
      .length;

  const buildMonographModuleRow = (opts: {
    moduleId: string;
    moduleName: string;
    protocolType?: ClinicalModuleType;
    drugHasData: (d: DrugMonograph) => boolean;
    stmtExtractor: (d: DrugMonograph) => ClinicalStatement[];
    safetyCountFn?: () => number;
    unavailableFunctions?: string[];
    customItemCount?: (d: DrugMonograph) => { count: number; verified: number; cited: number };
  }): Phase3ModuleStatusRow => {
    const linked = publishedDrugs.filter(opts.drugHasData).length;
    const missing = Math.max(0, pubTotal - linked);
    const pubProt = opts.protocolType ? countPubEntries(opts.protocolType) : 0;
    const verProt = opts.protocolType ? countVerifiedEntries(opts.protocolType) : 0;

    let availableStatements = 0;
    let clinicallyVerifiedStatements = 0;
    let unverifiedOrPendingSignoffStatements = 0;
    let citationCoveragePct = 0;

    if (opts.customItemCount) {
      let totalCited = 0;
      for (const d of publishedDrugs) {
        const res = opts.customItemCount(d);
        availableStatements += res.count;
        clinicallyVerifiedStatements += res.verified;
        unverifiedOrPendingSignoffStatements += Math.max(0, res.count - res.verified);
        totalCited += res.cited;
      }
      citationCoveragePct =
        availableStatements > 0 ? Math.round((totalCited / availableStatements) * 100) : 0;
    } else {
      const stats = summarizeFieldStatements(publishedDrugs, opts.stmtExtractor);
      availableStatements = stats.available;
      clinicallyVerifiedStatements = stats.fullyVerified;
      unverifiedOrPendingSignoffStatements = stats.pendingOrUnverified;
      citationCoveragePct = stats.citationCoveragePct;
    }

    return {
      moduleId: opts.moduleId,
      moduleName: opts.moduleName,
      linkedMedications: linked,
      totalPublishedMedications: pubTotal,
      availableStatements,
      clinicallyVerifiedStatements,
      unverifiedOrPendingSignoffStatements,
      missingSourceDataCount: missing,
      citationCoveragePct,
      publishedProtocols: pubProt,
      verifiedProtocols: verProt,
      unresolvedSafetyCriticalIssues: opts.safetyCountFn ? opts.safetyCountFn() : 0,
      unavailableFunctions: opts.unavailableFunctions || [],
      verificationGateStatus:
        opts.unavailableFunctions && opts.unavailableFunctions.length > 0
          ? 'operational_with_gated_calculators'
          : 'operational_monograph_driven',
    };
  };

  const eqCount = countVerifiedEntries('dose_equivalence');
  const algCount = countVerifiedEntries('algorithm');

  const moduleRows: Phase3ModuleStatusRow[] = [
    buildMonographModuleRow({
      moduleId: 'comparison',
      moduleName: 'Advanced Drug Comparison (2–5 Medications)',
      drugHasData: () => true,
      stmtExtractor: (d) => [
        ...d.mechanismOfAction,
        ...d.approvedIndications,
        ...d.startingDose,
        ...d.therapeuticDose,
        ...d.maximumDose,
        ...d.commonAdverseEffects,
        ...d.seriousAdverseEffects,
        ...d.contraindications,
        ...d.drugInteractions,
      ],
      safetyCountFn: () => unresolvedSafetyMeds,
      unavailableFunctions: ['Numerical risk scoring (prohibited by safety standard)'],
    }),
    buildMonographModuleRow({
      moduleId: 'interactions',
      moduleName: 'Drug Interaction Checker',
      protocolType: 'interaction',
      drugHasData: (d) => (d.drugInteractions?.length || 0) > 0,
      stmtExtractor: (d) => d.drugInteractions || [],
      safetyCountFn: () =>
        audits.filter((a) =>
          a.audit.contentCompleteness.missingSafetyCategories.includes('interactions')
        ).length,
      unavailableFunctions:
        countPubEntries('interaction') === 0
          ? ['Independent pairwise ClinicalEntry interaction bundles (0 published; using monograph interaction statements + CYP/receptor theoretical context)']
          : [],
    }),
    buildMonographModuleRow({
      moduleId: 'cyp450',
      moduleName: 'CYP450 Interaction Explorer',
      protocolType: 'cyp450',
      drugHasData: (d) => (d.cypProfile?.length || 0) > 0,
      stmtExtractor: () => [],
      customItemCount: (d) => {
        const items = d.cypProfile || [];
        let verified = 0;
        let cited = 0;
        for (const c of items) {
          if ((c.references || []).length > 0) cited += 1;
          if (evaluateVerificationSummary(c.references, d, c.reviewedBy).state === 'clinically_verified') {
            verified += 1;
          }
        }
        return { count: items.length, verified, cited };
      },
    }),
    buildMonographModuleRow({
      moduleId: 'receptors',
      moduleName: 'Receptor Explorer',
      protocolType: 'receptor',
      drugHasData: (d) => (d.receptorActivity?.length || 0) > 0,
      stmtExtractor: () => [],
      customItemCount: (d) => {
        const items = d.receptorActivity || [];
        let verified = 0;
        let cited = 0;
        for (const r of items) {
          if ((r.references || []).length > 0) cited += 1;
          if (evaluateVerificationSummary(r.references, d, r.reviewedBy).state === 'clinically_verified') {
            verified += 1;
          }
        }
        return { count: items.length, verified, cited };
      },
      unavailableFunctions: ['PET dose-dependent receptor occupancy curves (prohibited without verified PET datasets)'],
    }),
    buildMonographModuleRow({
      moduleId: 'monitoring',
      moduleName: 'Medication Monitoring',
      protocolType: 'monitoring_protocol',
      drugHasData: (d) =>
        (d.baselineMonitoring?.length || 0) > 0 || (d.followUpMonitoring?.length || 0) > 0,
      stmtExtractor: (d) => [...(d.baselineMonitoring || []), ...(d.followUpMonitoring || [])],
      safetyCountFn: () =>
        audits.filter((a) =>
          a.audit.contentCompleteness.missingSafetyCategories.includes('monitoring')
        ).length,
    }),
    buildMonographModuleRow({
      moduleId: 'special-populations',
      moduleName: 'Special Populations (6 Categories)',
      protocolType: 'special_population',
      drugHasData: (d) =>
        (d.pregnancyAndLactation?.length || 0) > 0 ||
        (d.pediatricConsiderations?.length || 0) > 0 ||
        (d.geriatricConsiderations?.length || 0) > 0 ||
        (d.renalImpairment?.length || 0) > 0 ||
        (d.hepaticImpairment?.length || 0) > 0,
      stmtExtractor: (d) => [
        ...(d.pregnancyAndLactation || []),
        ...(d.pediatricConsiderations || []),
        ...(d.geriatricConsiderations || []),
        ...(d.renalImpairment || []),
        ...(d.hepaticImpairment || []),
      ],
    }),
    buildMonographModuleRow({
      moduleId: 'comorbidities',
      moduleName: 'Medical Comorbidity Explorer (15 Conditions)',
      protocolType: 'comorbidity',
      drugHasData: (d) =>
        (d.renalImpairment?.length || 0) > 0 ||
        (d.hepaticImpairment?.length || 0) > 0 ||
        (d.cardiacConsiderations?.length || 0) > 0 ||
        (d.seizureConsiderations?.length || 0) > 0 ||
        (d.precautions?.length || 0) > 0,
      stmtExtractor: (d) => [
        ...(d.renalImpairment || []),
        ...(d.hepaticImpairment || []),
        ...(d.cardiacConsiderations || []),
        ...(d.seizureConsiderations || []),
      ],
    }),
    buildMonographModuleRow({
      moduleId: 'adverse-effects',
      moduleName: 'Adverse Effect Explorer (16 Categories)',
      protocolType: 'adverse_effect',
      drugHasData: (d) =>
        (d.commonAdverseEffects?.length || 0) > 0 || (d.seriousAdverseEffects?.length || 0) > 0,
      stmtExtractor: (d) => [...(d.commonAdverseEffects || []), ...(d.seriousAdverseEffects || [])],
      safetyCountFn: () =>
        audits.filter((a) =>
          a.audit.contentCompleteness.missingSafetyCategories.includes('serious_adverse_effects')
        ).length,
    }),
    buildMonographModuleRow({
      moduleId: 'switching',
      moduleName: 'Switching & Cross-Tapering',
      protocolType: 'switching',
      drugHasData: (d) => (d.switchingConsiderations?.length || 0) > 0,
      stmtExtractor: (d) => d.switchingConsiderations || [],
      unavailableFunctions:
        countVerifiedEntries('switching') === 0
          ? ['Pairwise cross-tapering schedule calculator & verified drug-pair switching tables (0 verified protocols published)']
          : [],
    }),
    buildMonographModuleRow({
      moduleId: 'deprescribing',
      moduleName: 'Deprescribing & Withdrawal',
      protocolType: 'deprescribing',
      drugHasData: (d) => (d.deprescribingConsiderations?.length || 0) > 0,
      stmtExtractor: (d) => d.deprescribingConsiderations || [],
    }),
    {
      moduleId: 'dose-equivalence',
      moduleName: 'Dose Equivalence Framework',
      linkedMedications: countPubEntries('dose_equivalence'),
      totalPublishedMedications: pubTotal,
      availableStatements: publishedEntries
        .filter((e) => e.moduleType === 'dose_equivalence')
        .reduce((s, e) => s + (e.statements?.length || 0), 0),
      clinicallyVerifiedStatements: publishedEntries
        .filter((e) => e.moduleType === 'dose_equivalence' && isClinicalEntryClinicallyVerified(e))
        .reduce((s, e) => s + (e.statements?.length || 0), 0),
      unverifiedOrPendingSignoffStatements: 0,
      missingSourceDataCount: eqCount === 0 ? 5 : 0,
      citationCoveragePct: eqCount > 0 ? 100 : 0,
      publishedProtocols: countPubEntries('dose_equivalence'),
      verifiedProtocols: eqCount,
      unresolvedSafetyCriticalIssues: 0,
      unavailableFunctions:
        eqCount === 0
          ? ['Interactive dose equivalence calculator & CPZ/OLZ/DZP/AD/LAI conversion tables (gated until verified datasets published)']
          : [],
      verificationGateStatus:
        eqCount > 0 ? 'operational_monograph_driven' : 'awaiting_verified_datasets',
    },
    {
      moduleId: 'algorithms',
      moduleName: 'Treatment Algorithm Framework (13 Priority Disorders)',
      linkedMedications: countPubEntries('algorithm'),
      totalPublishedMedications: pubTotal,
      availableStatements: publishedEntries
        .filter((e) => e.moduleType === 'algorithm')
        .reduce((s, e) => s + (e.statements?.length || 0), 0),
      clinicallyVerifiedStatements: publishedEntries
        .filter((e) => e.moduleType === 'algorithm' && isClinicalEntryClinicallyVerified(e))
        .reduce((s, e) => s + (e.statements?.length || 0), 0),
      unverifiedOrPendingSignoffStatements: 0,
      missingSourceDataCount: Math.max(0, PRIORITY_ALGORITHM_DISORDERS.length - algCount),
      citationCoveragePct: algCount > 0 ? 100 : 0,
      publishedProtocols: countPubEntries('algorithm'),
      verifiedProtocols: algCount,
      unresolvedSafetyCriticalIssues: 0,
      unavailableFunctions:
        algCount === 0
          ? ['Stepwise disorder treatment algorithms (gated until guideline-cited and reviewer-verified entries published)']
          : [],
      verificationGateStatus:
        algCount > 0 ? 'operational_monograph_driven' : 'awaiting_verified_datasets',
    },
  ];

  return {
    generatedAt: new Date().toISOString(),
    baselineSummary: {
      publishedMedications: pubTotal,
      draftOrNonPublicMedications: allDrugs.filter((d) => d.status !== 'published').length,
      publishedClinicalEntries: publishedEntries.length,
      totalClinicalEntries: allEntries.length,
      overallSafetyCriticalUnresolvedMeds: unresolvedSafetyMeds,
    },
    moduleRows,
    verificationGateSummary: {
      publishedVsVerifiedClarification:
        'Parent monograph status="published" authorizes catalog visibility, whereas actionable clinical protocols (dose equivalence, pairwise switching, disorder algorithms) and nested statement verification require complete reviewer metadata AND verified/published source citation status.',
      gatedModules: moduleRows
        .filter((r) => r.verificationGateStatus !== 'operational_monograph_driven')
        .map((r) => r.moduleName),
      monographNestedCitationSignOffPendingCount: monographPendingNestedRefs,
    },
  };
}

export function getModuleLabel(moduleType: ClinicalModuleType): string {
  return CLINICAL_MODULE_TYPE_LABELS[moduleType] || moduleType;
}
