import { normalizeReceptorTarget } from '@/src/data/receptorRegistry';
import {
  auditMonographCompleteness,
  type ClinicalFieldAuditItem,
} from '@/src/lib/completenessAudit';
import {
  getCitationValidationDetails,
  isConcentrationGuidedDosingAgent,
} from '@/src/lib/validation';
import {
  MONOGRAPH_STATEMENT_FIELDS,
  type ClinicalEntry,
  type ClinicalRevision,
  type ClinicalSeverity,
  type ClinicalStatement,
  type ContentStatus,
  type CypEnzymeItem,
  type DrugMonograph,
  type ReceptorActivityItem,
  type TextbookCitation,
  type UnsupportedSectionAcknowledgement,
} from '@/src/types/clinical';

// ============================================================================
// A. SAFETY-CRITICAL CONTENT REVIEW QUEUE
// ============================================================================

export const PRIORITY_SAFETY_DRUGS = [
  'bromazepam',
  'chlorpromazine',
  'hydroxyzine',
  'lithium',
  'zolpidem',
  'zopiclone',
  'trifluoperazine',
];

export interface DosageConflictFinding {
  detail: string;
  startingText: string;
  therapeuticText: string;
  maximumText: string;
}

export interface SafetyCriticalQueueItem {
  drug: DrugMonograph;
  isNamedPriorityDrug: boolean;
  priorityRank: number;
  completenessPct: number;
  missingSafetyFields: ClinicalFieldAuditItem[];
  unacknowledgedSafetyFields: ClinicalFieldAuditItem[];
  acknowledgedSafetyFields: ClinicalFieldAuditItem[];
  dosageConflicts: DosageConflictFinding[];
  supportsConcentrationGuidedDosing: boolean;
  existingClinicalStatementsCount: number;
  existingClinicalStatementsPreview: Array<{ fieldLabel: string; text: string }>;
  existingApprovedReferences: TextbookCitation[];
  recommendedActions: string[];
  acknowledgements: UnsupportedSectionAcknowledgement[];
  resolutionHistory: ClinicalRevision[];
  unresolvedIssueCount: number;
  publishBlocked: boolean;
}

function parseDailyMgBounds(
  text: string
): { min: number; max: number; isSubsetQualified: boolean } | null {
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
  const isSubsetQualified =
    lower.includes('maximum not specified') ||
    lower.includes('anxiety maximum') ||
    lower.includes('im psychosis') ||
    lower.includes('pediatric') ||
    lower.includes('geriatric');
  return { min, max, isSubsetQualified };
}

export function detectDosageConflictsForDrug(drug: DrugMonograph): DosageConflictFinding[] {
  const startText = (drug.startingDose || []).map((s) => s.text).join(' • ');
  const therText = (drug.therapeuticDose || []).map((s) => s.text).join(' • ');
  const maxText = (drug.maximumDose || []).map((s) => s.text).join(' • ');
  const sr = parseDailyMgBounds(startText);
  const tr = parseDailyMgBounds(therText);
  const mr = parseDailyMgBounds(maxText);
  const conflicts: DosageConflictFinding[] = [];

  if (sr && tr && sr.min > tr.max) {
    conflicts.push({
      detail: `Starting dose floor (${sr.min} mg) exceeds therapeutic range ceiling (${tr.max} mg).`,
      startingText: startText,
      therapeuticText: therText,
      maximumText: maxText,
    });
  }
  if (sr && mr && sr.min > mr.max) {
    conflicts.push({
      detail: `Starting dose floor (${sr.min} mg) exceeds extracted maximum (${mr.max} mg).`,
      startingText: startText,
      therapeuticText: therText,
      maximumText: maxText,
    });
  }
  if (tr && mr && tr.min > mr.max) {
    conflicts.push({
      detail: mr.isSubsetQualified
        ? `Usual therapeutic range (${tr.min}–${tr.max} mg/day) exceeds subset/route maximum (${mr.max} mg/day); primary oral maximum is not specified separately in source.`
        : `Therapeutic dose minimum (${tr.min} mg) exceeds documented maximum (${mr.max} mg).`,
      startingText: startText,
      therapeuticText: therText,
      maximumText: maxText,
    });
  }

  return conflicts;
}

