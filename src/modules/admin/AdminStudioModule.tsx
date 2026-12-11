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
  Trash2,
} from 'lucide-react';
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
import { PENDING_REFERENCE_MESSAGE, PERMITTED_TEXTBOOK_TITLES } from '@/src/data/permittedTextbooks';
import {
  deleteClinicalEntry,
  deleteDrugMonograph,
  saveClinicalEntry,
  saveDrugMonograph,
  saveTextbookRecord,
} from '@/src/lib/clinicalRepository';
import {
  canPublishMonograph,
  detectMissingReferences,
  toSlug,
} from '@/src/lib/validation';
import { AdminImportExportPanel } from '@/src/modules/admin/AdminImportExportPanel';
import { MonographEditorDialog } from '@/src/modules/admin/MonographEditorDialog';
import type {
  ClinicalEntry,
  ClinicalModuleType,
  ClinicalSeverity,
  ContentStatus,
  DrugMonograph,
  PermittedTextbookRecord,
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
    textbooks,
    revisions,
    refreshData,
  } = useClinical();

  const [statusFilter, setStatusFilter] = useState<'all' | ContentStatus>('all');
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingDrug, setEditingDrug] = useState<DrugMonograph | null>(null);
  const [confirmDeleteDrug, setConfirmDeleteDrug] = useState<DrugMonograph | null>(null);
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
  const [entrySeverity, setEntrySeverity] = useState<ClinicalSeverity>('standard');
  const [entryStatus, setEntryStatus] = useState<ContentStatus>('draft');

  // Textbook metadata editing state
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

  const handleStatusTransition = async (drug: DrugMonograph, nextStatus: ContentStatus) => {
    setActionNotice(null);
    if (nextStatus === 'published') {
      const check = canPublishMonograph(drug);
      if (!check.allowed) {
        setActionNotice(`Publishing blocked for ${drug.genericName}: ${check.reasons.join(' ')}`);
        return;
      }
    }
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
        changeSummary: `Status changed from ${drug.status} to ${nextStatus}`,
      }
    );
    await refreshData();
    setActionNotice(`Updated "${drug.genericName}" status to ${nextStatus}.`);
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
    setEntrySeverity('standard');
    setEntryStatus('draft');
    setEntryModalOpen(true);
  };

  const handleSaveEntry = async () => {
    if (!entryTitle.trim()) return;
    const id = editingEntry?.id || `${entryModule}-${toSlug(entryTitle)}-${Date.now().toString(36)}`;
    const citation = {
      id: `ref-${Date.now()}`,
      textbookTitle: entryTextbook,
      authorOrEditor: '',
      edition: entryEdition,
      publicationYear: entryYear,
      chapter: '',
      section: '',
      pageNumber: entryPage,
      verificationStatus: entryStatus,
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

      <Tabs defaultValue="import" className="w-full">
        <TabsList className="w-full justify-start overflow-x-auto">
          <TabsTrigger value="import">JSON Import & Export</TabsTrigger>
          <TabsTrigger value="monographs">Drug Monographs ({allDrugsAdmin.length})</TabsTrigger>
          <TabsTrigger value="entries">Clinical Module Entries ({allEntriesAdmin.length})</TabsTrigger>
          <TabsTrigger value="textbooks">Textbook Metadata ({textbooks.length})</TabsTrigger>
          <TabsTrigger value="revisions">Revision History ({revisions.length})</TabsTrigger>
        </TabsList>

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
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium">Reference Audit</th>
                    <th className="px-4 py-3 font-medium">Reviewer / Date</th>
                    <th className="px-4 py-3 font-medium text-right">Workflow Controls</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filteredDrugs.map((drug) => {
                    const missingCount = detectMissingReferences(drug).length;
                    return (
                      <tr key={drug.id} className="hover:bg-muted/20">
                        <td className="px-4 py-3">
                          <p className="font-semibold text-foreground">{drug.genericName}</p>
                          <p className="text-muted-foreground">
                            {drug.drugClass} · v{drug.version}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <StatusText status={drug.status} />
                        </td>
                        <td className="px-4 py-3">
                          {missingCount === 0 ? (
                            <span className="inline-flex items-center gap-1 text-teal-700 dark:text-teal-400">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Citations complete
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400">
                              <AlertTriangle className="h-3.5 w-3.5" />
                              {missingCount} reference flag(s)
                            </span>
                          )}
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

        {/* Tab 4: Textbook Metadata Editor */}
        <TabsContent value="textbooks" className="space-y-4">
          <div className="overflow-x-auto rounded-lg border border-border bg-card">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border bg-muted/50 text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">Textbook Title</th>
                  <th className="px-4 py-3 font-medium">Author / Editor</th>
                  <th className="px-4 py-3 font-medium">Edition & Year</th>
                  <th className="px-4 py-3 font-medium text-right">Edit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {textbooks.map((book) => (
                  <tr key={book.id} className="hover:bg-muted/20">
                    <td className="px-4 py-3 font-medium text-foreground">{book.title}</td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {book.authorsOrEditors || PENDING_REFERENCE_MESSAGE}
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums text-muted-foreground">
                      {book.edition || book.publicationYear
                        ? `${book.edition || '—'} / ${book.publicationYear || '—'}`
                        : PENDING_REFERENCE_MESSAGE}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button variant="outline" size="sm" onClick={() => setEditingBook({ ...book })}>
                        Update Edition
                      </Button>
                    </td>
                  </tr>
                ))}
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
              <label className="text-xs font-medium">Permitted Textbook Source</label>
              <select
                value={entryTextbook}
                onChange={(e) => setEntryTextbook(e.target.value)}
                className="h-10 w-full rounded-md border border-input bg-card px-3 text-xs text-foreground"
              >
                {PERMITTED_TEXTBOOK_TITLES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <Input
              value={entryEdition}
              onChange={(e) => setEntryEdition(e.target.value)}
              placeholder="Edition"
            />
            <div className="grid grid-cols-2 gap-2">
              <Input
                value={entryYear}
                onChange={(e) => setEntryYear(e.target.value)}
                placeholder="Year"
              />
              <Input
                value={entryPage}
                onChange={(e) => setEntryPage(e.target.value)}
                placeholder="Page #"
              />
            </div>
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

      {/* Textbook Metadata Edit Dialog */}
      <Dialog open={Boolean(editingBook)} onOpenChange={(o) => !o && setEditingBook(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Update Textbook Edition Metadata</DialogTitle>
            <DialogDescription>{editingBook?.title}</DialogDescription>
          </DialogHeader>
          {editingBook && (
            <div className="space-y-3">
              <Input
                value={editingBook.authorsOrEditors}
                onChange={(e) =>
                  setEditingBook({ ...editingBook, authorsOrEditors: e.target.value })
                }
                placeholder="Author(s) or Editor(s)"
              />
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
                  Save Textbook Metadata
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};
