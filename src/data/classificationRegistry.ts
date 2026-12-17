import type { DrugMonograph } from '@/src/types/clinical';

export interface HierarchicalDrugClassification {
  primaryClass: string;
  pharmacologicalSubclass: string;
  therapeuticCategory: string;
  secondaryClasses: string[];
  searchAliases: string[];
  rawDrugClass: string;
  rawSubClass: string;
  isFragmentedRawClass: boolean;
}

export const PRIMARY_CLASS_ORDER = [
  'Antidepressant',
  'Antipsychotic',
  'Mood stabilizer',
  'Benzodiazepine',
  'Anxiolytic',
  'Hypnotic',
  'Anticonvulsant',
];

const ANTIPSYCHOTIC_RAW_VARIANTS = new Set([
  'antipsychotic',
  'first-generation antipsychotic',
  'second-generation antipsychotic',
  'typical antipsychotic',
  'atypical antipsychotic',
  'atypical antipsychotic combination',
]);

export function resolveDrugClassification(
  drug: Pick<DrugMonograph, 'id' | 'slug' | 'genericName' | 'drugClass' | 'subClass'>
): HierarchicalDrugClassification {
  const rawClass = (drug.drugClass || 'Unclassified').trim();
  const rawSub = (drug.subClass || '').trim();
  const lowerClass = rawClass.toLowerCase();
  const lowerSub = rawSub.toLowerCase();
  const lowerName = (drug.genericName || '').toLowerCase();

  let primaryClass = rawClass;
  let pharmacologicalSubclass = rawSub;
  let therapeuticCategory = rawClass;
  const secondaryClasses = new Set<string>();
  const searchAliases = new Set<string>([rawClass, rawSub].filter(Boolean));
  let isFragmentedRawClass = false;

  if (ANTIPSYCHOTIC_RAW_VARIANTS.has(lowerClass) || lowerClass.includes('antipsychotic')) {
    primaryClass = 'Antipsychotic';
    therapeuticCategory = 'Antipsychotic & Antimanic Agents';
    isFragmentedRawClass = lowerClass !== 'antipsychotic';
    searchAliases.add('antipsychotic');
    searchAliases.add('neuroleptic');

    if (lowerClass === 'first-generation antipsychotic' || lowerClass === 'typical antipsychotic') {
      const fgaPrefix = 'First-generation antipsychotic';
      pharmacologicalSubclass = rawSub
        ? lowerSub.includes('first-generation') || lowerSub.includes('typical')
          ? rawSub
          : `${fgaPrefix} (${rawSub})`
        : fgaPrefix;
      searchAliases.add('first-generation antipsychotic');
      searchAliases.add('typical antipsychotic');
      searchAliases.add('FGA');
    } else if (lowerClass === 'atypical antipsychotic combination') {
      pharmacologicalSubclass = rawSub
        ? `Atypical antipsychotic combination (${rawSub})`
        : 'Atypical antipsychotic combination';
      searchAliases.add('atypical antipsychotic');
      searchAliases.add('second-generation antipsychotic');
      searchAliases.add('SGA');
      searchAliases.add('combination');
    } else {
      if (lowerSub.includes('first-generation')) {
        searchAliases.add('first-generation antipsychotic');
        searchAliases.add('typical antipsychotic');
        searchAliases.add('FGA');
      } else {
        searchAliases.add('second-generation antipsychotic');
        searchAliases.add('atypical antipsychotic');
        searchAliases.add('SGA');
      }
    }

    if (
      ['aripiprazole', 'quetiapine', 'olanzapine', 'risperidone', 'lurasidone', 'cariprazine', 'asenapine', 'ziprasidone'].some(
        (n) => lowerName.includes(n)
      )
    ) {
      secondaryClasses.add('Mood stabilizer adjunct');
    }
  } else if (lowerClass === 'antidepressant') {
    primaryClass = 'Antidepressant';
    therapeuticCategory = 'Antidepressants';
    searchAliases.add('antidepressant');
    if (lowerSub.includes('ssri') || lowerSub.includes('selective serotonin')) {
      searchAliases.add('SSRI');
      searchAliases.add('Selective serotonin reuptake inhibitor');
      secondaryClasses.add('Anxiolytic (SSRI)');
    }
    if (lowerSub.includes('snri')) {
      searchAliases.add('SNRI');
      searchAliases.add('Serotonin-norepinephrine reuptake inhibitor');
    }
    if (lowerSub.includes('tricyclic')) {
      searchAliases.add('TCA');
      searchAliases.add('Tricyclic antidepressant');
    }
    if (lowerSub.includes('maoi') || lowerSub.includes('mao-a')) {
      searchAliases.add('MAOI');
      searchAliases.add('Monoamine oxidase inhibitor');
    }
  } else if (lowerClass === 'benzodiazepine') {
    primaryClass = 'Benzodiazepine';
    therapeuticCategory = 'Anxiolytics & Sedative-Hypnotics';
    searchAliases.add('benzodiazepine');
    searchAliases.add('BZD');
    secondaryClasses.add(lowerSub.includes('hypnotic') ? 'Hypnotic' : 'Anxiolytic');
  } else if (lowerClass === 'hypnotic') {
    primaryClass = 'Hypnotic';
    therapeuticCategory = 'Anxiolytics & Sedative-Hypnotics';
    searchAliases.add('hypnotic');
    searchAliases.add('sleep agent');
    if (lowerSub.includes('non-benzodiazepine')) searchAliases.add('Z-drug');
    if (lowerSub.includes('orexin')) searchAliases.add('DORA');
  } else if (lowerClass === 'anxiolytic') {
    primaryClass = 'Anxiolytic';
    therapeuticCategory = 'Anxiolytics & Sedative-Hypnotics';
    searchAliases.add('anxiolytic');
    if (lowerSub.includes('antihistamine')) secondaryClasses.add('Antihistamine');
  } else if (lowerClass === 'mood stabilizer') {
    primaryClass = 'Mood stabilizer';
    therapeuticCategory = 'Antipsychotic & Antimanic Agents';
    searchAliases.add('mood stabilizer');
    searchAliases.add('antimanic');
    if (lowerSub.includes('anticonvulsant')) secondaryClasses.add('Anticonvulsant');
  } else if (lowerClass === 'anticonvulsant') {
    primaryClass = 'Anticonvulsant';
    therapeuticCategory = 'Anticonvulsants & Gabapentinoids';
    searchAliases.add('anticonvulsant');
    if (lowerSub.includes('alpha-2-delta')) {
      searchAliases.add('gabapentinoid');
      secondaryClasses.add('Anxiolytic');
    }
  }

  return {
    primaryClass,
    pharmacologicalSubclass: pharmacologicalSubclass || rawSub || primaryClass,
    therapeuticCategory,
    secondaryClasses: Array.from(secondaryClasses),
    searchAliases: Array.from(searchAliases),
    rawDrugClass: rawClass,
    rawSubClass: rawSub,
    isFragmentedRawClass,
  };
}