function collectApprovedRefsForDrug(drug: DrugMonograph): TextbookCitation[] {
  const seen = new Map<string, TextbookCitation>();
  const addRef = (r: TextbookCitation) => {
    const key = `${r.textbookTitle}|${r.edition}|${r.pageNumber}|${r.section}`;
    if (!seen.has(key)) seen.set(key, r);
  };
  for (const r of drug.references || []) addRef(r);
  for (const f of MONOGRAPH_STATEMENT_FIELDS) {
    for (const s of drug[f.key] || []) {
      for (const r of s.references || []) addRef(r);
    }
  }
  return Array.from(seen.values());
}

export function buildSafetyCriticalReviewQueue(
  drugs: DrugMonograph[],
  revisions: ClinicalRevision[] = []
): SafetyCriticalQueueItem[] {
  const revByEntity = new Map<string, ClinicalRevision[]>();
  for (const rev of revisions) {
    if (rev.entityType !== 'drug') continue;
    const arr = revByEntity.get(rev.entityId) || [];
    arr.push(rev);
    revByEntity.set(rev.entityId, arr);
  }

  const items: SafetyCriticalQueueItem[] = [];

  for (const drug of drugs) {
    const completeness = auditMonographCompleteness(drug);
    const dosageConflicts = detectDosageConflictsForDrug(drug);
    const slugLower = (drug.slug || drug.id || drug.genericName).toLowerCase();
    const namedIndex = PRIORITY_SAFETY_DRUGS.findIndex(
      (p) => slugLower === p || drug.genericName.toLowerCase() === p
    );
    const isNamedPriorityDrug = namedIndex !== -1;

    const ackedMap = new Map(
      (drug.unsupportedSectionAcknowledgements || []).map((a) => [a.fieldKey, a])
    );
    const hasDosageConflictAck = ackedMap.has('dosageConflictReview');
    const effectiveConflicts = hasDosageConflictAck ? [] : dosageConflicts;

    const unresolvedIssueCount =
      completeness.unacknowledgedMissingSafetyCritical.length + effectiveConflicts.length;

    if (
      !isNamedPriorityDrug &&
      completeness.missingSafetyCritical.length === 0 &&
      dosageConflicts.length === 0
    ) {
      continue;
    }

    const supportsConcentrationGuidedDosing = isConcentrationGuidedDosingAgent(drug);

    const previewStatements: Array<{ fieldLabel: string; text: string }> = [];
    let totalStmtCount = 0;
    for (const f of MONOGRAPH_STATEMENT_FIELDS) {
      const list = drug[f.key] || [];
      totalStmtCount += list.length;
      if (list.length > 0 && previewStatements.length < 8) {
        previewStatements.push({
          fieldLabel: f.label,
          text: list[0].text,
        });
      }
    }

    const recommendedActions: string[] = [];
    if (supportsConcentrationGuidedDosing && completeness.unacknowledgedMissingSafetyCritical.some((f) => f.key === 'maximumDose')) {
      recommendedActions.push(
        'Record explicit individualized / serum concentration-guided dosing acknowledgement for Maximum Dose rather than forcing an arbitrary fixed mg ceiling.'
      );
    } else if (completeness.unacknowledgedMissingSafetyCritical.length > 0) {
      recommendedActions.push(
        `Extract verified ${completeness.unacknowledgedMissingSafetyCritical.map((f) => f.label).join(', ')} from approved textbooks/SmPC, OR record explicit unsupported/N/A reviewer acknowledgement.`
      );
    }
    if (effectiveConflicts.length > 0) {
      recommendedActions.push(
        'Verify indication-specific and route-specific maximum dose limits in approved sources and clarify wording or record clinical dosage scope acknowledgement.'
      );
    }
    if (unresolvedIssueCount > 0 && drug.status === 'published') {
      recommendedActions.push(
        'Remediation required: resolve/acknowledge safety gaps or transition published monograph back to pending_review until verified.'
      );
    }
    if (recommendedActions.length === 0) {
      recommendedActions.push('All missing safety sections or dosage notes have recorded reviewer acknowledgements.');
    }

    items.push({
      drug,
      isNamedPriorityDrug,
      priorityRank: isNamedPriorityDrug ? namedIndex : 100 + (100 - completeness.percentage),
      completenessPct: completeness.percentage,
      missingSafetyFields: completeness.missingSafetyCritical,
      unacknowledgedSafetyFields: completeness.unacknowledgedMissingSafetyCritical,
      acknowledgedSafetyFields: completeness.missingSafetyCritical.filter((f) => Boolean(f.acknowledgement)),
      dosageConflicts,
      supportsConcentrationGuidedDosing,
      existingClinicalStatementsCount: totalStmtCount,
      existingClinicalStatementsPreview: previewStatements,
      existingApprovedReferences: collectApprovedRefsForDrug(drug),
      recommendedActions,
      acknowledgements: drug.unsupportedSectionAcknowledgements || [],
      resolutionHistory: revByEntity.get(drug.id) || [],
      unresolvedIssueCount,
      publishBlocked: completeness.unacknowledgedMissingSafetyCritical.length > 0,
    });
  }

  return items.sort(
    (a, b) =>
      a.priorityRank - b.priorityRank ||
      b.unresolvedIssueCount - a.unresolvedIssueCount ||
      a.completenessPct - b.completenessPct
  );
}

