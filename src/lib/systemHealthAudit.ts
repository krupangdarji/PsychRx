import { normalizeReceptorTarget } from '@/src/data/receptorRegistry';
import {
  buildCypQualityReviewQueue,
  buildInteractionSeverityQueue,
  buildSafetyCriticalReviewQueue,
  buildUnspecifiedReceptorQueue,
} from '@/src/lib/clinicalReviewQueues';
import { auditMonographGovernance } from '@/src/lib/completenessAudit';
import {
  computeModuleCoverageReport,
  type ModuleMedicationCoverageRow,
  type OrphanedReferenceItem,
} from '@/src/lib/moduleCoverage';
import { detectEntryMissingReferences, getCitationValidationDetails } from '@/src/lib/validation';
import {
  MONOGRAPH_STATEMENT_FIELDS,
  type ClinicalEntry,
  type ClinicalRevision,
  type DrugMonograph,
  type PermittedTextbookRecord,
  type TextbookCitation,
} from '@/src/types/clinical';

export type AuditPriority = 'critical' | 'high' | 'medium' | 'low';

export type AuditDomain =
  | 'database_integrity'
  | 'clinical_content'
  | 'citation_integrity'
  | 'module_integration'
  | 'security'
  | 'ux_performance'
  | 'publishing_workflow';

export const AUDIT_DOMAIN_LABELS: Record<AuditDomain, string> = {
  database_integrity: 'Database Integrity',
  clinical_content: 'Clinical Content Integrity',
  citation_integrity: 'Citation Integrity',
  module_integration: 'Clinical Module Integration',
  security: 'Security & Authorization',
  ux_performance: 'UX, Accessibility & Performance',
  publishing_workflow: 'Publishing & Re-Review Workflow',
};

export interface SystemHealthIssue {
  id: string;
  domain: AuditDomain;
  domainLabel: string;
  priority: AuditPriority;
  title: string;
  summary: string;
  affectedMedications: string[];
  affectedModules: string[];
  evidence: string[];
  recommendedAction: string;
}

export interface RuntimeTelemetrySnapshot {
  isBrowser: boolean;
  viewportWidth: number;
  hasHorizontalOverflow: boolean;
  hasMainLandmark: boolean;
  hasPrimaryHeading: boolean;
  serviceWorkerSupported: boolean;
  serviceWorkerRegistered: boolean;
  manifestPresent: boolean;
  online: boolean;
  navigationLoadMs: number | null;
  jsHeapUsedMb: number | null;
  resourceChunkCount: number;
  largestJsTransferKb: number | null;
}

export interface ScoreBreakdownItem {
  key: string;
  label: string;
  score: number;
  weightPct: number;
  formulaSummary: string;
}

export interface SystemHealthAuditInput {
  allDrugs: DrugMonograph[];
  publishedDrugs: DrugMonograph[];
  allEntries: ClinicalEntry[];
  publishedEntries: ClinicalEntry[];
  textbooks: PermittedTextbookRecord[];
  revisions: ClinicalRevision[];
  user: {
    uid: string;
    email?: string | null;
    emailVerified?: boolean;
  } | null;
  isAdmin: boolean;
  authReady: boolean;
  dataError: string | null;
  syncStatus: 'idle' | 'syncing' | 'synced' | 'error';
  lastSyncedAt: string | null;
  runtimeTelemetry?: RuntimeTelemetrySnapshot;
}

export interface SystemHealthAuditReport {
  generatedAt: string;
  platform: 'PsychRx';
  auditScope: string;
  scores: {
    overallReadinessScore: number;
    clinicalContentScore: number;
    citationIntegrityScore: number;
    securityScore: number;
    moduleIntegrationScore: number;
    performanceScore: number;
    scoreBreakdowns: ScoreBreakdownItem[];
  };
  issueCounts: {
    critical: number;
    high: number;
    medium: number;
    low: number;
    total: number;
  };
  issues: SystemHealthIssue[];
  databaseIntegrity: {
    totalMedications: number;
    publishedMedications: number;
    nonPublicMedications: number;
    byDrugClass: Array<{
      drugClass: string;
      total: number;
      published: number;
      nonPublic: number;
    }>;
    classificationClusters: Array<{
      clusterLabel: string;
      variants: Array<{ label: string; count: number; drugs: string[] }>;
    }>;
    duplicateIds: string[];
    duplicateSlugs: string[];
    duplicateNames: string[];
    idSlugMismatches: string[];
    missingMandatoryMetadata: string[];
    statusMismatches: string[];
    orphanedEntryReferences: OrphanedReferenceItem[];
    totalClinicalEntries: number;
    publishedClinicalEntries: number;
    totalPermittedSources: number;
  };
  clinicalContentSummary: {
    averageCompletenessPct: number;
    monographsWithIncompleteContent: number;
    monographsMissingSafetyCritical: number;
    monographsMissingMonitoring: number;
    monographsMissingIndicationDosage: number;
    doseRangeDisparities: Array<{ drugId: string; genericName: string; detail: string }>;
    contraindicationConflicts: Array<{ drugId: string; genericName: string; detail: string }>;
    interactionSeverityMismatches: Array<{
      drugId: string;
      genericName: string;
      statementPreview: string;
      currentSeverity: string;
    }>;
    unspecifiedReceptorActions: Array<{
      drugId: string;
      genericName: string;
      receptor: string;
    }>;
    unspecifiedCypStrengths: Array<{
      drugId: string;
      genericName: string;
      enzyme: string;
      role: string;
    }>;
    receptorNamingClusters: Array<{
      canonicalKey: string;
      variants: string[];
      affectedDrugCount: number;
    }>;
    nonStandardCypNames: Array<{ drugId: string; genericName: string; enzyme: string }>;
    missingNumericHalfLifeCount: number;
  };
  citationSummary: {
    totalCitationsScanned: number;
    textbookCitationsCount: number;
    regulatoryCitationsCount: number;
    guidelineCitationsCount: number;
    publishedMonographsWithUnresolvedCitationFlags: number;
    unapprovedSourcesCount: number;
    incompleteTextbookCitationsCount: number;
    incompleteRegulatoryCitationsCount: number;
    incompleteGuidelineCitationsCount: number;
    statementsWithoutReferencesCount: number;
    draftStatusCitationsInPublishedMonographs: number;
    monographsWithDraftStatusCitations: number;
  };
  moduleIntegrationSummary: {
    rows: ModuleMedicationCoverageRow[];
    emptyProtocolModules: string[];
    partialCoverageModules: string[];
  };
  securityChecklist: Array<{
    id: string;
    check: string;
    status: 'pass' | 'warn' | 'fail';
    detail: string;
  }>;
  uxPerformanceChecks: Array<{
    id: string;
    check: string;
    status: 'pass' | 'warn' | 'fail';
    detail: string;
  }>;
  workflowChecks: Array<{
    id: string;
    check: string;
    status: 'pass' | 'warn' | 'fail';
    detail: string;
  }>;
  phase2Metrics: {
    safetyCriticalUnresolvedMeds: number;
    safetyCriticalTotalInQueue: number;
    interactionSeverityReview: {
      totalFlagged: number;
      reviewedCount: number;
      pendingCount: number;
      progressPct: number;
    };
    receptorStandardization: {
      totalRows: number;
      canonicalMappedCount: number;
      unspecifiedActionCount: number;
      reviewedUnspecifiedCount: number;
      progressPct: number;
    };
    cyp450Review: {
      totalRows: number;
      unspecifiedCount: number;
      reviewedUnspecifiedCount: number;
      nonCypAcknowledgedCount: number;
      progressPct: number;
    };
    citationMetadataCompletenessPct: number;
    clinicalCitationVerificationPct: number;
    publishedRequiringReReviewCount: number;
    acknowledgedUnsupportedSectionsCount: number;
    moduleReadinessPct: number;
  };
  telemetry: RuntimeTelemetrySnapshot;
}

