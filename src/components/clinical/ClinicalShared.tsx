import React, { useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  BookOpen,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  Lock,
  ShieldAlert,
} from 'lucide-react';
import { Button } from '@/src/components/ui/button';
import {
  CLINICAL_DISCLAIMER,
  EMPTY_STATE_MESSAGE,
  NO_REFERENCED_DATA_MESSAGE,
  PENDING_GUIDELINE_REFERENCE_MESSAGE,
  PENDING_REFERENCE_MESSAGE,
  PENDING_REGULATORY_REFERENCE_MESSAGE,
} from '@/src/data/permittedTextbooks';
import { cn } from '@/src/lib/utils';
import {
  isValidOfficialSourceUrl,
  resolveCitationSourceType,
} from '@/src/lib/validation';
import type {
  ClinicalSeverity,
  ClinicalStatement,
  ContentStatus,
  TextbookCitation,
} from '@/src/types/clinical';

export const StatusText: React.FC<{ status: ContentStatus }> = ({ status }) => {
  const styles: Record<ContentStatus, { label: string; color: string }> = {
    draft: { label: 'Draft', color: 'text-slate-600 dark:text-slate-400' },
    pending_review: { label: 'Pending Review', color: 'text-amber-700 dark:text-amber-400' },
    verified: { label: 'Verified', color: 'text-teal-700 dark:text-teal-400' },
    published: { label: 'Published', color: 'text-emerald-700 dark:text-emerald-400' },
  };
  const item = styles[status] || styles.draft;
  return <span className={cn('font-medium', item.color)}>{item.label}</span>;
};

export const SeverityLabel: React.FC<{ severity?: ClinicalSeverity }> = ({ severity }) => {
  if (!severity || severity === 'standard') return null;
  if (severity === 'contraindicated') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 dark:text-red-400">
        <AlertOctagon className="h-3.5 w-3.5 shrink-0" />
        Contraindicated
      </span>
    );
  }
  if (severity === 'high_risk') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 dark:text-red-400">
        <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
        High-Risk Warning
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 dark:text-amber-400">
      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
      Clinical Caution
    </span>
  );
};

export const VerificationBadge: React.FC<{
  state: 'clinically_verified' | 'published_pending_signoff' | 'unverified';
  label: string;
  authorityLabel?: string;
}> = ({ state, label, authorityLabel }) => {
  const colorClass =
    state === 'clinically_verified'
      ? 'text-emerald-700 dark:text-emerald-400 border-emerald-500/30 bg-emerald-50/40 dark:bg-emerald-950/20'
      : state === 'published_pending_signoff'
        ? 'text-amber-800 dark:text-amber-300 border-amber-500/30 bg-amber-50/40 dark:bg-amber-950/20'
        : 'text-slate-600 dark:text-slate-400 border-border bg-muted/40';
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5 text-[11px]">
      <span className={cn('inline-flex items-center rounded border px-1.5 py-0.5 font-medium', colorClass)}>
        {label}
      </span>
      {authorityLabel && authorityLabel !== 'Unreferenced' && (
        <span className="font-mono text-muted-foreground">{authorityLabel}</span>
      )}
    </span>
  );
};

export function triggerTextDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export const ClinicalEmptyState: React.FC<{
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
  secondaryNote?: string;
}> = ({ title, description, actionLabel, onAction, secondaryNote }) => {
  return (
    <div className="rounded-lg border border-border bg-card px-6 py-10 text-center">
      <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-lg bg-muted text-muted-foreground">
        <BookOpen className="h-5 w-5" />
      </div>
      <h2 className="mt-4 font-display text-base font-semibold text-foreground">{title}</h2>
      <p className="mx-auto mt-1.5 max-w-xl text-sm font-medium text-teal-700 dark:text-teal-400">
        {EMPTY_STATE_MESSAGE}
      </p>
      {description && (
        <p className="mx-auto mt-2 max-w-xl text-sm text-muted-foreground leading-relaxed">
          {description}
        </p>
      )}
      {secondaryNote && (
        <p className="mx-auto mt-3 max-w-lg text-xs text-muted-foreground">{secondaryNote}</p>
      )}
      {actionLabel && onAction && (
        <div className="mt-5 flex justify-center">
          <Button variant="outline" size="sm" onClick={onAction}>
            {actionLabel}
          </Button>
        </div>
      )}
    </div>
  );
};