// ============================================================================
// B. DRUG INTERACTION SEVERITY REVIEW QUEUE
// ============================================================================

export interface InteractionSeverityQueueItem {
  key: string;
  drug: DrugMonograph;
  statementIndex: number;
  statement: ClinicalStatement;
  interactingDrugOrClass: string;
  currentSeverity: ClinicalSeverity | 'unset';
  advisorySuggestedSeverity: ClinicalSeverity;
  matchedTerms: string[];
  reasonForSuggestion: string;
  supportingReferences: TextbookCitation[];
  isReviewed: boolean;
}

const INTERACTION_SEVERITY_PATTERNS: Array<{
  pattern: string;
  advisorySeverity: ClinicalSeverity;
  reason: string;
}> = [
  {
    pattern: 'contraindicated',
    advisorySeverity: 'contraindicated',
    reason: 'Statement explicitly uses the term "contraindicated".',
  },
  {
    pattern: 'never combine',
    advisorySeverity: 'contraindicated',
    reason: 'Statement states "never combine" co-administration.',
  },
  {
    pattern: 'fatal',
    advisorySeverity: 'high_risk',
    reason: 'Statement warns of potentially fatal toxicity (e.g., MAOI serotonin toxicity or opioid overdose).',
  },
  {
    pattern: 'serotonin toxicity',
    advisorySeverity: 'high_risk',
    reason: 'Statement warns of severe or life-threatening serotonin toxicity.',
  },
  {
    pattern: 'serotonin syndrome',
    advisorySeverity: 'high_risk',
    reason: 'Statement warns of serotonin syndrome.',
  },
  {
    pattern: 'torsade',
    advisorySeverity: 'high_risk',
    reason: 'Statement cites Torsades de Pointes arrhythmia risk.',
  },
  {
    pattern: 'qt prolongation',
    advisorySeverity: 'high_risk',
    reason: 'Statement cites QT interval prolongation risk.',
  },
  {
    pattern: 'qtc prolongation',
    advisorySeverity: 'high_risk',
    reason: 'Statement cites QTc interval prolongation risk.',
  },
  {
    pattern: 'agranulocytosis',
    advisorySeverity: 'high_risk',
    reason: 'Statement cites additive agranulocytosis or severe hematologic toxicity.',
  },
  {
    pattern: 'avoid concomitant',
    advisorySeverity: 'high_risk',
    reason: 'Statement advises avoiding concomitant therapy.',
  },
];

