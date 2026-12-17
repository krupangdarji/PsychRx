import type { DrugMonograph, ReceptorTargetType } from '@/src/types/clinical';

export interface ReceptorRegistryEntry {
  canonicalName: string;
  fullName: string;
  targetType: ReceptorTargetType;
  family: string;
  aliases: string[];
}

export const TARGET_TYPE_LABELS: Record<ReceptorTargetType, string> = {
  receptor: 'Receptor',
  transporter: 'Transporter',
  enzyme: 'Enzyme',
  ion_channel: 'Ion Channel',
};

export const RECEPTOR_TERMINOLOGY_REGISTRY: ReceptorRegistryEntry[] = [
  // Dopamine Receptors
  { canonicalName: 'D1', fullName: 'Dopamine D1 receptor', targetType: 'receptor', family: 'Dopaminergic', aliases: ['d1', 'drd1', 'dopamine d1'] },
  { canonicalName: 'D2', fullName: 'Dopamine D2 receptor', targetType: 'receptor', family: 'Dopaminergic', aliases: ['d2', 'drd2', 'dopamine d2', 'd2 (postsynaptic)', 'd2 (presynaptic)', 'd2 postsynaptic', 'd2 presynaptic'] },
  { canonicalName: 'D3', fullName: 'Dopamine D3 receptor', targetType: 'receptor', family: 'Dopaminergic', aliases: ['d3', 'drd3', 'dopamine d3'] },
  { canonicalName: 'D4', fullName: 'Dopamine D4 receptor', targetType: 'receptor', family: 'Dopaminergic', aliases: ['d4', 'drd4', 'dopamine d4'] },
  { canonicalName: 'D5', fullName: 'Dopamine D5 receptor', targetType: 'receptor', family: 'Dopaminergic', aliases: ['d5', 'drd5', 'dopamine d5'] },

  // Serotonin (5-HT) Receptors
  { canonicalName: '5-HT1A', fullName: 'Serotonin 5-HT1A receptor', targetType: 'receptor', family: 'Serotonergic', aliases: ['5-ht1a', '5ht1a', '5 ht1a', 'htr1a'] },
  { canonicalName: '5-HT1B', fullName: 'Serotonin 5-HT1B receptor', targetType: 'receptor', family: 'Serotonergic', aliases: ['5-ht1b', '5ht1b', '5 ht1b', 'htr1b'] },
  { canonicalName: '5-HT1D', fullName: 'Serotonin 5-HT1D receptor', targetType: 'receptor', family: 'Serotonergic', aliases: ['5-ht1d', '5ht1d', '5 ht1d', 'htr1d'] },
  { canonicalName: '5-HT2A', fullName: 'Serotonin 5-HT2A receptor', targetType: 'receptor', family: 'Serotonergic', aliases: ['5-ht2a', '5ht2a', '5 ht2a', 'htr2a'] },
  { canonicalName: '5-HT2C', fullName: 'Serotonin 5-HT2C receptor', targetType: 'receptor', family: 'Serotonergic', aliases: ['5-ht2c', '5ht2c', '5 ht2c', 'htr2c'] },
  { canonicalName: '5-HT3', fullName: 'Serotonin 5-HT3 receptor', targetType: 'receptor', family: 'Serotonergic', aliases: ['5-ht3', '5ht3', '5 ht3', 'htr3'] },
  { canonicalName: '5-HT4', fullName: 'Serotonin 5-HT4 receptor', targetType: 'receptor', family: 'Serotonergic', aliases: ['5-ht4', '5ht4', '5 ht4', 'htr4'] },
  { canonicalName: '5-HT6', fullName: 'Serotonin 5-HT6 receptor', targetType: 'receptor', family: 'Serotonergic', aliases: ['5-ht6', '5ht6', '5 ht6', 'htr6'] },
  { canonicalName: '5-HT7', fullName: 'Serotonin 5-HT7 receptor', targetType: 'receptor', family: 'Serotonergic', aliases: ['5-ht7', '5ht7', '5 ht7', 'htr7'] },

  // Adrenergic Receptors
  { canonicalName: 'α1', fullName: 'Alpha-1 adrenergic receptor', targetType: 'receptor', family: 'Adrenergic', aliases: ['α1', 'alpha-1', 'alpha1', 'alpha 1', 'α1a', 'alpha-1a', 'α1b', 'alpha-1b', 'alpha1b'] },
  { canonicalName: 'α2', fullName: 'Alpha-2 adrenergic receptor', targetType: 'receptor', family: 'Adrenergic', aliases: ['α2', 'alpha-2', 'alpha2', 'alpha 2', 'α2a', 'alpha-2a', 'α2c', 'alpha-2c', 'alpha2c'] },
  { canonicalName: 'β1', fullName: 'Beta-1 adrenergic receptor', targetType: 'receptor', family: 'Adrenergic', aliases: ['β1', 'beta-1', 'beta1', 'beta 1'] },
  { canonicalName: 'β2', fullName: 'Beta-2 adrenergic receptor', targetType: 'receptor', family: 'Adrenergic', aliases: ['β2', 'beta-2', 'beta2', 'beta 2'] },

  // Histamine Receptors
  { canonicalName: 'H1', fullName: 'Histamine H1 receptor', targetType: 'receptor', family: 'Histaminergic', aliases: ['h1', 'hrh1', 'histamine h1'] },
  { canonicalName: 'H2', fullName: 'Histamine H2 receptor', targetType: 'receptor', family: 'Histaminergic', aliases: ['h2', 'hrh2', 'histamine h2'] },

  // Muscarinic Acetylcholine Receptors
  { canonicalName: 'M1', fullName: 'Muscarinic M1 receptor', targetType: 'receptor', family: 'Cholinergic', aliases: ['m1', 'chrm1', 'muscarinic m1'] },
  { canonicalName: 'M2', fullName: 'Muscarinic M2 receptor', targetType: 'receptor', family: 'Cholinergic', aliases: ['m2', 'chrm2', 'muscarinic m2'] },
  { canonicalName: 'M3', fullName: 'Muscarinic M3 receptor', targetType: 'receptor', family: 'Cholinergic', aliases: ['m3', 'chrm3', 'muscarinic m3'] },
  { canonicalName: 'M4', fullName: 'Muscarinic M4 receptor', targetType: 'receptor', family: 'Cholinergic', aliases: ['m4', 'chrm4', 'muscarinic m4'] },
  { canonicalName: 'M5', fullName: 'Muscarinic M5 receptor', targetType: 'receptor', family: 'Cholinergic', aliases: ['m5', 'chrm5', 'muscarinic m5'] },
  { canonicalName: 'Muscarinic', fullName: 'Muscarinic acetylcholine receptors (non-subtype specified)', targetType: 'receptor', family: 'Cholinergic', aliases: ['muscarinic', 'muscarinic receptors', 'achm'] },

  // Ion Channels / Ligand-Gated Channels
  { canonicalName: 'GABA-A', fullName: 'GABA-A receptor chloride channel complex', targetType: 'ion_channel', family: 'GABAergic', aliases: ['gaba-a', 'gabaa', 'gaba a', 'gaba-a alpha-1', 'gaba-a benzodiazepine site', 'benzodiazepine site', 'bz site'] },
  { canonicalName: 'GABA-B', fullName: 'GABA-B metabotropic receptor', targetType: 'receptor', family: 'GABAergic', aliases: ['gaba-b', 'gabab', 'gaba b'] },
  { canonicalName: 'NMDA', fullName: 'NMDA glutamate receptor channel', targetType: 'ion_channel', family: 'Glutamatergic', aliases: ['nmda', 'n-methyl-d-aspartate'] },
  { canonicalName: 'AMPA', fullName: 'AMPA glutamate receptor channel', targetType: 'ion_channel', family: 'Glutamatergic', aliases: ['ampa'] },
  { canonicalName: 'α2δ VGCC', fullName: 'Voltage-gated calcium channel alpha-2-delta subunit', targetType: 'ion_channel', family: 'Voltage-Gated Ion Channels', aliases: ['voltage-gated calcium channel alpha-2-delta', 'alpha-2-delta', 'α2δ', 'a2d'] },

  // Melatonin & Orexin Receptors
  { canonicalName: 'MT1', fullName: 'Melatonin MT1 receptor', targetType: 'receptor', family: 'Melatonergic', aliases: ['mt1', 'mtnr1a'] },
  { canonicalName: 'MT2', fullName: 'Melatonin MT2 receptor', targetType: 'receptor', family: 'Melatonergic', aliases: ['mt2', 'mtnr1b'] },
  { canonicalName: 'OX1R', fullName: 'Orexin-1 receptor', targetType: 'receptor', family: 'Orexinergic', aliases: ['ox1r', 'ox1', 'hcrtr1', 'orexin 1', 'orexin-1'] },
  { canonicalName: 'OX2R', fullName: 'Orexin-2 receptor', targetType: 'receptor', family: 'Orexinergic', aliases: ['ox2r', 'ox2', 'hcrtr2', 'orexin 2', 'orexin-2'] },

  // Monoamine Transporters
  { canonicalName: 'SERT', fullName: 'Serotonin transporter (SLC6A4)', targetType: 'transporter', family: 'Monoamine Transporters', aliases: ['sert', '5-htt', 'slc6a4', 'serotonin transporter'] },
  { canonicalName: 'NET', fullName: 'Norepinephrine transporter (SLC6A2)', targetType: 'transporter', family: 'Monoamine Transporters', aliases: ['net', 'slc6a2', 'norepinephrine transporter', 'noradrenaline transporter'] },
  { canonicalName: 'DAT', fullName: 'Dopamine transporter (SLC6A3)', targetType: 'transporter', family: 'Monoamine Transporters', aliases: ['dat', 'slc6a3', 'dopamine transporter'] },

  // Sigma / Opioid / Enzymes
  { canonicalName: 'Sigma-1', fullName: 'Sigma-1 intracellular chaperone receptor', targetType: 'receptor', family: 'Sigma', aliases: ['sigma-1', 'sigma1', 'sigma 1', 'σ1'] },
  { canonicalName: 'μ-opioid', fullName: 'Mu-opioid receptor', targetType: 'receptor', family: 'Opioid', aliases: ['μ-opioid', 'mu-opioid', 'mu opioid', 'mor', 'oprm1'] },
  { canonicalName: 'MAO-A', fullName: 'Monoamine oxidase A', targetType: 'enzyme', family: 'Metabolic Enzymes', aliases: ['mao-a', 'maoa'] },
  { canonicalName: 'MAO-B', fullName: 'Monoamine oxidase B', targetType: 'enzyme', family: 'Metabolic Enzymes', aliases: ['mao-b', 'maob'] },
];

