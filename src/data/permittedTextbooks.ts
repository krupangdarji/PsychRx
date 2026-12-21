import type { PermittedTextbookRecord, ReferenceSourceType } from '@/src/types/clinical';

/**
 * Permitted psychopharmacology reference registry (approved textbooks and official regulatory prescribing information).
 * Textbook edition numbers, publication years, editors, chapters, and page numbers are intentionally
 * left empty until verified and supplied by the developer from legally accessed source material.
 */
export const PERMITTED_TEXTBOOKS_REGISTRY: PermittedTextbookRecord[] = [
  {
    id: 'stahls-essential-psychopharmacology',
    title: "Stahl's Essential Psychopharmacology",
    shortCode: 'STAHL-EP',
    sourceType: 'textbook',
    authorsOrEditors: '',
    edition: '',
    publicationYear: '',
    publisher: '',
    permitted: true,
    status: 'published',
    notes: 'Approved primary neurobiology and mechanism reference. Supply verified edition metadata prior to citing.',
  },
  {
    id: 'stahls-prescribers-guide',
    title: "Stahl's Essential Psychopharmacology: Prescriber's Guide",
    shortCode: 'STAHL-PG',
    sourceType: 'textbook',
    authorsOrEditors: '',
    edition: '',
    publicationYear: '',
    publisher: '',
    permitted: true,
    status: 'published',
    notes: 'Approved clinical prescribing guide. Supply verified edition metadata prior to citing.',
  },
  {
    id: 'maudsley-prescribing-guidelines',
    title: 'The Maudsley Prescribing Guidelines in Psychiatry',
    shortCode: 'MAUDSLEY-PG',
    sourceType: 'textbook',
    authorsOrEditors: '',
    edition: '',
    publicationYear: '',
    publisher: '',
    permitted: true,
    status: 'published',
    notes: 'Approved prescribing, switching, and special-population guideline reference.',
  },
  {
    id: 'kaplan-sadock-comprehensive',
    title: "Kaplan & Sadock's Comprehensive Textbook of Psychiatry",
    shortCode: 'KS-CTP',
    sourceType: 'textbook',
    authorsOrEditors: '',
    edition: '',
    publicationYear: '',
    publisher: '',
    permitted: true,
    status: 'published',
    notes: 'Approved comprehensive psychiatric textbook reference.',
  },
  {
    id: 'kaplan-sadock-synopsis',
    title: "Kaplan & Sadock's Synopsis of Psychiatry",
    shortCode: 'KS-SYN',
    sourceType: 'textbook',
    authorsOrEditors: '',
    edition: '',
    publicationYear: '',
    publisher: '',
    permitted: true,
    status: 'published',
    notes: 'Approved concise clinical psychiatry reference.',
  },
  {
    id: 'goodman-gilman',
    title: "Goodman & Gilman's The Pharmacological Basis of Therapeutics",
    shortCode: 'GG-PBT',
    sourceType: 'textbook',
    authorsOrEditors: '',
    edition: '',
    publicationYear: '',
    publisher: '',
    permitted: true,
    status: 'published',
    notes: 'Approved foundational pharmacology and pharmacokinetics textbook.',
  },
  {
    id: 'apa-textbook-psychopharmacology',
    title: 'The APA Publishing Textbook of Psychopharmacology',
    shortCode: 'APA-PP',
    sourceType: 'textbook',
    authorsOrEditors: '',
    edition: '',
    publicationYear: '',
    publisher: '',
    permitted: true,
    status: 'published',
    notes: 'Approved APA psychopharmacology reference.',
  },
  {
    id: 'maudsley-deprescribing-guidelines',
    title: 'The Maudsley Deprescribing Guidelines',
    shortCode: 'MAUDSLEY-DP',
    sourceType: 'textbook',
    authorsOrEditors: '',
    edition: '',
    publicationYear: '',
    publisher: '',
    permitted: true,
    status: 'published',
    notes: 'Approved tapering, withdrawal, and deprescribing textbook reference.',
  },
  {
    id: 'maudsley-physical-health-guidelines',
    title: 'The Maudsley Practice Guidelines for Physical Health Conditions in Psychiatry',
    shortCode: 'MAUDSLEY-PH',
    sourceType: 'textbook',
    authorsOrEditors: '',
    edition: '',
    publicationYear: '',
    publisher: '',
    permitted: true,
    status: 'published',
    notes: 'Approved medical comorbidity and physical health monitoring reference.',
  },
  {
    id: 'mogadon-5mg-uk-smpc',
    title: 'Mogadon 5 mg Tablets — UK Summary of Product Characteristics',
    shortCode: 'UK-SmPC-MOG5',
    sourceType: 'regulatory_product_information',
    authorsOrEditors: 'Viatris Products Limited',
    edition: '',
    publicationYear: '',
    publisher: 'Viatris Products Limited',
    jurisdiction: 'United Kingdom',
    revisionDate: '',
    officialSourceUrl: 'https://www.medicines.org.uk/emc/product/3901/smpc',
    permitted: true,
    status: 'published',
    notes:
      'Approved official regulatory product information (UK Summary of Product Characteristics). Citations require source title, publisher, revision date, document section number, and official source URL; never automatically marked clinically verified.',
  },
  {
    id: 'ips-2026-schizophrenia-cpg',
    title:
      'Clinical practice guidelines for management of schizophrenia in India: A comprehensive overview',
    shortCode: 'IPS-CPG-SCZ',
    sourceType: 'clinical_guideline',
    authorsOrEditors: 'Indian Psychiatric Society',
    edition: 'Vol. 68, Issue 1',
    publicationYear: '2026',
    publisher: 'Indian Journal of Psychiatry',
    jurisdiction: 'India',
    officialSourceUrl: 'https://doi.org/10.4103/indianjpsychiatry_1341_25',
    permitted: true,
    status: 'published',
    notes:
      'Approved clinical practice guideline (Indian Journal of Psychiatry, Volume 68, Issue 1, 2026). Citations require exact source title, journal issue, publication year, section, printed page range, and DOI URL; never automatically marked clinically verified.',
  },
  {
    id: 'ips-2026-bipolar-cpg',
    title: 'Clinical practice guidelines for the management of bipolar disorder: 2025 update',
    shortCode: 'IPS-CPG-BP',
    sourceType: 'clinical_guideline',
    authorsOrEditors: 'Indian Psychiatric Society',
    edition: 'Vol. 68, Issue 1',
    publicationYear: '2026',
    publisher: 'Indian Journal of Psychiatry',
    jurisdiction: 'India',
    officialSourceUrl: 'https://doi.org/10.4103/indianjpsychiatry_1186_25',
    permitted: true,
    status: 'published',
    notes:
      'Approved clinical practice guideline (Indian Journal of Psychiatry, Volume 68, Issue 1, 2026). Citations require exact source title, journal issue, publication year, section, printed page range, and DOI URL; never automatically marked clinically verified.',
  },
  {
    id: 'ips-2026-depression-cpg',
    title: 'Clinical practice guideline for assessment and management of depression in India',
    shortCode: 'IPS-CPG-DEP',
    sourceType: 'clinical_guideline',
    authorsOrEditors: 'Indian Psychiatric Society',
    edition: 'Vol. 68, Issue 1',
    publicationYear: '2026',
    publisher: 'Indian Journal of Psychiatry',
    jurisdiction: 'India',
    officialSourceUrl: 'https://doi.org/10.4103/indianjpsychiatry_1321_25',
    permitted: true,
    status: 'published',
    notes:
      'Approved clinical practice guideline (Indian Journal of Psychiatry, Volume 68, Issue 1, 2026). Citations require exact source title, journal issue, publication year, section, printed page range, and DOI URL; never automatically marked clinically verified.',
  },
  {
    id: 'ips-2026-ocd-cpg',
    title: 'Clinical practice guidelines for obsessive-compulsive disorder: 2025 update',
    shortCode: 'IPS-CPG-OCD',
    sourceType: 'clinical_guideline',
    authorsOrEditors: 'Indian Psychiatric Society',
    edition: 'Vol. 68, Issue 1',
    publicationYear: '2026',
    publisher: 'Indian Journal of Psychiatry',
    jurisdiction: 'India',
    officialSourceUrl: 'https://doi.org/10.4103/indianjpsychiatry_1259_25',
    permitted: true,
    status: 'published',
    notes:
      'Approved clinical practice guideline (Indian Journal of Psychiatry, Volume 68, Issue 1, 2026). Citations require exact source title, journal issue, publication year, section, printed page range, and DOI URL; never automatically marked clinically verified.',
  },
];