function extractInteractingTargetLabel(stmt: ClinicalStatement): string {
  if (stmt.label && stmt.label.trim()) return stmt.label.trim();
  const text = stmt.text.trim();
  // Cleanly pull the subject clause (first ~65 chars up to colon/semicolon/verb)
  const colonIdx = text.indexOf(':');
  if (colonIdx > 2 && colonIdx <= 60) return text.slice(0, colonIdx).trim();
  const semiIdx = text.indexOf(';');
  const firstClause = semiIdx > 0 && semiIdx <= 70 ? text.slice(0, semiIdx) : text.slice(0, 70);
  return firstClause.replace(/\s+\S*$/, '').trim() || 'Unspecified interacting agent(s)';
}

export function buildInteractionSeverityQueue(
  drugs: DrugMonograph[]
): InteractionSeverityQueueItem[] {
  const items: InteractionSeverityQueueItem[] = [];

  for (const drug of drugs) {
    (drug.drugInteractions || []).forEach((stmt, idx) => {
      const lower = (stmt.text || '').toLowerCase();
      const matched = INTERACTION_SEVERITY_PATTERNS.filter((p) => lower.includes(p.pattern));
      if (matched.length === 0) return;

      const currentSev: ClinicalSeverity | 'unset' = stmt.severity || 'unset';
      const needsElevation = !stmt.severity || stmt.severity === 'standard';
      if (!needsElevation && !stmt.severityReviewedBy) return;

      // Advisory heuristic picks highest matched warning tier, strictly as reviewer guidance
      const advisory = matched.some((m) => m.advisorySeverity === 'contraindicated')
        ? 'contraindicated'
        : 'high_risk';

      items.push({
        key: `${drug.id}::${stmt.id || idx}`,
        drug,
        statementIndex: idx,
        statement: stmt,
        interactingDrugOrClass: extractInteractingTargetLabel(stmt),
        currentSeverity: currentSev,
        advisorySuggestedSeverity: advisory,
        matchedTerms: matched.map((m) => m.pattern),
        reasonForSuggestion: matched.map((m) => m.reason).join(' '),
        supportingReferences: stmt.references || [],
        isReviewed: Boolean(stmt.severityReviewedBy) || !needsElevation,
      });
    });
  }

  return items.sort(
    (a, b) =>
      Number(a.isReviewed) - Number(b.isReviewed) ||
      a.drug.genericName.localeCompare(b.drug.genericName)
  );
}

// ============================================================================
// C. UNSPECIFIED RECEPTOR ACTIONS QUEUE
// ============================================================================

export interface UnspecifiedReceptorQueueItem {
  key: string;
  drug: DrugMonograph;
  rowIndex: number;
  item: ReceptorActivityItem;
  canonicalTarget: string;
  targetType: string;
  isReviewed: boolean;
}

export function buildUnspecifiedReceptorQueue(
  drugs: DrugMonograph[]
): UnspecifiedReceptorQueueItem[] {
  const items: UnspecifiedReceptorQueueItem[] = [];
  for (const drug of drugs) {
    (drug.receptorActivity || []).forEach((rec, idx) => {
      if (rec.action === 'unspecified' || rec.reviewedBy) {
        const norm = normalizeReceptorTarget(rec.receptor);
        items.push({
          key: `${drug.id}::${rec.id || idx}`,
          drug,
          rowIndex: idx,
          item: rec,
          canonicalTarget: norm.canonicalName,
          targetType: norm.targetType,
          isReviewed: rec.action !== 'unspecified' || Boolean(rec.reviewedBy),
        });
      }
    });
  }
  return items.sort(
    (a, b) =>
      Number(a.isReviewed) - Number(b.isReviewed) ||
      a.drug.genericName.localeCompare(b.drug.genericName)
  );
}

// ============================================================================
// D. CYP450 PROFILE QUALITY REVIEW QUEUE
// ============================================================================

