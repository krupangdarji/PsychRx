import { auditMonographGovernance, type SafetyCriticalCategory } from '@/src/lib/completenessAudit';
import { detectEntryMissingReferences } from '@/src/lib/validation';
import {
  MONOGRAPH_STATEMENT_FIELDS,
  type ClinicalEntry,
  type ClinicalModuleType,
  type DrugMonograph,
  type PermittedTextbookRecord,
  type TextbookCitation,
} from '@/src/types/clinical';

export const ALL_CLINICAL_MODULE_TYPES: ClinicalModuleType[] = [
  'dose_equivalence',
  'switching',
  'algorithm',
  'interaction',
  'cyp450',
  'receptor',
  'monitoring_protocol',
  'adverse_effect',
  'comorbidity',
  'special_population',
  'deprescribing',
];

export const CLINICAL_MODULE_TYPE_LABELS: Record<ClinicalModuleType, string> = {
  dose_equivalence: 'Dose Equivalence',
  switching: 'Switching & Cross-Tapering',
  algorithm: 'Treatment Algorithms',
  interaction: 'Drug Interactions',
  cyp450: 'CYP450 Pathways',
  receptor: 'Receptor Pharmacology',
  monitoring_protocol: 'Monitoring Protocols',
  adverse_effect: 'Adverse-Effect Management',
  comorbidity: 'Medical Comorbidities',
  special_population: 'Special Populations',
  deprescribing: 'Deprescribing & Withdrawal',
};

export interface IndexedCitationItem {
  key: string;
  sourceType:
    | 'monograph_summary'
    | 'monograph_statement'
    | 'monograph_receptor'
    | 'monograph_cyp450'
    | 'clinical_entry_summary'
    | 'clinical_entry_statement';
  sourceLabel: string;
  sectionLabel: string;
  drugId?: string;
  drugSlug?: string;
  entryId?: string;
  moduleType?: ClinicalModuleType;
  citation: TextbookCitation;
}

/**
 * Extracts and deduplicates all published textbook citations across:
 * - Monograph-level summary references
 * - Statement-level references across all 29 clinical statement fields
 * - Receptor activity references
 * - CYP450 profile references
 * - Published ClinicalEntry summary and statement-level references
 */
