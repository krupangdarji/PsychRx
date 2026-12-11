import type { ClinicalEntry, ClinicalModuleType, DrugMonograph } from '@/src/types/clinical';

/**
 * Generates an empty, schema-compliant Drug Monograph JSON template
 * containing zero clinical facts for developer-supplied textbook entry.
 */
export function createEmptyMonographTemplate(): Omit<DrugMonograph, 'updatedByUid' | 'createdAt' | 'updatedAt'> {
  return {
    id: 'template-drug-slug',
    slug: 'template-drug-slug',
    genericName: '',
    drugClass: '',
    subClass: '',
    formulations: [],
    mechanismOfAction: [],
    approvedIndications: [],
    offLabelIndications: [],
    indicationSpecificDosage: [],
    startingDose: [],
    therapeuticDose: [],
    maximumDose: [],
    titration: [],
    pharmacokinetics: [],
    halfLife: [],
    halfLifeHoursNumeric: null,
    metabolism: [],
    activeMetabolites: [],
    receptorActivity: [],
    cypProfile: [],
    commonAdverseEffects: [],
    seriousAdverseEffects: [],
    contraindications: [],
    precautions: [],
    drugInteractions: [],
    pregnancyAndLactation: [],
    pediatricConsiderations: [],
    geriatricConsiderations: [],
    renalImpairment: [],
    hepaticImpairment: [],
    cardiacConsiderations: [],
    seizureConsiderations: [],
    baselineMonitoring: [],
    followUpMonitoring: [],
    switchingConsiderations: [],
    deprescribingConsiderations: [],
    clinicalPearls: [],
    references: [
      {
        id: 'ref-1',
        textbookTitle: "Stahl's Essential Psychopharmacology: Prescriber's Guide",
        authorOrEditor: '',
        edition: '',
        publicationYear: '',
        chapter: '',
        section: '',
        pageNumber: '',
        verificationStatus: 'draft',
        reviewDate: '',
        notes: 'Replace with verified textbook citation details before review.',
      },
    ],
    verificationStatus: 'draft',
    status: 'draft',
    reviewerName: 'Dr. Krupang Darji',
    lastReviewedDate: '',
    version: 1,
    interoperabilityCodes: {
      antarmanDrugCode: '',
      linkedScaleIds: [],
    },
  };
}

export function createEmptyClinicalEntryTemplate(
  moduleType: ClinicalModuleType = 'interaction'
): Omit<ClinicalEntry, 'updatedByUid' | 'createdAt' | 'updatedAt'> {
  return {
    id: `template-${moduleType}-001`,
    moduleType,
    title: '',
    category: '',
    summary: '',
    severity: 'standard',
    relatedDrugSlugs: [],
    statements: [
      {
        id: 'stmt-1',
        label: '',
        text: '',
        severity: 'standard',
        divergenceGroup: '',
        references: [
          {
            id: 'ref-1',
            textbookTitle: 'The Maudsley Prescribing Guidelines in Psychiatry',
            authorOrEditor: '',
            edition: '',
            publicationYear: '',
            chapter: '',
            section: '',
            pageNumber: '',
            verificationStatus: 'draft',
            reviewDate: '',
          },
        ],
      },
    ],
    metadata: {},
    references: [],
    status: 'draft',
    reviewerName: 'Dr. Krupang Darji',
    lastReviewedDate: '',
    version: 1,
  };
}

export function createEmptyBulkBundleTemplate() {
  return {
    schemaVersion: '1.0.0',
    platform: 'PsychRx',
    contentPolicy: 'strict-textbook-only',
    exportedAt: new Date().toISOString(),
    interoperability: {
      compatibleWith: ['Antarman Clinic Management', 'Psychiatry Clinical Scales'],
    },
    drugs: [createEmptyMonographTemplate()],
    clinicalEntries: [createEmptyClinicalEntryTemplate('interaction')],
    textbooks: [],
  };
}