export const EXPECTED_STRENGTHS_BY_ROLE: Record<
  CypEnzymeItem['role'],
  ReadonlyArray<CypEnzymeItem['strength']>
> = {
  substrate: ['major', 'minor', 'unspecified'],
  inhibitor: ['strong', 'moderate', 'weak', 'unspecified'],
  inducer: ['strong', 'moderate', 'weak', 'unspecified'],
};

export interface CypQualityQueueItem {
  key: string;
  drug: DrugMonograph;
  rowIndex: number;
  item: CypEnzymeItem;
  roleStrengthMismatch: boolean;
  isUnspecified: boolean;
  isReviewed: boolean;
  recommendedStrengthOptions: ReadonlyArray<CypEnzymeItem['strength']>;
  guidanceNote: string;
}

export interface NonCypMetabolismCandidate {
  drug: DrugMonograph;
  metabolismSummary: string;
  hasNonCypAck: boolean;
  acknowledgement?: UnsupportedSectionAcknowledgement;
}

export function buildCypQualityReviewQueue(drugs: DrugMonograph[]): {
  cypRows: CypQualityQueueItem[];
  nonCypCandidates: NonCypMetabolismCandidate[];
} {
  const cypRows: CypQualityQueueItem[] = [];
  const nonCypCandidates: NonCypMetabolismCandidate[] = [];

  for (const drug of drugs) {
    const cypList = drug.cypProfile || [];
    if (cypList.length === 0) {
      const metabSummary = (drug.metabolism || []).map((m) => m.text).join(' • ');
      const ack = (drug.unsupportedSectionAcknowledgements || []).find(
        (a) => a.fieldKey === 'cypProfile'
      );
      nonCypCandidates.push({
        drug,
        metabolismSummary: metabSummary,
        hasNonCypAck: Boolean(ack),
        acknowledgement: ack,
      });
      continue;
    }

    cypList.forEach((cyp, idx) => {
      const allowedForRole = EXPECTED_STRENGTHS_BY_ROLE[cyp.role];
      const roleStrengthMismatch = !allowedForRole.includes(cyp.strength);
      const isUnspecified = cyp.strength === 'unspecified';

      if (!isUnspecified && !roleStrengthMismatch && !cyp.reviewedBy) {
        return;
      }

      const guidanceNote =
        cyp.role === 'substrate'
          ? 'Substrate pathways classify as Major or Minor fraction metabolized — or remain Unspecified when source texts do not quantify fractional clearance (do NOT apply strong/moderate/weak to substrates).'
          : `${cyp.role === 'inhibitor' ? 'Inhibitors' : 'Inducers'} classify as Strong, Moderate, or Weak (FDA/Stahl criteria), or Unspecified if unquantified in sources.`;

      cypRows.push({
        key: `${drug.id}::${cyp.id || idx}`,
        drug,
        rowIndex: idx,
        item: cyp,
        roleStrengthMismatch,
        isUnspecified,
        isReviewed: Boolean(cyp.reviewedBy),
        recommendedStrengthOptions: allowedForRole,
        guidanceNote,
      });
    });
  }

  cypRows.sort(
    (a, b) =>
      Number(a.isReviewed) - Number(b.isReviewed) ||
      Number(b.roleStrengthMismatch) - Number(a.roleStrengthMismatch) ||
      a.drug.genericName.localeCompare(b.drug.genericName)
  );
  nonCypCandidates.sort(
    (a, b) =>
      Number(a.hasNonCypAck) - Number(b.hasNonCypAck) ||
      a.drug.genericName.localeCompare(b.drug.genericName)
  );

  return { cypRows, nonCypCandidates };
}

// ============================================================================
// F. CITATION VERIFICATION GOVERNANCE QUEUE
// ============================================================================

export type CitationLocation =
  | { kind: 'monograph_ref'; refIndex: number }
  | { kind: 'statement'; fieldKey: keyof DrugMonograph; statementIndex: number; refIndex: number }
  | { kind: 'receptor'; rowIndex: number; refIndex: number }
  | { kind: 'cyp'; rowIndex: number; refIndex: number };

