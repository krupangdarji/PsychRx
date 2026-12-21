import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  BookCheck,
  CheckCircle2,
  Edit3,
  History,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Send,
  Shield,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { CompletenessAuditPanel } from '@/src/components/clinical/CompletenessAuditPanel';
import { StatusText } from '@/src/components/clinical/ClinicalShared';
import { Button } from '@/src/components/ui/button';
import { Checkbox } from '@/src/components/ui/checkbox';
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
  formatReferenceSourceType,
  isClinicalGuidelineSourceType,
  isRegulatorySourceType,
  PENDING_REFERENCE_MESSAGE,
  PERMITTED_TEXTBOOK_TITLES,
} from '@/src/data/permittedTextbooks';
import {
  buildRecentActivitySets,
  buildSelectedExportPayload,
  computeSeparatedDashboardStats,
  evaluateDrugBulkPreflight,
  evaluateEntryBulkPreflight,
  evaluateTextbookBulkPreflight,
  executeBulkFirestoreBatch,
  getDrugMaxSeverity,
  getEntryMaxSeverity,
  isHighRiskClinicalEntry,
  matchesDrugFilter,
  matchesEntryFilter,
  type AdminFilterPreset,
  type BulkActionKind,
  type BulkExecutionProgress,
  type BulkPreflightReport,
  type ImportBatchSummary,
} from '@/src/lib/bulkGovernance';
import {
  deleteClinicalEntry,
  deleteDrugMonograph,
  saveClinicalEntry,
  saveDrugMonograph,
  saveTextbookRecord,
} from '@/src/lib/clinicalRepository';
import { auditMonographGovernance } from '@/src/lib/completenessAudit';
import {
  canPublishClinicalEntry,
  canPublishMonograph,
  getClinicalEntryBlockReasons,
  getClinicalEntryCitationStats,
  isValidOfficialSourceUrl,
  toSlug,
} from '@/src/lib/validation';
import { AdminImportExportPanel } from '@/src/modules/admin/AdminImportExportPanel';
import { BulkActionToolbar } from '@/src/modules/admin/BulkActionToolbar';
import {
  BulkConfirmationDialog,
  BulkProgressDialog,
} from '@/src/modules/admin/BulkWorkflowDialogs';
import { ClassificationCitationPanel } from '@/src/modules/admin/ClassificationCitationPanel';
import { EntryCitationReviewDialog } from '@/src/modules/admin/EntryCitationReviewDialog';
import { InteractionSeverityQueuePanel } from '@/src/modules/admin/InteractionSeverityQueuePanel';
import { MigrationBackupPanel } from '@/src/modules/admin/MigrationBackupPanel';
import { ModuleCoverageDashboard } from '@/src/modules/admin/ModuleCoverageDashboard';
import { MonographEditorDialog } from '@/src/modules/admin/MonographEditorDialog';
import { PharmacologyStandardizationPanel } from '@/src/modules/admin/PharmacologyStandardizationPanel';
import { SafetyCriticalQueuePanel } from '@/src/modules/admin/SafetyCriticalQueuePanel';
import { SystemHealthDashboard } from '@/src/modules/admin/SystemHealthDashboard';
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

const FILTER_PRESETS: Array<{ value: AdminFilterPreset; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'draft', label: 'Draft' },
  { value: 'pending_review', label: 'Pending Review' },
  { value: 'verified', label: 'Verified' },
  { value: 'published', label: 'Published' },
  { value: 'ready_to_publish', label: 'Ready to Publish' },
  { value: 'high_risk', label: 'High Risk' },
  { value: 'contraindicated', label: 'Contraindicated' },
  { value: 'missing_references', label: 'Missing References' },
  { value: 'incomplete_content', label: 'Incomplete Content' },
  { value: 'recently_imported', label: 'Recently Imported' },
  { value: 'recently_modified', label: 'Recently Modified' },
];

const PAGE_SIZE_OPTIONS = [25, 50, 100, 200] as const;

type DrugSortKey = 'name' | 'status' | 'risk' | 'citations' | 'completeness' | 'updated';
type EntrySortKey = 'title' | 'module' | 'status' | 'risk' | 'citations' | 'updated';
type TextbookSortKey = 'title' | 'type' | 'status' | 'publisher';
type SortDir = 'asc' | 'desc';

const SEVERITY_ORDER: Record<ClinicalSeverity, number> = {
  standard: 0,
  caution: 1,
  high_risk: 2,
  contraindicated: 3,
};

function renderSeverityBadge(severity: ClinicalSeverity) {
  if (severity === 'contraindicated') {
    return (
      <span className="inline-flex items-center rounded border border-red-600/35 bg-red-50/70 px-1.5 py-0.5 text-[11px] font-semibold text-red-700 dark:bg-red-950/30 dark:text-red-400">
        Contraindicated
      </span>
    );
  }
  if (severity === 'high_risk') {
    return (
      <span className="inline-flex items-center rounded border border-amber-600/35 bg-amber-50/70 px-1.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-950/30 dark:text-amber-300">
        High Risk
      </span>
    );
  }
  if (severity === 'caution') {
    return (
      <span className="inline-flex items-center rounded border border-border bg-muted/60 px-1.5 py-0.5 text-[11px] font-medium text-foreground">
        Caution
      </span>
    );
  }
  return <span className="text-[11px] text-muted-foreground">Standard</span>;
}