export function extractAllPublishedCitations(
  publishedDrugs: DrugMonograph[],
  publishedEntries: ClinicalEntry[]
): {
  items: IndexedCitationItem[];
  countsByTextbookTitle: Map<string, number>;
  uniqueSourcesByTextbookTitle: Map<string, number>;
} {
  const items: IndexedCitationItem[] = [];
  const seenKeys = new Set<string>();

  const pushCitation = (
    item: Omit<IndexedCitationItem, 'key'>,
    dedupeScope: string
  ) => {
    const c = item.citation;
    if (!c?.textbookTitle?.trim()) return;
    const dedupeKey = [
      dedupeScope,
      c.textbookTitle.trim().toLowerCase(),
      (c.edition || '').trim().toLowerCase(),
      (c.publicationYear || '').trim(),
      (c.revisionDate || '').trim().toLowerCase(),
      (c.chapter || '').trim().toLowerCase(),
      (c.section || '').trim().toLowerCase(),
      (c.pageNumber || '').trim().toLowerCase(),
      (c.officialSourceUrl || '').trim().toLowerCase(),
    ].join('|');

    if (seenKeys.has(dedupeKey)) return;
    seenKeys.add(dedupeKey);
    items.push({ ...item, key: `${dedupeKey}#${items.length}` });
  };

  for (const drug of publishedDrugs) {
    for (const ref of drug.references || []) {
      pushCitation(
        {
          sourceType: 'monograph_summary',
          sourceLabel: drug.genericName,
          sectionLabel: 'Monograph Reference Summary',
          drugId: drug.id,
          drugSlug: drug.slug,
          citation: ref,
        },
        `drug:${drug.id}:summary`
      );
    }

    for (const field of MONOGRAPH_STATEMENT_FIELDS) {
      const statements = drug[field.key] || [];
      for (const stmt of statements) {
        for (const ref of stmt.references || []) {
          pushCitation(
            {
              sourceType: 'monograph_statement',
              sourceLabel: drug.genericName,
              sectionLabel: field.label,
              drugId: drug.id,
              drugSlug: drug.slug,
              citation: ref,
            },
            `drug:${drug.id}:${field.key}`
          );
        }
      }
    }

    for (const rec of drug.receptorActivity || []) {
      for (const ref of rec.references || []) {
        pushCitation(
          {
            sourceType: 'monograph_receptor',
            sourceLabel: drug.genericName,
            sectionLabel: `Receptor Activity (${rec.receptor})`,
            drugId: drug.id,
            drugSlug: drug.slug,
            citation: ref,
          },
          `drug:${drug.id}:receptor:${rec.receptor}`
        );
      }
    }

    for (const cyp of drug.cypProfile || []) {
      for (const ref of cyp.references || []) {
        pushCitation(
          {
            sourceType: 'monograph_cyp450',
            sourceLabel: drug.genericName,
            sectionLabel: `CYP450 Profile (${cyp.enzyme})`,
            drugId: drug.id,
            drugSlug: drug.slug,
            citation: ref,
          },
          `drug:${drug.id}:cyp:${cyp.enzyme}`
        );
      }
    }
  }

  for (const entry of publishedEntries) {
    const modLabel = CLINICAL_MODULE_TYPE_LABELS[entry.moduleType] || entry.moduleType;
    for (const ref of entry.references || []) {
      pushCitation(
        {
          sourceType: 'clinical_entry_summary',
          sourceLabel: entry.title,
          sectionLabel: `${modLabel} — Protocol Summary`,
          entryId: entry.id,
          moduleType: entry.moduleType,
          citation: ref,
        },
        `entry:${entry.id}:summary`
      );
    }
    for (const stmt of entry.statements || []) {
      for (const ref of stmt.references || []) {
        pushCitation(
          {
            sourceType: 'clinical_entry_statement',
            sourceLabel: entry.title,
            sectionLabel: stmt.label ? `${modLabel} — ${stmt.label}` : `${modLabel} — Clinical Statement`,
            entryId: entry.id,
            moduleType: entry.moduleType,
            citation: ref,
          },
          `entry:${entry.id}:stmt:${stmt.label || 'general'}`
        );
      }
    }
  }

  const countsByTextbookTitle = new Map<string, number>();
  const sourceSetsByTextbookTitle = new Map<string, Set<string>>();

  for (const item of items) {
    const normTitle = item.citation.textbookTitle.trim().toLowerCase();
    countsByTextbookTitle.set(normTitle, (countsByTextbookTitle.get(normTitle) || 0) + 1);
    const set = sourceSetsByTextbookTitle.get(normTitle) || new Set<string>();
    set.add(item.drugId ? `drug:${item.drugId}` : `entry:${item.entryId}`);
    sourceSetsByTextbookTitle.set(normTitle, set);
  }

  const uniqueSourcesByTextbookTitle = new Map<string, number>();
  for (const [title, set] of sourceSetsByTextbookTitle.entries()) {
    uniqueSourcesByTextbookTitle.set(title, set.size);
  }

  return { items, countsByTextbookTitle, uniqueSourcesByTextbookTitle };
}

export interface ModuleMedicationCoverageRow {
  moduleId: string;
  moduleName: string;
  sourceFields: string;
  populatedDrugCount: number;
  totalPublishedDrugs: number;
  coveragePct: number;
  independentEntryCount: number;
  protocolModuleType?: ClinicalModuleType;
  requiresIndependentJson: boolean;
}

export interface OrphanedReferenceItem {
  entryId: string;
  entryTitle: string;
  moduleType: ClinicalModuleType;
  entryStatus: string;
  referencedSlug: string;
  reason: 'missing_monograph' | 'points_to_unpublished_monograph';
}

export interface SafetyGapDrugSummary {
  drugId: string;
  genericName: string;
  status: string;
  missingCategories: SafetyCriticalCategory[];
  missingFieldLabels: string[];
  completenessPct: number;
}

