import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Edit3,
  History,
  Lock,
  Plus,
  RefreshCw,
  Shield,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { CompletenessAuditPanel } from '@/src/components/clinical/CompletenessAuditPanel';
import { StatusText } from '@/src/components/clinical/ClinicalShared';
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
import { useClinical } from '@/src/context/ClinicalContext';
import {
  findPermittedSource,
  isRegulatorySourceType,
  PENDING_REFERENCE_MESSAGE,
  PERMITTED_TEXTBOOK_TITLES,
} from '@/src/data/permittedTextbooks';
import {
  deleteClinicalEntry,
  deleteDrugMonograph,
  saveClinicalEntry,
  saveDrugMonograph,
  saveTextbookRecord,
} from '@/src/lib/clinicalRepository';
import {
  auditMonographGovernance,
  SAFETY_CRITICAL_CATEGORY_LABELS,
} from '@/src/lib/completenessAudit';
import { canPublishMonograph, toSlug } from '@/src/lib/validation';
import { AdminImportExportPanel } from '@/src/modules/admin/AdminImportExportPanel';
import { ModuleCoverageDashboard } from '@/src/modules/admin/ModuleCoverageDashboard';
import { MonographEditorDialog } from '@/src/modules/admin/MonographEditorDialog';
import type {
  ClinicalEntry,
  ClinicalModuleType,
  ClinicalSeverity,
  ContentStatus,
  DrugMonograph,
  PermittedTextbookRecord,
  TextbookCitation,
  UnsupportedSectionReason,
} from '@/src/types/clinical';

const MODULE_TYPES: Array<{ value: ClinicalModuleType; label: string }> = [
  { value: 'interaction', label: 'Drug Interaction' },
  { value: 'cyp450', label: 'CYP450 Pathway' },
  { value: 'receptor', label: 'Receptor Profile' },
  { value: 'algorithm', label: 'Treatment Algorithm' },
  { value: 'comorbidity', label: 'Medical Comorbidity' },
  { value: 'adverse_effect', label: 'Adverse-Effect Management' },
  { value: 'monitoring_protocol', label: 'Monitoring Protocol' },
  { value: 'deprescribing', label: 'Deprescribing & Withdrawal' },
  { value: 'switching', label: 'Switching & Cross-Tapering' },
  { value: 'dose_equivalence', label: 'Dose Equivalence Reference' },
  { value: 'special_population', label: 'Special Population' },
];