export interface CitationGovernanceItem {
  key: string;
  drugId: string;
  drugName: string;
  drugStatus: ContentStatus;
  sectionLabel: string;
  associatedStatementPreview: string;
  citation: TextbookCitation;
  metadataComplete: boolean;
  missingMetadataFields: string[];
  permittedSourceValid: boolean;
  sourceTypeLabel: string;
  location: CitationLocation;
}

export function buildCitationGovernanceQueue(drugs: DrugMonograph[]): CitationGovernanceItem[] {
  const items: CitationGovernanceItem[] = [];
  const formatQueueSourceLabel = (sourceType: CitationGovernanceItem['citation']['sourceType']) =>
    sourceType === 'regulatory_product_information'
      ? 'Regulatory SmPC'
      : sourceType === 'clinical_guideline'
        ? 'Clinical Guideline'
        : 'Textbook';

  for (const drug of drugs) {
    (drug.references || []).forEach((cit, rIdx) => {
      const details = getCitationValidationDetails(cit);
      items.push({
        key: `${drug.id}::monograph::${rIdx}::${cit.id}`,
        drugId: drug.id,
        drugName: drug.genericName,
        drugStatus: drug.status,
        sectionLabel: 'Monograph Primary References',
        associatedStatementPreview: `${drug.genericName} (${drug.drugClass})`,
        citation: cit,
        metadataComplete: !details.issues.includes('incomplete_citation'),
        missingMetadataFields: details.missingFields,
        permittedSourceValid: details.isPermitted,
        sourceTypeLabel: formatQueueSourceLabel(details.sourceType),
        location: { kind: 'monograph_ref', refIndex: rIdx },
      });
    });

    for (const field of MONOGRAPH_STATEMENT_FIELDS) {
      const stmts = drug[field.key] || [];
      stmts.forEach((stmt, sIdx) => {
        (stmt.references || []).forEach((cit, rIdx) => {
          const details = getCitationValidationDetails(cit);
          items.push({
            key: `${drug.id}::${field.key}::${sIdx}::${rIdx}::${cit.id}`,
            drugId: drug.id,
            drugName: drug.genericName,
            drugStatus: drug.status,
            sectionLabel: field.label,
            associatedStatementPreview: stmt.text,
            citation: cit,
            metadataComplete: !details.issues.includes('incomplete_citation'),
            missingMetadataFields: details.missingFields,
            permittedSourceValid: details.isPermitted,
            sourceTypeLabel: formatQueueSourceLabel(details.sourceType),
            location: { kind: 'statement', fieldKey: field.key, statementIndex: sIdx, refIndex: rIdx },
          });
        });
      });
    }

    (drug.receptorActivity || []).forEach((rec, rowIdx) => {
      (rec.references || []).forEach((cit, rIdx) => {
        const details = getCitationValidationDetails(cit);
        items.push({
          key: `${drug.id}::receptor::${rowIdx}::${rIdx}::${cit.id}`,
          drugId: drug.id,
          drugName: drug.genericName,
          drugStatus: drug.status,
          sectionLabel: 'Receptor Activity',
          associatedStatementPreview: `${rec.receptor} (${rec.action}): ${rec.affinitySummary || 'No affinity note'}`,
          citation: cit,
          metadataComplete: !details.issues.includes('incomplete_citation'),
          missingMetadataFields: details.missingFields,
          permittedSourceValid: details.isPermitted,
          sourceTypeLabel: formatQueueSourceLabel(details.sourceType),
          location: { kind: 'receptor', rowIndex: rowIdx, refIndex: rIdx },
        });
      });
    });

    (drug.cypProfile || []).forEach((cyp, rowIdx) => {
      (cyp.references || []).forEach((cit, rIdx) => {
        const details = getCitationValidationDetails(cit);
        items.push({
          key: `${drug.id}::cyp::${rowIdx}::${rIdx}::${cit.id}`,
          drugId: drug.id,
          drugName: drug.genericName,
          drugStatus: drug.status,
          sectionLabel: 'CYP450 Profile',
          associatedStatementPreview: `${cyp.enzyme} ${cyp.role} (${cyp.strength})${cyp.clinicalNote ? ` — ${cyp.clinicalNote}` : ''}`,
          citation: cit,
          metadataComplete: !details.issues.includes('incomplete_citation'),
          missingMetadataFields: details.missingFields,
          permittedSourceValid: details.isPermitted,
          sourceTypeLabel: formatQueueSourceLabel(details.sourceType),
          location: { kind: 'cyp', rowIndex: rowIdx, refIndex: rIdx },
        });
      });
    });
  }

  return items;
}

