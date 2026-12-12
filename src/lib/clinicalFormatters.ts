import type {
  ClinicalSeverity,
  ContentStatus,
  CypEnzymeItem,
  ReceptorActivityItem,
} from '@/src/types/clinical';

const RECEPTOR_ACTION_LABELS: Record<ReceptorActivityItem['action'], string> = {
  agonist: 'Agonist',
  partial_agonist: 'Partial agonist',
  antagonist: 'Antagonist',
  inverse_agonist: 'Inverse agonist',
  inhibitor: 'Inhibitor',
  modulator: 'Modulator',
  unspecified: 'Unspecified',
};

const CYP_ROLE_LABELS: Record<CypEnzymeItem['role'], string> = {
  substrate: 'Substrate',
  inhibitor: 'Inhibitor',
  inducer: 'Inducer',
};

const CYP_STRENGTH_LABELS: Record<CypEnzymeItem['strength'], string> = {
  major: 'Major',
  minor: 'Minor',
  strong: 'Strong',
  moderate: 'Moderate',
  weak: 'Weak',
  unspecified: 'Unspecified',
};

const CONTENT_STATUS_LABELS: Record<ContentStatus, string> = {
  draft: 'Draft',
  pending_review: 'Pending review',
  verified: 'Verified',
  published: 'Published',
};

const CLINICAL_SEVERITY_LABELS: Record<ClinicalSeverity, string> = {
  standard: 'Standard',
  caution: 'Caution',
  high_risk: 'High risk',
  contraindicated: 'Contraindicated',
};

export function formatEnumLabel(value: string): string {
  if (!value) return '';
  const spaced = value.replace(/_/g, ' ').trim();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1).toLowerCase();
}

export function formatReceptorAction(action: ReceptorActivityItem['action'] | string): string {
  return (
    RECEPTOR_ACTION_LABELS[action as ReceptorActivityItem['action']] ?? formatEnumLabel(action)
  );
}

export function formatCypRole(role: CypEnzymeItem['role'] | string): string {
  return CYP_ROLE_LABELS[role as CypEnzymeItem['role']] ?? formatEnumLabel(role);
}

export function formatCypStrength(strength: CypEnzymeItem['strength'] | string): string {
  return CYP_STRENGTH_LABELS[strength as CypEnzymeItem['strength']] ?? formatEnumLabel(strength);
}

export function formatContentStatus(status: ContentStatus | string): string {
  return CONTENT_STATUS_LABELS[status as ContentStatus] ?? formatEnumLabel(status);
}

export function formatClinicalSeverity(severity: ClinicalSeverity | string): string {
  return CLINICAL_SEVERITY_LABELS[severity as ClinicalSeverity] ?? formatEnumLabel(severity);
}