function downloadJsonFile(filename: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export const AdminStudioModule: React.FC = () => {
  const {
    user,
    authReady,
    isAdmin,
    dataError,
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

  // Controlled Studio tab & active import batch
  const [activeTab, setActiveTab] = useState('system-health');
  const [activeImportBatch, setActiveImportBatch] = useState<ImportBatchSummary | null>(null);

  // Persistent filter / sort / pagination state for Drug Monographs
  const [drugFilter, setDrugFilter] = useState<AdminFilterPreset>('all');
  const [drugSearch, setDrugSearch] = useState('');
  const [drugSortKey, setDrugSortKey] = useState<DrugSortKey>('name');
  const [drugSortDir, setDrugSortDir] = useState<SortDir>('asc');
  const [drugPageSize, setDrugPageSize] = useState<number>(50);
  const [drugPage, setDrugPage] = useState<number>(1);
  const [selectedDrugIds, setSelectedDrugIds] = useState<Set<string>>(() => new Set());

  // Persistent filter / sort / pagination state for Clinical Module Entries
  const [entryFilter, setEntryFilter] = useState<AdminFilterPreset>('all');
  const [entryModuleFilter, setEntryModuleFilter] = useState<ClinicalModuleType | 'all'>('all');
  const [entrySearch, setEntrySearch] = useState('');
  const [entrySortKey, setEntrySortKey] = useState<EntrySortKey>('title');
  const [entrySortDir, setEntrySortDir] = useState<SortDir>('asc');
  const [entryPageSize, setEntryPageSize] = useState<number>(50);
  const [entryPage, setEntryPage] = useState<number>(1);
  const [selectedEntryIds, setSelectedEntryIds] = useState<Set<string>>(() => new Set());

  // Persistent filter / sort / pagination state for Reference Sources
  const [textbookFilter, setTextbookFilter] = useState<
    'all' | ContentStatus | 'missing_metadata' | 'regulatory' | 'guideline' | 'textbook'
  >('all');
  const [textbookSearch, setTextbookSearch] = useState('');
  const [textbookSortKey, setTextbookSortKey] = useState<TextbookSortKey>('title');
  const [textbookSortDir, setTextbookSortDir] = useState<SortDir>('asc');
  const [textbookPageSize, setTextbookPageSize] = useState<number>(50);
  const [textbookPage, setTextbookPage] = useState<number>(1);
  const [selectedTextbookIds, setSelectedTextbookIds] = useState<Set<string>>(() => new Set());

  // Existing dialogs & inline states
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingDrug, setEditingDrug] = useState<DrugMonograph | null>(null);
  const [confirmDeleteDrug, setConfirmDeleteDrug] = useState<DrugMonograph | null>(null);
  const [auditingDrug, setAuditingDrug] = useState<DrugMonograph | null>(null);
  const [pendingPublishDrug, setPendingPublishDrug] = useState<DrugMonograph | null>(null);
  const [reviewingCitationsEntry, setReviewingCitationsEntry] = useState<ClinicalEntry | null>(null);
  const [safetyAcknowledged, setSafetyAcknowledged] = useState(false);
  const [publishingConfirmed, setPublishingConfirmed] = useState(false);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  // Bulk confirmation + progress workflow state
  const [bulkConfirmState, setBulkConfirmState] = useState<{
    open: boolean;
    preflight: BulkPreflightReport | null;
    targetIds: string[];
    isQuickPublishAll?: boolean;
    secondaryEntriesPreflight?: BulkPreflightReport | null;
    secondaryEntryIds?: string[];
  }>({ open: false, preflight: null, targetIds: [] });
  const [bulkExecuting, setBulkExecuting] = useState(false);
  const [bulkProgressOpen, setBulkProgressOpen] = useState(false);
  const [bulkProgress, setBulkProgress] = useState<BulkExecutionProgress | null>(null);
  const [bulkLastContext, setBulkLastContext] = useState<{
    entityType: 'drug' | 'clinical_entry' | 'textbook';
    action: BulkActionKind;
    revisionReason: string;
  } | null>(null);
  const [retryingFailed, setRetryingFailed] = useState(false);

  // Quick Clinical Entry editor state
  const [entryModalOpen, setEntryModalOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<ClinicalEntry | null>(null);
  const [entryTitle, setEntryTitle] = useState('');
  const [entryModule, setEntryModule] = useState<ClinicalModuleType>('interaction');
  const [entryCategory, setEntryCategory] = useState('');
  const [entrySummary, setEntrySummary] = useState('');
  const [entryStatementText, setEntryStatementText] = useState('');
  const [entryTextbook, setEntryTextbook] = useState(PERMITTED_TEXTBOOK_TITLES[0]);
  const [entryCitationPage, setEntryCitationPage] = useState('');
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

  const reviewerLabel = user?.displayName || user?.email || 'Dr. Krupang Darji';
  const reviewerIdentity = user ? `${reviewerLabel} (${user.email || user.uid})` : reviewerLabel;

  // Prune selection IDs only if records were removed on refresh (never wipe filters or selections arbitrarily)
  useEffect(() => {
    const drugIdSet = new Set(allDrugsAdmin.map((d) => d.id));
    setSelectedDrugIds((prev) => {
      const next = new Set([...prev].filter((id) => drugIdSet.has(id)));
      return next.size === prev.size ? prev : next;
    });
  }, [allDrugsAdmin]);

  useEffect(() => {
    const entryIdSet = new Set(allEntriesAdmin.map((e) => e.id));
    setSelectedEntryIds((prev) => {
      const next = new Set([...prev].filter((id) => entryIdSet.has(id)));
      return next.size === prev.size ? prev : next;
    });
  }, [allEntriesAdmin]);

  useEffect(() => {
    const bookIdSet = new Set(textbooks.map((t) => t.id));
    setSelectedTextbookIds((prev) => {
      const next = new Set([...prev].filter((id) => bookIdSet.has(id)));
      return next.size === prev.size ? prev : next;
    });
  }, [textbooks]);

  // Separated Dashboard Statistics & Publication Readiness
  const dashboardStats = useMemo(
    () => computeSeparatedDashboardStats(allDrugsAdmin, allEntriesAdmin),
    [allDrugsAdmin, allEntriesAdmin]
  );

  // Recent activity sets for Recently Imported / Recently Modified filters
  const { recentlyImportedIds, recentlyModifiedIds } = useMemo(
    () => buildRecentActivitySets(revisions),
    [revisions]
  );

  const batchDrugIdSet = useMemo(
    () => new Set(activeImportBatch?.importedDrugIds || []),
    [activeImportBatch]
  );
  const batchEntryIdSet = useMemo(
    () => new Set(activeImportBatch?.importedEntryIds || []),
    [activeImportBatch]
  );

  // Lookup maps
  const drugsById = useMemo(
    () => new Map(allDrugsAdmin.map((d) => [d.id, d])),
    [allDrugsAdmin]
  );
  const entriesById = useMemo(
    () => new Map(allEntriesAdmin.map((e) => [e.id, e])),
    [allEntriesAdmin]
  );
  const textbooksById = useMemo(() => new Map(textbooks.map((b) => [b.id, b])), [textbooks]);

  // Precomputed governance audits for drugs (memoized)
  const drugAuditsById = useMemo(() => {
    const map = new Map<string, ReturnType<typeof auditMonographGovernance>>();
    for (const d of allDrugsAdmin) {
      map.set(d.id, auditMonographGovernance(d));
    }
    return map;
  }, [allDrugsAdmin]);

  // Filtered + sorted Drug Monographs
  const filteredDrugs = useMemo(() => {
    const q = drugSearch.trim().toLowerCase();
    const list = allDrugsAdmin.filter((drug) => {
      if (
        !matchesDrugFilter(
          drug,
          drugFilter,
          recentlyImportedIds,
          recentlyModifiedIds,
          batchDrugIdSet
        )
      ) {
        return false;
      }
      if (!q) return true;
      return (
        drug.genericName.toLowerCase().includes(q) ||
        drug.slug.toLowerCase().includes(q) ||
        drug.drugClass.toLowerCase().includes(q) ||
        (drug.reviewerName || '').toLowerCase().includes(q)
      );
    });

    const dir = drugSortDir === 'asc' ? 1 : -1;
    return [...list].sort((a, b) => {
      switch (drugSortKey) {
        case 'name':
          return dir * a.genericName.localeCompare(b.genericName);
        case 'status':
          return dir * a.status.localeCompare(b.status);
        case 'risk':
          return dir * (SEVERITY_ORDER[getDrugMaxSeverity(a)] - SEVERITY_ORDER[getDrugMaxSeverity(b)]);
        case 'citations': {
          const ca = drugAuditsById.get(a.id)?.citationCompleteness.issues.length || 0;
          const cb = drugAuditsById.get(b.id)?.citationCompleteness.issues.length || 0;
          return dir * (ca - cb);
        }
        case 'completeness': {
          const pa = drugAuditsById.get(a.id)?.contentCompleteness.percentage || 0;
          const pb = drugAuditsById.get(b.id)?.contentCompleteness.percentage || 0;
          return dir * (pa - pb);
        }
        case 'updated':
          return dir * (a.updatedAt || a.lastReviewedDate || '').localeCompare(b.updatedAt || b.lastReviewedDate || '');
      }
    });
  }, [
    allDrugsAdmin,
    drugFilter,
    drugSearch,
    drugSortKey,
    drugSortDir,
    recentlyImportedIds,
    recentlyModifiedIds,
    batchDrugIdSet,
    drugAuditsById,
  ]);

  const drugTotalPages = Math.max(1, Math.ceil(filteredDrugs.length / drugPageSize));
  const safeDrugPage = Math.min(drugPage, drugTotalPages);
  const visibleDrugs = useMemo(() => {
    const start = (safeDrugPage - 1) * drugPageSize;
    return filteredDrugs.slice(start, start + drugPageSize);
  }, [filteredDrugs, safeDrugPage, drugPageSize]);

  // Filtered + sorted Clinical Module Entries
  const filteredEntries = useMemo(() => {
    const q = entrySearch.trim().toLowerCase();
    const list = allEntriesAdmin.filter((entry) => {
      if (
        !matchesEntryFilter(
          entry,
          entryFilter,
          entryModuleFilter,
          recentlyImportedIds,
          recentlyModifiedIds,
          batchEntryIdSet
        )
      ) {
        return false;
      }
      if (!q) return true;
      return (
        entry.title.toLowerCase().includes(q) ||
        entry.moduleType.toLowerCase().includes(q) ||
        (entry.category || '').toLowerCase().includes(q) ||
        (entry.relatedDrugSlugs || []).some((s) => s.toLowerCase().includes(q))
      );
    });

    const dir = entrySortDir === 'asc' ? 1 : -1;
    return [...list].sort((a, b) => {
      switch (entrySortKey) {
        case 'title':
          return dir * a.title.localeCompare(b.title);
        case 'module':
          return dir * a.moduleType.localeCompare(b.moduleType);
        case 'status':
          return dir * a.status.localeCompare(b.status);
        case 'risk':
          return (
            dir * (SEVERITY_ORDER[getEntryMaxSeverity(a)] - SEVERITY_ORDER[getEntryMaxSeverity(b)])
          );
        case 'citations': {
          const sa = getClinicalEntryCitationStats(a);
          const sb = getClinicalEntryCitationStats(b);
          if (sa.verified !== sb.verified) return dir * (sa.verified - sb.verified);
          return dir * (sa.total - sb.total);
        }
        case 'updated':
          return dir * (a.updatedAt || a.lastReviewedDate || '').localeCompare(b.updatedAt || b.lastReviewedDate || '');
      }
    });
  }, [
    allEntriesAdmin,
    entryFilter,
    entryModuleFilter,
    entrySearch,
    entrySortKey,
    entrySortDir,
    recentlyImportedIds,
    recentlyModifiedIds,
    batchEntryIdSet,
  ]);

  const entryTotalPages = Math.max(1, Math.ceil(filteredEntries.length / entryPageSize));
  const safeEntryPage = Math.min(entryPage, entryTotalPages);
  const visibleEntries = useMemo(() => {
    const start = (safeEntryPage - 1) * entryPageSize;
    return filteredEntries.slice(start, start + entryPageSize);
  }, [filteredEntries, safeEntryPage, entryPageSize]);

  // Filtered + sorted Reference Sources
  const filteredTextbooks = useMemo(() => {
    const q = textbookSearch.trim().toLowerCase();
    const list = textbooks.filter((book) => {
      const isReg = isRegulatorySourceType(book.sourceType);
      const isGuideline = isClinicalGuidelineSourceType(book.sourceType);
      const missingMeta = isReg
        ? !book.publisher?.trim() || !isValidOfficialSourceUrl(book.officialSourceUrl)
        : isGuideline
          ? !book.edition?.trim() ||
            !book.publicationYear?.trim() ||
            !isValidOfficialSourceUrl(book.officialSourceUrl)
          : !book.edition?.trim() || !book.publicationYear?.trim();
      if (textbookFilter === 'regulatory' && !isReg) return false;
      if (textbookFilter === 'guideline' && !isGuideline) return false;
      if (textbookFilter === 'textbook' && (isReg || isGuideline)) return false;
      if (textbookFilter === 'missing_metadata' && !missingMeta) return false;
      if (
        (textbookFilter === 'draft' ||
          textbookFilter === 'pending_review' ||
          textbookFilter === 'verified' ||
          textbookFilter === 'published') &&
        book.status !== textbookFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        book.title.toLowerCase().includes(q) ||
        (book.authorsOrEditors || '').toLowerCase().includes(q) ||
        (book.publisher || '').toLowerCase().includes(q) ||
        (book.shortCode || '').toLowerCase().includes(q)
      );
    });

    const dir = textbookSortDir === 'asc' ? 1 : -1;
    return [...list].sort((a, b) => {
      switch (textbookSortKey) {
        case 'title':
          return dir * a.title.localeCompare(b.title);
        case 'type':
          return dir * (a.sourceType || 'textbook').localeCompare(b.sourceType || 'textbook');
        case 'status':
          return dir * a.status.localeCompare(b.status);
        case 'publisher':
          return (
            dir *
            (a.publisher || a.authorsOrEditors || '').localeCompare(
              b.publisher || b.authorsOrEditors || ''
            )
          );
      }
    });
  }, [textbooks, textbookFilter, textbookSearch, textbookSortKey, textbookSortDir]);

  const textbookTotalPages = Math.max(1, Math.ceil(filteredTextbooks.length / textbookPageSize));
  const safeTextbookPage = Math.min(textbookPage, textbookTotalPages);
  const visibleTextbooks = useMemo(() => {
    const start = (safeTextbookPage - 1) * textbookPageSize;
    return filteredTextbooks.slice(start, start + textbookPageSize);
  }, [filteredTextbooks, safeTextbookPage, textbookPageSize]);

  // Selected collections & preflight action counts
  const selectedDrugs = useMemo(
    () => allDrugsAdmin.filter((d) => selectedDrugIds.has(d.id)),
    [allDrugsAdmin, selectedDrugIds]
  );
  const selectedEntries = useMemo(
    () => allEntriesAdmin.filter((e) => selectedEntryIds.has(e.id)),
    [allEntriesAdmin, selectedEntryIds]
  );
  const selectedTextbooks = useMemo(
    () => textbooks.filter((t) => selectedTextbookIds.has(t.id)),
    [textbooks, selectedTextbookIds]
  );

  const drugToolbarCounts = useMemo(() => {
    if (selectedDrugs.length === 0) {
      return { verify: 0, publish: 0, verifyAndPublish: 0, unpublish: 0, moveToDraft: 0 };
    }
    return {
      verify: evaluateDrugBulkPreflight(selectedDrugs, 'verify', reviewerLabel).eligibleRecords.length,
      publish: evaluateDrugBulkPreflight(selectedDrugs, 'publish', reviewerLabel).eligibleRecords.length,
      verifyAndPublish: evaluateDrugBulkPreflight(
        selectedDrugs,
        'verify_and_publish',
        reviewerLabel
      ).eligibleRecords.length,
      unpublish: evaluateDrugBulkPreflight(selectedDrugs, 'unpublish', reviewerLabel).eligibleRecords
        .length,
      moveToDraft: evaluateDrugBulkPreflight(selectedDrugs, 'move_to_draft', reviewerLabel)
        .eligibleRecords.length,
    };
  }, [selectedDrugs, reviewerLabel]);

  const entryToolbarCounts = useMemo(() => {
    if (selectedEntries.length === 0) {
      return { verify: 0, publish: 0, verifyAndPublish: 0, unpublish: 0, moveToDraft: 0 };
    }
    return {
      verify: evaluateEntryBulkPreflight(selectedEntries, 'verify', reviewerLabel).eligibleRecords
        .length,
      publish: evaluateEntryBulkPreflight(selectedEntries, 'publish', reviewerLabel).eligibleRecords
        .length,
      verifyAndPublish: evaluateEntryBulkPreflight(
        selectedEntries,
        'verify_and_publish',
        reviewerLabel
      ).eligibleRecords.length,
      unpublish: evaluateEntryBulkPreflight(selectedEntries, 'unpublish', reviewerLabel)
        .eligibleRecords.length,
      moveToDraft: evaluateEntryBulkPreflight(selectedEntries, 'move_to_draft', reviewerLabel)
        .eligibleRecords.length,
    };
  }, [selectedEntries, reviewerLabel]);

  const textbookToolbarCounts = useMemo(() => {
    if (selectedTextbooks.length === 0) {
      return { verify: 0, publish: 0, verifyAndPublish: 0, unpublish: 0, moveToDraft: 0 };
    }
    return {
      verify: evaluateTextbookBulkPreflight(selectedTextbooks, 'verify').eligibleRecords.length,
      publish: evaluateTextbookBulkPreflight(selectedTextbooks, 'publish').eligibleRecords.length,
      verifyAndPublish: evaluateTextbookBulkPreflight(selectedTextbooks, 'verify_and_publish')
        .eligibleRecords.length,
      unpublish: evaluateTextbookBulkPreflight(selectedTextbooks, 'unpublish').eligibleRecords.length,
      moveToDraft: evaluateTextbookBulkPreflight(selectedTextbooks, 'move_to_draft').eligibleRecords
        .length,
    };
  }, [selectedTextbooks]);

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

  // Checkbox selection helpers
  const toggleOneInSet = (
    setFn: React.Dispatch<React.SetStateAction<Set<string>>>,
    id: string,
    checked: boolean
  ) => {
    setFn((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  const toggleVisibleInSet = (
    setFn: React.Dispatch<React.SetStateAction<Set<string>>>,
    visibleIds: string[],
    checked: boolean
  ) => {
    setFn((prev) => {
      const next = new Set(prev);
      for (const id of visibleIds) {
        if (checked) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  };

  const selectAllFilteredInSet = (
    setFn: React.Dispatch<React.SetStateAction<Set<string>>>,
    filteredIds: string[]
  ) => {
    setFn((prev) => {
      const next = new Set(prev);
      for (const id of filteredIds) next.add(id);
      return next;
    });
  };

  const visibleDrugIds = visibleDrugs.map((d) => d.id);
  const visibleDrugSelectedCount = visibleDrugIds.filter((id) => selectedDrugIds.has(id)).length;
  const allVisibleDrugsSelected =
    visibleDrugIds.length > 0 && visibleDrugSelectedCount === visibleDrugIds.length;
  const someVisibleDrugsSelected =
    visibleDrugSelectedCount > 0 && visibleDrugSelectedCount < visibleDrugIds.length;

  const visibleEntryIds = visibleEntries.map((e) => e.id);
  const visibleEntrySelectedCount = visibleEntryIds.filter((id) => selectedEntryIds.has(id)).length;
  const allVisibleEntriesSelected =
    visibleEntryIds.length > 0 && visibleEntrySelectedCount === visibleEntryIds.length;
  const someVisibleEntriesSelected =
    visibleEntrySelectedCount > 0 && visibleEntrySelectedCount < visibleEntryIds.length;

  const visibleTextbookIds = visibleTextbooks.map((t) => t.id);
  const visibleTextbookSelectedCount = visibleTextbookIds.filter((id) =>
    selectedTextbookIds.has(id)
  ).length;
  const allVisibleTextbooksSelected =
    visibleTextbookIds.length > 0 && visibleTextbookSelectedCount === visibleTextbookIds.length;
  const someVisibleTextbooksSelected =
    visibleTextbookSelectedCount > 0 && visibleTextbookSelectedCount < visibleTextbookIds.length;

  // Bulk Action Triggers
  const openBulkConfirm = (
    entityType: 'drug' | 'clinical_entry' | 'textbook',
    action: BulkActionKind,
    customIds?: string[]
  ) => {
    setActionNotice(null);
    if (entityType === 'drug') {
      const targetItems = customIds
        ? allDrugsAdmin.filter((d) => customIds.includes(d.id))
        : selectedDrugs;
      const preflight = evaluateDrugBulkPreflight(targetItems, action, reviewerLabel);
      setBulkConfirmState({
        open: true,
        preflight,
        targetIds: targetItems.map((d) => d.id),
      });
    } else if (entityType === 'clinical_entry') {
      const targetItems = customIds
        ? allEntriesAdmin.filter((e) => customIds.includes(e.id))
        : selectedEntries;
      const preflight = evaluateEntryBulkPreflight(targetItems, action, reviewerLabel);
      setBulkConfirmState({
        open: true,
        preflight,
        targetIds: targetItems.map((e) => e.id),
      });
    } else {
      const targetItems = customIds
        ? textbooks.filter((t) => customIds.includes(t.id))
        : selectedTextbooks;
      const preflight = evaluateTextbookBulkPreflight(targetItems, action);
      setBulkConfirmState({
        open: true,
        preflight,
        targetIds: targetItems.map((t) => t.id),
      });
    }
  };

  // Publish All Verified quick action (verified monographs + verified entries ready to publish)
  const handleQuickPublishAllVerified = () => {
    setActionNotice(null);
    const verifiedDrugs = allDrugsAdmin.filter((d) => d.status === 'verified');
    const verifiedEntries = allEntriesAdmin.filter((e) => e.status === 'verified');

    const drugPreflight = evaluateDrugBulkPreflight(verifiedDrugs, 'publish', reviewerLabel);
    const entryPreflight = evaluateEntryBulkPreflight(verifiedEntries, 'publish', reviewerLabel);

    const readyDrugIds = drugPreflight.eligibleRecords.map((r) => r.id);
    const readyEntryIds = entryPreflight.eligibleRecords.map((r) => r.id);

    if (readyDrugIds.length === 0 && readyEntryIds.length === 0) {
      setActionNotice('No verified monographs or clinical module entries are currently ready to publish.');
      return;
    }

    if (readyDrugIds.length > 0 && readyEntryIds.length === 0) {
      setBulkConfirmState({
        open: true,
        preflight: drugPreflight,
        targetIds: verifiedDrugs.map((d) => d.id),
        isQuickPublishAll: true,
      });
      return;
    }

    if (readyEntryIds.length > 0 && readyDrugIds.length === 0) {
      setBulkConfirmState({
        open: true,
        preflight: entryPreflight,
        targetIds: verifiedEntries.map((e) => e.id),
        isQuickPublishAll: true,
      });
      return;
    }

    // Both ready monographs and ready entries exist -> combined summary preflight
    const combinedPreflight: BulkPreflightReport = {
      action: 'publish',
      entityType: 'drug',
      totalSelected: drugPreflight.totalSelected + entryPreflight.totalSelected,
      eligibleRecords: [...drugPreflight.eligibleRecords, ...entryPreflight.eligibleRecords],
      blockedRecords: [...drugPreflight.blockedRecords, ...entryPreflight.blockedRecords],
      skippedAlreadyInTargetCount:
        drugPreflight.skippedAlreadyInTargetCount + entryPreflight.skippedAlreadyInTargetCount,
      requiresClinicalVerificationCount: 0,
      missingCitationsCount:
        drugPreflight.missingCitationsCount + entryPreflight.missingCitationsCount,
      incompleteSafetyCriticalCount:
        drugPreflight.incompleteSafetyCriticalCount + entryPreflight.incompleteSafetyCriticalCount,
      highRiskCount: drugPreflight.highRiskCount + entryPreflight.highRiskCount,
      requiresReviewerAttestation: true,
      requiresSafetyAttestation:
        drugPreflight.requiresSafetyAttestation || entryPreflight.requiresSafetyAttestation,
    };

    setBulkConfirmState({
      open: true,
      preflight: combinedPreflight,
      targetIds: verifiedDrugs.map((d) => d.id),
      isQuickPublishAll: true,
      secondaryEntriesPreflight: entryPreflight,
      secondaryEntryIds: verifiedEntries.map((e) => e.id),
    });
  };

  const handleExecuteConfirmedBulk = async (revisionReason: string) => {
    const { preflight, targetIds, secondaryEntriesPreflight, secondaryEntryIds } = bulkConfirmState;
    if (!preflight) return;

    setBulkExecuting(true);
    setBulkConfirmState((prev) => ({ ...prev, open: false }));
    setBulkProgressOpen(true);

    try {
      if (secondaryEntriesPreflight && secondaryEntryIds && secondaryEntryIds.length > 0) {
        const primaryDrugsPreflight = evaluateDrugBulkPreflight(
          targetIds.map((id) => drugsById.get(id)).filter((d): d is DrugMonograph => Boolean(d)),
          'publish',
          reviewerLabel
        );
        setBulkLastContext({
          entityType: 'drug',
          action: 'publish',
          revisionReason,
        });

        const drugRes = await executeBulkFirestoreBatch({
          entityType: 'drug',
          action: 'publish',
          isAdmin,
          reviewerName: reviewerLabel,
          revisionReason,
          drugsById,
          targetIds,
          preflight: primaryDrugsPreflight,
          onProgress: (p) => setBulkProgress({ ...p, completed: false }),
        });

        const entryRes = await executeBulkFirestoreBatch({
          entityType: 'clinical_entry',
          action: 'publish',
          isAdmin,
          reviewerName: reviewerLabel,
          revisionReason,
          entriesById,
          targetIds: secondaryEntryIds,
          preflight: secondaryEntriesPreflight,
          onProgress: (ep) => {
            const totalAll = drugRes.total + ep.total;
            const procAll = drugRes.processed + ep.processed;
            setBulkProgress({
              bulkOperationId: `${drugRes.bulkOperationId}+${ep.bulkOperationId}`,
              action: 'publish',
              entityType: 'drug',
              total: totalAll,
              processed: procAll,
              succeeded: drugRes.succeeded + ep.succeeded,
              skipped: drugRes.skipped + ep.skipped,
              failed: drugRes.failed + ep.failed,
              percentage: totalAll > 0 ? Math.round((procAll / totalAll) * 100) : 100,
              completed: ep.completed,
              items: [...drugRes.items, ...ep.items],
            });
          },
        });

        await refreshData();
        setActionNotice(
          `Publish All Verified complete: ${drugRes.succeeded + entryRes.succeeded} published, ${drugRes.skipped + entryRes.skipped} skipped, ${drugRes.failed + entryRes.failed} failed.`
        );
        return;
      }

      setBulkLastContext({
        entityType: preflight.entityType,
        action: preflight.action,
        revisionReason,
      });

      const finalProgress = await executeBulkFirestoreBatch({
        entityType: preflight.entityType,
        action: preflight.action,
        isAdmin,
        reviewerName: reviewerLabel,
        revisionReason,
        drugsById,
        entriesById,
        textbooksById,
        targetIds,
        preflight,
        onProgress: setBulkProgress,
      });

      await refreshData();
      setActionNotice(
        `Bulk ${preflight.action.replace(/_/g, ' ')} finished (${finalProgress.bulkOperationId}): ${finalProgress.succeeded} succeeded, ${finalProgress.skipped} skipped, ${finalProgress.failed} failed.`
      );
    } catch (err) {
      setActionNotice(
        `Bulk operation failed: ${err instanceof Error ? err.message : 'Unable to execute batch write.'}`
      );
      setBulkProgressOpen(false);
    } finally {
      setBulkExecuting(false);
    }
  };

  const handleRetryFailedRecords = async () => {
    if (!bulkProgress || !bulkLastContext) return;
    const failedIds = bulkProgress.items.filter((i) => i.status === 'failed').map((i) => i.id);
    if (failedIds.length === 0) return;

    setRetryingFailed(true);
    try {
      const { entityType, action, revisionReason } = bulkLastContext;
      const preflight =
        entityType === 'drug'
          ? evaluateDrugBulkPreflight(
              failedIds.map((id) => drugsById.get(id)).filter((d): d is DrugMonograph => Boolean(d)),
              action,
              reviewerLabel
            )
          : entityType === 'clinical_entry'
            ? evaluateEntryBulkPreflight(
                failedIds
                  .map((id) => entriesById.get(id))
                  .filter((e): e is ClinicalEntry => Boolean(e)),
                action,
                reviewerLabel
              )
            : evaluateTextbookBulkPreflight(
                failedIds
                  .map((id) => textbooksById.get(id))
                  .filter((t): t is PermittedTextbookRecord => Boolean(t)),
                action
              );

      const retryRes = await executeBulkFirestoreBatch({
        entityType,
        action,
        isAdmin,
        reviewerName: reviewerLabel,
        revisionReason: `${revisionReason} (retry failed)`,
        drugsById,
        entriesById,
        textbooksById,
        targetIds: failedIds,
        preflight,
        onProgress: setBulkProgress,
      });

      await refreshData();
      setActionNotice(
        `Retry completed (${retryRes.bulkOperationId}): ${retryRes.succeeded} succeeded, ${retryRes.skipped} skipped, ${retryRes.failed} failed.`
      );
    } catch (err) {
      setActionNotice(
        `Retry failed: ${err instanceof Error ? err.message : 'Unable to retry failed batch.'}`
      );
    } finally {
      setRetryingFailed(false);
    }
  };

  // Single-row status transitions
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
        reviewerName: drug.reviewerName || reviewerLabel,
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
    if (nextStatus === 'verified') {
      const audit = auditMonographGovernance(drug);
      if (!audit.schemaValidity.valid) {
        setActionNotice(
          `Verification blocked for ${drug.genericName}: JSON schema validation failed (${audit.schemaValidity.errorCount} error(s)).`
        );
        return;
      }
      const check = canPublishMonograph({
        ...drug,
        reviewerName: drug.reviewerName?.trim() || reviewerLabel,
        lastReviewedDate: drug.lastReviewedDate?.trim() || new Date().toISOString().slice(0, 10),
      });
      if (!check.allowed) {
        setActionNotice(`Verification blocked for ${drug.genericName}: ${check.reasons.join(' ')}`);
        return;
      }
    }
    if (nextStatus === 'published') {
      if (drug.status !== 'verified') {
        setActionNotice(
          `Publishing blocked for ${drug.genericName}: Draft/Pending Review monographs must be verified before publishing.`
        );
        return;
      }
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
      if (audit.contentCompleteness.unacknowledgedMissingSafetyCritical.length > 0) {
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
      const missingLabels = audit.contentCompleteness.unacknowledgedMissingSafetyCritical
        .map((f) => f.label)
        .join(', ');
      await executeStatusTransition(
        pendingPublishDrug,
        'published',
        `Published with explicit reviewer acknowledgement (${reviewerLabel}) of ${audit.contentCompleteness.unacknowledgedMissingSafetyCritical.length} missing safety-critical field(s): ${missingLabels}`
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

  const handleSingleEntryStatusTransition = async (
    entry: ClinicalEntry,
    nextStatus: ContentStatus
  ) => {
    setActionNotice(null);
    if (nextStatus === 'published' && entry.status !== 'verified') {
      setActionNotice(
        `Publishing blocked for "${entry.title}": Clinical module entries must be verified before publishing.`
      );
      return;
    }
    if (nextStatus === 'verified' || nextStatus === 'published') {
      const simulated: ClinicalEntry = {
        ...entry,
        reviewerName: entry.reviewerName?.trim() || reviewerLabel,
        lastReviewedDate: entry.lastReviewedDate?.trim() || new Date().toISOString().slice(0, 10),
      };
      const gate = canPublishClinicalEntry(simulated);
      if (!gate.allowed) {
        setActionNotice(`Action blocked for "${entry.title}": ${gate.reasons.join(' ')}`);
        return;
      }
    }
    await saveClinicalEntry(
      {
        ...entry,
        status: nextStatus,
        reviewerName: entry.reviewerName?.trim() || reviewerLabel,
        lastReviewedDate: entry.lastReviewedDate?.trim() || new Date().toISOString().slice(0, 10),
      },
      {
        action: 'status_changed',
        previousStatus: entry.status,
        changeSummary: `Status changed from ${entry.status} to ${nextStatus}`,
      }
    );
    await refreshData();
    setActionNotice(`Updated "${entry.title}" status to ${nextStatus}.`);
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
    setEntryCitationPage('');
    setEntrySection('');
    setEntryPublisher('');
    setEntryRevisionDate('');
    setEntryOfficialUrl('');
    setEntrySeverity('standard');
    setEntryStatus('draft');
    setEntryModalOpen(true);
  };

  const openEditEntryModal = (entry: ClinicalEntry) => {
    setEditingEntry(entry);
    setEntryTitle(entry.title);
    setEntryModule(entry.moduleType);
    setEntryCategory(entry.category || '');
    setEntrySummary(entry.summary || '');
    setEntryStatementText(entry.statements?.[0]?.text || '');
    const firstRef = entry.references?.[0] || entry.statements?.[0]?.references?.[0];
    setEntryTextbook(firstRef?.textbookTitle || PERMITTED_TEXTBOOK_TITLES[0]);
    setEntryEdition(firstRef?.edition || '');
    setEntryYear(firstRef?.publicationYear || '');
    setEntryCitationPage(firstRef?.pageNumber || '');
    setEntrySection(firstRef?.section || '');
    setEntryPublisher(firstRef?.publisher || '');
    setEntryRevisionDate(firstRef?.revisionDate || '');
    setEntryOfficialUrl(firstRef?.officialSourceUrl || '');
    setEntrySeverity(entry.severity || 'standard');
    setEntryStatus(entry.status);
    setEntryModalOpen(true);
  };

  const handleSaveEntry = async () => {
    if (!entryTitle.trim()) return;
    const id = editingEntry?.id || `${entryModule}-${toSlug(entryTitle)}-${Date.now().toString(36)}`;
    const matchedSource = findPermittedSource(entryTextbook);
    const isReg = matchedSource?.sourceType === 'regulatory_product_information';
    const isGuideline = matchedSource?.sourceType === 'clinical_guideline';
    const existingEntryRefs = editingEntry?.references || [];
    const existingFirstRef = existingEntryRefs[0];
    const citation: TextbookCitation = {
      id: existingFirstRef?.id || `ref-${Date.now()}`,
      textbookTitle: entryTextbook,
      sourceType: isReg
        ? 'regulatory_product_information'
        : isGuideline
          ? 'clinical_guideline'
          : 'textbook',
      authorOrEditor: existingFirstRef?.authorOrEditor || '',
      edition: entryEdition,
      publicationYear: entryYear,
      chapter: existingFirstRef?.chapter || '',
      section: entrySection,
      pageNumber: entryCitationPage,
      ...(isReg
        ? {
            publisher: entryPublisher || matchedSource?.publisher || '',
            jurisdiction: matchedSource?.jurisdiction || '',
            revisionDate: entryRevisionDate,
            officialSourceUrl: entryOfficialUrl || matchedSource?.officialSourceUrl || '',
          }
        : isGuideline
          ? {
              publisher: entryPublisher || matchedSource?.publisher || '',
              jurisdiction: matchedSource?.jurisdiction || '',
              officialSourceUrl: entryOfficialUrl || matchedSource?.officialSourceUrl || '',
            }
          : {}),
      // Preserve existing verification status when editing metadata; never auto-verify regulatory or clinical guideline references
      verificationStatus:
        existingFirstRef?.verificationStatus ||
        ((isReg || isGuideline) && entryStatus === 'verified' ? 'draft' : entryStatus),
      reviewDate: existingFirstRef?.reviewDate || new Date().toISOString().slice(0, 10),
      ...(existingFirstRef?.verifiedBy ? { verifiedBy: existingFirstRef.verifiedBy } : {}),
      ...(existingFirstRef?.notes ? { notes: existingFirstRef.notes } : {}),
    };

    // Preserve all existing entry-level and statement-level citations intact
    const nextEntryRefs =
      existingEntryRefs.length > 0
        ? [citation, ...existingEntryRefs.slice(1)]
        : editingEntry
          ? []
          : [citation];

    const existingFirstStmt = editingEntry?.statements?.[0];
    const existingFirstStmtRefs = existingFirstStmt?.references || [];
    const nextStatements = entryStatementText.trim()
      ? [
          {
            ...(existingFirstStmt || { id: `stmt-${Date.now()}` }),
            text: entryStatementText.trim(),
            severity: entrySeverity,
            references:
              existingFirstStmtRefs.length > 0
                ? existingFirstStmtRefs
                : editingEntry
                  ? []
                  : [citation],
          },
          ...(editingEntry?.statements?.slice(1) || []),
        ]
      : editingEntry?.statements || [];

    await saveClinicalEntry({
      id,
      moduleType: entryModule,
      title: entryTitle.trim(),
      category: entryCategory.trim(),
      summary: entrySummary.trim(),
      severity: entrySeverity,
      relatedDrugSlugs: editingEntry?.relatedDrugSlugs || [],
      metadata: editingEntry?.metadata,
      statements: nextStatements,
      references: nextEntryRefs,
      status: entryStatus,
      reviewerName: editingEntry?.reviewerName?.trim() || reviewerLabel,
      lastReviewedDate: editingEntry?.lastReviewedDate?.trim() || new Date().toISOString().slice(0, 10),
      version: editingEntry?.version || 1,
    });
    setEntryModalOpen(false);
    await refreshData();
  };

  // Batch callbacks from AdminImportExportPanel
  const handleBatchReview = (batch: ImportBatchSummary) => {
    if (batch.importedDrugIds.length > 0) {
      setDrugFilter('recently_imported');
      setDrugPage(1);
      setActiveTab('monographs');
    } else if (batch.importedEntryIds.length > 0) {
      setEntryFilter('recently_imported');
      setEntryPage(1);
      setActiveTab('entries');
    }
  };

  const handleBatchSelect = (batch: ImportBatchSummary) => {
    if (batch.importedDrugIds.length > 0) {
      setSelectedDrugIds(new Set(batch.importedDrugIds));
      setDrugFilter('recently_imported');
      setDrugPage(1);
      setActiveTab('monographs');
    } else if (batch.importedEntryIds.length > 0) {
      setSelectedEntryIds(new Set(batch.importedEntryIds));
      setEntryFilter('recently_imported');
      setEntryPage(1);
      setActiveTab('entries');
    }
  };

  const handleBatchBulkAction = (batch: ImportBatchSummary, action: BulkActionKind) => {
    if (batch.importedDrugIds.length > 0) {
      setSelectedDrugIds(new Set(batch.importedDrugIds));
      openBulkConfirm('drug', action, batch.importedDrugIds);
    } else if (batch.importedEntryIds.length > 0) {
      setSelectedEntryIds(new Set(batch.importedEntryIds));
      openBulkConfirm('clinical_entry', action, batch.importedEntryIds);
    }
  };

  const toggleSort = <T extends string>(
    currentKey: T,
    currentDir: SortDir,
    nextKey: T,
    setKey: (k: T) => void,
    setDir: (d: SortDir) => void
  ) => {
    if (currentKey === nextKey) {
      setDir(currentDir === 'asc' ? 'desc' : 'asc');
    } else {
      setKey(nextKey);
      setDir('asc');
    }
  };

  const renderSortIcon = (active: boolean, dir: SortDir) => {
    if (!active) return <ArrowUpDown className="inline ml-1 h-3 w-3 opacity-50" />;
    return dir === 'asc' ? (
      <ArrowUp className="inline ml-1 h-3 w-3 text-teal-700 dark:text-teal-400" />
    ) : (
      <ArrowDown className="inline ml-1 h-3 w-3 text-teal-700 dark:text-teal-400" />
    );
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
            variant="accent"
            size="sm"
            disabled={dashboardStats.combinedVerifiedReady === 0 || bulkExecuting}
            onClick={handleQuickPublishAllVerified}
            title={
              dashboardStats.combinedVerifiedReady === 0
                ? 'No verified records ready to publish'
                : `Publish all ${dashboardStats.combinedVerifiedReady} verified ready record(s)`
            }
          >
            <Send className="h-4 w-4" />
            Publish All Verified ({dashboardStats.combinedVerifiedReady})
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

      {/* Separated Dashboard Metrics & Combined Publication Readiness */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Drug Monographs Card */}
        <div className="rounded-lg border border-border bg-card p-5 lg:col-span-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-foreground">Drug Monographs</h2>
            <span className="font-mono text-xs font-semibold tabular-nums text-muted-foreground">
              {dashboardStats.monographs.total} Total
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2.5 text-xs sm:grid-cols-6">
            <div>
              <p className="text-[11px] text-muted-foreground">Draft</p>
              <p className="font-mono text-lg font-semibold tabular-nums text-foreground">
                {dashboardStats.monographs.draft}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-muted-foreground">Pending</p>
              <p className="font-mono text-lg font-semibold tabular-nums text-foreground">
                {dashboardStats.monographs.pendingReview}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-muted-foreground">Verified</p>
              <p className="font-mono text-lg font-semibold tabular-nums text-teal-700 dark:text-teal-400">
                {dashboardStats.monographs.verified}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-muted-foreground">Published</p>
              <p className="font-mono text-lg font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                {dashboardStats.monographs.published}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-muted-foreground">Ready</p>
              <p className="font-mono text-lg font-semibold tabular-nums text-teal-700 dark:text-teal-400">
                {dashboardStats.monographs.readyToPublish}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-muted-foreground">Blocked</p>
              <p className="font-mono text-lg font-semibold tabular-nums text-amber-700 dark:text-amber-400">
                {dashboardStats.monographs.blocked}
              </p>
            </div>
          </div>
        </div>

        {/* Clinical Module Entries Card */}
        <div className="rounded-lg border border-border bg-card p-5 lg:col-span-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-foreground">
              Clinical Module Entries
            </h2>
            <span className="font-mono text-xs font-semibold tabular-nums text-muted-foreground">
              {dashboardStats.entries.total} Total
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2.5 text-xs sm:grid-cols-6">
            <div>
              <p className="text-[11px] text-muted-foreground">Draft</p>
              <p className="font-mono text-lg font-semibold tabular-nums text-foreground">
                {dashboardStats.entries.draft}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-muted-foreground">Pending</p>
              <p className="font-mono text-lg font-semibold tabular-nums text-foreground">
                {dashboardStats.entries.pendingReview}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-muted-foreground">Verified</p>
              <p className="font-mono text-lg font-semibold tabular-nums text-teal-700 dark:text-teal-400">
                {dashboardStats.entries.verified}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-muted-foreground">Published</p>
              <p className="font-mono text-lg font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                {dashboardStats.entries.published}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-muted-foreground">Ready</p>
              <p className="font-mono text-lg font-semibold tabular-nums text-teal-700 dark:text-teal-400">
                {dashboardStats.entries.readyToPublish}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-muted-foreground">Blocked</p>
              <p className="font-mono text-lg font-semibold tabular-nums text-amber-700 dark:text-amber-400">
                {dashboardStats.entries.blocked}
              </p>
            </div>
          </div>
        </div>

        {/* Combined Publication Readiness & Audit Trail */}
        <div className="rounded-lg border border-border bg-card p-5 lg:col-span-2 flex flex-col justify-between space-y-2">
          <div>
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-muted-foreground">Publication Readiness</span>
              <span className="font-mono font-semibold tabular-nums text-foreground">
                {dashboardStats.readinessPct}%
              </span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full bg-teal-600 dark:bg-teal-400"
                style={{ width: `${dashboardStats.readinessPct}%` }}
              />
            </div>
          </div>
          <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-1 border-t border-border">
            <span>Audit Revisions</span>
            <span className="font-mono font-semibold tabular-nums text-foreground">
              {revisions.length}
            </span>
          </div>
        </div>
      </div>

      {actionNotice && (
        <div className="rounded-md border border-teal-600/35 bg-teal-50/50 px-4 py-3 text-xs text-foreground dark:bg-teal-950/20">
          {actionNotice}
        </div>
      )}

      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="w-full justify-start overflow-x-auto">
          <TabsTrigger value="system-health">System Health Audit</TabsTrigger>
          <TabsTrigger value="safety-queue">Safety Queue</TabsTrigger>
          <TabsTrigger value="interactions-queue">Interaction Severity</TabsTrigger>
          <TabsTrigger value="pharmacology-std">Receptors &amp; CYP450</TabsTrigger>
          <TabsTrigger value="citations-classes">Classes &amp; Citations</TabsTrigger>
          <TabsTrigger value="migrations">Backup &amp; Migrations</TabsTrigger>
          <TabsTrigger value="coverage">Module Coverage</TabsTrigger>
          <TabsTrigger value="import">JSON Import &amp; Export</TabsTrigger>
          <TabsTrigger value="monographs">Drug Monographs ({allDrugsAdmin.length})</TabsTrigger>
          <TabsTrigger value="entries">Clinical Module Entries ({allEntriesAdmin.length})</TabsTrigger>
          <TabsTrigger value="textbooks">Reference Sources ({textbooks.length})</TabsTrigger>
          <TabsTrigger value="revisions">Revision History ({revisions.length})</TabsTrigger>
        </TabsList>

        {/* Tab 0: Pre-Release System Health & Readiness Audit */}
        <TabsContent value="system-health">
          <SystemHealthDashboard
            allDrugs={allDrugsAdmin}
            publishedDrugs={publishedDrugs}
            allEntries={allEntriesAdmin}
            publishedEntries={publishedEntries}
            textbooks={textbooks}
            revisions={revisions}
            user={
              user
                ? { uid: user.uid, email: user.email, emailVerified: user.emailVerified }
                : null
            }
            isAdmin={isAdmin}
            authReady={authReady}
            dataError={dataError}
            syncStatus={syncStatus}
            lastSyncedAt={lastSyncedAt}
            onRefresh={refreshData}
            onEditDrug={(drug) => {
              setEditingDrug(drug);
              setEditorOpen(true);
            }}
            onAuditDrug={(drug) => setAuditingDrug(drug)}
          />
        </TabsContent>

        {/* Phase 2A: Safety-Critical Content Review Queue */}
        <TabsContent value="safety-queue">
          <SafetyCriticalQueuePanel
            allDrugs={allDrugsAdmin}
            revisions={revisions}
            reviewerDefaultName={reviewerLabel}
            onRefresh={refreshData}
            onEditDrug={(drug) => {
              setEditingDrug(drug);
              setEditorOpen(true);
            }}
            onAuditDrug={(drug) => setAuditingDrug(drug)}
          />
        </TabsContent>

        {/* Phase 2B: Drug Interaction Severity Review Queue */}
        <TabsContent value="interactions-queue">
          <InteractionSeverityQueuePanel
            allDrugs={allDrugsAdmin}
            reviewerDefaultName={reviewerLabel}
            onRefresh={refreshData}
          />
        </TabsContent>

        {/* Phase 2C & 2D: Receptor Standardization & CYP450 Quality Review */}
        <TabsContent value="pharmacology-std">
          <PharmacologyStandardizationPanel
            allDrugs={allDrugsAdmin}
            reviewerDefaultName={reviewerLabel}
            onRefresh={refreshData}
            onEditDrug={(drug) => {
              setEditingDrug(drug);
              setEditorOpen(true);
            }}
          />
        </TabsContent>

        {/* Phase 2E & 2F: Classification Hierarchy & Citation Verification Governance */}
        <TabsContent value="citations-classes">
          <ClassificationCitationPanel
            allDrugs={allDrugsAdmin}
            reviewerDefaultName={reviewerLabel}
            onRefresh={refreshData}
          />
        </TabsContent>

        {/* Phase 2H: Controlled Migration, Backup & Rollback Center */}
        <TabsContent value="migrations">
          <MigrationBackupPanel
            allDrugs={allDrugsAdmin}
            allEntries={allEntriesAdmin}
            textbooks={textbooks}
            reviewerDefaultName={reviewerLabel}
            onRefresh={refreshData}
          />
        </TabsContent>

        {/* Module Coverage & Synchronization Dashboard */}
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

        {/* JSON Import & Export + Bulk Import Review Queue */}
        <TabsContent value="import">
          <AdminImportExportPanel
            existingDrugs={allDrugsAdmin}
            existingEntries={allEntriesAdmin}
            isAdmin={isAdmin}
            reviewerName={reviewerLabel}
            activeImportBatch={activeImportBatch}
            onImported={refreshData}
            onBatchCommitted={(summary) => setActiveImportBatch(summary)}
            onReviewImportedBatch={handleBatchReview}
            onSelectImportedBatch={handleBatchSelect}
            onBulkActionImportedBatch={handleBatchBulkAction}
          />
        </TabsContent>

        {/* Drug Monographs Multi-Select, Filtering, Sorting & Pagination */}
        <TabsContent value="monographs" className="space-y-4">
          <BulkActionToolbar
            entityLabel="drug monograph(s)"
            selectedCount={selectedDrugs.length}
            verifyEligibleCount={drugToolbarCounts.verify}
            publishEligibleCount={drugToolbarCounts.publish}
            verifyAndPublishEligibleCount={drugToolbarCounts.verifyAndPublish}
            unpublishEligibleCount={drugToolbarCounts.unpublish}
            moveToDraftEligibleCount={drugToolbarCounts.moveToDraft}
            busy={bulkExecuting}
            onAction={(action) => openBulkConfirm('drug', action)}
            onExportSelected={() => {
              const payload = buildSelectedExportPayload({
                entityType: 'drug',
                drugs: selectedDrugs,
              });
              downloadJsonFile(
                `psychrx-selected-monographs-${new Date().toISOString().slice(0, 10)}.json`,
                payload
              );
            }}
            onClearSelection={() => setSelectedDrugIds(new Set())}
          />

          {/* Search & Multi-Facet Filter Bar */}
          <div className="space-y-3 rounded-lg border border-border bg-card p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative min-w-64 flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={drugSearch}
                  onChange={(e) => {
                    setDrugSearch(e.target.value);
                    setDrugPage(1);
                  }}
                  placeholder="Filter monographs by generic name, slug, drug class, or reviewer..."
                  className="pl-8 h-9 text-xs"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-mono tabular-nums text-muted-foreground">
                  {filteredDrugs.length} filtered · {selectedDrugIds.size} selected
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={filteredDrugs.length === 0}
                  onClick={() =>
                    selectAllFilteredInSet(
                      setSelectedDrugIds,
                      filteredDrugs.map((d) => d.id)
                    )
                  }
                >
                  Select All Filtered ({filteredDrugs.length})
                </Button>
                {selectedDrugIds.size > 0 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setSelectedDrugIds(new Set())}
                  >
                    Deselect All
                  </Button>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1 rounded-md bg-muted p-1">
              {FILTER_PRESETS.map((preset) => (
                <button
                  key={preset.value}
                  type="button"
                  onClick={() => {
                    setDrugFilter(preset.value);
                    setDrugPage(1);
                  }}
                  className={`rounded px-2.5 py-1 text-xs font-medium cursor-pointer whitespace-nowrap shrink-0 ${
                    drugFilter === preset.value
                      ? 'bg-card text-foreground shadow-xs'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {filteredDrugs.length === 0 ? (
            <div className="rounded-lg border border-border bg-card p-8 text-center text-sm text-muted-foreground">
              No drug monographs match the active filter and search query.
            </div>
          ) : (
            <div className="space-y-3">
              <div className="overflow-auto max-h-[68vh] rounded-lg border border-border bg-card">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 z-10 border-b border-border bg-muted/95 text-muted-foreground backdrop-blur-xs">
                    <tr>
                      <th className="w-10 px-4 py-3">
                        <Checkbox
                          checked={allVisibleDrugsSelected}
                          indeterminate={someVisibleDrugsSelected}
                          aria-label="Select all visible drug monographs"
                          onCheckedChange={(checked) =>
                            toggleVisibleInSet(setSelectedDrugIds, visibleDrugIds, Boolean(checked))
                          }
                        />
                      </th>
                      <th
                        className="px-4 py-3 font-medium cursor-pointer select-none"
                        onClick={() =>
                          toggleSort(drugSortKey, drugSortDir, 'name', setDrugSortKey, setDrugSortDir)
                        }
                      >
                        Medication
                        {renderSortIcon(drugSortKey === 'name', drugSortDir)}
                      </th>
                      <th
                        className="px-4 py-3 font-medium cursor-pointer select-none"
                        onClick={() =>
                          toggleSort(
                            drugSortKey,
                            drugSortDir,
                            'status',
                            setDrugSortKey,
                            setDrugSortDir
                          )
                        }
                      >
                        Verification
                        {renderSortIcon(drugSortKey === 'status', drugSortDir)}
                      </th>
                      <th
                        className="px-4 py-3 font-medium cursor-pointer select-none"
                        onClick={() =>
                          toggleSort(drugSortKey, drugSortDir, 'risk', setDrugSortKey, setDrugSortDir)
                        }
                      >
                        Risk
                        {renderSortIcon(drugSortKey === 'risk', drugSortDir)}
                      </th>
                      <th
                        className="px-4 py-3 font-medium cursor-pointer select-none"
                        onClick={() =>
                          toggleSort(
                            drugSortKey,
                            drugSortDir,
                            'citations',
                            setDrugSortKey,
                            setDrugSortDir
                          )
                        }
                      >
                        Citation Audit
                        {renderSortIcon(drugSortKey === 'citations', drugSortDir)}
                      </th>
                      <th
                        className="px-4 py-3 font-medium cursor-pointer select-none"
                        onClick={() =>
                          toggleSort(
                            drugSortKey,
                            drugSortDir,
                            'completeness',
                            setDrugSortKey,
                            setDrugSortDir
                          )
                        }
                      >
                        Content Completeness
                        {renderSortIcon(drugSortKey === 'completeness', drugSortDir)}
                      </th>
                      <th
                        className="px-4 py-3 font-medium cursor-pointer select-none"
                        onClick={() =>
                          toggleSort(
                            drugSortKey,
                            drugSortDir,
                            'updated',
                            setDrugSortKey,
                            setDrugSortDir
                          )
                        }
                      >
                        Reviewer / Date
                        {renderSortIcon(drugSortKey === 'updated', drugSortDir)}
                      </th>
                      <th className="px-4 py-3 font-medium text-right">Workflow Controls</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {visibleDrugs.map((drug) => {
                      const audit =
                        drugAuditsById.get(drug.id) || auditMonographGovernance(drug);
                      const { citationCompleteness, contentCompleteness, schemaValidity } = audit;
                      const missingSafetyCount = contentCompleteness.missingSafetyCritical.length;
                      const isSelected = selectedDrugIds.has(drug.id);
                      const maxSev = getDrugMaxSeverity(drug);

                      return (
                        <tr
                          key={drug.id}
                          className={`hover:bg-muted/20 ${isSelected ? 'bg-teal-50/35 dark:bg-teal-950/15' : ''}`}
                        >
                          <td className="px-4 py-3">
                            <Checkbox
                              checked={isSelected}
                              aria-label={`Select ${drug.genericName}`}
                              onCheckedChange={(checked) =>
                                toggleOneInSet(setSelectedDrugIds, drug.id, Boolean(checked))
                              }
                            />
                          </td>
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
                          <td className="px-4 py-3 whitespace-nowrap">
                            {renderSeverityBadge(maxSev)}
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
                                  ({contentCompleteness.populatedCount}/
                                  {contentCompleteness.totalCount} populated ·{' '}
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
                              {(drug.status === 'draft' || drug.status === 'pending_review') && (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => void handleStatusTransition(drug, 'verified')}
                                >
                                  Verify
                                </Button>
                              )}
                              {drug.status === 'verified' && (
                                <Button
                                  variant="accent"
                                  size="sm"
                                  onClick={() => void handleStatusTransition(drug, 'published')}
                                >
                                  Publish
                                </Button>
                              )}
                              {drug.status === 'published' && (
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

              {/* Pagination Controls */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card px-4 py-2.5 text-xs">
                <span className="font-mono tabular-nums text-muted-foreground">
                  Showing {(safeDrugPage - 1) * drugPageSize + 1}–
                  {Math.min(safeDrugPage * drugPageSize, filteredDrugs.length)} of{' '}
                  {filteredDrugs.length} monographs
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="flex items-center gap-1.5 text-muted-foreground">
                    <span>Per page:</span>
                    <select
                      value={drugPageSize}
                      onChange={(e) => {
                        setDrugPageSize(Number(e.target.value));
                        setDrugPage(1);
                      }}
                      className="h-8 rounded border border-input bg-background px-2 text-xs text-foreground"
                    >
                      {PAGE_SIZE_OPTIONS.map((sz) => (
                        <option key={sz} value={sz}>
                          {sz}
                        </option>
                      ))}
                    </select>
                  </label>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={safeDrugPage <= 1}
                    onClick={() => setDrugPage((p) => Math.max(1, p - 1))}
                  >
                    Previous
                  </Button>
                  <span className="font-mono tabular-nums text-foreground">
                    Page {safeDrugPage} / {drugTotalPages}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={safeDrugPage >= drugTotalPages}
                    onClick={() => setDrugPage((p) => Math.min(drugTotalPages, p + 1))}
                  >
                    Next
                  </Button>
                </div>
              </div>
            </div>
          )}
        </TabsContent>

        {/* Clinical Module Entries Multi-Select, 11-Module Filtering, Sorting & Pagination */}
        <TabsContent value="entries" className="space-y-4">
          <BulkActionToolbar
            entityLabel="clinical module entry(s)"
            selectedCount={selectedEntries.length}
            verifyEligibleCount={entryToolbarCounts.verify}
            publishEligibleCount={entryToolbarCounts.publish}
            verifyAndPublishEligibleCount={entryToolbarCounts.verifyAndPublish}
            unpublishEligibleCount={entryToolbarCounts.unpublish}
            moveToDraftEligibleCount={entryToolbarCounts.moveToDraft}
            busy={bulkExecuting}
            onAction={(action) => openBulkConfirm('clinical_entry', action)}
            onExportSelected={() => {
              const payload = buildSelectedExportPayload({
                entityType: 'clinical_entry',
                entries: selectedEntries,
              });
              downloadJsonFile(
                `psychrx-selected-clinical-entries-${new Date().toISOString().slice(0, 10)}.json`,
                payload
              );
            }}
            onClearSelection={() => setSelectedEntryIds(new Set())}
          />

          <div className="space-y-3 rounded-lg border border-border bg-card p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 flex-1">
                <div className="relative min-w-60 flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={entrySearch}
                    onChange={(e) => {
                      setEntrySearch(e.target.value);
                      setEntryPage(1);
                    }}
                    placeholder="Search entries by title, category, or related medication slug..."
                    className="pl-8 h-9 text-xs"
                  />
                </div>
                <select
                  value={entryModuleFilter}
                  onChange={(e) => {
                    setEntryModuleFilter(e.target.value as ClinicalModuleType | 'all');
                    setEntryPage(1);
                  }}
                  aria-label="Filter by clinical module"
                  className="h-9 rounded-md border border-input bg-background px-3 text-xs text-foreground"
                >
                  <option value="all">All 11 Clinical Modules</option>
                  {MODULE_TYPES.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-mono tabular-nums text-muted-foreground">
                  {filteredEntries.length} filtered · {selectedEntryIds.size} selected
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={filteredEntries.length === 0}
                  onClick={() =>
                    selectAllFilteredInSet(
                      setSelectedEntryIds,
                      filteredEntries.map((e) => e.id)
                    )
                  }
                >
                  Select All Filtered ({filteredEntries.length})
                </Button>
                {selectedEntryIds.size > 0 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setSelectedEntryIds(new Set())}
                  >
                    Deselect All
                  </Button>
                )}
                <Button variant="default" size="sm" onClick={openNewEntryModal}>
                  <Plus className="h-4 w-4" />
                  New Entry
                </Button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1 rounded-md bg-muted p-1">
              {FILTER_PRESETS.map((preset) => (
                <button
                  key={preset.value}
                  type="button"
                  onClick={() => {
                    setEntryFilter(preset.value);
                    setEntryPage(1);
                  }}
                  className={`rounded px-2.5 py-1 text-xs font-medium cursor-pointer whitespace-nowrap shrink-0 ${
                    entryFilter === preset.value
                      ? 'bg-card text-foreground shadow-xs'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {filteredEntries.length === 0 ? (
            <div className="rounded-lg border border-border bg-card p-8 text-center text-sm text-muted-foreground">
              No modular clinical entries match the selected module, status filter, or search term.
            </div>
          ) : (
            <div className="space-y-3">
              <div className="overflow-auto max-h-[68vh] rounded-lg border border-border bg-card">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 z-10 border-b border-border bg-muted/95 text-muted-foreground backdrop-blur-xs">
                    <tr>
                      <th className="w-10 px-4 py-3">
                        <Checkbox
                          checked={allVisibleEntriesSelected}
                          indeterminate={someVisibleEntriesSelected}
                          aria-label="Select all visible clinical module entries"
                          onCheckedChange={(checked) =>
                            toggleVisibleInSet(setSelectedEntryIds, visibleEntryIds, Boolean(checked))
                          }
                        />
                      </th>
                      <th
                        className="px-4 py-3 font-medium cursor-pointer select-none"
                        onClick={() =>
                          toggleSort(
                            entrySortKey,
                            entrySortDir,
                            'title',
                            setEntrySortKey,
                            setEntrySortDir
                          )
                        }
                      >
                        Title
                        {renderSortIcon(entrySortKey === 'title', entrySortDir)}
                      </th>
                      <th
                        className="px-4 py-3 font-medium cursor-pointer select-none"
                        onClick={() =>
                          toggleSort(
                            entrySortKey,
                            entrySortDir,
                            'module',
                            setEntrySortKey,
                            setEntrySortDir
                          )
                        }
                      >
                        Module
                        {renderSortIcon(entrySortKey === 'module', entrySortDir)}
                      </th>
                      <th
                        className="px-4 py-3 font-medium cursor-pointer select-none"
                        onClick={() =>
                          toggleSort(
                            entrySortKey,
                            entrySortDir,
                            'status',
                            setEntrySortKey,
                            setEntrySortDir
                          )
                        }
                      >
                        Status
                        {renderSortIcon(entrySortKey === 'status', entrySortDir)}
                      </th>
                      <th
                        className="px-4 py-3 font-medium cursor-pointer select-none"
                        onClick={() =>
                          toggleSort(
                            entrySortKey,
                            entrySortDir,
                            'risk',
                            setEntrySortKey,
                            setEntrySortDir
                          )
                        }
                      >
                        Risk
                        {renderSortIcon(entrySortKey === 'risk', entrySortDir)}
                      </th>
                      <th
                        className="px-4 py-3 font-medium cursor-pointer select-none"
                        onClick={() =>
                          toggleSort(
                            entrySortKey,
                            entrySortDir,
                            'citations',
                            setEntrySortKey,
                            setEntrySortDir
                          )
                        }
                      >
                        Citations
                        {renderSortIcon(entrySortKey === 'citations', entrySortDir)}
                      </th>
                      <th
                        className="px-4 py-3 font-medium cursor-pointer select-none"
                        onClick={() =>
                          toggleSort(
                            entrySortKey,
                            entrySortDir,
                            'updated',
                            setEntrySortKey,
                            setEntrySortDir
                          )
                        }
                      >
                        Reviewer / Date
                        {renderSortIcon(entrySortKey === 'updated', entrySortDir)}
                      </th>
                      <th className="px-4 py-3 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {visibleEntries.map((entry) => {
                      const isSelected = selectedEntryIds.has(entry.id);
                      const maxSev = getEntryMaxSeverity(entry);
                      const highRiskProtocol = isHighRiskClinicalEntry(entry);
                      const citStats = getClinicalEntryCitationStats(entry);
                      const blockReasons = getClinicalEntryBlockReasons(entry);
                      const isDisplayReady = blockReasons.length === 0;

                      return (
                        <tr
                          key={entry.id}
                          className={`hover:bg-muted/20 ${isSelected ? 'bg-teal-50/35 dark:bg-teal-950/15' : ''}`}
                        >
                          <td className="px-4 py-3">
                            <Checkbox
                              checked={isSelected}
                              aria-label={`Select ${entry.title}`}
                              onCheckedChange={(checked) =>
                                toggleOneInSet(setSelectedEntryIds, entry.id, Boolean(checked))
                              }
                            />
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-medium text-foreground">{entry.title}</p>
                            <p className="text-[11px] text-muted-foreground">
                              {entry.category || 'General'} · v{entry.version}
                              {entry.relatedDrugSlugs.length > 0
                                ? ` · ${entry.relatedDrugSlugs.slice(0, 3).join(', ')}`
                                : ''}
                            </p>
                          </td>
                          <td className="px-4 py-3 font-mono text-muted-foreground whitespace-nowrap">
                            {entry.moduleType}
                          </td>
                          <td className="px-4 py-3">
                            <StatusText status={entry.status} />
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            {renderSeverityBadge(maxSev)}
                            {highRiskProtocol && maxSev === 'standard' && (
                              <span className="ml-1 text-[10px] font-medium text-amber-700 dark:text-amber-400">
                                (Protocol)
                              </span>
                            )}
                          </td>
                          <td
                            className="px-4 py-3 font-mono tabular-nums"
                            title={
                              blockReasons.length > 0
                                ? blockReasons.map((r) => `${r.label}: ${r.detail}`).join('\n')
                                : 'All entry-level and statement-level citations verified and eligible for display.'
                            }
                          >
                            <div
                              className={
                                isDisplayReady
                                  ? 'text-teal-700 dark:text-teal-400 font-medium'
                                  : 'text-amber-700 dark:text-amber-400 font-medium'
                              }
                            >
                              {citStats.total === 0
                                ? '0/0 verified'
                                : `${citStats.verified}/${citStats.total} verified`}
                            </div>
                            {citStats.total > 0 && (
                              <div className="text-[10px] font-normal text-muted-foreground">
                                {citStats.entryLevelVerified}/{citStats.entryLevelTotal} entry ·{' '}
                                {citStats.statementLevelVerified}/{citStats.statementLevelTotal}{' '}
                                stmt
                              </div>
                            )}
                            {blockReasons.length > 0 && (
                              <div className="mt-0.5 font-sans text-[10px] font-normal text-amber-800 dark:text-amber-300 leading-snug max-w-[220px]">
                                Blocked:{' '}
                                {blockReasons
                                  .filter((r) => r.code !== 'entry_not_verified_or_published')
                                  .map((r) => r.label)
                                  .join(' · ') || blockReasons.map((r) => r.label).join(' · ')}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">
                            {entry.reviewerName || 'Unassigned'} ·{' '}
                            <span className="font-mono tabular-nums">
                              {entry.lastReviewedDate || 'Pending'}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              {(entry.status === 'draft' || entry.status === 'pending_review') && (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() =>
                                    void handleSingleEntryStatusTransition(entry, 'verified')
                                  }
                                >
                                  Verify
                                </Button>
                              )}
                              {entry.status === 'verified' && (
                                <Button
                                  variant="accent"
                                  size="sm"
                                  onClick={() =>
                                    void handleSingleEntryStatusTransition(entry, 'published')
                                  }
                                >
                                  Publish
                                </Button>
                              )}
                              {entry.status === 'published' && (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() =>
                                    void handleSingleEntryStatusTransition(entry, 'draft')
                                  }
                                >
                                  Unpublish
                                </Button>
                              )}
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => setReviewingCitationsEntry(entry)}
                              >
                                <BookCheck className="h-3.5 w-3.5" />
                                Review Citations
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => openEditEntryModal(entry)}
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                                Edit
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                aria-label={`Delete ${entry.title}`}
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
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card px-4 py-2.5 text-xs">
                <span className="font-mono tabular-nums text-muted-foreground">
                  Showing {(safeEntryPage - 1) * entryPageSize + 1}–
                  {Math.min(safeEntryPage * entryPageSize, filteredEntries.length)} of{' '}
                  {filteredEntries.length} entries
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="flex items-center gap-1.5 text-muted-foreground">
                    <span>Per page:</span>
                    <select
                      value={entryPageSize}
                      onChange={(e) => {
                        setEntryPageSize(Number(e.target.value));
                        setEntryPage(1);
                      }}
                      className="h-8 rounded border border-input bg-background px-2 text-xs text-foreground"
                    >
                      {PAGE_SIZE_OPTIONS.map((sz) => (
                        <option key={sz} value={sz}>
                          {sz}
                        </option>
                      ))}
                    </select>
                  </label>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={safeEntryPage <= 1}
                    onClick={() => setEntryPage((p) => Math.max(1, p - 1))}
                  >
                    Previous
                  </Button>
                  <span className="font-mono tabular-nums text-foreground">
                    Page {safeEntryPage} / {entryTotalPages}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={safeEntryPage >= entryTotalPages}
                    onClick={() => setEntryPage((p) => Math.min(entryTotalPages, p + 1))}
                  >
                    Next
                  </Button>
                </div>
              </div>
            </div>
          )}
        </TabsContent>

        {/* Reference Sources (Textbooks & Regulatory) Multi-Select, Filtering & Pagination */}
        <TabsContent value="textbooks" className="space-y-4">
          <BulkActionToolbar
            entityLabel="reference source(s)"
            selectedCount={selectedTextbooks.length}
            verifyEligibleCount={textbookToolbarCounts.verify}
            publishEligibleCount={textbookToolbarCounts.publish}
            verifyAndPublishEligibleCount={textbookToolbarCounts.verifyAndPublish}
            unpublishEligibleCount={textbookToolbarCounts.unpublish}
            moveToDraftEligibleCount={textbookToolbarCounts.moveToDraft}
            busy={bulkExecuting}
            onAction={(action) => openBulkConfirm('textbook', action)}
            onExportSelected={() => {
              const payload = buildSelectedExportPayload({
                entityType: 'textbook',
                textbooks: selectedTextbooks,
              });
              downloadJsonFile(
                `psychrx-selected-references-${new Date().toISOString().slice(0, 10)}.json`,
                payload
              );
            }}
            onClearSelection={() => setSelectedTextbookIds(new Set())}
          />

          <div className="space-y-3 rounded-lg border border-border bg-card p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative min-w-64 flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={textbookSearch}
                  onChange={(e) => {
                    setTextbookSearch(e.target.value);
                    setTextbookPage(1);
                  }}
                  placeholder="Search reference sources by title, author/editor, publisher, or short code..."
                  className="pl-8 h-9 text-xs"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-mono tabular-nums text-muted-foreground">
                  {filteredTextbooks.length} filtered · {selectedTextbookIds.size} selected
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={filteredTextbooks.length === 0}
                  onClick={() =>
                    selectAllFilteredInSet(
                      setSelectedTextbookIds,
                      filteredTextbooks.map((t) => t.id)
                    )
                  }
                >
                  Select All Filtered ({filteredTextbooks.length})
                </Button>
                {selectedTextbookIds.size > 0 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setSelectedTextbookIds(new Set())}
                  >
                    Deselect All
                  </Button>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1 rounded-md bg-muted p-1">
              {(
                [
                  { value: 'all', label: 'All Sources' },
                  { value: 'textbook', label: 'Textbooks' },
                  { value: 'guideline', label: 'Clinical Guidelines' },
                  { value: 'regulatory', label: 'Regulatory Info' },
                  { value: 'draft', label: 'Draft' },
                  { value: 'pending_review', label: 'Pending Review' },
                  { value: 'verified', label: 'Verified' },
                  { value: 'published', label: 'Published' },
                  { value: 'missing_metadata', label: 'Missing Metadata' },
                ] as const
              ).map((preset) => (
                <button
                  key={preset.value}
                  type="button"
                  onClick={() => {
                    setTextbookFilter(preset.value);
                    setTextbookPage(1);
                  }}
                  className={`rounded px-2.5 py-1 text-xs font-medium cursor-pointer whitespace-nowrap shrink-0 ${
                    textbookFilter === preset.value
                      ? 'bg-card text-foreground shadow-xs'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            <div className="overflow-auto max-h-[68vh] rounded-lg border border-border bg-card">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 z-10 border-b border-border bg-muted/95 text-muted-foreground backdrop-blur-xs">
                  <tr>
                    <th className="w-10 px-4 py-3">
                      <Checkbox
                        checked={allVisibleTextbooksSelected}
                        indeterminate={someVisibleTextbooksSelected}
                        aria-label="Select all visible reference sources"
                        onCheckedChange={(checked) =>
                          toggleVisibleInSet(
                            setSelectedTextbookIds,
                            visibleTextbookIds,
                            Boolean(checked)
                          )
                        }
                      />
                    </th>
                    <th
                      className="px-4 py-3 font-medium cursor-pointer select-none"
                      onClick={() =>
                        toggleSort(
                          textbookSortKey,
                          textbookSortDir,
                          'title',
                          setTextbookSortKey,
                          setTextbookSortDir
                        )
                      }
                    >
                      Source Title
                      {renderSortIcon(textbookSortKey === 'title', textbookSortDir)}
                    </th>
                    <th
                      className="px-4 py-3 font-medium cursor-pointer select-none"
                      onClick={() =>
                        toggleSort(
                          textbookSortKey,
                          textbookSortDir,
                          'type',
                          setTextbookSortKey,
                          setTextbookSortDir
                        )
                      }
                    >
                      Type
                      {renderSortIcon(textbookSortKey === 'type', textbookSortDir)}
                    </th>
                    <th
                      className="px-4 py-3 font-medium cursor-pointer select-none"
                      onClick={() =>
                        toggleSort(
                          textbookSortKey,
                          textbookSortDir,
                          'status',
                          setTextbookSortKey,
                          setTextbookSortDir
                        )
                      }
                    >
                      Status
                      {renderSortIcon(textbookSortKey === 'status', textbookSortDir)}
                    </th>
                    <th
                      className="px-4 py-3 font-medium cursor-pointer select-none"
                      onClick={() =>
                        toggleSort(
                          textbookSortKey,
                          textbookSortDir,
                          'publisher',
                          setTextbookSortKey,
                          setTextbookSortDir
                        )
                      }
                    >
                      Author / Publisher
                      {renderSortIcon(textbookSortKey === 'publisher', textbookSortDir)}
                    </th>
                    <th className="px-4 py-3 font-medium">Edition / Official Source</th>
                    <th className="px-4 py-3 font-medium text-right">Edit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {visibleTextbooks.map((book) => {
                    const isReg = isRegulatorySourceType(book.sourceType);
                    const isGuideline = isClinicalGuidelineSourceType(book.sourceType);
                    const isSelected = selectedTextbookIds.has(book.id);
                    return (
                      <tr
                        key={book.id}
                        className={`hover:bg-muted/20 ${isSelected ? 'bg-teal-50/35 dark:bg-teal-950/15' : ''}`}
                      >
                        <td className="px-4 py-3">
                          <Checkbox
                            checked={isSelected}
                            aria-label={`Select ${book.title}`}
                            onCheckedChange={(checked) =>
                              toggleOneInSet(setSelectedTextbookIds, book.id, Boolean(checked))
                            }
                          />
                        </td>
                        <td className="px-4 py-3 font-medium text-foreground">{book.title}</td>
                        <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">
                          {formatReferenceSourceType(book.sourceType)}
                        </td>
                        <td className="px-4 py-3">
                          <StatusText status={book.status} />
                        </td>
                        <td className="px-4 py-3 text-muted-foreground">
                          {isReg || isGuideline
                            ? book.publisher || book.authorsOrEditors || PENDING_REFERENCE_MESSAGE
                            : book.authorsOrEditors || PENDING_REFERENCE_MESSAGE}
                        </td>
                        <td className="px-4 py-3 font-mono tabular-nums text-muted-foreground">
                          {isReg
                            ? [book.jurisdiction, book.revisionDate].filter(Boolean).join(' · ') ||
                              'Section & URL cited per entry'
                            : isGuideline
                              ? [book.edition, book.publicationYear].filter(Boolean).join(' · ') ||
                                'Issue, pages & DOI cited per entry'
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

            {filteredTextbooks.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card px-4 py-2.5 text-xs">
                <span className="font-mono tabular-nums text-muted-foreground">
                  Showing {(safeTextbookPage - 1) * textbookPageSize + 1}–
                  {Math.min(safeTextbookPage * textbookPageSize, filteredTextbooks.length)} of{' '}
                  {filteredTextbooks.length} sources
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="flex items-center gap-1.5 text-muted-foreground">
                    <span>Per page:</span>
                    <select
                      value={textbookPageSize}
                      onChange={(e) => {
                        setTextbookPageSize(Number(e.target.value));
                        setTextbookPage(1);
                      }}
                      className="h-8 rounded border border-input bg-background px-2 text-xs text-foreground"
                    >
                      {PAGE_SIZE_OPTIONS.map((sz) => (
                        <option key={sz} value={sz}>
                          {sz}
                        </option>
                      ))}
                    </select>
                  </label>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={safeTextbookPage <= 1}
                    onClick={() => setTextbookPage((p) => Math.max(1, p - 1))}
                  >
                    Previous
                  </Button>
                  <span className="font-mono tabular-nums text-foreground">
                    Page {safeTextbookPage} / {textbookTotalPages}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={safeTextbookPage >= textbookTotalPages}
                    onClick={() => setTextbookPage((p) => Math.min(textbookTotalPages, p + 1))}
                  >
                    Next
                  </Button>
                </div>
              </div>
            )}
          </div>
        </TabsContent>

        {/* Immutable Revision History */}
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
                    <th className="px-4 py-3 font-medium">Action &amp; Transition</th>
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

      {/* Bulk Action Confirmation Dialog */}
      <BulkConfirmationDialog
        open={bulkConfirmState.open}
        onOpenChange={(open) => setBulkConfirmState((prev) => ({ ...prev, open }))}
        preflight={bulkConfirmState.preflight}
        reviewerIdentity={reviewerIdentity}
        customTitle={
          bulkConfirmState.isQuickPublishAll
            ? `Publish All Verified Records (${bulkConfirmState.preflight?.eligibleRecords.length || 0})`
            : undefined
        }
        customDescription={
          bulkConfirmState.isQuickPublishAll
            ? 'Publishes all clinically verified drug monographs and clinical module entries ready for publication. Draft and Pending Review records are never auto-verified.'
            : undefined
        }
        executing={bulkExecuting}
        onConfirm={handleExecuteConfirmedBulk}
      />

      {/* Bulk Live Progress & Partial Failure Retry Dialog */}
      <BulkProgressDialog
        open={bulkProgressOpen}
        onOpenChange={setBulkProgressOpen}
        progress={bulkProgress}
        retrying={retryingFailed}
        onRetryFailed={handleRetryFailedRecords}
      />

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
              Distinguishes JSON schema validity, textbook &amp; regulatory citation completeness,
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
                    const reviewer = auditingDrug.reviewerName || reviewerLabel;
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
                        <div
                          key={idx}
                          className="border-t border-border/50 pt-1.5 first:border-t-0 first:pt-0"
                        >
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
            const reviewer = pendingPublishDrug.reviewerName || reviewerLabel;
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
                      I, <strong>{reviewer}</strong>, confirm that I have reviewed the{' '}
                      <strong>
                        {audit.contentCompleteness.unacknowledgedMissingSafetyCritical.length}{' '}
                        missing safety-critical{' '}
                        {audit.contentCompleteness.unacknowledgedMissingSafetyCritical.length === 1
                          ? 'field'
                          : 'fields'}
                      </strong>{' '}
                      (
                      {audit.contentCompleteness.unacknowledgedMissingSafetyCritical
                        .map((f) => f.label)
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
            <DialogTitle>
              {editingEntry ? 'Edit Modular Clinical Entry' : 'Create Modular Clinical Entry'}
            </DialogTitle>
            <DialogDescription>
              Author or update textbook-verified content for any PsychRx clinical reference module.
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
              <label className="text-xs font-medium">
                Permitted Source (Textbook, Regulatory, or Clinical Guideline)
              </label>
              <select
                value={entryTextbook}
                onChange={(e) => {
                  const val = e.target.value;
                  setEntryTextbook(val);
                  const matched = findPermittedSource(val);
                  if (matched?.sourceType === 'regulatory_product_information') {
                    if (!entryPublisher) setEntryPublisher(matched.publisher || '');
                    if (!entryOfficialUrl) setEntryOfficialUrl(matched.officialSourceUrl || '');
                  } else if (matched?.sourceType === 'clinical_guideline') {
                    if (!entryPublisher) setEntryPublisher(matched.publisher || '');
                    if (!entryEdition) setEntryEdition(matched.edition || '');
                    if (!entryYear) setEntryYear(matched.publicationYear || '');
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
            ) : findPermittedSource(entryTextbook)?.sourceType === 'clinical_guideline' ? (
              <>
                <Input
                  value={entryEdition}
                  onChange={(e) => setEntryEdition(e.target.value)}
                  placeholder="Journal Issue * (e.g., Vol. 68, Issue 1)"
                />
                <div className="grid grid-cols-2 gap-2">
                  <Input
                    value={entryYear}
                    onChange={(e) => setEntryYear(e.target.value)}
                    placeholder="Year *"
                  />
                  <Input
                    value={entryCitationPage}
                    onChange={(e) => setEntryCitationPage(e.target.value)}
                    placeholder="Page Range *"
                  />
                </div>
                <Input
                  value={entrySection}
                  onChange={(e) => setEntrySection(e.target.value)}
                  placeholder="Section *"
                />
                <Input
                  value={entryOfficialUrl}
                  onChange={(e) => setEntryOfficialUrl(e.target.value)}
                  placeholder="DOI URL * (https://doi.org/...)"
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
                    value={entryCitationPage}
                    onChange={(e) => setEntryCitationPage(e.target.value)}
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
                    : isClinicalGuidelineSourceType(editingBook.sourceType)
                      ? 'Issuing Society / Guideline Authors'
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
              ) : isClinicalGuidelineSourceType(editingBook.sourceType) ? (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <Input
                      value={editingBook.edition}
                      onChange={(e) => setEditingBook({ ...editingBook, edition: e.target.value })}
                      placeholder="Journal Issue (e.g., Vol. 68, Issue 1)"
                    />
                    <Input
                      value={editingBook.publicationYear}
                      onChange={(e) =>
                        setEditingBook({ ...editingBook, publicationYear: e.target.value })
                      }
                      placeholder="Publication Year (e.g., 2026)"
                    />
                  </div>
                  <Input
                    value={editingBook.officialSourceUrl || ''}
                    onChange={(e) =>
                      setEditingBook({ ...editingBook, officialSourceUrl: e.target.value })
                    }
                    placeholder="DOI URL (https://doi.org/...)"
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

      <EntryCitationReviewDialog
        open={Boolean(reviewingCitationsEntry)}
        entry={reviewingCitationsEntry}
        reviewerDefaultName={reviewerLabel}
        onOpenChange={(open) => {
          if (!open) setReviewingCitationsEntry(null);
        }}
        onSaved={async (updatedEntry, updatedCount) => {
          await refreshData();
          const stats = getClinicalEntryCitationStats(updatedEntry);
          setActionNotice(
            `Saved explicit citation review for "${updatedEntry.title}": updated ${updatedCount} citation(s). Verified count is now ${stats.verified}/${stats.total} (${stats.entryLevelVerified}/${stats.entryLevelTotal} entry-level · ${stats.statementLevelVerified}/${stats.statementLevelTotal} statement-level). Existing citations preserved.`
          );
        }}
      />
    </div>
  );
};
