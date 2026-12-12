import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Plus, ShieldAlert, Trash2 } from 'lucide-react';
import { CompletenessAuditPanel } from '@/src/components/clinical/CompletenessAuditPanel';
import { Button } from '@/src/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/src/components/ui/dialog';
import { Input } from '@/src/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/src/components/ui/tabs';
import { Textarea } from '@/src/components/ui/textarea';
import {
  NO_REFERENCED_DATA_MESSAGE,
  PERMITTED_TEXTBOOK_TITLES,
} from '@/src/data/permittedTextbooks';
import { createEmptyMonographTemplate } from '@/src/data/templates';
import { saveDrugMonograph } from '@/src/lib/clinicalRepository';
import {
  auditMonographGovernance,
  SAFETY_CRITICAL_CATEGORY_LABELS,
} from '@/src/lib/completenessAudit';
import { canPublishMonograph, toSlug } from '@/src/lib/validation';
import {
  MONOGRAPH_STATEMENT_FIELDS,
  type ClinicalSeverity,
  type ClinicalStatement,
  type ContentStatus,
  type CypEnzymeItem,
  type DrugMonograph,
  type MonographStatementFieldKey,
  type ReceptorActivityItem,
  type TextbookCitation,
} from '@/src/types/clinical';

interface MonographEditorDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialMonograph: DrugMonograph | null;
  onSaved: () => Promise<void>;
}

function makeCitation(): TextbookCitation {
  return {
    id: `ref-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    textbookTitle: PERMITTED_TEXTBOOK_TITLES[0],
    authorOrEditor: '',
    edition: '',
    publicationYear: '',
    chapter: '',
    section: '',
    pageNumber: '',
    verificationStatus: 'draft',
    reviewDate: new Date().toISOString().slice(0, 10),
  };
}

function makeStatement(): ClinicalStatement {
  return {
    id: `stmt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    label: '',
    text: '',
    severity: 'standard',
    divergenceGroup: '',
    references: [makeCitation()],
  };
}