export const PERMITTED_TEXTBOOK_TITLES = PERMITTED_TEXTBOOKS_REGISTRY.map((t) => t.title);

export function findPermittedSource(
  title: string,
  extraSources: PermittedTextbookRecord[] = []
): PermittedTextbookRecord | undefined {
  const normalized = title.trim().toLowerCase();
  if (!normalized) return undefined;
  return [...PERMITTED_TEXTBOOKS_REGISTRY, ...extraSources].find(
    (item) => item.permitted && item.title.trim().toLowerCase() === normalized
  );
}

export function isRegulatorySourceType(sourceType?: string): boolean {
  if (!sourceType) return false;
  const normalized = sourceType.trim().toLowerCase();
  return (
    normalized === 'regulatory_product_information' ||
    normalized === 'regulatory product information'
  );
}

export function isClinicalGuidelineSourceType(sourceType?: string): boolean {
  if (!sourceType) return false;
  const normalized = sourceType.trim().toLowerCase();
  return (
    normalized === 'clinical_guideline' ||
    normalized === 'clinical guideline' ||
    normalized === 'clinical_practice_guideline' ||
    normalized === 'clinical practice guideline'
  );
}

export function formatReferenceSourceType(sourceType?: ReferenceSourceType | string): string {
  if (isRegulatorySourceType(sourceType)) return 'Regulatory product information';
  if (isClinicalGuidelineSourceType(sourceType)) return 'Clinical guideline';
  return 'Textbook';
}

export const EMPTY_STATE_MESSAGE = 'Clinical content awaiting textbook verification.';
export const PENDING_REFERENCE_MESSAGE = 'Textbook reference pending.';
export const PENDING_REGULATORY_REFERENCE_MESSAGE = 'Regulatory citation metadata pending.';
export const PENDING_GUIDELINE_REFERENCE_MESSAGE = 'Clinical guideline citation metadata pending.';
export const NO_REFERENCED_DATA_MESSAGE = 'No referenced data available';
export const VERIFIED_DATA_UNAVAILABLE_MESSAGE = 'Verified clinical data unavailable.';
export const MISSING_DATA_RISK_NOTICE =
  'Missing or unavailable clinical information does not imply absence of clinical risk.';

export const CLINICAL_DISCLAIMER =
  'PsychRx is a structured clinical reference toolkit intended for qualified psychiatrists, psychiatry residents, medical officers, and supervised medical trainees. It is not an autonomous prescribing system and does not generate patient-specific prescriptions or automatic medication change orders. All clinical decisions require independent professional judgment, complete patient assessment, and adherence to current regulatory labeling and local prescribing standards.';