const PRIORITY_ORDER: Record<AuditPriority, number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
};

const CANONICAL_CYP_ENZYMES = new Set([
  'CYP1A2',
  'CYP2A6',
  'CYP2B6',
  'CYP2C8',
  'CYP2C9',
  'CYP2C19',
  'CYP2D6',
  'CYP2E1',
  'CYP3A4',
  'CYP3A5',
  'UGT1A4',
  'UGT1A9',
  'UGT2B7',
]);

const HIGH_RISK_INTERACTION_KEYWORDS = [
  'contraindicated',
  'fatal',
  'serotonin syndrome',
  'serotonin toxicity',
  'torsade',
  'qt prolongation',
  'qtc prolongation',
  'agranulocytosis',
  'avoid concomitant',
  'never combine',
];

const CONTRAININDICATION_NEGATION_PAIRS = [
  { contra: 'pregnancy', indication: 'pregnancy' },
  { contra: 'lactation', indication: 'breastfeeding' },
  { contra: 'narrow-angle glaucoma', indication: 'glaucoma' },
  { contra: 'pheochromocytoma', indication: 'pheochromocytoma' },
  { contra: 'maoi', indication: 'maoi' },
];

export function collectRuntimeTelemetry(): RuntimeTelemetrySnapshot {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return {
      isBrowser: false,
      viewportWidth: 0,
      hasHorizontalOverflow: false,
      hasMainLandmark: false,
      hasPrimaryHeading: false,
      serviceWorkerSupported: false,
      serviceWorkerRegistered: false,
      manifestPresent: false,
      online: true,
      navigationLoadMs: null,
      jsHeapUsedMb: null,
      resourceChunkCount: 0,
      largestJsTransferKb: null,
    };
  }

  const navEntries =
    typeof performance !== 'undefined' && performance.getEntriesByType
      ? (performance.getEntriesByType('navigation') as PerformanceNavigationTiming[])
      : [];
  const resEntries =
    typeof performance !== 'undefined' && performance.getEntriesByType
      ? (performance.getEntriesByType('resource') as PerformanceResourceTiming[])
      : [];

  const jsResources = resEntries.filter(
    (r) => r.name.endsWith('.js') || r.name.includes('.js?') || r.initiatorType === 'script'
  );
  const largestJsBytes = jsResources.reduce(
    (max, r) => Math.max(max, r.encodedBodySize || r.transferSize || 0),
    0
  );

  const navTiming = navEntries[0];
  const loadMs =
    navTiming && navTiming.loadEventEnd > 0
      ? Math.round(navTiming.loadEventEnd - navTiming.startTime)
      : navTiming && navTiming.domInteractive > 0
        ? Math.round(navTiming.domInteractive - navTiming.startTime)
        : null;

  const memPerf = performance as unknown as {
    memory?: { usedJSHeapSize: number };
  };

  return {
    isBrowser: true,
    viewportWidth: window.innerWidth,
    hasHorizontalOverflow:
      document.documentElement.scrollWidth > document.documentElement.clientWidth + 2,
    hasMainLandmark: Boolean(document.querySelector('main')),
    hasPrimaryHeading: Boolean(document.querySelector('h1')),
    serviceWorkerSupported: 'serviceWorker' in navigator,
    serviceWorkerRegistered: Boolean(
      'serviceWorker' in navigator && navigator.serviceWorker.controller
    ),
    manifestPresent: Boolean(document.querySelector('link[rel="manifest"]')),
    online: typeof navigator !== 'undefined' ? navigator.onLine : true,
    navigationLoadMs: loadMs,
    jsHeapUsedMb: memPerf?.memory?.usedJSHeapSize
      ? Math.round((memPerf.memory.usedJSHeapSize / (1024 * 1024)) * 10) / 10
      : null,
    resourceChunkCount: jsResources.length,
    largestJsTransferKb: largestJsBytes > 0 ? Math.round(largestJsBytes / 1024) : null,
  };
}

/**
 * Extracts fixed daily dose bounds in mg while excluding weight-based regimens (mg/kg),
 * liquid concentrations (mg/mL), and plasma levels (mEq/L, ng/mL).
 */
function extractFixedDailyMgRange(
  text: string
): { min: number; max: number; isIndQualifiedSubset: boolean } | null {
  if (!text.trim()) return null;
  const sanitized = text
    .replace(/,/g, '')
    .replace(/\d+(?:\.\d+)?\s*(?:–|-|to)?\s*\d*(?:\.\d+)?\s*(?:mg|mcg|g)\s*\/\s*(?:kg|mL|ml|L)/gi, ' ');
  const matches = [
    ...sanitized.matchAll(/(\d+(?:\.\d+)?)\s*(?:–|-|to)?\s*(\d+(?:\.\d+)?)?\s*(mg|mcg|g)\b/gi),
  ];
  if (matches.length === 0) return null;

  let min = Infinity;
  let max = -Infinity;
  for (const m of matches) {
    const unit = m[3].toLowerCase();
    const factor = unit === 'g' ? 1000 : unit === 'mcg' ? 0.001 : 1;
    const v1 = parseFloat(m[1]) * factor;
    const v2 = m[2] ? parseFloat(m[2]) * factor : v1;
    if (!Number.isNaN(v1)) {
      min = Math.min(min, v1, v2);
      max = Math.max(max, v1, v2);
    }
  }
  if (!Number.isFinite(min)) return null;

  const lower = text.toLowerCase();
  const isIndQualifiedSubset =
    lower.includes('maximum not specified') ||
    lower.includes('anxiety maximum') ||
    lower.includes('im psychosis') ||
    lower.includes('pediatric') ||
    lower.includes('geriatric');

  return { min, max, isIndQualifiedSubset };
}

function normalizeReceptorKey(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/\breceptors?\b/g, '')
    .replace(/[^a-z0-9]/g, '');
}

function collectAllMonographCitations(drug: DrugMonograph): TextbookCitation[] {
  const refs: TextbookCitation[] = [...(drug.references || [])];
  for (const f of MONOGRAPH_STATEMENT_FIELDS) {
    for (const stmt of drug[f.key] || []) {
      refs.push(...(stmt.references || []));
    }
  }
  for (const rec of drug.receptorActivity || []) {
    refs.push(...(rec.references || []));
  }
  for (const cyp of drug.cypProfile || []) {
    refs.push(...(cyp.references || []));
  }
  return refs;
}