export const MonographEditorDialog: React.FC<MonographEditorDialogProps> = ({
  open,
  onOpenChange,
  initialMonograph,
  onSaved,
}) => {
  const [draft, setDraft] = useState<Omit<DrugMonograph, 'updatedByUid' | 'createdAt' | 'updatedAt'>>(
    () =>
      initialMonograph
        ? { ...initialMonograph }
        : {
            ...createEmptyMonographTemplate(),
            id: '',
            slug: '',
            lastReviewedDate: new Date().toISOString().slice(0, 10),
          }
  );
  const [formulationsInput, setFormulationsInput] = useState(() =>
    (initialMonograph?.formulations || []).join(', ')
  );
  const [activeFieldKey, setActiveFieldKey] = useState<MonographStatementFieldKey>('mechanismOfAction');
  const [changeSummary, setChangeSummary] = useState('');
  const [safetyAcknowledged, setSafetyAcknowledged] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const parsedFormulations = useMemo(
    () =>
      formulationsInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    [formulationsInput]
  );

  const draftWithFormulations = useMemo(
    () => ({
      ...draft,
      formulations: parsedFormulations,
    }),
    [draft, parsedFormulations]
  );

  const governanceAudit = useMemo(
    () => auditMonographGovernance(draftWithFormulations),
    [draftWithFormulations]
  );

  const missingIssues = governanceAudit.citationCompleteness.issues;
  const missingSafetyKey = governanceAudit.contentCompleteness.missingSafetyCritical
    .map((f) => f.key)
    .join(',');

  useEffect(() => {
    setSafetyAcknowledged(false);
  }, [missingSafetyKey, draft.status]);

  const publishCheck = useMemo(
    () => canPublishMonograph({ ...draftWithFormulations, updatedByUid: 'preview' }),
    [draftWithFormulations]
  );

  const requiresSafetyAcknowledgement =
    draft.status === 'published' &&
    governanceAudit.contentCompleteness.missingSafetyCritical.length > 0;

  const updateFieldStatements = (
    key: MonographStatementFieldKey,
    nextList: ClinicalStatement[]
  ) => {
    setDraft((prev) => ({ ...prev, [key]: nextList }));
  };

  const handleSave = async () => {
    setErrorMsg(null);
    if (!draft.genericName.trim() || !draft.drugClass.trim()) {
      setErrorMsg('Generic name and drug class are required.');
      return;
    }
    if (draft.status === 'published' && !publishCheck.allowed) {
      setErrorMsg(`Cannot publish: ${publishCheck.reasons.join(' ')}`);
      return;
    }
    if (draft.status === 'published' && !governanceAudit.schemaValidity.valid) {
      setErrorMsg(
        `Cannot publish: JSON schema validation failed (${governanceAudit.schemaValidity.errors.slice(0, 2).join('; ')}).`
      );
      return;
    }
    if (requiresSafetyAcknowledgement && !safetyAcknowledged) {
      setErrorMsg(
        `Explicit reviewer acknowledgement is required for the ${governanceAudit.contentCompleteness.missingSafetyCritical.length} missing safety-critical field(s) before publishing.`
      );
      return;
    }

    setSaving(true);
    try {
      const slug = draft.slug.trim() || toSlug(draft.genericName);
      const id = draft.id.trim() || slug;
      const missingSafetyLabels = governanceAudit.contentCompleteness.missingSafetyCritical
        .map((f) => f.label)
        .join(', ');
      const acknowledgementNote = requiresSafetyAcknowledgement
        ? `Explicit reviewer acknowledgement (${draft.reviewerName || 'Clinical Reviewer'}) of ${governanceAudit.contentCompleteness.missingSafetyCritical.length} missing safety-critical field(s): ${missingSafetyLabels}.`
        : '';
      const combinedChangeSummary = [changeSummary.trim(), acknowledgementNote]
        .filter(Boolean)
        .join(' ');

      await saveDrugMonograph(
        {
          ...draft,
          id,
          slug,
          formulations: parsedFormulations,
          verificationStatus: draft.status,
        },
        {
          isNew: !initialMonograph,
          previousStatus: initialMonograph?.status,
          changeSummary: combinedChangeSummary || undefined,
        }
      );
      await onSaved();
      onOpenChange(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save monograph.');
    } finally {
      setSaving(false);
    }
  };

  const activeStatements = draft[activeFieldKey] || [];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl">
        <DialogHeader>
          <DialogTitle>
            {initialMonograph ? `Edit Monograph: ${initialMonograph.genericName}` : 'Create Drug Monograph'}
          </DialogTitle>
          <DialogDescription>
            Every clinical statement must be paraphrased from an approved textbook and linked to a
            structured citation prior to publishing.
          </DialogDescription>
        </DialogHeader>

        {errorMsg && (
          <div className="mb-4 rounded-md border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-xs text-destructive">
            {errorMsg}
          </div>
        )}

        {/* Live Clinical Content Completeness Strip */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-muted/40 px-3.5 py-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="font-semibold text-foreground">
              Content Completeness:{' '}
              <span className="font-mono tabular-nums">
                {governanceAudit.contentCompleteness.percentage}%
              </span>
            </span>
            <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
              {governanceAudit.contentCompleteness.populatedCount} populated ·{' '}
              {governanceAudit.contentCompleteness.emptyCount} empty (of{' '}
              {governanceAudit.contentCompleteness.totalCount})
            </span>
            <span className="text-muted-foreground">·</span>
            <span className="text-muted-foreground">
              Citations: <strong className="text-foreground">{governanceAudit.citationCompleteness.label}</strong>
            </span>
          </div>
          {governanceAudit.contentCompleteness.missingSafetyCritical.length > 0 && (
            <span className="inline-flex items-center gap-1 font-medium text-red-700 dark:text-red-400">
              <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
              {governanceAudit.contentCompleteness.missingSafetyCritical.length} safety-critical missing
            </span>
          )}
        </div>

        <Tabs defaultValue="identity" className="w-full">
          <TabsList className="w-full justify-start overflow-x-auto">
            <TabsTrigger value="identity">Identity & Status</TabsTrigger>
            <TabsTrigger value="statements">Clinical Fields (29)</TabsTrigger>
            <TabsTrigger value="receptors">Receptors & CYP450</TabsTrigger>
            <TabsTrigger value="references">Monograph References</TabsTrigger>
            <TabsTrigger value="audit">
              Completeness & Verification Audit ({governanceAudit.contentCompleteness.percentage}%)
            </TabsTrigger>
          </TabsList>

          {/* Identity & Workflow Status */}
          <TabsContent value="identity" className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-foreground">Generic Name *</label>
                <Input
                  value={draft.genericName}
                  onChange={(e) => {
                    const val = e.target.value;
                    setDraft((p) => ({
                      ...p,
                      genericName: val,
                      slug: initialMonograph ? p.slug : toSlug(val),
                      id: initialMonograph ? p.id : toSlug(val),
                    }));
                  }}
                  placeholder="Enter verified generic name"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-foreground">URL Slug / ID *</label>
                <Input
                  value={draft.slug}
                  disabled={Boolean(initialMonograph)}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      slug: toSlug(e.target.value),
                      id: toSlug(e.target.value),
                    }))
                  }
                  className="font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-foreground">Drug Class *</label>
                <Input
                  value={draft.drugClass}
                  onChange={(e) => setDraft((p) => ({ ...p, drugClass: e.target.value }))}
                  placeholder="e.g., Antipsychotic, SSRI, Mood Stabilizer"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-foreground">Sub-Class (Optional)</label>
                <Input
                  value={draft.subClass || ''}
                  onChange={(e) => setDraft((p) => ({ ...p, subClass: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <label className="text-xs font-medium text-foreground">
                  Formulations (comma-separated)
                </label>
                <Input
                  value={formulationsInput}
                  onChange={(e) => setFormulationsInput(e.target.value)}
                  placeholder="e.g., Oral tablet, Orally disintegrating tablet, Depot injection"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-foreground">Workflow Status</label>
                <select
                  value={draft.status}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      status: e.target.value as ContentStatus,
                      verificationStatus: e.target.value as ContentStatus,
                    }))
                  }
                  className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground"
                >
                  <option value="draft">Draft (Unpublished)</option>
                  <option value="pending_review">Pending Clinical Review (Unpublished)</option>
                  <option value="verified">Verified (Unpublished)</option>
                  <option value="published">Published (Visible to Public Clinicians)</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-foreground">Clinical Reviewer Name</label>
                <Input
                  value={draft.reviewerName}
                  onChange={(e) => setDraft((p) => ({ ...p, reviewerName: e.target.value }))}
                  placeholder="Dr. Krupang Darji"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-foreground">Last Reviewed Date</label>
                <Input
                  type="date"
                  value={draft.lastReviewedDate}
                  onChange={(e) => setDraft((p) => ({ ...p, lastReviewedDate: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-foreground">
                  Verified Numeric Half-Life (Hours, Optional for Charts)
                </label>
                <Input
                  type="number"
                  step="any"
                  value={draft.halfLifeHoursNumeric ?? ''}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      halfLifeHoursNumeric: e.target.value ? Number(e.target.value) : null,
                    }))
                  }
                  placeholder="Leave blank if unverified"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-foreground">
                  Antarman Clinic Drug Code (Optional Integration ID)
                </label>
                <Input
                  value={draft.interoperabilityCodes?.antarmanDrugCode || ''}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      interoperabilityCodes: {
                        ...p.interoperabilityCodes,
                        antarmanDrugCode: e.target.value,
                      },
                    }))
                  }
                  className="font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-foreground">
                  Revision Note (Audit Trail)
                </label>
                <Input
                  value={changeSummary}
                  onChange={(e) => setChangeSummary(e.target.value)}
                  placeholder="Summarize verified edits made in this version"
                />
              </div>
            </div>
          </TabsContent>

          {/* 29 Clinical Statement Fields */}
          <TabsContent value="statements" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <select
                value={activeFieldKey}
                onChange={(e) => setActiveFieldKey(e.target.value as MonographStatementFieldKey)}
                className="h-10 min-w-64 rounded-md border border-input bg-card px-3 text-sm text-foreground"
              >
                {MONOGRAPH_STATEMENT_FIELDS.map((f) => (
                  <option key={f.key} value={f.key}>
                    {f.label} ({(draft[f.key] || []).length})
                  </option>
                ))}
              </select>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => updateFieldStatements(activeFieldKey, [...activeStatements, makeStatement()])}
              >
                <Plus className="h-4 w-4" />
                Add Cited Statement
              </Button>
            </div>

            {activeStatements.length === 0 ? (
              <p className="rounded-md border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
                <span className="font-medium text-foreground">{NO_REFERENCED_DATA_MESSAGE}.</span>{' '}
                Click Add Cited Statement to enter paraphrased textbook information.
              </p>
            ) : (
              <div className="space-y-4">
                {activeStatements.map((stmt, sIdx) => (
                  <div key={stmt.id} className="space-y-3 rounded-md border border-border p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-foreground">
                        Statement #{sIdx + 1}
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          updateFieldStatements(
                            activeFieldKey,
                            activeStatements.filter((_, idx) => idx !== sIdx)
                          )
                        }
                      >
                        <Trash2 className="h-3.5 w-3.5 text-destructive" />
                        Remove
                      </Button>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-3">
                      <Input
                        value={stmt.label || ''}
                        onChange={(e) => {
                          const next = [...activeStatements];
                          next[sIdx] = { ...stmt, label: e.target.value };
                          updateFieldStatements(activeFieldKey, next);
                        }}
                        placeholder="Sub-label (optional)"
                      />
                      <select
                        value={stmt.severity || 'standard'}
                        onChange={(e) => {
                          const next = [...activeStatements];
                          next[sIdx] = { ...stmt, severity: e.target.value as ClinicalSeverity };
                          updateFieldStatements(activeFieldKey, next);
                        }}
                        className="h-10 rounded-md border border-input bg-card px-3 text-xs text-foreground"
                      >
                        <option value="standard">Standard Clinical Note</option>
                        <option value="caution">Clinical Caution</option>
                        <option value="high_risk">High-Risk Warning</option>
                        <option value="contraindicated">Contraindicated</option>
                      </select>
                      <Input
                        value={stmt.divergenceGroup || ''}
                        onChange={(e) => {
                          const next = [...activeStatements];
                          next[sIdx] = { ...stmt, divergenceGroup: e.target.value };
                          updateFieldStatements(activeFieldKey, next);
                        }}
                        placeholder="Divergence topic key (if textbooks disagree)"
                      />
                    </div>

                    <Textarea
                      value={stmt.text}
                      onChange={(e) => {
                        const next = [...activeStatements];
                        next[sIdx] = { ...stmt, text: e.target.value };
                        updateFieldStatements(activeFieldKey, next);
                      }}
                      placeholder="Concise original clinical summary paraphrased from verified textbook source..."
                    />

                    {/* Statement Citations */}
                    <div className="space-y-2 border-t border-border pt-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-muted-foreground">
                          Statement Textbook Citations ({stmt.references.length})
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            const next = [...activeStatements];
                            next[sIdx] = { ...stmt, references: [...stmt.references, makeCitation()] };
                            updateFieldStatements(activeFieldKey, next);
                          }}
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Add Citation
                        </Button>
                      </div>

                      {stmt.references.map((ref, rIdx) => (
                        <div key={ref.id} className="grid gap-2 rounded bg-muted/40 p-2.5 sm:grid-cols-3">
                          <select
                            value={ref.textbookTitle}
                            onChange={(e) => {
                              const next = [...activeStatements];
                              const nextRefs = [...stmt.references];
                              nextRefs[rIdx] = { ...ref, textbookTitle: e.target.value };
                              next[sIdx] = { ...stmt, references: nextRefs };
                              updateFieldStatements(activeFieldKey, next);
                            }}
                            className="h-9 rounded border border-input bg-card px-2 text-xs text-foreground sm:col-span-2"
                          >
                            {PERMITTED_TEXTBOOK_TITLES.map((title) => (
                              <option key={title} value={title}>
                                {title}
                              </option>
                            ))}
                          </select>
                          <Input
                            className="h-9 text-xs"
                            value={ref.authorOrEditor}
                            onChange={(e) => {
                              const next = [...activeStatements];
                              const nextRefs = [...stmt.references];
                              nextRefs[rIdx] = { ...ref, authorOrEditor: e.target.value };
                              next[sIdx] = { ...stmt, references: nextRefs };
                              updateFieldStatements(activeFieldKey, next);
                            }}
                            placeholder="Author / Editor"
                          />
                          <Input
                            className="h-9 text-xs"
                            value={ref.edition}
                            onChange={(e) => {
                              const next = [...activeStatements];
                              const nextRefs = [...stmt.references];
                              nextRefs[rIdx] = { ...ref, edition: e.target.value };
                              next[sIdx] = { ...stmt, references: nextRefs };
                              updateFieldStatements(activeFieldKey, next);
                            }}
                            placeholder="Edition"
                          />
                          <Input
                            className="h-9 text-xs"
                            value={ref.publicationYear}
                            onChange={(e) => {
                              const next = [...activeStatements];
                              const nextRefs = [...stmt.references];
                              nextRefs[rIdx] = { ...ref, publicationYear: e.target.value };
                              next[sIdx] = { ...stmt, references: nextRefs };
                              updateFieldStatements(activeFieldKey, next);
                            }}
                            placeholder="Year"
                          />
                          <Input
                            className="h-9 text-xs"
                            value={ref.chapter}
                            onChange={(e) => {
                              const next = [...activeStatements];
                              const nextRefs = [...stmt.references];
                              nextRefs[rIdx] = { ...ref, chapter: e.target.value };
                              next[sIdx] = { ...stmt, references: nextRefs };
                              updateFieldStatements(activeFieldKey, next);
                            }}
                            placeholder="Chapter"
                          />
                          <Input
                            className="h-9 text-xs"
                            value={ref.section}
                            onChange={(e) => {
                              const next = [...activeStatements];
                              const nextRefs = [...stmt.references];
                              nextRefs[rIdx] = { ...ref, section: e.target.value };
                              next[sIdx] = { ...stmt, references: nextRefs };
                              updateFieldStatements(activeFieldKey, next);
                            }}
                            placeholder="Section"
                          />
                          <Input
                            className="h-9 text-xs"
                            value={ref.pageNumber}
                            onChange={(e) => {
                              const next = [...activeStatements];
                              const nextRefs = [...stmt.references];
                              nextRefs[rIdx] = { ...ref, pageNumber: e.target.value };
                              next[sIdx] = { ...stmt, references: nextRefs };
                              updateFieldStatements(activeFieldKey, next);
                            }}
                            placeholder="Printed Page #"
                          />
                          <div className="flex items-center justify-end">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                const next = [...activeStatements];
                                next[sIdx] = {
                                  ...stmt,
                                  references: stmt.references.filter((_, i) => i !== rIdx),
                                };
                                updateFieldStatements(activeFieldKey, next);
                              }}
                            >
                              <Trash2 className="h-3.5 w-3.5 text-destructive" />
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </TabsContent>

          {/* Receptor & CYP450 rows */}
          <TabsContent value="receptors" className="space-y-6">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-semibold text-foreground">
                  Receptor Activity ({draft.receptorActivity.length})
                </h4>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setDraft((p) => ({
                      ...p,
                      receptorActivity: [
                        ...p.receptorActivity,
                        {
                          id: `rec-${Date.now()}`,
                          receptor: '',
                          action: 'antagonist',
                          affinitySummary: '',
                          clinicalCorrelate: '',
                          references: [makeCitation()],
                        } as ReceptorActivityItem,
                      ],
                    }))
                  }
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Receptor Row
                </Button>
              </div>
              {draft.receptorActivity.map((rec, idx) => (
                <div key={rec.id} className="grid gap-2 rounded-md border border-border p-3 sm:grid-cols-4">
                  <Input
                    value={rec.receptor}
                    onChange={(e) => {
                      const next = [...draft.receptorActivity];
                      next[idx] = { ...rec, receptor: e.target.value };
                      setDraft((p) => ({ ...p, receptorActivity: next }));
                    }}
                    placeholder="Receptor (e.g., D2)"
                  />
                  <select
                    value={rec.action}
                    onChange={(e) => {
                      const next = [...draft.receptorActivity];
                      next[idx] = {
                        ...rec,
                        action: e.target.value as ReceptorActivityItem['action'],
                      };
                      setDraft((p) => ({ ...p, receptorActivity: next }));
                    }}
                    className="h-10 rounded-md border border-input bg-card px-2 text-xs text-foreground"
                  >
                    <option value="antagonist">Antagonist</option>
                    <option value="partial_agonist">Partial Agonist</option>
                    <option value="agonist">Agonist</option>
                    <option value="inverse_agonist">Inverse Agonist</option>
                    <option value="inhibitor">Transporter Inhibitor</option>
                    <option value="modulator">Allosteric Modulator</option>
                  </select>
                  <Input
                    value={rec.affinitySummary}
                    onChange={(e) => {
                      const next = [...draft.receptorActivity];
                      next[idx] = { ...rec, affinitySummary: e.target.value };
                      setDraft((p) => ({ ...p, receptorActivity: next }));
                    }}
                    placeholder="Textbook affinity summary"
                  />
                  <div className="flex gap-1">
                    <Input
                      value={rec.clinicalCorrelate || ''}
                      onChange={(e) => {
                        const next = [...draft.receptorActivity];
                        next[idx] = { ...rec, clinicalCorrelate: e.target.value };
                        setDraft((p) => ({ ...p, receptorActivity: next }));
                      }}
                      placeholder="Clinical correlate"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() =>
                        setDraft((p) => ({
                          ...p,
                          receptorActivity: p.receptorActivity.filter((_, i) => i !== idx),
                        }))
                      }
                    >
                      <Trash2 className="h-3.5 w-3.5 text-destructive" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>

            <div className="space-y-3 border-t border-border pt-4">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-semibold text-foreground">
                  CYP450 Profile ({draft.cypProfile.length})
                </h4>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setDraft((p) => ({
                      ...p,
                      cypProfile: [
                        ...p.cypProfile,
                        {
                          id: `cyp-${Date.now()}`,
                          enzyme: 'CYP2D6',
                          role: 'substrate',
                          strength: 'major',
                          clinicalNote: '',
                          references: [makeCitation()],
                        } as CypEnzymeItem,
                      ],
                    }))
                  }
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add CYP450 Row
                </Button>
              </div>
              {draft.cypProfile.map((cyp, idx) => (
                <div key={cyp.id} className="grid gap-2 rounded-md border border-border p-3 sm:grid-cols-4">
                  <Input
                    value={cyp.enzyme}
                    onChange={(e) => {
                      const next = [...draft.cypProfile];
                      next[idx] = { ...cyp, enzyme: e.target.value };
                      setDraft((p) => ({ ...p, cypProfile: next }));
                    }}
                    placeholder="CYP2D6"
                  />
                  <select
                    value={cyp.role}
                    onChange={(e) => {
                      const next = [...draft.cypProfile];
                      next[idx] = { ...cyp, role: e.target.value as CypEnzymeItem['role'] };
                      setDraft((p) => ({ ...p, cypProfile: next }));
                    }}
                    className="h-10 rounded-md border border-input bg-card px-2 text-xs text-foreground"
                  >
                    <option value="substrate">Substrate</option>
                    <option value="inhibitor">Inhibitor</option>
                    <option value="inducer">Inducer</option>
                  </select>
                  <select
                    value={cyp.strength}
                    onChange={(e) => {
                      const next = [...draft.cypProfile];
                      next[idx] = { ...cyp, strength: e.target.value as CypEnzymeItem['strength'] };
                      setDraft((p) => ({ ...p, cypProfile: next }));
                    }}
                    className="h-10 rounded-md border border-input bg-card px-2 text-xs text-foreground"
                  >
                    <option value="major">Major</option>
                    <option value="minor">Minor</option>
                    <option value="strong">Strong</option>
                    <option value="moderate">Moderate</option>
                    <option value="weak">Weak</option>
                    <option value="unspecified">Unspecified</option>
                  </select>
                  <div className="flex gap-1">
                    <Input
                      value={cyp.clinicalNote || ''}
                      onChange={(e) => {
                        const next = [...draft.cypProfile];
                        next[idx] = { ...cyp, clinicalNote: e.target.value };
                        setDraft((p) => ({ ...p, cypProfile: next }));
                      }}
                      placeholder="Clinical note"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() =>
                        setDraft((p) => ({
                          ...p,
                          cypProfile: p.cypProfile.filter((_, i) => i !== idx),
                        }))
                      }
                    >
                      <Trash2 className="h-3.5 w-3.5 text-destructive" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </TabsContent>

          {/* Monograph-level References */}
          <TabsContent value="references" className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs text-muted-foreground">
                Monograph-level primary textbook references ({draft.references.length})
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  setDraft((p) => ({ ...p, references: [...p.references, makeCitation()] }))
                }
              >
                <Plus className="h-3.5 w-3.5" />
                Add Reference
              </Button>
            </div>
            {draft.references.map((ref, rIdx) => (
              <div key={ref.id} className="grid gap-2 rounded-md border border-border p-3 sm:grid-cols-3">
                <select
                  value={ref.textbookTitle}
                  onChange={(e) => {
                    const next = [...draft.references];
                    next[rIdx] = { ...ref, textbookTitle: e.target.value };
                    setDraft((p) => ({ ...p, references: next }));
                  }}
                  className="h-9 rounded border border-input bg-card px-2 text-xs text-foreground sm:col-span-2"
                >
                  {PERMITTED_TEXTBOOK_TITLES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
                <Input
                  className="h-9 text-xs"
                  value={ref.authorOrEditor}
                  onChange={(e) => {
                    const next = [...draft.references];
                    next[rIdx] = { ...ref, authorOrEditor: e.target.value };
                    setDraft((p) => ({ ...p, references: next }));
                  }}
                  placeholder="Author / Editor"
                />
                <Input
                  className="h-9 text-xs"
                  value={ref.edition}
                  onChange={(e) => {
                    const next = [...draft.references];
                    next[rIdx] = { ...ref, edition: e.target.value };
                    setDraft((p) => ({ ...p, references: next }));
                  }}
                  placeholder="Edition"
                />
                <Input
                  className="h-9 text-xs"
                  value={ref.publicationYear}
                  onChange={(e) => {
                    const next = [...draft.references];
                    next[rIdx] = { ...ref, publicationYear: e.target.value };
                    setDraft((p) => ({ ...p, references: next }));
                  }}
                  placeholder="Publication Year"
                />
                <Input
                  className="h-9 text-xs"
                  value={ref.chapter}
                  onChange={(e) => {
                    const next = [...draft.references];
                    next[rIdx] = { ...ref, chapter: e.target.value };
                    setDraft((p) => ({ ...p, references: next }));
                  }}
                  placeholder="Chapter"
                />
                <Input
                  className="h-9 text-xs"
                  value={ref.section}
                  onChange={(e) => {
                    const next = [...draft.references];
                    next[rIdx] = { ...ref, section: e.target.value };
                    setDraft((p) => ({ ...p, references: next }));
                  }}
                  placeholder="Section"
                />
                <Input
                  className="h-9 text-xs"
                  value={ref.pageNumber}
                  onChange={(e) => {
                    const next = [...draft.references];
                    next[rIdx] = { ...ref, pageNumber: e.target.value };
                    setDraft((p) => ({ ...p, references: next }));
                  }}
                  placeholder="Printed Page #"
                />
                <div className="flex justify-end">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      setDraft((p) => ({
                        ...p,
                        references: p.references.filter((_, i) => i !== rIdx),
                      }))
                    }
                  >
                    <Trash2 className="h-3.5 w-3.5 text-destructive" />
                  </Button>
                </div>
              </div>
            ))}
          </TabsContent>

          {/* Audit Tab */}
          <TabsContent value="audit" className="space-y-4">
            <CompletenessAuditPanel audit={governanceAudit} compact />

            <div className="rounded-md border border-border bg-muted/40 p-4 text-xs space-y-1.5">
              <p className="font-semibold text-foreground">
                Publishing Gate Status:{' '}
                {publishCheck.allowed && governanceAudit.schemaValidity.valid
                  ? governanceAudit.contentCompleteness.missingSafetyCritical.length > 0
                    ? 'Reviewer Safety-Critical Acknowledgement Required'
                    : 'Ready to Publish'
                  : 'Blocked'}
              </p>
              {!publishCheck.allowed && (
                <ul className="list-disc pl-4 text-destructive space-y-1">
                  {publishCheck.reasons.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              )}
              {!governanceAudit.schemaValidity.valid && (
                <ul className="list-disc pl-4 text-destructive space-y-1">
                  {governanceAudit.schemaValidity.errors.slice(0, 6).map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              )}
            </div>

            {governanceAudit.citationCompleteness.status === 'no_content' ? (
              <p className="text-xs text-muted-foreground">
                {NO_REFERENCED_DATA_MESSAGE} — no populated clinical statements are present for
                citation auditing yet.
              </p>
            ) : missingIssues.length === 0 ? (
              <p className="text-xs text-teal-700 dark:text-teal-400">
                All {governanceAudit.citationCompleteness.auditedItemCount} populated clinical
                statement(s) have complete, permitted textbook citations.
              </p>
            ) : (
              <div className="space-y-2">
                {missingIssues.map((issue, idx) => (
                  <div
                    key={idx}
                    className="flex items-start gap-2 rounded-md border border-amber-500/30 bg-amber-50/40 p-3 text-xs dark:bg-amber-950/20"
                  >
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" />
                    <div>
                      <p className="font-semibold text-foreground">{issue.fieldLabel}</p>
                      <p className="text-muted-foreground">{issue.detail}</p>
                      <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                        "{issue.statementPreview}"
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>

        {requiresSafetyAcknowledgement && (
          <div className="mt-5 rounded-md border border-red-500/40 bg-red-50/40 p-3.5 text-xs dark:bg-red-950/20">
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={safetyAcknowledged}
                onChange={(e) => setSafetyAcknowledged(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-border accent-teal-700"
              />
              <span className="leading-relaxed text-foreground">
                <strong className="text-red-700 dark:text-red-400">
                  Explicit Safety-Critical Acknowledgement Required:
                </strong>{' '}
                I acknowledge that{' '}
                <strong>
                  {governanceAudit.contentCompleteness.missingSafetyCritical.length} safety-critical{' '}
                  {governanceAudit.contentCompleteness.missingSafetyCritical.length === 1
                    ? 'field is'
                    : 'fields are'}
                </strong>{' '}
                currently empty (
                {governanceAudit.contentCompleteness.missingSafetyCategories
                  .map((c) => SAFETY_CRITICAL_CATEGORY_LABELS[c])
                  .join(', ')}
                ) and will display &ldquo;{NO_REFERENCED_DATA_MESSAGE}&rdquo; upon publication.
              </span>
            </label>
          </div>
        )}

        <div className="mt-6 flex items-center justify-end gap-2 border-t border-border pt-4">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            variant="default"
            disabled={saving || (requiresSafetyAcknowledgement && !safetyAcknowledged)}
            onClick={() => void handleSave()}
          >
            {saving ? 'Saving...' : 'Save Monograph & Log Revision'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};