export function applyBatchCitationVerificationToDrug(
  drug: DrugMonograph,
  selectedKeys: Set<string>,
  options: {
    targetStatus: ContentStatus;
    reviewerName: string;
    reviewDate: string;
    verificationNote?: string;
    confirmedExplicitly: boolean;
  }
): { updatedDrug: DrugMonograph; updatedCount: number } {
  if (!options.confirmedExplicitly) {
    throw new Error('Explicit reviewer confirmation is required before modifying citation verification statuses.');
  }
  if (!options.reviewerName.trim()) {
    throw new Error('Reviewer name is required for citation verification audit records.');
  }

  const nextDrug: DrugMonograph = structuredClone(drug);
  let updatedCount = 0;

  const maybeUpdate = (cit: TextbookCitation, key: string): TextbookCitation => {
    if (!selectedKeys.has(key)) return cit;
    updatedCount += 1;
    return {
      ...cit,
      verificationStatus: options.targetStatus,
      reviewDate: options.reviewDate,
      verifiedBy: options.reviewerName,
      ...(options.verificationNote
        ? { notes: cit.notes ? `${cit.notes} | ${options.verificationNote}` : options.verificationNote }
        : {}),
    };
  };

  nextDrug.references = (nextDrug.references || []).map((c, idx) =>
    maybeUpdate(c, `${drug.id}::monograph::${idx}::${c.id}`)
  );

  for (const field of MONOGRAPH_STATEMENT_FIELDS) {
    const list = nextDrug[field.key];
    if (Array.isArray(list)) {
      nextDrug[field.key] = list.map((stmt, sIdx) => ({
        ...stmt,
        references: (stmt.references || []).map((c, rIdx) =>
          maybeUpdate(c, `${drug.id}::${field.key}::${sIdx}::${rIdx}::${c.id}`)
        ),
      }));
    }
  }

  nextDrug.receptorActivity = (nextDrug.receptorActivity || []).map((rec, rowIdx) => ({
    ...rec,
    references: (rec.references || []).map((c, rIdx) =>
      maybeUpdate(c, `${drug.id}::receptor::${rowIdx}::${rIdx}::${c.id}`)
    ),
  }));

  nextDrug.cypProfile = (nextDrug.cypProfile || []).map((cyp, rowIdx) => ({
    ...cyp,
    references: (cyp.references || []).map((c, rIdx) =>
      maybeUpdate(c, `${drug.id}::cyp::${rowIdx}::${rIdx}::${c.id}`)
    ),
  }));

  return { updatedDrug: nextDrug, updatedCount };
}

export interface EntryCitationItem {
  key: string;
  scope: 'entry' | 'statement';
  locationLabel: string;
  statementPreview: string;
  citation: TextbookCitation;
  metadataComplete: boolean;
  missingMetadataFields: string[];
  permittedSourceValid: boolean;
  sourceTypeLabel: string;
  refIndex: number;
  statementIndex?: number;
}

function formatEntrySourceTypeLabel(sourceType: TextbookCitation['sourceType']): string {
  return sourceType === 'regulatory_product_information'
    ? 'Regulatory SmPC'
    : sourceType === 'clinical_guideline'
      ? 'Clinical Guideline'
      : 'Textbook';
}