export interface ModuleCoverageReport {
  drugStats: {
    total: number;
    published: number;
    verified: number;
    pendingReview: number;
    draft: number;
  };
  entryStats: {
    total: number;
    published: number;
    unpublished: number;
    byModuleType: Array<{
      moduleType: ClinicalModuleType;
      label: string;
      published: number;
      unpublished: number;
      total: number;
    }>;
  };
  medicationCoverage: ModuleMedicationCoverageRow[];
  independentProtocolSummary: {
    populatedModuleCount: number;
    totalProtocolModules: number;
    modulesAwaitingIndependentJson: Array<{
      moduleType: ClinicalModuleType;
      label: string;
      hasMonographFallback: boolean;
    }>;
  };
  completenessSummary: {
    averagePublishedPct: number;
    averageAllPct: number;
    totalEmptyFieldsPublished: number;
    totalFieldsPublished: number;
    mostMissingFields: Array<{
      key: string;
      label: string;
      missingCount: number;
      totalPublished: number;
      safetyCritical: boolean;
    }>;
  };
  citationAuditSummary: {
    totalPublishedCitationsIndexed: number;
    monographsWithFlags: number;
    totalMonographFlags: number;
    criticalMonographFlags: number;
    entriesWithFlags: number;
    totalEntryFlags: number;
    textbooksWithCitations: number;
    totalPermittedTextbooks: number;
  };
  safetyCriticalGaps: {
    publishedDrugsWithGaps: number;
    allDrugsWithGaps: number;
    byCategory: Array<{
      category: SafetyCriticalCategory;
      missingInPublishedCount: number;
    }>;
    affectedDrugs: SafetyGapDrugSummary[];
  };
  orphanedReferences: OrphanedReferenceItem[];
  synchronizationStatus: {
    syncStatus: 'idle' | 'syncing' | 'synced' | 'error';
    lastSyncedAt: string | null;
    publicDrugsIsolatedFromDrafts: boolean;
    publicEntriesIsolatedFromDrafts: boolean;
    publishedCountMatchesAdmin: boolean;
  };
}