export function matchesDrugClassQuery(
  drug: Pick<DrugMonograph, 'id' | 'slug' | 'genericName' | 'drugClass' | 'subClass'>,
  query: string
): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const resolved = resolveDrugClassification(drug);
  return (
    resolved.primaryClass.toLowerCase().includes(q) ||
    resolved.pharmacologicalSubclass.toLowerCase().includes(q) ||
    resolved.therapeuticCategory.toLowerCase().includes(q) ||
    resolved.secondaryClasses.some((s) => s.toLowerCase().includes(q)) ||
    resolved.searchAliases.some((a) => a.toLowerCase().includes(q))
  );
}

export interface ClassificationMigrationPreviewItem {
  drugId: string;
  genericName: string;
  currentDrugClass: string;
  currentSubClass: string;
  proposedDrugClass: string;
  proposedSubClass: string;
  therapeuticCategory: string;
}

export function previewClassificationMigration(
  drugs: DrugMonograph[]
): ClassificationMigrationPreviewItem[] {
  const items: ClassificationMigrationPreviewItem[] = [];
  for (const d of drugs) {
    const resolved = resolveDrugClassification(d);
    if (
      resolved.isFragmentedRawClass ||
      d.drugClass.trim() !== resolved.primaryClass ||
      (d.subClass || '').trim() !== resolved.pharmacologicalSubclass
    ) {
      items.push({
        drugId: d.id,
        genericName: d.genericName,
        currentDrugClass: d.drugClass,
        currentSubClass: d.subClass || '',
        proposedDrugClass: resolved.primaryClass,
        proposedSubClass: resolved.pharmacologicalSubclass,
        therapeuticCategory: resolved.therapeuticCategory,
      });
    }
  }
  return items;
}