function compactToken(input: string): string {
  return input
    .toLowerCase()
    .replace(/α/g, 'alpha')
    .replace(/β/g, 'beta')
    .replace(/μ/g, 'mu')
    .replace(/σ/g, 'sigma')
    .replace(/δ/g, 'delta')
    .replace(/\s+/g, ' ')
    .trim();
}

const ALIAS_LOOKUP = new Map<string, ReceptorRegistryEntry>();
for (const entry of RECEPTOR_TERMINOLOGY_REGISTRY) {
  ALIAS_LOOKUP.set(compactToken(entry.canonicalName), entry);
  ALIAS_LOOKUP.set(compactToken(entry.canonicalName).replace(/[^a-z0-9]/g, ''), entry);
  for (const alias of entry.aliases) {
    ALIAS_LOOKUP.set(compactToken(alias), entry);
    ALIAS_LOOKUP.set(compactToken(alias).replace(/[^a-z0-9]/g, ''), entry);
  }
}

export interface NormalizedReceptorResult {
  canonicalName: string;
  fullName: string;
  targetType: ReceptorTargetType;
  family: string;
  rawTerm: string;
  subtypeDetail: string | null;
  wasNormalized: boolean;
  recognizedInRegistry: boolean;
}

export function normalizeReceptorTarget(raw: string): NormalizedReceptorResult {
  const rawTerm = (raw || '').trim();
  if (!rawTerm) {
    return {
      canonicalName: '',
      fullName: '',
      targetType: 'receptor',
      family: 'Unclassified',
      rawTerm: '',
      subtypeDetail: null,
      wasNormalized: false,
      recognizedInRegistry: false,
    };
  }

  const token = compactToken(rawTerm);
  const stripped = token.replace(/[^a-z0-9]/g, '');

  const direct = ALIAS_LOOKUP.get(token) || ALIAS_LOOKUP.get(stripped);
  if (direct) {
    // Preserve biologically meaningful subtype qualifier when canonical collapses site/subtype detail
    let subtypeDetail: string | null = null;
    const parenMatch = rawTerm.match(/\(([^)]+)\)/);
    if (parenMatch) {
      subtypeDetail = parenMatch[1].trim();
    } else if (/alpha-?1[bc]/i.test(rawTerm) || /alpha-?2[abc]/i.test(rawTerm)) {
      subtypeDetail = rawTerm;
    } else if (/alpha-?1\b/i.test(rawTerm) && /gaba/i.test(rawTerm)) {
      subtypeDetail = 'α1 subunit';
    } else if (/benzodiazepine site/i.test(rawTerm)) {
      subtypeDetail = 'benzodiazepine site';
    }

    return {
      canonicalName: direct.canonicalName,
      fullName: direct.fullName,
      targetType: direct.targetType,
      family: direct.family,
      rawTerm,
      subtypeDetail,
      wasNormalized: rawTerm !== direct.canonicalName,
      recognizedInRegistry: true,
    };
  }

  // Fallback: match base target before parentheses (e.g., "D2 (high-affinity state)")
  const basePart = rawTerm.replace(/\s*\([^)]*\)\s*/g, '').trim();
  const baseMatch =
    ALIAS_LOOKUP.get(compactToken(basePart)) ||
    ALIAS_LOOKUP.get(compactToken(basePart).replace(/[^a-z0-9]/g, ''));

  if (baseMatch) {
    const parenMatch = rawTerm.match(/\(([^)]+)\)/);
    return {
      canonicalName: baseMatch.canonicalName,
      fullName: baseMatch.fullName,
      targetType: baseMatch.targetType,
      family: baseMatch.family,
      rawTerm,
      subtypeDetail: parenMatch ? parenMatch[1].trim() : null,
      wasNormalized: rawTerm !== baseMatch.canonicalName,
      recognizedInRegistry: true,
    };
  }

  return {
    canonicalName: rawTerm,
    fullName: rawTerm,
    targetType: 'receptor',
    family: 'Other',
    rawTerm,
    subtypeDetail: null,
    wasNormalized: false,
    recognizedInRegistry: false,
  };
}