export function computeModuleCoverageReport(params: {
  allDrugs: DrugMonograph[];
  publishedDrugs: DrugMonograph[];
  allEntries: ClinicalEntry[];
  publishedEntries: ClinicalEntry[];
  textbooks: PermittedTextbookRecord[];
  lastSyncedAt: string | null;
  syncStatus: 'idle' | 'syncing' | 'synced' | 'error';
}): ModuleCoverageReport {
  const {
    allDrugs,
    publishedDrugs,
    allEntries,
    publishedEntries,
    textbooks,
    lastSyncedAt,
    syncStatus,
  } = params;

  // 1. Drug status breakdown
  const drugStats = {
    total: allDrugs.length,
    published: allDrugs.filter((d) => d.status === 'published').length,
    verified: allDrugs.filter((d) => d.status === 'verified').length,
    pendingReview: allDrugs.filter((d) => d.status === 'pending_review').length,
    draft: allDrugs.filter((d) => d.status === 'draft').length,
  };

  // 2. Clinical module entries by type
  const byModuleType = ALL_CLINICAL_MODULE_TYPES.map((moduleType) => {
    const matching = allEntries.filter((e) => e.moduleType === moduleType);
    const pub = matching.filter((e) => e.status === 'published').length;
    return {
      moduleType,
      label: CLINICAL_MODULE_TYPE_LABELS[moduleType],
      published: pub,
      unpublished: matching.length - pub,
      total: matching.length,
    };
  });

  const entryStats = {
    total: allEntries.length,
    published: allEntries.filter((e) => e.status === 'published').length,
    unpublished: allEntries.filter((e) => e.status !== 'published').length,
    byModuleType,
  };

  const publishedEntriesByType = new Map<ClinicalModuleType, number>();
  for (const row of byModuleType) {
    publishedEntriesByType.set(row.moduleType, row.published);
  }

  // 3. Medication-specific data coverage per interconnected module
  const pubTotal = publishedDrugs.length;
  const pct = (count: number) => (pubTotal > 0 ? Math.round((count / pubTotal) * 100) : 0);

  const countWith = (predicate: (d: DrugMonograph) => boolean) =>
    publishedDrugs.filter(predicate).length;

  const medicationCoverage: ModuleMedicationCoverageRow[] = [
    {
      moduleId: 'comparison',
      moduleName: 'Medication Comparison',
      sourceFields: 'All structured monograph fields',
      populatedDrugCount: pubTotal,
      totalPublishedDrugs: pubTotal,
      coveragePct: pct(pubTotal),
      independentEntryCount: 0,
      requiresIndependentJson: false,
    },
    {
      moduleId: 'receptors',
      moduleName: 'Receptor Explorer',
      sourceFields: 'receptorActivity',
      populatedDrugCount: countWith((d) => (d.receptorActivity?.length || 0) > 0),
      totalPublishedDrugs: pubTotal,
      coveragePct: pct(countWith((d) => (d.receptorActivity?.length || 0) > 0)),
      independentEntryCount: publishedEntriesByType.get('receptor') || 0,
      protocolModuleType: 'receptor',
      requiresIndependentJson: false,
    },
    {
      moduleId: 'cyp450',
      moduleName: 'CYP450 Explorer',
      sourceFields: 'cypProfile',
      populatedDrugCount: countWith((d) => (d.cypProfile?.length || 0) > 0),
      totalPublishedDrugs: pubTotal,
      coveragePct: pct(countWith((d) => (d.cypProfile?.length || 0) > 0)),
      independentEntryCount: publishedEntriesByType.get('cyp450') || 0,
      protocolModuleType: 'cyp450',
      requiresIndependentJson: false,
    },
    {
      moduleId: 'interactions',
      moduleName: 'Drug Interactions',
      sourceFields: 'drugInteractions',
      populatedDrugCount: countWith((d) => (d.drugInteractions?.length || 0) > 0),
      totalPublishedDrugs: pubTotal,
      coveragePct: pct(countWith((d) => (d.drugInteractions?.length || 0) > 0)),
      independentEntryCount: publishedEntriesByType.get('interaction') || 0,
      protocolModuleType: 'interaction',
      requiresIndependentJson: false,
    },
    {
      moduleId: 'switching',
      moduleName: 'Switching & Tapering',
      sourceFields: 'switchingConsiderations',
      populatedDrugCount: countWith((d) => (d.switchingConsiderations?.length || 0) > 0),
      totalPublishedDrugs: pubTotal,
      coveragePct: pct(countWith((d) => (d.switchingConsiderations?.length || 0) > 0)),
      independentEntryCount: publishedEntriesByType.get('switching') || 0,
      protocolModuleType: 'switching',
      requiresIndependentJson: false,
    },
    {
      moduleId: 'special-populations',
      moduleName: 'Special Populations',
      sourceFields: 'pregnancyAndLactation, pediatric, geriatric',
      populatedDrugCount: countWith(
        (d) =>
          (d.pregnancyAndLactation?.length || 0) > 0 ||
          (d.pediatricConsiderations?.length || 0) > 0 ||
          (d.geriatricConsiderations?.length || 0) > 0
      ),
      totalPublishedDrugs: pubTotal,
      coveragePct: pct(
        countWith(
          (d) =>
            (d.pregnancyAndLactation?.length || 0) > 0 ||
            (d.pediatricConsiderations?.length || 0) > 0 ||
            (d.geriatricConsiderations?.length || 0) > 0
        )
      ),
      independentEntryCount: publishedEntriesByType.get('special_population') || 0,
      protocolModuleType: 'special_population',
      requiresIndependentJson: false,
    },
    {
      moduleId: 'comorbidities',
      moduleName: 'Medical Comorbidities',
      sourceFields: 'renal, hepatic, cardiac, seizure',
      populatedDrugCount: countWith(
        (d) =>
          (d.renalImpairment?.length || 0) > 0 ||
          (d.hepaticImpairment?.length || 0) > 0 ||
          (d.cardiacConsiderations?.length || 0) > 0 ||
          (d.seizureConsiderations?.length || 0) > 0
      ),
      totalPublishedDrugs: pubTotal,
      coveragePct: pct(
        countWith(
          (d) =>
            (d.renalImpairment?.length || 0) > 0 ||
            (d.hepaticImpairment?.length || 0) > 0 ||
            (d.cardiacConsiderations?.length || 0) > 0 ||
            (d.seizureConsiderations?.length || 0) > 0
        )
      ),
      independentEntryCount: publishedEntriesByType.get('comorbidity') || 0,
      protocolModuleType: 'comorbidity',
      requiresIndependentJson: false,
    },
    {
      moduleId: 'monitoring',
      moduleName: 'Medication Monitoring',
      sourceFields: 'baselineMonitoring, followUpMonitoring',
      populatedDrugCount: countWith(
        (d) => (d.baselineMonitoring?.length || 0) > 0 || (d.followUpMonitoring?.length || 0) > 0
      ),
      totalPublishedDrugs: pubTotal,
      coveragePct: pct(
        countWith(
          (d) => (d.baselineMonitoring?.length || 0) > 0 || (d.followUpMonitoring?.length || 0) > 0
        )
      ),
      independentEntryCount: publishedEntriesByType.get('monitoring_protocol') || 0,
      protocolModuleType: 'monitoring_protocol',
      requiresIndependentJson: false,
    },
    {
      moduleId: 'adverse-effects',
      moduleName: 'Adverse-Effect Management',
      sourceFields: 'commonAdverseEffects, seriousAdverseEffects',
      populatedDrugCount: countWith(
        (d) =>
          (d.commonAdverseEffects?.length || 0) > 0 || (d.seriousAdverseEffects?.length || 0) > 0
      ),
      totalPublishedDrugs: pubTotal,
      coveragePct: pct(
        countWith(
          (d) =>
            (d.commonAdverseEffects?.length || 0) > 0 || (d.seriousAdverseEffects?.length || 0) > 0
        )
      ),
      independentEntryCount: publishedEntriesByType.get('adverse_effect') || 0,
      protocolModuleType: 'adverse_effect',
      requiresIndependentJson: false,
    },
    {
      moduleId: 'deprescribing',
      moduleName: 'Deprescribing & Withdrawal',
      sourceFields: 'deprescribingConsiderations',
      populatedDrugCount: countWith((d) => (d.deprescribingConsiderations?.length || 0) > 0),
      totalPublishedDrugs: pubTotal,
      coveragePct: pct(countWith((d) => (d.deprescribingConsiderations?.length || 0) > 0)),
      independentEntryCount: publishedEntriesByType.get('deprescribing') || 0,
      protocolModuleType: 'deprescribing',
      requiresIndependentJson: false,
    },
    {
      moduleId: 'visualizations',
      moduleName: 'Clinical Visualizations',
      sourceFields: 'drugClass, halfLifeHoursNumeric, receptorActivity, cypProfile, safety fields',
      populatedDrugCount: countWith(
        (d) =>
          (d.receptorActivity?.length || 0) > 0 ||
          (d.cypProfile?.length || 0) > 0 ||
          typeof d.halfLifeHoursNumeric === 'number'
      ),
      totalPublishedDrugs: pubTotal,
      coveragePct: pct(
        countWith(
          (d) =>
            (d.receptorActivity?.length || 0) > 0 ||
            (d.cypProfile?.length || 0) > 0 ||
            typeof d.halfLifeHoursNumeric === 'number'
        )
      ),
      independentEntryCount: 0,
      requiresIndependentJson: false,
    },
    {
      moduleId: 'dose-equivalence',
      moduleName: 'Dose Equivalence',
      sourceFields: 'Independent clinical_entries only (dose_equivalence)',
      populatedDrugCount: 0,
      totalPublishedDrugs: pubTotal,
      coveragePct: 0,
      independentEntryCount: publishedEntriesByType.get('dose_equivalence') || 0,
      protocolModuleType: 'dose_equivalence',
      requiresIndependentJson: true,
    },
    {
      moduleId: 'algorithms',
      moduleName: 'Treatment Algorithms',
      sourceFields: 'Independent clinical_entries only (algorithm)',
      populatedDrugCount: 0,
      totalPublishedDrugs: pubTotal,
      coveragePct: 0,
      independentEntryCount: publishedEntriesByType.get('algorithm') || 0,
      protocolModuleType: 'algorithm',
      requiresIndependentJson: true,
    },
  ];

  // 4. Independent clinical protocol coverage
  const monographBackedTypes = new Set<ClinicalModuleType>([
    'interaction',
    'cyp450',
    'receptor',
    'comorbidity',
    'adverse_effect',
    'monitoring_protocol',
    'deprescribing',
    'switching',
    'special_population',
  ]);
  const populatedModuleCount = byModuleType.filter((r) => r.published > 0).length;
  const modulesAwaitingIndependentJson = byModuleType
    .filter((r) => r.published === 0)
    .map((r) => ({
      moduleType: r.moduleType,
      label: r.label,
      hasMonographFallback: monographBackedTypes.has(r.moduleType),
    }));

  // 5, 6, 7. Completeness, Citation Flags, Safety-Critical Gaps
  const allAudits = allDrugs.map((d) => ({ drug: d, audit: auditMonographGovernance(d) }));
  const publishedAudits = allAudits.filter((item) => item.drug.status === 'published');

  const avgPublishedPct =
    publishedAudits.length > 0
      ? Math.round(
          publishedAudits.reduce((sum, a) => sum + a.audit.contentCompleteness.percentage, 0) /
            publishedAudits.length
        )
      : 0;

  const avgAllPct =
    allAudits.length > 0
      ? Math.round(
          allAudits.reduce((sum, a) => sum + a.audit.contentCompleteness.percentage, 0) /
            allAudits.length
        )
      : 0;

  const totalEmptyFieldsPublished = publishedAudits.reduce(
    (sum, a) => sum + a.audit.contentCompleteness.emptyCount,
    0
  );
  const totalFieldsPublished = publishedAudits.reduce(
    (sum, a) => sum + a.audit.contentCompleteness.totalCount,
    0
  );

  const missingFieldCounter = new Map<
    string,
    { key: string; label: string; missingCount: number; safetyCritical: boolean }
  >();
  for (const { audit } of publishedAudits) {
    for (const field of audit.contentCompleteness.missingFields) {
      const prev = missingFieldCounter.get(field.key);
      if (prev) {
        prev.missingCount += 1;
      } else {
        missingFieldCounter.set(field.key, {
          key: field.key,
          label: field.label,
          missingCount: 1,
          safetyCritical: field.safetyCritical,
        });
      }
    }
  }

  const mostMissingFields = Array.from(missingFieldCounter.values())
    .sort((a, b) => b.missingCount - a.missingCount || a.label.localeCompare(b.label))
    .slice(0, 12)
    .map((item) => ({ ...item, totalPublished: publishedAudits.length }));

  // Citation flags across monographs and clinical entries
  let monographsWithFlags = 0;
  let totalMonographFlags = 0;
  let criticalMonographFlags = 0;
  for (const { audit } of allAudits) {
    if (audit.citationCompleteness.issueCount > 0) {
      monographsWithFlags += 1;
      totalMonographFlags += audit.citationCompleteness.issueCount;
      criticalMonographFlags += audit.citationCompleteness.criticalIssueCount;
    }
  }

  let entriesWithFlags = 0;
  let totalEntryFlags = 0;
  for (const entry of allEntries) {
    const issues = detectEntryMissingReferences(entry);
    if (issues.length > 0) {
      entriesWithFlags += 1;
      totalEntryFlags += issues.length;
    }
  }

  const indexedCitations = extractAllPublishedCitations(publishedDrugs, publishedEntries);
  const textbooksWithCitations = textbooks.filter((t) =>
    indexedCitations.countsByTextbookTitle.has(t.title.trim().toLowerCase())
  ).length;

  // Safety-critical gaps
  const safetyCategories: SafetyCriticalCategory[] = [
    'dosage',
    'serious_adverse_effects',
    'contraindications',
    'interactions',
    'monitoring',
  ];
  const byCategory = safetyCategories.map((category) => ({
    category,
    missingInPublishedCount: publishedAudits.filter((a) =>
      a.audit.contentCompleteness.missingSafetyCategories.includes(category)
    ).length,
  }));

  const affectedDrugs: SafetyGapDrugSummary[] = allAudits
    .filter((a) => a.audit.contentCompleteness.missingSafetyCritical.length > 0)
    .map(({ drug, audit }) => ({
      drugId: drug.id,
      genericName: drug.genericName,
      status: drug.status,
      missingCategories: audit.contentCompleteness.missingSafetyCategories,
      missingFieldLabels: audit.contentCompleteness.missingSafetyCritical.map((f) => f.label),
      completenessPct: audit.contentCompleteness.percentage,
    }));

  // 8. Orphaned medication references across all clinical entries
  const allDrugBySlugOrId = new Map<string, DrugMonograph>();
  for (const drug of allDrugs) {
    allDrugBySlugOrId.set(drug.slug.toLowerCase(), drug);
    allDrugBySlugOrId.set(drug.id.toLowerCase(), drug);
  }

  const orphanedReferences: OrphanedReferenceItem[] = [];
  for (const entry of allEntries) {
    for (const rawSlug of entry.relatedDrugSlugs || []) {
      const norm = rawSlug.trim().toLowerCase();
      if (!norm) continue;
      const match = allDrugBySlugOrId.get(norm);
      if (!match) {
        orphanedReferences.push({
          entryId: entry.id,
          entryTitle: entry.title,
          moduleType: entry.moduleType,
          entryStatus: entry.status,
          referencedSlug: rawSlug,
          reason: 'missing_monograph',
        });
      } else if (entry.status === 'published' && match.status !== 'published') {
        orphanedReferences.push({
          entryId: entry.id,
          entryTitle: entry.title,
          moduleType: entry.moduleType,
          entryStatus: entry.status,
          referencedSlug: rawSlug,
          reason: 'points_to_unpublished_monograph',
        });
      }
    }
  }

  // 9. Synchronization integrity checks
  const publicDrugsIsolatedFromDrafts = publishedDrugs.every((d) => d.status === 'published');
  const publicEntriesIsolatedFromDrafts = publishedEntries.every((e) => e.status === 'published');
  const publishedCountMatchesAdmin =
    allDrugs.length === 0 || publishedDrugs.length === drugStats.published;

  return {
    drugStats,
    entryStats,
    medicationCoverage,
    independentProtocolSummary: {
      populatedModuleCount,
      totalProtocolModules: ALL_CLINICAL_MODULE_TYPES.length,
      modulesAwaitingIndependentJson,
    },
    completenessSummary: {
      averagePublishedPct: avgPublishedPct,
      averageAllPct: avgAllPct,
      totalEmptyFieldsPublished,
      totalFieldsPublished,
      mostMissingFields,
    },
    citationAuditSummary: {
      totalPublishedCitationsIndexed: indexedCitations.items.length,
      monographsWithFlags,
      totalMonographFlags,
      criticalMonographFlags,
      entriesWithFlags,
      totalEntryFlags,
      textbooksWithCitations,
      totalPermittedTextbooks: textbooks.length,
    },
    safetyCriticalGaps: {
      publishedDrugsWithGaps: publishedAudits.filter(
        (a) => a.audit.contentCompleteness.missingSafetyCritical.length > 0
      ).length,
      allDrugsWithGaps: affectedDrugs.length,
      byCategory,
      affectedDrugs,
    },
    orphanedReferences,
    synchronizationStatus: {
      syncStatus,
      lastSyncedAt,
      publicDrugsIsolatedFromDrafts,
      publicEntriesIsolatedFromDrafts,
      publishedCountMatchesAdmin,
    },
  };
}