export const DisabledCalculatorNotice: React.FC<{
  title: string;
  limitations: string[];
}> = ({ title, limitations }) => {
  return (
    <div className="rounded-lg border border-amber-500/30 bg-amber-50/60 p-5 dark:bg-amber-950/20">
      <div className="flex items-start gap-3">
        <Lock className="mt-0.5 h-5 w-5 shrink-0 text-amber-700 dark:text-amber-400" />
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-x-2 text-xs text-amber-800 dark:text-amber-300">
            <span className="font-semibold">Clinical Safety Lock</span>
            <span aria-hidden="true">·</span>
            <span>Interactive computation disabled pending textbook validation</span>
          </div>
          <h3 className="font-display text-base font-semibold text-foreground">{title}</h3>
          <p className="text-sm text-muted-foreground leading-relaxed">
            {EMPTY_STATE_MESSAGE} Automated dosing calculations, cross-tapering schedules, and
            equivalence conversions remain disabled until underlying textbook tables and validated
            methodology are imported and approved.
          </p>
          {limitations.length > 0 && (
            <ul className="mt-2 space-y-1 text-xs text-muted-foreground list-disc pl-4">
              {limitations.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
};

export const ClinicalDisclaimerBanner: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  return (
    <div
      role="note"
      className={cn(
        'rounded-lg border border-border bg-muted/50 text-muted-foreground',
        compact ? 'px-4 py-3 text-xs' : 'px-5 py-4 text-xs leading-relaxed'
      )}
    >
      <span className="font-semibold text-foreground">Clinical Reference Notice: </span>
      {CLINICAL_DISCLAIMER}
    </div>
  );
};

export const CitationRow: React.FC<{ citation: TextbookCitation }> = ({ citation }) => {
  const sourceType = resolveCitationSourceType(citation);
  const isRegulatory = sourceType === 'regulatory_product_information';
  const isGuideline = sourceType === 'clinical_guideline';
  const hasValidUrl = isValidOfficialSourceUrl(citation.officialSourceUrl);

  const parts = isRegulatory
    ? [
        citation.publisher && `Publisher: ${citation.publisher}`,
        citation.jurisdiction && citation.jurisdiction,
        citation.revisionDate && `Rev. ${citation.revisionDate}`,
        citation.section && `Sec. ${citation.section}`,
        citation.chapter && `Ch. ${citation.chapter}`,
      ].filter(Boolean)
    : isGuideline
      ? [
          citation.publisher && citation.publisher,
          citation.edition && citation.edition,
          citation.publicationYear && citation.publicationYear,
          citation.section && `Sec. ${citation.section}`,
          citation.pageNumber && `pp. ${citation.pageNumber}`,
        ].filter(Boolean)
      : [
          citation.authorOrEditor && citation.authorOrEditor,
          citation.edition && `Ed. ${citation.edition}`,
          citation.publicationYear && citation.publicationYear,
          citation.chapter && `Ch. ${citation.chapter}`,
          citation.section && `Sec. ${citation.section}`,
          citation.pageNumber && `p. ${citation.pageNumber}`,
        ].filter(Boolean);

  return (
    <div className="border-t border-border/70 py-2 first:border-t-0">
      <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <span className="font-medium text-foreground">{citation.textbookTitle}</span>
          {isRegulatory && (
            <span className="font-mono text-[11px] text-teal-700 dark:text-teal-400">
              Regulatory product information
            </span>
          )}
          {isGuideline && (
            <span className="font-mono text-[11px] text-teal-700 dark:text-teal-400">
              Clinical guideline
            </span>
          )}
        </div>
        <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
          <StatusText status={citation.verificationStatus} />
          {citation.reviewDate ? ` · Reviewed ${citation.reviewDate}` : ''}
        </span>
      </div>
      <p className="mt-0.5 text-xs text-muted-foreground">
        {parts.length > 0
          ? parts.join(' · ')
          : isRegulatory
            ? PENDING_REGULATORY_REFERENCE_MESSAGE
            : isGuideline
              ? PENDING_GUIDELINE_REFERENCE_MESSAGE
              : PENDING_REFERENCE_MESSAGE}
      </p>
      {hasValidUrl && citation.officialSourceUrl && (
        <p className="mt-0.5 text-xs">
          <a
            href={citation.officialSourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-mono text-[11px] text-teal-700 hover:underline dark:text-teal-400 break-all"
          >
            {citation.officialSourceUrl}
            <ExternalLink className="h-3 w-3 shrink-0" />
          </a>
        </p>
      )}
      {citation.notes && (
        <p className="mt-1 text-xs text-muted-foreground italic">{citation.notes}</p>
      )}
    </div>
  );
};

export const ClinicalStatementsList: React.FC<{
  statements: ClinicalStatement[];
  emptyText?: string;
}> = ({ statements, emptyText = NO_REFERENCED_DATA_MESSAGE }) => {
  const [openRefId, setOpenRefId] = useState<string | null>(null);

  if (!statements || statements.length === 0) {
    return <p className="text-sm text-muted-foreground italic">{emptyText}</p>;
  }

  // Group statements that explicitly declare a divergenceGroup so conflicting textbook
  // recommendations are displayed side-by-side / separately without merging.
  const grouped: Array<
    | { kind: 'single'; statement: ClinicalStatement }
    | { kind: 'divergence'; groupKey: string; items: ClinicalStatement[] }
  > = [];

  const seenGroups = new Set<string>();
  for (const stmt of statements) {
    if (stmt.divergenceGroup && stmt.divergenceGroup.trim()) {
      const key = stmt.divergenceGroup.trim();
      if (!seenGroups.has(key)) {
        seenGroups.add(key);
        const members = statements.filter((s) => s.divergenceGroup?.trim() === key);
        if (members.length > 1) {
          grouped.push({ kind: 'divergence', groupKey: key, items: members });
        } else {
          grouped.push({ kind: 'single', statement: stmt });
        }
      }
    } else {
      grouped.push({ kind: 'single', statement: stmt });
    }
  }

  const renderSingle = (stmt: ClinicalStatement) => {
    const isHighRisk = stmt.severity === 'high_risk' || stmt.severity === 'contraindicated';
    const hasVerifiedRefs = stmt.references && stmt.references.length > 0;
    const isExpanded = openRefId === stmt.id;

    return (
      <div
        key={stmt.id}
        className={cn(
          'rounded-md border p-3.5',
          isHighRisk && hasVerifiedRefs
            ? 'border-red-500/40 bg-red-50/50 dark:bg-red-950/20'
            : 'border-border bg-background/50'
        )}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-x-2 text-xs">
            {stmt.label && <span className="font-semibold text-foreground">{stmt.label}</span>}
            {hasVerifiedRefs && <SeverityLabel severity={stmt.severity} />}
          </div>
          <button
            type="button"
            onClick={() => setOpenRefId(isExpanded ? null : stmt.id)}
            className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:underline dark:text-teal-400 cursor-pointer"
          >
            {isExpanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
            <span className="tabular-nums">
              {hasVerifiedRefs
                ? `${stmt.references.length} ${stmt.references.length === 1 ? 'Reference' : 'References'}`
                : PENDING_REFERENCE_MESSAGE}
            </span>
          </button>
        </div>

        <p className="mt-1.5 text-sm text-foreground leading-relaxed">{stmt.text}</p>

        {isExpanded && (
          <div className="mt-3 border-t border-border pt-2">
            {hasVerifiedRefs ? (
              stmt.references.map((ref) => <CitationRow key={ref.id} citation={ref} />)
            ) : (
              <p className="text-xs text-muted-foreground">{PENDING_REFERENCE_MESSAGE}</p>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-3">
      {grouped.map((entry, idx) => {
        if (entry.kind === 'single') {
          return renderSingle(entry.statement);
        }
        return (
          <div
            key={`div-${entry.groupKey}-${idx}`}
            className="rounded-md border border-amber-500/35 bg-amber-50/35 p-4 dark:bg-amber-950/15"
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-amber-800 dark:text-amber-300">
                Divergent Textbook Recommendations — Displayed Separately
              </span>
              <span className="text-muted-foreground">
                Topic: {entry.groupKey}
              </span>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              {entry.items.map((item) => renderSingle(item))}
            </div>
          </div>
        );
      })}
    </div>
  );
};

export const MissingDataRiskNotice: React.FC<{ detail?: string }> = ({ detail }) => {
  return (
    <div
      role="note"
      className="flex items-start gap-2.5 rounded-lg border border-amber-500/30 bg-amber-50/50 px-4 py-3 text-xs text-foreground dark:bg-amber-950/20"
    >
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" />
      <div className="space-y-0.5 leading-relaxed">
        <span className="font-semibold text-amber-900 dark:text-amber-300">
          Clinical Safety Notice:{' '}
        </span>
        <span className="text-muted-foreground">
          Missing or unavailable clinical information does not imply absence of clinical risk.
          {detail ? ` ${detail}` : ''}
        </span>
      </div>
    </div>
  );
};

export const RelatedDrugsBar: React.FC<{
  slugs: string[];
  publishedDrugs: Array<{ id: string; slug: string; genericName: string }>;
  onSelectDrug?: (drugId: string) => void;
}> = ({ slugs, publishedDrugs, onSelectDrug }) => {
  if (!slugs || slugs.length === 0) return null;

  const byKey = new Map<string, { id: string; slug: string; genericName: string }>();
  for (const d of publishedDrugs) {
    byKey.set(d.slug.toLowerCase(), d);
    byKey.set(d.id.toLowerCase(), d);
  }

  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-border/70 pt-2.5 text-xs">
      <span className="font-medium text-muted-foreground">Linked monographs:</span>
      {slugs.map((slug, idx) => {
        const match = byKey.get(slug.trim().toLowerCase());
        return (
          <React.Fragment key={`${slug}-${idx}`}>
            {idx > 0 && <span className="text-muted-foreground" aria-hidden="true">·</span>}
            {match && onSelectDrug ? (
              <button
                type="button"
                onClick={() => onSelectDrug(match.id)}
                className="font-medium text-teal-700 hover:underline dark:text-teal-400 cursor-pointer"
              >
                {match.genericName}
              </button>
            ) : (
              <span className="text-muted-foreground" title="Referenced monograph is not currently published">
                {match ? match.genericName : `${slug} (not published)`}
              </span>
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
};