export function matchesReceptorSearchQuery(rawReceptor: string, query: string): boolean {
  const q = compactToken(query);
  if (!q) return true;
  const qAlnum = q.replace(/[^a-z0-9]/g, '');
  const norm = normalizeReceptorTarget(rawReceptor);
  const haystacks = [
    compactToken(rawReceptor),
    compactToken(norm.canonicalName),
    compactToken(norm.fullName),
    compactToken(norm.family),
    compactToken(norm.targetType),
    norm.subtypeDetail ? compactToken(norm.subtypeDetail) : '',
  ];
  if (haystacks.some((h) => h.includes(q))) return true;
  if (qAlnum.length >= 2) {
    const alnumHay = [
      compactToken(rawReceptor).replace(/[^a-z0-9]/g, ''),
      compactToken(norm.canonicalName).replace(/[^a-z0-9]/g, ''),
    ];
    if (alnumHay.some((h) => h.includes(qAlnum))) return true;
  }
  return false;
}

export interface ReceptorMigrationPreviewItem {
  drugId: string;
  genericName: string;
  rowId: string;
  rawReceptor: string;
  canonicalTarget: string;
  targetType: ReceptorTargetType;
  subtypeDetail: string | null;
  willChangeCanonicalField: boolean;
}

export function previewReceptorStandardization(
  drugs: DrugMonograph[]
): ReceptorMigrationPreviewItem[] {
  const items: ReceptorMigrationPreviewItem[] = [];
  for (const drug of drugs) {
    for (const r of drug.receptorActivity || []) {
      const norm = normalizeReceptorTarget(r.receptor);
      const needsMetadataUpdate =
        r.canonicalTarget !== norm.canonicalName || r.targetType !== norm.targetType;
      if (norm.wasNormalized || needsMetadataUpdate) {
        items.push({
          drugId: drug.id,
          genericName: drug.genericName,
          rowId: r.id,
          rawReceptor: r.receptor,
          canonicalTarget: norm.canonicalName,
          targetType: norm.targetType,
          subtypeDetail: norm.subtypeDetail,
          willChangeCanonicalField: needsMetadataUpdate,
        });
      }
    }
  }
  return items;
}