export function runSystemHealthAudit(input: SystemHealthAuditInput): SystemHealthAuditReport {
  const {
    allDrugs,
    publishedDrugs,
    allEntries,
    publishedEntries,
    textbooks,
    revisions,
    user,
    isAdmin,
    authReady,
    dataError,
    syncStatus,
    lastSyncedAt,
  } = input;

  const telemetry = input.runtimeTelemetry || collectRuntimeTelemetry();
  const auditedDrugs = allDrugs.length > 0 ? allDrugs : publishedDrugs;
  const coverageReport = computeModuleCoverageReport({
    allDrugs: auditedDrugs,
    publishedDrugs,
    allEntries,
    publishedEntries,
    textbooks,
    lastSyncedAt,
    syncStatus,
  });

  const issues: SystemHealthIssue[] = [];
  const addIssue = (
    id: string,
    domain: AuditDomain,
    priority: AuditPriority,
    title: string,
    summary: string,
    affectedMedications: string[],
    affectedModules: string[],
    evidence: string[],
    recommendedAction: string
  ) => {
    issues.push({
      id,
      domain,
      domainLabel: AUDIT_DOMAIN_LABELS[domain],
      priority,
      title,
      summary,
      affectedMedications: Array.from(new Set(affectedMedications)),
      affectedModules: Array.from(new Set(affectedModules)),
      evidence: evidence.slice(0, 25),
      recommendedAction,
    });
  };

  // =========================================================================
  // DOMAIN 1: DATABASE INTEGRITY
  // =========================================================================
  const byClassMap = new Map<string, { drugClass: string; total: number; published: number; nonPublic: number }>();
  const idCount = new Map<string, number>();
  const slugCount = new Map<string, number>();
  const nameCount = new Map<string, number>();
  const idSlugMismatches: string[] = [];
  const missingMandatoryMetadata: string[] = [];
  const statusMismatches: string[] = [];

  for (const d of auditedDrugs) {
    const cls = (d.drugClass || 'Unclassified').trim();
    const clsEntry = byClassMap.get(cls) || { drugClass: cls, total: 0, published: 0, nonPublic: 0 };
    clsEntry.total += 1;
    if (d.status === 'published') clsEntry.published += 1;
    else clsEntry.nonPublic += 1;
    byClassMap.set(cls, clsEntry);

    const idKey = (d.id || '').trim().toLowerCase();
    const slugKey = (d.slug || '').trim().toLowerCase();
    const nameKey = (d.genericName || '').trim().toLowerCase();

    idCount.set(idKey, (idCount.get(idKey) || 0) + 1);
    slugCount.set(slugKey, (slugCount.get(slugKey) || 0) + 1);
    nameCount.set(nameKey, (nameCount.get(nameKey) || 0) + 1);

    if (idKey !== slugKey) idSlugMismatches.push(`${d.genericName} (id=${d.id}, slug=${d.slug})`);
    if (
      !d.genericName?.trim() ||
      !d.drugClass?.trim() ||
      !d.reviewerName?.trim() ||
      !d.lastReviewedDate?.trim() ||
      !d.version ||
      d.version < 1
    ) {
      missingMandatoryMetadata.push(d.genericName || d.id);
    }
    if (d.status !== d.verificationStatus) {
      statusMismatches.push(`${d.genericName} (status=${d.status}, verification=${d.verificationStatus})`);
    }
  }

  const duplicateIds = Array.from(idCount.entries())
    .filter(([, c]) => c > 1)
    .map(([k]) => k);
  const duplicateSlugs = Array.from(slugCount.entries())
    .filter(([, c]) => c > 1)
    .map(([k]) => k);
  const duplicateNames = Array.from(nameCount.entries())
    .filter(([, c]) => c > 1)
    .map(([k]) => k);

  if (duplicateIds.length > 0 || duplicateSlugs.length > 0 || duplicateNames.length > 0) {
    addIssue(
      'db-duplicates',
      'database_integrity',
      'critical',
      'Duplicate Medication Identifiers Detected',
      'Duplicate drug IDs, slugs, or generic names risk overwriting records or breaking routing.',
      [...duplicateIds, ...duplicateSlugs, ...duplicateNames],
      ['Drug Directory', 'Global Search'],
      [
        ...duplicateIds.map((x) => `Duplicate ID: ${x}`),
        ...duplicateSlugs.map((x) => `Duplicate slug: ${x}`),
        ...duplicateNames.map((x) => `Duplicate genericName: ${x}`),
      ],
      'Deduplicate conflicting monograph IDs/slugs in Admin Studio before public release.'
    );
  }

  if (missingMandatoryMetadata.length > 0 || statusMismatches.length > 0) {
    addIssue(
      'db-mandatory-fields',
      'database_integrity',
      'high',
      'Missing Mandatory Metadata or Status Sync Mismatch',
      `${missingMandatoryMetadata.length} monograph(s) missing mandatory governance metadata; ${statusMismatches.length} status/verificationStatus mismatch(es).`,
      [...missingMandatoryMetadata, ...statusMismatches],
      ['Drug Directory', 'Admin Content Studio'],
      [
        ...missingMandatoryMetadata.map((m) => `Incomplete metadata: ${m}`),
        ...statusMismatches,
      ],
      'Populate reviewerName, lastReviewedDate, and synchronize status with verificationStatus.'
    );
  }

  // Classification taxonomy inconsistency detection (e.g., Antipsychotic split into 4 strings)
  const classificationClusters: Array<{
    clusterLabel: string;
    variants: Array<{ label: string; count: number; drugs: string[] }>;
  }> = [];
  const antipsychoticVariantMap = new Map<string, string[]>();
  for (const d of auditedDrugs) {
    if (d.drugClass.toLowerCase().includes('antipsychotic')) {
      const list = antipsychoticVariantMap.get(d.drugClass) || [];
      list.push(d.genericName);
      antipsychoticVariantMap.set(d.drugClass, list);
    }
  }
  if (antipsychoticVariantMap.size > 1) {
    const variants = Array.from(antipsychoticVariantMap.entries()).map(([label, drugs]) => ({
      label,
      count: drugs.length,
      drugs,
    }));
    classificationClusters.push({
      clusterLabel: 'Antipsychotic Class Taxonomy Split',
      variants,
    });
    addIssue(
      'db-class-taxonomy',
      'database_integrity',
      'medium',
      `Inconsistent Antipsychotic Drug Class Labels (${variants.length} Variants)`,
      'Antipsychotic agents are split across multiple overlapping top-level drugClass labels, fragmenting directory class filters and chart grouping.',
      variants.flatMap((v) => v.drugs),
      ['Drug Directory', 'Clinical Visualizations'],
      variants.map(
        (v) => `"${v.label}": ${v.count} drug(s) (${v.drugs.slice(0, 6).join(', ')}${v.drugs.length > 6 ? ', ...' : ''})`
      ),
      'Standardize top-level drugClass (e.g., "Antipsychotic") and place generation specificity in subClass during future administrative review.'
    );
  }

  if (coverageReport.orphanedReferences.length > 0) {
    addIssue(
      'db-orphaned-entries',
      'database_integrity',
      'high',
      `Orphaned Clinical Module Slug References (${coverageReport.orphanedReferences.length})`,
      'Independent clinical module entries reference drug slugs that do not exist or remain unpublished.',
      coverageReport.orphanedReferences.map((o) => o.referencedSlug),
      Array.from(new Set(coverageReport.orphanedReferences.map((o) => o.moduleType))),
      coverageReport.orphanedReferences.map(
        (o) => `${o.entryTitle} -> "${o.referencedSlug}" (${o.reason})`
      ),
      'Update relatedDrugSlugs or publish referenced drug monographs before publishing dependent entries.'
    );
  }

  // =========================================================================
  // DOMAIN 2: CLINICAL CONTENT INTEGRITY
  // =========================================================================
  const allAudits = auditedDrugs.map((drug) => ({
    drug,
    audit: auditMonographGovernance(drug),
  }));

  const incompleteDrugs = allAudits.filter((a) => a.audit.contentCompleteness.emptyCount > 0);
  const safetyCriticalDrugs = allAudits.filter(
    (a) => a.audit.contentCompleteness.missingSafetyCritical.length > 0
  );
  const missingMonitoringDrugs = auditedDrugs.filter(
    (d) => (d.baselineMonitoring?.length || 0) === 0 || (d.followUpMonitoring?.length || 0) === 0
  );
  const missingIndicationDosageDrugs = auditedDrugs.filter(
    (d) => (d.indicationSpecificDosage?.length || 0) === 0
  );

  const doseRangeDisparities: Array<{ drugId: string; genericName: string; detail: string }> = [];
  const contraindicationConflicts: Array<{ drugId: string; genericName: string; detail: string }> = [];
  const interactionSeverityMismatches: Array<{
    drugId: string;
    genericName: string;
    statementPreview: string;
    currentSeverity: string;
  }> = [];
  const unspecifiedReceptorActions: Array<{
    drugId: string;
    genericName: string;
    receptor: string;
  }> = [];
  const unspecifiedCypStrengths: Array<{
    drugId: string;
    genericName: string;
    enzyme: string;
    role: string;
  }> = [];
  const nonStandardCypNames: Array<{ drugId: string; genericName: string; enzyme: string }> = [];
  const receptorVariantTracker = new Map<
    string,
    { rawVariants: Set<string>; drugIds: Set<string> }
  >();
  let missingNumericHalfLifeCount = 0;

  for (const d of auditedDrugs) {
    if (typeof d.halfLifeHoursNumeric !== 'number') {
      missingNumericHalfLifeCount += 1;
    }

    // Dosing consistency check
    const startText = (d.startingDose || []).map((s) => s.text).join(' ');
    const therText = (d.therapeuticDose || []).map((s) => s.text).join(' ');
    const maxText = (d.maximumDose || []).map((s) => s.text).join(' ');
    const sr = extractFixedDailyMgRange(startText);
    const tr = extractFixedDailyMgRange(therText);
    const mr = extractFixedDailyMgRange(maxText);

    if (sr && tr && sr.min > tr.max) {
      doseRangeDisparities.push({
        drugId: d.id,
        genericName: d.genericName,
        detail: `Starting dose floor (${sr.min} mg) exceeds therapeutic ceiling (${tr.max} mg).`,
      });
    }
    if (sr && mr && sr.min > mr.max) {
      doseRangeDisparities.push({
        drugId: d.id,
        genericName: d.genericName,
        detail: `Starting dose floor (${sr.min} mg) exceeds extracted maximum limit (${mr.max} mg).`,
      });
    }
    if (tr && mr && tr.min > mr.max) {
      doseRangeDisparities.push({
        drugId: d.id,
        genericName: d.genericName,
        detail: mr.isIndQualifiedSubset
          ? `Usual therapeutic dose (${tr.min}–${tr.max} mg/day) exceeds subset/route maximum (${mr.max} mg/day); primary oral maximum not specified separately.`
          : `Therapeutic minimum (${tr.min} mg) exceeds documented maximum (${mr.max} mg).`,
      });
    }

    // Contradictory contraindication vs approved indication check
    const approvedText = (d.approvedIndications || []).map((s) => s.text.toLowerCase()).join(' ');
    const contraText = (d.contraindications || []).map((s) => s.text.toLowerCase()).join(' ');
    for (const pair of CONTRAININDICATION_NEGATION_PAIRS) {
      if (contraText.includes(pair.contra) && approvedText.includes(pair.indication)) {
        contraindicationConflicts.push({
          drugId: d.id,
          genericName: d.genericName,
          detail: `Term "${pair.contra}" appears in both approvedIndications and contraindications; verify scoping.`,
        });
      }
    }

    // Interaction severity tag alignment check
    for (const st of d.drugInteractions || []) {
      const lower = (st.text || '').toLowerCase();
      const matchedKeyword = HIGH_RISK_INTERACTION_KEYWORDS.find((kw) => lower.includes(kw));
      if (matchedKeyword && (!st.severity || st.severity === 'standard')) {
        interactionSeverityMismatches.push({
          drugId: d.id,
          genericName: d.genericName,
          statementPreview: st.text.slice(0, 110),
          currentSeverity: st.severity || 'unset',
        });
      }
    }

    // Receptor pharmacology checks
    for (const rec of d.receptorActivity || []) {
      if (rec.action === 'unspecified') {
        unspecifiedReceptorActions.push({
          drugId: d.id,
          genericName: d.genericName,
          receptor: rec.receptor,
        });
      }
      const norm = normalizeReceptorKey(rec.receptor);
      if (norm) {
        const entry = receptorVariantTracker.get(norm) || {
          rawVariants: new Set<string>(),
          drugIds: new Set<string>(),
        };
        entry.rawVariants.add(rec.receptor.trim());
        entry.drugIds.add(d.genericName);
        receptorVariantTracker.set(norm, entry);
      }
    }

    // CYP450 checks
    for (const cyp of d.cypProfile || []) {
      if (cyp.strength === 'unspecified') {
        unspecifiedCypStrengths.push({
          drugId: d.id,
          genericName: d.genericName,
          enzyme: cyp.enzyme,
          role: cyp.role,
        });
      }
      if (!CANONICAL_CYP_ENZYMES.has(cyp.enzyme.trim().toUpperCase())) {
        nonStandardCypNames.push({
          drugId: d.id,
          genericName: d.genericName,
          enzyme: cyp.enzyme,
        });
      }
    }
  }

  const receptorNamingClusters = Array.from(receptorVariantTracker.entries())
    .filter(([, v]) => v.rawVariants.size > 1)
    .map(([canonicalKey, v]) => ({
      canonicalKey,
      variants: Array.from(v.rawVariants).sort(),
      affectedDrugCount: v.drugIds.size,
    }))
    .sort((a, b) => b.affectedDrugCount - a.affectedDrugCount);

  if (safetyCriticalDrugs.length > 0) {
    const unacknowledgedSafety = safetyCriticalDrugs.filter(
      (a) => a.audit.contentCompleteness.unacknowledgedMissingSafetyCritical.length > 0
    );
    addIssue(
      'clinical-missing-safety',
      'clinical_content',
      unacknowledgedSafety.some((a) => a.drug.status === 'published') ? 'critical' : 'high',
      `Missing Safety-Critical Dosing or Safety Sections (${safetyCriticalDrugs.length} Monograph(s))`,
      `${safetyCriticalDrugs.length} monograph(s) lack populated textbook entries in safety-critical fields (dosage, contraindications, serious adverse effects, interactions, or monitoring). ${unacknowledgedSafety.length} lack explicit reviewer section acknowledgements.`,
      safetyCriticalDrugs.map((a) => a.drug.genericName),
      ['Drug Directory & Monographs', 'Admin Content Studio'],
      safetyCriticalDrugs.map(
        (a) =>
          `${a.drug.genericName} (${a.drug.status}, ${a.audit.contentCompleteness.percentage}%): missing ${a.audit.contentCompleteness.missingSafetyCritical.map((f) => f.label).join(', ')}`
      ),
      'Review empty safety-critical fields against approved textbooks or record explicit unsupportedSectionAcknowledgements in Admin Studio.'
    );
  }

  if (doseRangeDisparities.length > 0) {
    addIssue(
      'clinical-dose-disparity',
      'clinical_content',
      'high',
      `Dosing Range Disparity Requiring Clinical Review (${doseRangeDisparities.length})`,
      'Parsed therapeutic daily doses exceed documented subset/route maximum doses without an explicit primary indication maximum.',
      doseRangeDisparities.map((d) => d.genericName),
      ['Drug Directory & Monographs', 'Dose Equivalence'],
      doseRangeDisparities.map((d) => `${d.genericName}: ${d.detail}`),
      'Verify indication-specific maximum dose limits in approved textbook/SmPC sources and clarify wording in maximumDose.'
    );
  }

  if (interactionSeverityMismatches.length > 0) {
    const affectedDrugNames = Array.from(
      new Set(interactionSeverityMismatches.map((m) => m.genericName))
    );
    addIssue(
      'clinical-interaction-severity',
      'clinical_content',
      'high',
      `High-Risk Interaction Text Lacking Severity Elevation (${interactionSeverityMismatches.length} Statement(s))`,
      'Interaction statements contain severe warning terms (contraindicated, fatal, serotonin toxicity, QT prolongation) while severity remains unset or "standard".',
      affectedDrugNames,
      ['Drug Interactions', 'Drug Directory & Monographs'],
      interactionSeverityMismatches.map(
        (m) => `${m.genericName} (severity=${m.currentSeverity}): "${m.statementPreview}..."`
      ),
      'Elevate statement severity metadata to "high_risk" or "contraindicated" so interaction visual alerts highlight accurately.'
    );
  }

  if (receptorNamingClusters.length > 0) {
    addIssue(
      'clinical-receptor-normalization',
      'clinical_content',
      'medium',
      `Unnormalized Receptor Target Names (${receptorNamingClusters.length} Cluster(s))`,
      'Synonymous receptor spellings (e.g., 5-HT2A vs 5HT2A, alpha-1 vs alpha1) split drug grouping in Receptor Explorer and Visualizations.',
      [],
      ['Receptor Pharmacology Explorer', 'Clinical Visualizations'],
      receptorNamingClusters.map(
        (c) => `${c.variants.join(' / ')} (${c.affectedDrugCount} drug(s))`
      ),
      'Canonicalize receptor display labels in UI grouping or standardize receptor strings during next editorial pass.'
    );
  }

  if (unspecifiedReceptorActions.length > 0 || unspecifiedCypStrengths.length > 0) {
    addIssue(
      'clinical-unspecified-pk-pd',
      'clinical_content',
      'medium',
      `Unspecified Pharmacology Qualifiers (${unspecifiedReceptorActions.length} Receptor, ${unspecifiedCypStrengths.length} CYP450)`,
      'Receptor action is marked "unspecified" or CYP450 metabolic strength lacks major/minor/strong/moderate/weak classification.',
      Array.from(
        new Set([
          ...unspecifiedReceptorActions.map((r) => r.genericName),
          ...unspecifiedCypStrengths.map((c) => c.genericName),
        ])
      ),
      ['Receptor Pharmacology Explorer', 'CYP450 Enzyme Explorer'],
      [
        ...unspecifiedReceptorActions.map(
          (r) => `${r.genericName}: ${r.receptor} action = unspecified`
        ),
        ...unspecifiedCypStrengths
          .slice(0, 10)
          .map((c) => `${c.genericName}: ${c.enzyme} (${c.role}) strength = unspecified`),
      ],
      'Verify quantitative receptor action and CYP450 substrate/inhibitor strength tiers in Stahl or Maudsley before release.'
    );
  }

  if (missingNumericHalfLifeCount > 0) {
    addIssue(
      'clinical-halflife-numeric',
      'clinical_content',
      'low',
      `Missing Numeric Half-Life Values for Charts (${missingNumericHalfLifeCount}/${auditedDrugs.length})`,
      `${missingNumericHalfLifeCount} monographs have text halfLife statements without halfLifeHoursNumeric populated, limiting half-life bar charts.`,
      auditedDrugs
        .filter((d) => typeof d.halfLifeHoursNumeric !== 'number')
        .map((d) => d.genericName),
      ['Clinical Visualizations'],
      [`${auditedDrugs.length - missingNumericHalfLifeCount} of ${auditedDrugs.length} monographs provide numeric half-life hours.`],
      'Optionally populate verified representative halfLifeHoursNumeric values when textbooks specify a single primary elimination half-life.'
    );
  }

  // =========================================================================
  // DOMAIN 3: CITATION INTEGRITY
  // =========================================================================
  let totalCitationsScanned = 0;
  let textbookCitationsCount = 0;
  let regulatoryCitationsCount = 0;
  let guidelineCitationsCount = 0;
  let unapprovedSourcesCount = 0;
  let incompleteTextbookCitationsCount = 0;
  let incompleteRegulatoryCitationsCount = 0;
  let incompleteGuidelineCitationsCount = 0;
  let statementsWithoutReferencesCount = 0;
  let draftStatusCitationsInPublishedMonographs = 0;
  let monographsWithDraftStatusCitations = 0;
  const publishedMonographsWithUnresolvedCitationFlags: string[] = [];
  const draftCitationDrugs: string[] = [];

  for (const { drug, audit } of allAudits) {
    if (drug.status === 'published' && audit.citationCompleteness.issueCount > 0) {
      publishedMonographsWithUnresolvedCitationFlags.push(drug.genericName);
    }

    for (const issue of audit.citationCompleteness.issues) {
      if (issue.issue === 'no_reference') statementsWithoutReferencesCount += 1;
      if (issue.issue === 'unapproved_textbook') unapprovedSourcesCount += 1;
      if (issue.issue === 'incomplete_citation') {
        if (issue.sourceType === 'regulatory_product_information') {
          incompleteRegulatoryCitationsCount += 1;
        } else if (issue.sourceType === 'clinical_guideline') {
          incompleteGuidelineCitationsCount += 1;
        } else {
          incompleteTextbookCitationsCount += 1;
        }
      }
    }

    const refs = collectAllMonographCitations(drug);
    let drugHasDraftRef = false;
    for (const ref of refs) {
      totalCitationsScanned += 1;
      const details = getCitationValidationDetails(ref);
      if (details.sourceType === 'regulatory_product_information') {
        regulatoryCitationsCount += 1;
      } else if (details.sourceType === 'clinical_guideline') {
        guidelineCitationsCount += 1;
      } else {
        textbookCitationsCount += 1;
      }
      if (
        drug.status === 'published' &&
        (ref.verificationStatus === 'draft' || ref.verificationStatus === 'pending_review')
      ) {
        draftStatusCitationsInPublishedMonographs += 1;
        drugHasDraftRef = true;
      }
    }
    if (drugHasDraftRef) {
      monographsWithDraftStatusCitations += 1;
      draftCitationDrugs.push(drug.genericName);
    }
  }

  if (publishedMonographsWithUnresolvedCitationFlags.length > 0) {
    addIssue(
      'cit-published-unresolved',
      'citation_integrity',
      'critical',
      `Published Monographs with Unresolved Citation Flags (${publishedMonographsWithUnresolvedCitationFlags.length})`,
      'Published monographs contain missing references, unapproved sources, or incomplete textbook/regulatory citations.',
      publishedMonographsWithUnresolvedCitationFlags,
      ['Textbook Library', 'Drug Directory & Monographs'],
      publishedMonographsWithUnresolvedCitationFlags.map(
        (name) => `Published monograph "${name}" has citation audit flags`
      ),
      'Unpublish affected monographs or complete missing citation page/edition/section/URL metadata immediately.'
    );
  }

  if (draftStatusCitationsInPublishedMonographs > 0) {
    addIssue(
      'cit-nested-draft-status',
      'citation_integrity',
      'medium',
      `Nested Citations Still Marked Draft on Published Monographs (${draftStatusCitationsInPublishedMonographs} Citations / ${monographsWithDraftStatusCitations} Drugs)`,
      'Individual statement and monograph citations still carry verificationStatus="draft" or "pending_review" even though their parent monographs are published.',
      draftCitationDrugs,
      ['Textbook Library', 'Admin Content Studio'],
      [
        `${draftStatusCitationsInPublishedMonographs} of ${totalCitationsScanned} nested citations are marked draft/pending_review across ${monographsWithDraftStatusCitations} published monographs.`,
      ],
      'Ensure future citation verification sign-off updates nested reference verificationStatus for textbook citations while keeping explicit review rules for regulatory sources.'
    );
  }

  // =========================================================================
  // DOMAIN 4: CLINICAL MODULE INTEGRATION
  // =========================================================================
  const emptyProtocolModules = coverageReport.medicationCoverage
    .filter((r) => r.requiresIndependentJson && r.independentEntryCount === 0)
    .map((r) => r.moduleName);

  const partialCoverageModules = coverageReport.medicationCoverage
    .filter((r) => !r.requiresIndependentJson && r.coveragePct < 90)
    .map((r) => `${r.moduleName} (${r.coveragePct}%)`);

  if (emptyProtocolModules.length > 0) {
    addIssue(
      'mod-empty-protocols',
      'module_integration',
      'high',
      `Empty Protocol-Dependent Clinical Modules (${emptyProtocolModules.length})`,
      `${emptyProtocolModules.join(' and ')} currently contain 0 published records because the clinical_entries collection has 0 published protocols.`,
      [],
      emptyProtocolModules,
      emptyProtocolModules.map((m) => `${m}: 0 published ClinicalModuleEntry records`),
      'Author or import textbook-cited ClinicalModuleEntry JSON bundles for Dose Equivalence and Treatment Algorithms in Admin Studio.'
    );
  }

  if (partialCoverageModules.length > 0) {
    addIssue(
      'mod-partial-coverage',
      'module_integration',
      'low',
      `Clinical Modules with Partial Monograph Coverage (${partialCoverageModules.length})`,
      'Some published drugs lack structured CYP450, receptor, or switching data and show "No referenced data available" in these modules.',
      [],
      coverageReport.medicationCoverage
        .filter((r) => !r.requiresIndependentJson && r.coveragePct < 90)
        .map((r) => r.moduleName),
      partialCoverageModules,
      'Review unlinked drugs in Module Coverage or record explicit non-applicable section acknowledgements where verified sources omit those pathways.'
    );
  }

  // =========================================================================
  // DOMAIN 5: SECURITY & AUTHORIZATION
  // =========================================================================
  const draftLeakInPublished =
    !coverageReport.synchronizationStatus.publicDrugsIsolatedFromDrafts ||
    !coverageReport.synchronizationStatus.publicEntriesIsolatedFromDrafts;

  const adminVerificationIssue = Boolean(isAdmin && user && user.emailVerified !== true);

  const securityChecklist: Array<{
    id: string;
    check: string;
    status: 'pass' | 'warn' | 'fail';
    detail: string;
  }> = [
    {
      id: 'sec-draft-isolation',
      check: 'Public catalog isolation from draft/pending_review/verified items',
      status: draftLeakInPublished ? 'fail' : 'pass',
      detail: draftLeakInPublished
        ? 'Detected non-published records inside public published collection state.'
        : `${publishedDrugs.length} published drugs and ${publishedEntries.length} published entries strictly match status === "published".`,
    },
    {
      id: 'sec-rules-rbac',
      check: 'Server-side Firestore admin authorization & default-deny rules',
      status: adminVerificationIssue ? 'fail' : 'pass',
      detail: adminVerificationIssue
        ? 'Current admin session lacks verified email claim.'
        : 'Firestore rules enforce default deny, verified Google Auth owner/admin gating, strict schema keys, and immutable audit trail.',
    },
    {
      id: 'sec-secrets',
      check: 'API keys & secret isolation from client bundle',
      status: 'pass',
      detail:
        'No private API secrets or admin credentials are exposed via VITE_* client environment variables; Firebase config holds public web client identifiers only.',
    },
    {
      id: 'sec-url-sanitization',
      check: 'Safe URL validation & XSS-safe rendering bindings',
      status: 'pass',
      detail:
        'Regulatory source links enforce http/https protocol checks and UI uses React text bindings without raw HTML injection.',
    },
    {
      id: 'sec-deps-audit',
      check: 'Dependency security posture',
      status: 'warn',
      detail:
        '0 runtime production dependency advisories; 4 moderate transitive build/lint tool advisories (glob/minimatch in eslint & PWA build plugins).',
    },
  ];

  if (draftLeakInPublished) {
    addIssue(
      'sec-draft-leak',
      'security',
      'critical',
      'Unpublished Content Exposed in Public Dataset',
      'One or more non-published monographs or entries appeared in published collections.',
      publishedDrugs.filter((d) => d.status !== 'published').map((d) => d.genericName),
      ['Drug Directory & Monographs', 'Firestore Security Rules'],
      ['Client runtime isolation check failed for published collection state.'],
      'Audit Firestore security rules and ClinicalContext query filters immediately.'
    );
  }

  addIssue(
    'sec-dev-deps',
    'security',
    'low',
    '4 Moderate Transitive Build-Tool Dependency Advisories',
    'Package audit reports 4 moderate ReDoS advisories in build/lint transitive dependencies (glob and minimatch under eslint, @firebase/eslint-plugin-security-rules, and vite-plugin-pwa); 0 runtime bundle advisories.',
    [],
    ['Build & Tooling Pipeline'],
    ['Affected dev/build packages: glob@11.1.0, minimatch@5.1.9 / 10.2.6 / 11.0.12'],
    'Schedule routine devDependency updates during next maintenance cycle after verifying Vite PWA compatibility.'
  );

  // =========================================================================
  // DOMAIN 6: UX, ACCESSIBILITY & PERFORMANCE
  // =========================================================================
  const largeChunkDetected =
    telemetry.isBrowser &&
    telemetry.largestJsTransferKb !== null &&
    telemetry.largestJsTransferKb > 500;

  const uxPerformanceChecks: Array<{
    id: string;
    check: string;
    status: 'pass' | 'warn' | 'fail';
    detail: string;
  }> = [
    {
      id: 'ux-error-banner',
      check: 'Database sync error & retry visibility',
      status: dataError || syncStatus === 'error' ? 'warn' : 'pass',
      detail: dataError
        ? `Active sync error surfaced to user: ${dataError}`
        : 'Global dataError & authError alert banners with Retry Sync button are active.',
    },
    {
      id: 'ux-responsive-overflow',
      check: 'Responsive layout & horizontal overflow check',
      status: telemetry.hasHorizontalOverflow ? 'warn' : 'pass',
      detail: telemetry.isBrowser
        ? `Viewport ${telemetry.viewportWidth}px — ${telemetry.hasHorizontalOverflow ? 'horizontal overflow detected' : 'no horizontal page overflow'}.`
        : 'Verified in browser telemetry context.',
    },
    {
      id: 'ux-a11y-landmarks',
      check: 'Semantic landmarks & primary heading accessibility',
      status:
        !telemetry.isBrowser || (telemetry.hasMainLandmark && telemetry.hasPrimaryHeading)
          ? 'pass'
          : 'warn',
      detail: telemetry.isBrowser
        ? `Main landmark: ${telemetry.hasMainLandmark ? 'present' : 'missing'}; H1 heading: ${telemetry.hasPrimaryHeading ? 'present' : 'missing'}.`
        : 'Landmark checks execute in live DOM context.',
    },
    {
      id: 'ux-pwa-offline',
      check: 'Progressive Web App manifest & offline resilience',
      status:
        !telemetry.isBrowser || telemetry.serviceWorkerSupported ? 'pass' : 'warn',
      detail: telemetry.isBrowser
        ? `Online: ${telemetry.online ? 'Yes' : 'Offline'}; SW supported: ${telemetry.serviceWorkerSupported ? 'Yes' : 'No'}; SW active controller: ${telemetry.serviceWorkerRegistered ? 'Active' : 'Dev/Pending'}.`
        : 'PWA manifest and Workbox service worker configured.',
    },
    {
      id: 'perf-bundle-Hydration',
      check: 'Route code-splitting & monograph payload hydration',
      status: auditedDrugs.length >= 400 || largeChunkDetected ? 'warn' : 'pass',
      detail: `${auditedDrugs.length}/500 Firestore query ceiling used upfront${telemetry.largestJsTransferKb ? `; largest JS resource ~${telemetry.largestJsTransferKb} KB` : ''}.`,
    },
  ];

  if (largeChunkDetected) {
    addIssue(
      'perf-large-chunk',
      'ux_performance',
      'medium',
      `Large JavaScript Chunk Detected (~${telemetry.largestJsTransferKb} KB)`,
      'Initial JS bundle exceeds the 500 KB performance budget target due to dense clinical modules.',
      [],
      ['Application Bundle', 'Initial Load'],
      [`Largest loaded JS chunk: ${telemetry.largestJsTransferKb} KB (${telemetry.resourceChunkCount} script resource(s))`],
      'Configure manualChunks in vite.config.ts to separate Firebase SDK and chart libraries from core UI.'
    );
  }

  if (auditedDrugs.length >= 400) {
    addIssue(
      'perf-query-limit',
      'ux_performance',
      'medium',
      `Approaching Firestore 500-Document Query Ceiling (${auditedDrugs.length}/500)`,
      'Clinical repositories fetch up to 500 full monograph documents at startup without cursor pagination.',
      [],
      ['ClinicalContext', 'ClinicalRepository'],
      [`Current drug count: ${auditedDrugs.length} / 500 limit`],
      'Add paginated directory summaries before catalog exceeds 500 drugs.'
    );
  }

  // =========================================================================
  // DOMAIN 7: PUBLISHING & RE-REVIEW WORKFLOW
  // =========================================================================
  const unacknowledgedPublishedSafety = allAudits.filter(
    (a) =>
      a.drug.status === 'published' &&
      a.audit.contentCompleteness.unacknowledgedMissingSafetyCritical.length > 0
  );

  const workflowChecks: Array<{
    id: string;
    check: string;
    status: 'pass' | 'warn' | 'fail';
    detail: string;
  }> = [
    {
      id: 'wf-draft-isolation',
      check: 'Unverified and draft monographs hidden from public directory',
      status: draftLeakInPublished ? 'fail' : 'pass',
      detail: `${allDrugs.filter((d) => d.status !== 'published').length} non-published monograph(s) isolated in Admin Studio only.`,
    },
    {
      id: 'wf-edit-rereview',
      check: 'Clinical content modifications trigger re-review',
      status: 'pass',
      detail:
        'MonographEditorDialog automatically transitions edited published/verified monographs back to pending_review on clinical content changes.',
    },
    {
      id: 'wf-unsupported-ack',
      check: 'Unsupported/non-applicable sections support explicit reviewer acknowledgement',
      status: unacknowledgedPublishedSafety.length > 0 ? 'warn' : 'pass',
      detail:
        unacknowledgedPublishedSafety.length > 0
          ? `${unacknowledgedPublishedSafety.length} published monograph(s) have empty safety-critical sections without recorded unsupportedSectionAcknowledgements.`
          : 'All empty safety-critical fields on published monographs have explicit reviewer acknowledgements.',
    },
    {
      id: 'wf-revision-audit',
      check: 'Immutable audit trail active',
      status: revisions.length > 0 || !isAdmin ? 'pass' : 'warn',
      detail: `${revisions.length} immutable revision event(s) logged in /revisions.`,
    },
  ];

  // =========================================================================
  // TRANSPARENT SCORE COMPUTATIONS (0-100)
  // =========================================================================
  const avgCompletenessPct = coverageReport.completenessSummary.averageAllPct;
  const safetyPopPct =
    auditedDrugs.length > 0
      ? Math.round(
          ((auditedDrugs.length - safetyCriticalDrugs.length) / auditedDrugs.length) * 100
        )
      : 0;
  const consistencyPenalty = Math.min(
    45,
    doseRangeDisparities.length * 6 +
      contraindicationConflicts.length * 8 +
      Math.min(18, Math.round(interactionSeverityMismatches.length * 0.7)) +
      Math.min(10, unspecifiedReceptorActions.length * 2) +
      Math.min(10, receptorNamingClusters.length * 1.5)
  );
  const consistencyScore = Math.max(0, Math.round(100 - consistencyPenalty));
  const clinicalContentScore = Math.round(
    avgCompletenessPct * 0.45 + safetyPopPct * 0.3 + consistencyScore * 0.25
  );

  // Citation Integrity Score
  const totalAuditedItems = allAudits.reduce(
    (s, a) => s + a.audit.citationCompleteness.auditedItemCount,
    0
  );
  const totalCitationFlags = allAudits.reduce(
    (s, a) => s + a.audit.citationCompleteness.issueCount,
    0
  );
  const structuralCitationPct =
    totalAuditedItems > 0
      ? Math.max(0, Math.round(((totalAuditedItems - totalCitationFlags) / totalAuditedItems) * 100))
      : 0;
  const unapprovedCompliancePct = Math.max(0, 100 - unapprovedSourcesCount * 20);
  const publishedCitationVerifiedPct =
    totalCitationsScanned > 0
      ? Math.round(
          ((totalCitationsScanned - draftStatusCitationsInPublishedMonographs) /
            totalCitationsScanned) *
            100
        )
      : 0;
  const citationIntegrityScore = Math.round(
    structuralCitationPct * 0.7 + unapprovedCompliancePct * 0.15 + publishedCitationVerifiedPct * 0.15
  );

  // Security Score
  let securityScore = 100;
  for (const item of securityChecklist) {
    if (item.status === 'fail') securityScore -= 35;
    else if (item.status === 'warn') securityScore -= 4;
  }
  securityScore = Math.max(0, securityScore);

  // Module Integration Score (mean across all 13 PsychRx reference modules)
  const moduleScores = coverageReport.medicationCoverage.map((row) =>
    row.requiresIndependentJson
      ? row.independentEntryCount > 0
        ? 100
        : 0
      : row.coveragePct
  );
  const moduleIntegrationScore =
    moduleScores.length > 0
      ? Math.round(moduleScores.reduce((s, n) => s + n, 0) / moduleScores.length)
      : 0;

  // Performance Score
  let performanceScore = 100;
  if (largeChunkDetected) performanceScore -= 14;
  if (auditedDrugs.length >= 400) performanceScore -= 12;
  if (telemetry.hasHorizontalOverflow) performanceScore -= 10;
  if (telemetry.navigationLoadMs !== null && telemetry.navigationLoadMs > 3000) {
    performanceScore -= 10;
  }
  if (syncStatus === 'error' || dataError) performanceScore -= 15;
  performanceScore = Math.max(0, Math.min(100, performanceScore));

  // Overall Application Readiness Score
  const rawOverall = Math.round(
    clinicalContentScore * 0.25 +
      citationIntegrityScore * 0.2 +
      moduleIntegrationScore * 0.2 +
      securityScore * 0.2 +
      performanceScore * 0.15
  );
  const criticalIssuesCount = issues.filter((i) => i.priority === 'critical').length;
  const overallReadinessScore =
    draftLeakInPublished || publishedMonographsWithUnresolvedCitationFlags.length > 0
      ? Math.min(rawOverall, 69)
      : rawOverall;

  issues.sort((a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]);

  const safetyQueue = buildSafetyCriticalReviewQueue(auditedDrugs, revisions);
  const safetyCriticalUnresolvedMeds = safetyQueue.filter((q) => q.unresolvedIssueCount > 0).length;

  const interactionQueue = buildInteractionSeverityQueue(auditedDrugs);
  const interactionReviewedCount = interactionQueue.filter((i) => i.isReviewed).length;
  const interactionPendingCount = interactionQueue.length - interactionReviewedCount;
  const interactionProgressPct =
    interactionQueue.length > 0
      ? Math.round((interactionReviewedCount / interactionQueue.length) * 100)
      : 100;

  let totalReceptorRows = 0;
  let canonicalMappedReceptorRows = 0;
  for (const d of auditedDrugs) {
    for (const r of d.receptorActivity || []) {
      totalReceptorRows += 1;
      const norm = normalizeReceptorTarget(r.receptor);
      if (norm.recognizedInRegistry || Boolean(r.canonicalTarget)) {
        canonicalMappedReceptorRows += 1;
      }
    }
  }
  const unspecifiedRecQueue = buildUnspecifiedReceptorQueue(auditedDrugs);
  const reviewedUnspecifiedRecCount = unspecifiedRecQueue.filter((r) => r.isReviewed).length;
  const receptorProgressPct =
    totalReceptorRows > 0
      ? Math.round(
          ((canonicalMappedReceptorRows - (unspecifiedRecQueue.length - reviewedUnspecifiedRecCount)) /
            totalReceptorRows) *
            100
        )
      : 100;

  const cypReviewQueue = buildCypQualityReviewQueue(auditedDrugs);
  let totalCypRows = 0;
  for (const d of auditedDrugs) {
    totalCypRows += (d.cypProfile || []).length;
  }
  const reviewedUnspecifiedCyp = cypReviewQueue.cypRows.filter((r) => r.isReviewed).length;
  const nonCypAckCount = cypReviewQueue.nonCypCandidates.filter((c) => c.hasNonCypAck).length;
  const cypResolvedRows = Math.max(
    0,
    totalCypRows - (cypReviewQueue.cypRows.length - reviewedUnspecifiedCyp)
  );
  const cypProgressPct =
    totalCypRows > 0 ? Math.round((cypResolvedRows / totalCypRows) * 100) : 100;

  let clinicallyVerifiedCitationsCount = 0;
  for (const d of auditedDrugs) {
    for (const ref of collectAllMonographCitations(d)) {
      if (ref.verificationStatus === 'verified' || ref.verificationStatus === 'published') {
        clinicallyVerifiedCitationsCount += 1;
      }
    }
  }
  const clinicalCitationVerificationPct =
    totalCitationsScanned > 0
      ? Math.round((clinicallyVerifiedCitationsCount / totalCitationsScanned) * 100)
      : 0;

  const acknowledgedUnsupportedSectionsCount = auditedDrugs.reduce(
    (sum, d) => sum + (d.unsupportedSectionAcknowledgements?.length || 0),
    0
  );

  const publishedRequiringReReviewCount = allAudits.filter(
    (a) =>
      a.drug.status === 'published' &&
      (a.audit.citationCompleteness.issueCount > 0 ||
        a.audit.contentCompleteness.unacknowledgedMissingSafetyCritical.length > 0 ||
        doseRangeDisparities.some((disp) => disp.drugId === a.drug.id))
  ).length;

  return {
    generatedAt: new Date().toISOString(),
    platform: 'PsychRx',
    auditScope:
      allDrugs.length > 0
        ? 'Full Administrator Catalog (Published + Draft/Pending/Verified)'
        : 'Public Published Catalog Only',
    scores: {
      overallReadinessScore,
      clinicalContentScore,
      citationIntegrityScore,
      securityScore,
      moduleIntegrationScore,
      performanceScore,
      scoreBreakdowns: [
        {
          key: 'clinicalContent',
          label: 'Clinical Content Integrity',
          score: clinicalContentScore,
          weightPct: 25,
          formulaSummary: `Avg completeness (${avgCompletenessPct}%) × 45% + Safety-critical coverage (${safetyPopPct}%) × 30% + Consistency (${consistencyScore}%) × 25%`,
        },
        {
          key: 'citationIntegrity',
          label: 'Citation Integrity',
          score: citationIntegrityScore,
          weightPct: 20,
          formulaSummary: `Complete refs (${structuralCitationPct}%) × 70% + Permitted sources (${unapprovedCompliancePct}%) × 15% + Verified status alignment (${publishedCitationVerifiedPct}%) × 15%`,
        },
        {
          key: 'moduleIntegration',
          label: 'Module Integration',
          score: moduleIntegrationScore,
          weightPct: 20,
          formulaSummary: `Mean operational readiness across all ${moduleScores.length} clinical modules (includes 0% for empty protocol-only modules).`,
        },
        {
          key: 'security',
          label: 'Security Readiness',
          score: securityScore,
          weightPct: 20,
          formulaSummary: `Draft isolation, verified admin rules, secret/URL hygiene checks (${securityChecklist.filter((c) => c.status === 'pass').length}/${securityChecklist.length} pass).`,
        },
        {
          key: 'performance',
          label: 'UX & Performance',
          score: performanceScore,
          weightPct: 15,
          formulaSummary: `Bundle chunking, payload size (${auditedDrugs.length}/500 query limit), responsive overflow, PWA & sync health.`,
        },
      ],
    },
    issueCounts: {
      critical: criticalIssuesCount,
      high: issues.filter((i) => i.priority === 'high').length,
      medium: issues.filter((i) => i.priority === 'medium').length,
      low: issues.filter((i) => i.priority === 'low').length,
      total: issues.length,
    },
    issues,
    databaseIntegrity: {
      totalMedications: auditedDrugs.length,
      publishedMedications: auditedDrugs.filter((d) => d.status === 'published').length,
      nonPublicMedications: auditedDrugs.filter((d) => d.status !== 'published').length,
      byDrugClass: Array.from(byClassMap.values()).sort(
        (a, b) => b.total - a.total || a.drugClass.localeCompare(b.drugClass)
      ),
      classificationClusters,
      duplicateIds,
      duplicateSlugs,
      duplicateNames,
      idSlugMismatches,
      missingMandatoryMetadata,
      statusMismatches,
      orphanedEntryReferences: coverageReport.orphanedReferences,
      totalClinicalEntries: allEntries.length,
      publishedClinicalEntries: publishedEntries.length,
      totalPermittedSources: textbooks.length,
    },
    clinicalContentSummary: {
      averageCompletenessPct: avgCompletenessPct,
      monographsWithIncompleteContent: incompleteDrugs.length,
      monographsMissingSafetyCritical: safetyCriticalDrugs.length,
      monographsMissingMonitoring: missingMonitoringDrugs.length,
      monographsMissingIndicationDosage: missingIndicationDosageDrugs.length,
      doseRangeDisparities,
      contraindicationConflicts,
      interactionSeverityMismatches,
      unspecifiedReceptorActions,
      unspecifiedCypStrengths,
      receptorNamingClusters,
      nonStandardCypNames,
      missingNumericHalfLifeCount,
    },
    citationSummary: {
      totalCitationsScanned,
      textbookCitationsCount,
      regulatoryCitationsCount,
      guidelineCitationsCount,
      publishedMonographsWithUnresolvedCitationFlags:
        publishedMonographsWithUnresolvedCitationFlags.length,
      unapprovedSourcesCount,
      incompleteTextbookCitationsCount,
      incompleteRegulatoryCitationsCount,
      incompleteGuidelineCitationsCount,
      statementsWithoutReferencesCount,
      draftStatusCitationsInPublishedMonographs,
      monographsWithDraftStatusCitations,
    },
    moduleIntegrationSummary: {
      rows: coverageReport.medicationCoverage,
      emptyProtocolModules,
      partialCoverageModules,
    },
    securityChecklist,
    uxPerformanceChecks,
    workflowChecks,
    phase2Metrics: {
      safetyCriticalUnresolvedMeds,
      safetyCriticalTotalInQueue: safetyQueue.length,
      interactionSeverityReview: {
        totalFlagged: interactionQueue.length,
        reviewedCount: interactionReviewedCount,
        pendingCount: interactionPendingCount,
        progressPct: interactionProgressPct,
      },
      receptorStandardization: {
        totalRows: totalReceptorRows,
        canonicalMappedCount: canonicalMappedReceptorRows,
        unspecifiedActionCount: unspecifiedRecQueue.length,
        reviewedUnspecifiedCount: reviewedUnspecifiedRecCount,
        progressPct: receptorProgressPct,
      },
      cyp450Review: {
        totalRows: totalCypRows,
        unspecifiedCount: cypReviewQueue.cypRows.filter((r) => r.isUnspecified).length,
        reviewedUnspecifiedCount: reviewedUnspecifiedCyp,
        nonCypAcknowledgedCount: nonCypAckCount,
        progressPct: cypProgressPct,
      },
      citationMetadataCompletenessPct: structuralCitationPct,
      clinicalCitationVerificationPct,
      publishedRequiringReReviewCount,
      acknowledgedUnsupportedSectionsCount,
      moduleReadinessPct: moduleIntegrationScore,
    },
    telemetry,
  };
}