export const AdminStudioModule: React.FC = () => {
  const {
    user,
    isAdmin,
    signInWithGoogle,
    allDrugsAdmin,
    allEntriesAdmin,
    publishedDrugs,
    publishedEntries,
    textbooks,
    revisions,
    lastSyncedAt,
    syncStatus,
    refreshData,
  } = useClinical();

  const [statusFilter, setStatusFilter] = useState<'all' | ContentStatus>('all');
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingDrug, setEditingDrug] = useState<DrugMonograph | null>(null);
  const [confirmDeleteDrug, setConfirmDeleteDrug] = useState<DrugMonograph | null>(null);
  const [auditingDrug, setAuditingDrug] = useState<DrugMonograph | null>(null);
  const [pendingPublishDrug, setPendingPublishDrug] = useState<DrugMonograph | null>(null);
  const [safetyAcknowledged, setSafetyAcknowledged] = useState(false);
  const [publishingConfirmed, setPublishingConfirmed] = useState(false);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  // Quick Clinical Entry editor state
  const [entryModalOpen, setEntryModalOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<ClinicalEntry | null>(null);
  const [entryTitle, setEntryTitle] = useState('');
  const [entryModule, setEntryModule] = useState<ClinicalModuleType>('interaction');
  const [entryCategory, setEntryCategory] = useState('');
  const [entrySummary, setEntrySummary] = useState('');
  const [entryStatementText, setEntryStatementText] = useState('');
  const [entryTextbook, setEntryTextbook] = useState(PERMITTED_TEXTBOOK_TITLES[0]);
  const [entryPage, setEntryPage] = useState('');
  const [entryEdition, setEntryEdition] = useState('');
  const [entryYear, setEntryYear] = useState('');
  const [entrySection, setEntrySection] = useState('');
  const [entryPublisher, setEntryPublisher] = useState('');
  const [entryRevisionDate, setEntryRevisionDate] = useState('');
  const [entryOfficialUrl, setEntryOfficialUrl] = useState('');
  const [entrySeverity, setEntrySeverity] = useState<ClinicalSeverity>('standard');
  const [entryStatus, setEntryStatus] = useState<ContentStatus>('draft');
  const [savingAuditAcks, setSavingAuditAcks] = useState(false);

  // Textbook / regulatory source metadata editing state
  const [editingBook, setEditingBook] = useState<PermittedTextbookRecord | null>(null);

  const filteredDrugs = useMemo(() => {
    if (statusFilter === 'all') return allDrugsAdmin;
    return allDrugsAdmin.filter((d) => d.status === statusFilter);
  }, [allDrugsAdmin, statusFilter]);

  if (!user) {
    return (
      <div className="mx-auto max-w-xl rounded-lg border border-border bg-card p-8 text-center space-y-4">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-lg bg-muted text-foreground">
          <Lock className="h-5 w-5" />
        </div>
        <h1 className="font-display text-xl font-bold text-foreground">
          Administrative Content Review Studio
        </h1>
        <p className="text-sm text-muted-foreground leading-relaxed">
          Clinical monograph editing, JSON imports, verification sign-off, and publishing controls
          are protected by Firebase Authentication and server-side Firestore authorization rules.
        </p>
        <div className="pt-2">
          <Button variant="default" onClick={() => void signInWithGoogle()}>
            Sign In with Google
          </Button>
        </div>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-xl rounded-lg border border-border bg-card p-8 text-center space-y-3">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-lg bg-muted text-amber-700 dark:text-amber-400">
          <Shield className="h-5 w-5" />
        </div>
        <h1 className="font-display text-xl font-bold text-foreground">
          Authorized Clinical Reviewer Required
        </h1>
        <p className="text-sm text-muted-foreground leading-relaxed">
          Signed in as <span className="font-mono text-foreground">{user.email}</span>. Your account
          has standard clinician read access to published content. Administrative write operations
          are restricted to designated clinical reviewers.
        </p>
      </div>
    );
  }

  const executeStatusTransition = async (
    drug: DrugMonograph,
    nextStatus: ContentStatus,
    changeSummaryOverride?: string
  ) => {
    await saveDrugMonograph(
      {
        ...drug,
        status: nextStatus,
        verificationStatus: nextStatus,
        lastReviewedDate: drug.lastReviewedDate || new Date().toISOString().slice(0, 10),
        reviewerName: drug.reviewerName || user.displayName || 'Dr. Krupang Darji',
      },
      {
        action: 'status_changed',
        previousStatus: drug.status,
        changeSummary:
          changeSummaryOverride || `Status changed from ${drug.status} to ${nextStatus}`,
      }
    );
    await refreshData();
    setActionNotice(`Updated "${drug.genericName}" status to ${nextStatus}.`);
  };

  const handleStatusTransition = async (drug: DrugMonograph, nextStatus: ContentStatus) => {
    setActionNotice(null);
    if (nextStatus === 'published') {
      const check = canPublishMonograph(drug);
      if (!check.allowed) {
        setActionNotice(`Publishing blocked for ${drug.genericName}: ${check.reasons.join(' ')}`);
        return;
      }
      const audit = auditMonographGovernance(drug);
      if (!audit.schemaValidity.valid) {
        setActionNotice(
          `Publishing blocked for ${drug.genericName}: JSON schema validation failed (${audit.schemaValidity.errorCount} error(s)).`
        );
        return;
      }
      if (audit.contentCompleteness.missingSafetyCritical.length > 0) {
        setSafetyAcknowledged(false);
        setPendingPublishDrug(drug);
        return;
      }
    }
    try {
      await executeStatusTransition(drug, nextStatus);
    } catch (err) {
      setActionNotice(
        `Status update failed for ${drug.genericName}: ${err instanceof Error ? err.message : 'Unable to save status.'}`
      );
    }
  };

  const handleConfirmPublishWithAcknowledgement = async () => {
    if (!pendingPublishDrug || !safetyAcknowledged) return;
    setPublishingConfirmed(true);
    setActionNotice(null);
    try {
      const audit = auditMonographGovernance(pendingPublishDrug);
      const missingLabels = audit.contentCompleteness.missingSafetyCritical
        .map((f) => f.label)
        .join(', ');
      const reviewerLabel =
        pendingPublishDrug.reviewerName || user.displayName || user.email || 'Dr. Krupang Darji';
      await executeStatusTransition(
        pendingPublishDrug,
        'published',
        `Published with explicit reviewer acknowledgement (${reviewerLabel}) of ${audit.contentCompleteness.missingSafetyCritical.length} missing safety-critical field(s): ${missingLabels}`
      );
      setPendingPublishDrug(null);
      setSafetyAcknowledged(false);
    } catch (err) {
      setActionNotice(
        `Publishing failed: ${err instanceof Error ? err.message : 'Unable to publish monograph.'}`
      );
    } finally {
      setPublishingConfirmed(false);
    }
  };

  const openNewEntryModal = () => {
    setEditingEntry(null);
    setEntryTitle('');
    setEntryModule('interaction');
    setEntryCategory('');
    setEntrySummary('');
    setEntryStatementText('');
    setEntryTextbook(PERMITTED_TEXTBOOK_TITLES[0]);
    setEntryEdition('');
    setEntryYear('');
    setEntryPage('');
    setEntrySection('');
    setEntryPublisher('');
    setEntryRevisionDate('');
    setEntryOfficialUrl('');
    setEntrySeverity('standard');
    setEntryStatus('draft');
    setEntryModalOpen(true);
  };

  const handleSaveEntry = async () => {
    if (!entryTitle.trim()) return;
    const id = editingEntry?.id || `${entryModule}-${toSlug(entryTitle)}-${Date.now().toString(36)}`;
    const matchedSource = findPermittedSource(entryTextbook);
    const isReg = matchedSource?.sourceType === 'regulatory_product_information';
    const citation: TextbookCitation = {
      id: `ref-${Date.now()}`,
      textbookTitle: entryTextbook,
      sourceType: isReg ? 'regulatory_product_information' : 'textbook',
      authorOrEditor: '',
      edition: entryEdition,
      publicationYear: entryYear,
      chapter: '',
      section: entrySection,
      pageNumber: entryPage,
      ...(isReg
        ? {
            publisher: entryPublisher || matchedSource?.publisher || '',
            jurisdiction: matchedSource?.jurisdiction || '',
            revisionDate: entryRevisionDate,
            officialSourceUrl: entryOfficialUrl || matchedSource?.officialSourceUrl || '',
          }
        : {}),
      // Never auto-verify regulatory references
      verificationStatus: isReg && entryStatus === 'verified' ? 'draft' : entryStatus,
      reviewDate: new Date().toISOString().slice(0, 10),
    };
    await saveClinicalEntry({
      id,
      moduleType: entryModule,
      title: entryTitle.trim(),
      category: entryCategory.trim(),
      summary: entrySummary.trim(),
      severity: entrySeverity,
      relatedDrugSlugs: editingEntry?.relatedDrugSlugs || [],
      statements: entryStatementText.trim()
        ? [
            {
              id: `stmt-${Date.now()}`,
              text: entryStatementText.trim(),
              severity: entrySeverity,
              references: [citation],
            },
          ]
        : editingEntry?.statements || [],
      references: [citation],
      status: entryStatus,
      reviewerName: user.displayName || 'Dr. Krupang Darji',
      lastReviewedDate: new Date().toISOString().slice(0, 10),
      version: editingEntry?.version || 1,
    });
    setEntryModalOpen(false);
    await refreshData();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium text-teal-700 dark:text-teal-400">
            Protected Clinical Governance · {user.email}
          </p>
          <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
            Administrative Content Review Studio
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => void refreshData()}>
            <RefreshCw className="h-4 w-4" />
            Sync
          </Button>
          <Button
            variant="default"
            size="sm"
            onClick={() => {
              setEditingDrug(null);
              setEditorOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            New Monograph
          </Button>
        </div>
      </div>

      {/* Pipeline Counters */}
      <div className="grid grid-cols-2 gap-4 rounded-lg border border-border bg-card p-5 lg:grid-cols-4">
        <div>
          <p className="text-xs text-muted-foreground">Draft / Pending Review</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-foreground">
            {allDrugsAdmin.filter((d) => d.status === 'draft' || d.status === 'pending_review').length}
          </p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Verified (Ready)</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-teal-700 dark:text-teal-400">
            {allDrugsAdmin.filter((d) => d.status === 'verified').length}
          </p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Published Monographs</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
            {allDrugsAdmin.filter((d) => d.status === 'published').length}
          </p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Audit Trail Revisions</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-foreground">
            {revisions.length}
          </p>
        </div>
      </div>

      {actionNotice && (
        <div className="rounded-md border border-teal-600/35 bg-teal-50/50 px-4 py-3 text-xs text-foreground dark:bg-teal-950/20">
          {actionNotice}
        </div>
      )}

      <Tabs defaultValue="coverage" className="w-full">
        <TabsList className="w-full justify-start overflow-x-auto">
          <TabsTrigger value="coverage">Module Coverage</TabsTrigger>
          <TabsTrigger value="import">JSON Import & Export</TabsTrigger>
          <TabsTrigger value="monographs">Drug Monographs ({allDrugsAdmin.length})</TabsTrigger>
          <TabsTrigger value="entries">Clinical Module Entries ({allEntriesAdmin.length})</TabsTrigger>
          <TabsTrigger value="textbooks">Reference Sources ({textbooks.length})</TabsTrigger>
          <TabsTrigger value="revisions">Revision History ({revisions.length})</TabsTrigger>
        </TabsList>

        {/* Tab 0: Module Coverage & Synchronization Dashboard */}
        <TabsContent value="coverage">
          <ModuleCoverageDashboard
            allDrugs={allDrugsAdmin}
            publishedDrugs={publishedDrugs}
            allEntries={allEntriesAdmin}
            publishedEntries={publishedEntries}
            textbooks={textbooks}
            lastSyncedAt={lastSyncedAt}
            syncStatus={syncStatus}
            onRefresh={refreshData}
            onEditDrug={(drug) => {
              setEditingDrug(drug);
              setEditorOpen(true);
            }}
            onAuditDrug={(drug) => setAuditingDrug(drug)}
          />
        </TabsContent>

        {/* Tab 1: Import/Export */}
        <TabsContent value="import">
          <AdminImportExportPanel
            existingDrugs={allDrugsAdmin}
            existingEntries={allEntriesAdmin}
            onImported={refreshData}
          />
        </TabsContent>

        {/* Tab 2: Monographs Lifecycle Table */}
        <TabsContent value="monographs" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1 rounded-md bg-muted p-1">
              {(['all', 'draft', 'pending_review', 'verified', 'published'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`rounded px-2.5 py-1 text-xs font-medium capitalize cursor-pointer whitespace-nowrap shrink-0 ${
                    statusFilter === st
                      ? 'bg-card text-foreground shadow-xs'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {st.replace('_', ' ')}
                </button>
              ))}
            </div>
          </div>

          {filteredDrugs.length === 0 ? (
            <div className="rounded-lg border border-border bg-card p-8 text-center text-sm text-muted-foreground">
              No drug monographs found in this status queue. Use New Monograph or JSON Import to
              add verified textbook records.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-border bg-card">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-muted/50 text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 font-medium">Medication</th>
                    <th className="px-4 py-3 font-medium">Verification</th>
                    <th className="px-4 py-3 font-medium">Citation Audit</th>
                    <th className="px-4 py-3 font-medium">Content Completeness</th>
                    <th className="px-4 py-3 font-medium">Reviewer / Date</th>
                    <th className="px-4 py-3 font-medium text-right">Workflow Controls</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filteredDrugs.map((drug) => {
                    const audit = auditMonographGovernance(drug);
                    const { citationCompleteness, contentCompleteness, schemaValidity } = audit;
                    const missingSafetyCount = contentCompleteness.missingSafetyCritical.length;
                    return (
                      <tr key={drug.id} className="hover:bg-muted/20">
                        <td className="px-4 py-3">
                          <p className="font-semibold text-foreground">{drug.genericName}</p>
                          <p className="text-muted-foreground">
                            {drug.drugClass} · v{drug.version}
                            {!schemaValidity.valid ? ' · Schema invalid' : ''}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <StatusText status={drug.status} />
                        </td>
                        <td className="px-4 py-3">
                          {citationCompleteness.status === 'complete' ? (
                            <span className="inline-flex items-center gap-1 text-teal-700 dark:text-teal-400">
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                              {citationCompleteness.label}
                            </span>
                          ) : citationCompleteness.status === 'no_content' ? (
                            <span className="text-muted-foreground">
                              {citationCompleteness.label}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400">
                              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                              {citationCompleteness.label}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() => setAuditingDrug(drug)}
                            className="group text-left space-y-1 cursor-pointer"
                            title="Inspect Clinical Content Completeness Audit"
                          >
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-semibold tabular-nums text-foreground group-hover:text-teal-700 dark:group-hover:text-teal-400">
                                {contentCompleteness.percentage}%
                              </span>
                              <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                                ({contentCompleteness.populatedCount}/{contentCompleteness.totalCount} populated ·{' '}
                                {contentCompleteness.emptyCount} empty)
                              </span>
                            </div>
                            <div className="h-1.5 w-32 overflow-hidden rounded-full bg-muted">
                              <div
                                className={
                                  missingSafetyCount > 0
                                    ? 'h-full bg-amber-600 dark:bg-amber-400'
                                    : contentCompleteness.percentage >= 80
                                      ? 'h-full bg-teal-600 dark:bg-teal-400'
                                      : 'h-full bg-slate-500 dark:bg-slate-400'
                                }
                                style={{ width: `${contentCompleteness.percentage}%` }}
                              />
                            </div>
                            {missingSafetyCount > 0 ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-red-700 dark:text-red-400">
                                <ShieldAlert className="h-3 w-3 shrink-0" />
                                {missingSafetyCount} safety-critical missing · Audit
                              </span>
                            ) : contentCompleteness.emptyCount > 0 ? (
                              <span className="text-[11px] text-muted-foreground underline-offset-2 group-hover:underline">
                                View {contentCompleteness.emptyCount} missing sections
                              </span>
                            ) : (
                              <span className="text-[11px] text-teal-700 dark:text-teal-400">
                                All sections populated
                              </span>
                            )}
                          </button>
                        </td>
                        <td className="px-4 py-3 text-muted-foreground">
                          {drug.reviewerName || 'Unassigned'} ·{' '}
                          <span className="font-mono tabular-nums">
                            {drug.lastReviewedDate || 'Pending'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {drug.status !== 'published' ? (
                              <Button
                                variant="accent"
                                size="sm"
                                onClick={() => void handleStatusTransition(drug, 'published')}
                              >
                                Publish
                              </Button>
                            ) : (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => void handleStatusTransition(drug, 'draft')}
                              >
                                Unpublish
                              </Button>
                            )}
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                setEditingDrug(drug);
                                setEditorOpen(true);
                              }}
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              Edit
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label={`Delete ${drug.genericName}`}
                              onClick={() => setConfirmDeleteDrug(drug)}
                            >
                              <Trash2 className="h-4 w-4 text-destructive" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </TabsContent>

        {/* Tab 3: Modular Clinical Entries */}
        <TabsContent value="entries" className="space-y-4">
          <div className="flex justify-end">
            <Button variant="default" size="sm" onClick={openNewEntryModal}>
              <Plus className="h-4 w-4" />
              New Modular Clinical Entry
            </Button>
          </div>
          {allEntriesAdmin.length === 0 ? (
            <div className="rounded-lg border border-border bg-card p-8 text-center text-sm text-muted-foreground">
              No modular clinical entries (interactions, algorithms, comorbidities, deprescribing,
              etc.) have been added yet.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-border bg-card">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-muted/50 text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 font-medium">Title</th>
                    <th className="px-4 py-3 font-medium">Module</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {allEntriesAdmin.map((entry) => (
                    <tr key={entry.id} className="hover:bg-muted/20">
                      <td className="px-4 py-3 font-medium text-foreground">{entry.title}</td>
                      <td className="px-4 py-3 font-mono text-muted-foreground">
                        {entry.moduleType}
                      </td>
                      <td className="px-4 py-3">
                        <StatusText status={entry.status} />
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={async () => {
                              const next: ContentStatus =
                                entry.status === 'published' ? 'draft' : 'published';
                              await saveClinicalEntry(
                                { ...entry, status: next },
                                { action: 'status_changed', previousStatus: entry.status }
                              );
                              await refreshData();
                            }}
                          >
                            {entry.status === 'published' ? 'Unpublish' : 'Publish'}
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={async () => {
                              await deleteClinicalEntry(entry);
                              await refreshData();
                            }}
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </TabsContent>

        {/* Tab 4: Reference Sources (Textbooks & Regulatory) Metadata Editor */}
        <TabsContent value="textbooks" className="space-y-4">
          <div className="overflow-x-auto rounded-lg border border-border bg-card">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border bg-muted/50 text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">Source Title</th>
                  <th className="px-4 py-3 font-medium">Type</th>
                  <th className="px-4 py-3 font-medium">Author / Publisher</th>
                  <th className="px-4 py-3 font-medium">Edition / Official Source</th>
                  <th className="px-4 py-3 font-medium text-right">Edit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {textbooks.map((book) => {
                  const isReg = isRegulatorySourceType(book.sourceType);
                  return (
                    <tr key={book.id} className="hover:bg-muted/20">
                      <td className="px-4 py-3 font-medium text-foreground">{book.title}</td>
                      <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">
                        {isReg ? 'Regulatory product info' : 'Textbook'}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {isReg
                          ? book.publisher || book.authorsOrEditors || PENDING_REFERENCE_MESSAGE
                          : book.authorsOrEditors || PENDING_REFERENCE_MESSAGE}
                      </td>
                      <td className="px-4 py-3 font-mono tabular-nums text-muted-foreground">
                        {isReg
                          ? [book.jurisdiction, book.revisionDate].filter(Boolean).join(' · ') ||
                            'Section & URL cited per entry'
                          : book.edition || book.publicationYear
                            ? `${book.edition || '—'} / ${book.publicationYear || '—'}`
                            : PENDING_REFERENCE_MESSAGE}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button variant="outline" size="sm" onClick={() => setEditingBook({ ...book })}>
                          Update Metadata
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </TabsContent>

        {/* Tab 5: Immutable Revision History */}
        <TabsContent value="revisions">
          {revisions.length === 0 ? (
            <div className="rounded-lg border border-border bg-card p-8 text-center text-sm text-muted-foreground">
              No revision history entries recorded yet. Every monograph edit, status transition,
              import, and deletion will be immutably logged here.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-border bg-card">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-muted/50 text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 font-medium">Timestamp</th>
                    <th className="px-4 py-3 font-medium">Entity</th>
                    <th className="px-4 py-3 font-medium">Action & Transition</th>
                    <th className="px-4 py-3 font-medium">Reviewer</th>
                    <th className="px-4 py-3 font-medium">Summary</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {revisions.map((rev) => (
                    <tr key={rev.id} className="hover:bg-muted/20">
                      <td className="px-4 py-3 font-mono tabular-nums text-muted-foreground whitespace-nowrap">
                        {rev.createdAt ? new Date(rev.createdAt).toLocaleString() : '—'}
                      </td>
                      <td className="px-4 py-3">
                        <span className="font-medium text-foreground">{rev.entityTitle}</span>
                        <span className="ml-1.5 font-mono text-[11px] text-muted-foreground">
                          ({rev.entityType} v{rev.version})
                        </span>
                      </td>
                      <td className="px-4 py-3 capitalize text-foreground">
                        <History className="mr-1 inline h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                        {rev.action.replace('_', ' ')}
                        {rev.previousStatus || rev.newStatus
                          ? ` (${rev.previousStatus || 'new'} → ${rev.newStatus || '—'})`
                          : ''}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">{rev.reviewerName}</td>
                      <td className="px-4 py-3 text-muted-foreground">{rev.changeSummary}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Monograph Editor Dialog */}
      {editorOpen && (
        <MonographEditorDialog
          open={editorOpen}
          onOpenChange={setEditorOpen}
          initialMonograph={editingDrug}
          onSaved={refreshData}
        />
      )}

      {/* Delete Monograph Confirmation Dialog */}
      <Dialog
        open={Boolean(confirmDeleteDrug)}
        onOpenChange={(o) => !o && setConfirmDeleteDrug(null)}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Delete Drug Monograph</DialogTitle>
            <DialogDescription>
              Permanently remove "{confirmDeleteDrug?.genericName}" from the active database? An
              immutable deletion record will remain in Revision History.
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => setConfirmDeleteDrug(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              size="sm"
              onClick={async () => {
                if (!confirmDeleteDrug) return;
                await deleteDrugMonograph(confirmDeleteDrug);
                setConfirmDeleteDrug(null);
                await refreshData();
              }}
            >
              Delete Monograph
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Clinical Content Completeness & Four-Pillar Governance Audit Dialog */}
      <Dialog open={Boolean(auditingDrug)} onOpenChange={(o) => !o && setAuditingDrug(null)}>
        <DialogContent className="max-w-4xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              Clinical Content Completeness Audit — {auditingDrug?.genericName}
            </DialogTitle>
            <DialogDescription>
              Distinguishes JSON schema validity, textbook & regulatory citation completeness,
              clinical content completeness, and clinical reviewer verification.
            </DialogDescription>
          </DialogHeader>
          {auditingDrug && (() => {
            const audit = auditMonographGovernance(auditingDrug);
            return (
              <div className="space-y-4">
                <CompletenessAuditPanel
                  audit={audit}
                  onAcknowledgeSection={(
                    fieldKey: string,
                    reason: UnsupportedSectionReason,
                    note?: string
                  ) => {
                    const reviewer =
                      auditingDrug.reviewerName || user.displayName || user.email || 'Dr. Krupang Darji';
                    const ackDate = new Date().toISOString().slice(0, 10);
                    setAuditingDrug((prev) => {
                      if (!prev) return prev;
                      const rest = (prev.unsupportedSectionAcknowledgements || []).filter(
                        (a) => a.fieldKey !== fieldKey
                      );
                      return {
                        ...prev,
                        unsupportedSectionAcknowledgements: [
                          ...rest,
                          {
                            fieldKey,
                            reason,
                            ...(note ? { note } : {}),
                            acknowledgedBy: reviewer,
                            acknowledgedAt: ackDate,
                          },
                        ],
                      };
                    });
                  }}
                  onRemoveAcknowledgement={(fieldKey: string) =>
                    setAuditingDrug((prev) =>
                      prev
                        ? {
                            ...prev,
                            unsupportedSectionAcknowledgements: (
                              prev.unsupportedSectionAcknowledgements || []
                            ).filter((a) => a.fieldKey !== fieldKey),
                          }
                        : prev
                    )
                  }
                />

                {audit.citationCompleteness.issues.length > 0 && (
                  <div className="space-y-2 rounded-md border border-amber-500/35 bg-amber-50/40 p-3.5 text-xs dark:bg-amber-950/20">
                    <p className="font-semibold text-foreground">
                      Recalculated Citation Flags ({audit.citationCompleteness.issues.length})
                    </p>
                    <div className="space-y-1.5 max-h-48 overflow-y-auto">
                      {audit.citationCompleteness.issues.map((issue, idx) => (
                        <div key={idx} className="border-t border-border/50 pt-1.5 first:border-t-0 first:pt-0">
                          <span className="font-semibold text-foreground">{issue.fieldLabel}: </span>
                          <span className="text-muted-foreground">{issue.detail}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
                  <Button variant="outline" size="sm" onClick={() => setAuditingDrug(null)}>
                    Close
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={savingAuditAcks}
                    onClick={async () => {
                      setSavingAuditAcks(true);
                      try {
                        await saveDrugMonograph(auditingDrug, {
                          action: 'updated',
                          previousStatus: auditingDrug.status,
                          changeSummary: `Saved reviewer section acknowledgements (${(auditingDrug.unsupportedSectionAcknowledgements || []).length} section(s); status preserved as ${auditingDrug.status})`,
                        });
                        await refreshData();
                        setActionNotice(
                          `Saved section acknowledgements for "${auditingDrug.genericName}" (kept in ${auditingDrug.status}).`
                        );
                        setAuditingDrug(null);
                      } finally {
                        setSavingAuditAcks(false);
                      }
                    }}
                  >
                    {savingAuditAcks ? 'Saving...' : 'Save Acknowledgements'}
                  </Button>
                  <Button
                    variant="default"
                    size="sm"
                    onClick={() => {
                      const target = auditingDrug;
                      setAuditingDrug(null);
                      setEditingDrug(target);
                      setEditorOpen(true);
                    }}
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    Edit Monograph
                  </Button>
                </div>
              </div>
            );
          })()}
        </DialogContent>
      </Dialog>

      {/* Explicit Reviewer Acknowledgement Gate for Missing Safety-Critical Information */}
      <Dialog
        open={Boolean(pendingPublishDrug)}
        onOpenChange={(o) => {
          if (!o) {
            setPendingPublishDrug(null);
            setSafetyAcknowledged(false);
          }
        }}
      >
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-red-700 dark:text-red-400">
              <ShieldAlert className="h-5 w-5 shrink-0" />
              Safety-Critical Completeness Acknowledgement Required
            </DialogTitle>
            <DialogDescription>
              {pendingPublishDrug?.genericName} is missing verified textbook entries in one or more
              safety-critical clinical domains. Empty clinical fields will display &ldquo;No
              referenced data available&rdquo; to clinicians.
            </DialogDescription>
          </DialogHeader>
          {pendingPublishDrug && (() => {
            const audit = auditMonographGovernance(pendingPublishDrug);
            const reviewerLabel =
              pendingPublishDrug.reviewerName || user.displayName || user.email || 'Dr. Krupang Darji';
            return (
              <div className="space-y-4 text-xs">
                <CompletenessAuditPanel audit={audit} compact />
                <div className="rounded-md border border-red-500/40 bg-red-50/40 p-3.5 dark:bg-red-950/20">
                  <label className="flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={safetyAcknowledged}
                      onChange={(e) => setSafetyAcknowledged(e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded border-border accent-teal-700"
                    />
                    <span className="leading-relaxed text-foreground">
                      I, <strong>{reviewerLabel}</strong>, confirm that I have reviewed the{' '}
                      <strong>
                        {audit.contentCompleteness.missingSafetyCritical.length} missing
                        safety-critical{' '}
                        {audit.contentCompleteness.missingSafetyCritical.length === 1
                          ? 'field'
                          : 'fields'}
                      </strong>{' '}
                      (
                      {audit.contentCompleteness.missingSafetyCategories
                        .map((c) => SAFETY_CRITICAL_CATEGORY_LABELS[c])
                        .join(', ')}
                      ) and explicitly acknowledge publishing this monograph at{' '}
                      <span className="font-mono font-semibold">
                        {audit.contentCompleteness.percentage}%
                      </span>{' '}
                      clinical content completeness. This acknowledgement will be recorded in the
                      immutable revision audit trail.
                    </span>
                  </label>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setPendingPublishDrug(null);
                      setSafetyAcknowledged(false);
                    }}
                  >
                    Cancel
                  </Button>
                  <Button
                    variant="accent"
                    size="sm"
                    disabled={!safetyAcknowledged || publishingConfirmed}
                    onClick={() => void handleConfirmPublishWithAcknowledgement()}
                  >
                    {publishingConfirmed ? 'Publishing...' : 'Acknowledge & Publish Monograph'}
                  </Button>
                </div>
              </div>
            );
          })()}
        </DialogContent>
      </Dialog>

      {/* Modular Clinical Entry Dialog */}
      <Dialog open={entryModalOpen} onOpenChange={setEntryModalOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Create Modular Clinical Entry</DialogTitle>
            <DialogDescription>
              Add textbook-verified content to any PsychRx reference module.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="text-xs font-medium">Target Module</label>
              <select
                value={entryModule}
                onChange={(e) => setEntryModule(e.target.value as ClinicalModuleType)}
                className="h-10 w-full rounded-md border border-input bg-card px-3 text-xs text-foreground"
              >
                {MODULE_TYPES.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium">Workflow Status</label>
              <select
                value={entryStatus}
                onChange={(e) => setEntryStatus(e.target.value as ContentStatus)}
                className="h-10 w-full rounded-md border border-input bg-card px-3 text-xs text-foreground"
              >
                <option value="draft">Draft</option>
                <option value="pending_review">Pending Review</option>
                <option value="verified">Verified</option>
                <option value="published">Published</option>
              </select>
            </div>
            <div className="space-y-1 sm:col-span-2">
              <label className="text-xs font-medium">Entry Title *</label>
              <Input value={entryTitle} onChange={(e) => setEntryTitle(e.target.value)} />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium">Category</label>
              <Input value={entryCategory} onChange={(e) => setEntryCategory(e.target.value)} />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium">Clinical Severity</label>
              <select
                value={entrySeverity}
                onChange={(e) => setEntrySeverity(e.target.value as ClinicalSeverity)}
                className="h-10 w-full rounded-md border border-input bg-card px-3 text-xs text-foreground"
              >
                <option value="standard">Standard</option>
                <option value="caution">Caution</option>
                <option value="high_risk">High Risk</option>
                <option value="contraindicated">Contraindicated</option>
              </select>
            </div>
            <div className="space-y-1 sm:col-span-2">
              <label className="text-xs font-medium">Summary</label>
              <Input value={entrySummary} onChange={(e) => setEntrySummary(e.target.value)} />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <label className="text-xs font-medium">Paraphrased Textbook Statement</label>
              <Textarea
                value={entryStatementText}
                onChange={(e) => setEntryStatementText(e.target.value)}
              />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <label className="text-xs font-medium">Permitted Source (Textbook or Regulatory)</label>
              <select
                value={entryTextbook}
                onChange={(e) => {
                  const val = e.target.value;
                  setEntryTextbook(val);
                  const matched = findPermittedSource(val);
                  if (matched?.sourceType === 'regulatory_product_information') {
                    if (!entryPublisher) setEntryPublisher(matched.publisher || '');
                    if (!entryOfficialUrl) setEntryOfficialUrl(matched.officialSourceUrl || '');
                  }
                }}
                className="h-10 w-full rounded-md border border-input bg-card px-3 text-xs text-foreground"
              >
                {PERMITTED_TEXTBOOK_TITLES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            {findPermittedSource(entryTextbook)?.sourceType === 'regulatory_product_information' ? (
              <>
                <Input
                  value={entryPublisher}
                  onChange={(e) => setEntryPublisher(e.target.value)}
                  placeholder="Publisher *"
                />
                <Input
                  value={entryRevisionDate}
                  onChange={(e) => setEntryRevisionDate(e.target.value)}
                  placeholder="SmPC Revision Date *"
                />
                <Input
                  value={entrySection}
                  onChange={(e) => setEntrySection(e.target.value)}
                  placeholder="Document Section # *"
                />
                <Input
                  value={entryOfficialUrl}
                  onChange={(e) => setEntryOfficialUrl(e.target.value)}
                  placeholder="Official Source URL *"
                />
              </>
            ) : (
              <>
                <Input
                  value={entryEdition}
                  onChange={(e) => setEntryEdition(e.target.value)}
                  placeholder="Edition *"
                />
                <div className="grid grid-cols-2 gap-2">
                  <Input
                    value={entryYear}
                    onChange={(e) => setEntryYear(e.target.value)}
                    placeholder="Year *"
                  />
                  <Input
                    value={entryPage}
                    onChange={(e) => setEntryPage(e.target.value)}
                    placeholder="Page # *"
                  />
                </div>
              </>
            )}
          </div>
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => setEntryModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="default" size="sm" onClick={() => void handleSaveEntry()}>
              Save Entry
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Textbook & Regulatory Source Metadata Edit Dialog */}
      <Dialog open={Boolean(editingBook)} onOpenChange={(o) => !o && setEditingBook(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Update Reference Source Metadata</DialogTitle>
            <DialogDescription>{editingBook?.title}</DialogDescription>
          </DialogHeader>
          {editingBook && (
            <div className="space-y-3">
              <Input
                value={editingBook.authorsOrEditors}
                onChange={(e) =>
                  setEditingBook({ ...editingBook, authorsOrEditors: e.target.value })
                }
                placeholder={
                  isRegulatorySourceType(editingBook.sourceType)
                    ? 'Marketing Authorisation Holder / Authority'
                    : 'Author(s) or Editor(s)'
                }
              />
              {isRegulatorySourceType(editingBook.sourceType) ? (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <Input
                      value={editingBook.jurisdiction || ''}
                      onChange={(e) =>
                        setEditingBook({ ...editingBook, jurisdiction: e.target.value })
                      }
                      placeholder="Jurisdiction (e.g., United Kingdom)"
                    />
                    <Input
                      value={editingBook.revisionDate || ''}
                      onChange={(e) =>
                        setEditingBook({ ...editingBook, revisionDate: e.target.value })
                      }
                      placeholder="SmPC Revision Date"
                    />
                  </div>
                  <Input
                    value={editingBook.officialSourceUrl || ''}
                    onChange={(e) =>
                      setEditingBook({ ...editingBook, officialSourceUrl: e.target.value })
                    }
                    placeholder="Official Source URL (https://...)"
                  />
                </>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  <Input
                    value={editingBook.edition}
                    onChange={(e) => setEditingBook({ ...editingBook, edition: e.target.value })}
                    placeholder="Edition (e.g., 14th)"
                  />
                  <Input
                    value={editingBook.publicationYear}
                    onChange={(e) =>
                      setEditingBook({ ...editingBook, publicationYear: e.target.value })
                    }
                    placeholder="Publication Year"
                  />
                </div>
              )}
              <Input
                value={editingBook.publisher}
                onChange={(e) => setEditingBook({ ...editingBook, publisher: e.target.value })}
                placeholder="Publisher"
              />
              <div className="mt-4 flex justify-end gap-2">
                <Button variant="outline" size="sm" onClick={() => setEditingBook(null)}>
                  Cancel
                </Button>
                <Button
                  variant="default"
                  size="sm"
                  onClick={async () => {
                    await saveTextbookRecord({ ...editingBook, status: 'published' });
                    setEditingBook(null);
                    await refreshData();
                  }}
                >
                  Save Source Metadata
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};
