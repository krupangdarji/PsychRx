import type { PermittedTextbookRecord } from '@/src/types/clinical';

/**
 * Permitted psychopharmacology textbook registry.
 * Edition numbers, publication years, editors, chapters, and page numbers are intentionally
 * left empty until verified and supplied by the developer from legally accessed source material.
 */
export const PERMITTED_TEXTBOOKS_REGISTRY: PermittedTextbookRecord[] = [
  {
    id: 'stahls-essential-psychopharmacology',
    title: "Stahl's Essential Psychopharmacology",
    shortCode: 'STAHL-EP',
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
    authorsOrEditors: '',
    edition: '',
    publicationYear: '',
    publisher: '',
    permitted: true,
    status: 'published',
    notes: 'Approved medical comorbidity and physical health monitoring reference.',
  },
];

export const PERMITTED_TEXTBOOK_TITLES = PERMITTED_TEXTBOOKS_REGISTRY.map((t) => t.title);

export const EMPTY_STATE_MESSAGE = 'Clinical content awaiting textbook verification.';
export const PENDING_REFERENCE_MESSAGE = 'Textbook reference pending.';
export const NO_REFERENCED_DATA_MESSAGE = 'No referenced data available';
export const VERIFIED_DATA_UNAVAILABLE_MESSAGE = 'Verified clinical data unavailable.';
export const MISSING_DATA_RISK_NOTICE =
  'Missing or unavailable clinical information does not imply absence of clinical risk.';

export const CLINICAL_DISCLAIMER =
  'PsychRx is a structured clinical reference toolkit intended for qualified psychiatrists, psychiatry residents, medical officers, and supervised medical trainees. It is not an autonomous prescribing system and does not generate patient-specific prescriptions or automatic medication change orders. All clinical decisions require independent professional judgment, complete patient assessment, and adherence to current regulatory labeling and local prescribing standards.';