export function listClinicalEntryCitations(entry: ClinicalEntry): EntryCitationItem[] {
  const items: EntryCitationItem[] = [];

  (entry.references || []).forEach((cit, rIdx) => {
    const details = getCitationValidationDetails(cit);
    items.push({
      key: `entry::${rIdx}::${cit.id}`,
      scope: 'entry',
      locationLabel: 'Entry-level reference',
      statementPreview: entry.title,
      citation: cit,
      metadataComplete: !details.issues.includes('incomplete_citation'),
      missingMetadataFields: details.missingFields,
      permittedSourceValid: details.isPermitted,
      sourceTypeLabel: formatEntrySourceTypeLabel(details.sourceType),
      refIndex: rIdx,
    });
  });

  (entry.statements || []).forEach((stmt, sIdx) => {
    const labelSuffix = stmt.label?.trim() ? ` — ${stmt.label.trim()}` : '';
    (stmt.references || []).forEach((cit, rIdx) => {
      const details = getCitationValidationDetails(cit);
      items.push({
        key: `stmt::${sIdx}::${rIdx}::${cit.id}`,
        scope: 'statement',
        locationLabel: `Statement ${sIdx + 1}${labelSuffix}`,
        statementPreview: stmt.text,
        citation: cit,
        metadataComplete: !details.issues.includes('incomplete_citation'),
        missingMetadataFields: details.missingFields,
        permittedSourceValid: details.isPermitted,
        sourceTypeLabel: formatEntrySourceTypeLabel(details.sourceType),
        refIndex: rIdx,
        statementIndex: sIdx,
      });
    });
  });

  return items;
}

export function applyExplicitCitationVerificationToEntry(
  entry: ClinicalEntry,
  selectedKeys: Set<string>,
  options: {
    targetStatus: ContentStatus;
    reviewerName: string;
    reviewDate: string;
    verificationNote?: string;
    confirmedExplicitly: boolean;
    updateEntryReviewer?: boolean;
  }
): { updatedEntry: ClinicalEntry; updatedCount: number } {
  if (!options.confirmedExplicitly) {
    throw new Error(
      'Explicit reviewer confirmation is required before modifying citation verification statuses.'
    );
  }
  const cleanReviewer = options.reviewerName.trim();
  const cleanDate = options.reviewDate.trim();
  if (!cleanReviewer) {
    throw new Error('Reviewer name is required for citation verification audit records.');
  }
  if (!cleanDate) {
    throw new Error('Review date is required for citation verification audit records.');
  }

  let updatedCount = 0;
  const note = options.verificationNote?.trim();

  const maybeUpdate = (cit: TextbookCitation, key: string): TextbookCitation => {
    if (!selectedKeys.has(key)) return cit;
    updatedCount += 1;
    return {
      ...cit,
      verificationStatus: options.targetStatus,
      reviewDate: cleanDate,
      verifiedBy: cleanReviewer,
      ...(note ? { notes: cit.notes ? `${cit.notes} | ${note}` : note } : {}),
    };
  };

  // Preserve every existing entry-level and statement-level citation intact
  const nextEntryRefs = (entry.references || []).map((cit, rIdx) =>
    maybeUpdate(cit, `entry::${rIdx}::${cit.id}`)
  );
  const nextStatements = (entry.statements || []).map((stmt, sIdx) => ({
    ...stmt,
    references: (stmt.references || []).map((cit, rIdx) =>
      maybeUpdate(cit, `stmt::${sIdx}::${rIdx}::${cit.id}`)
    ),
  }));

  const shouldUpdateEntryReviewer = options.updateEntryReviewer !== false && updatedCount > 0;

  return {
    updatedEntry: {
      ...entry,
      references: nextEntryRefs,
      statements: nextStatements,
      reviewerName: shouldUpdateEntryReviewer ? cleanReviewer : entry.reviewerName,
      lastReviewedDate: shouldUpdateEntryReviewer ? cleanDate : entry.lastReviewedDate,
    },
    updatedCount,
  };
}

