import React from 'react';
import {
  CheckCircle2,
  Download,
  FileEdit,
  RotateCcw,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import { Button } from '@/src/components/ui/button';
import type { BulkActionKind } from '@/src/lib/bulkGovernance';

interface BulkActionToolbarProps {
  entityLabel: string;
  selectedCount: number;
  verifyEligibleCount: number;
  publishEligibleCount: number;
  verifyAndPublishEligibleCount: number;
  unpublishEligibleCount: number;
  moveToDraftEligibleCount: number;
  busy?: boolean;
  onAction: (action: BulkActionKind) => void;
  onExportSelected: () => void;
  onClearSelection: () => void;
}

export const BulkActionToolbar: React.FC<BulkActionToolbarProps> = ({
  entityLabel,
  selectedCount,
  verifyEligibleCount,
  publishEligibleCount,
  verifyAndPublishEligibleCount,
  unpublishEligibleCount,
  moveToDraftEligibleCount,
  busy = false,
  onAction,
  onExportSelected,
  onClearSelection,
}) => {
  if (selectedCount === 0) return null;

  return (
    <div
      role="region"
      aria-label="Bulk selection actions"
      className="sticky top-2 z-30 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-teal-700/40 bg-card/95 px-4 py-3 shadow-md backdrop-blur-xs"
    >
      <div className="flex items-center gap-2.5">
        <span className="inline-flex items-center rounded bg-teal-700 px-2.5 py-1 font-mono text-xs font-semibold tabular-nums text-white dark:bg-teal-600">
          {selectedCount} selected
        </span>
        <span className="text-xs font-medium text-foreground">{entityLabel}</span>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <Button
          variant="outline"
          size="sm"
          disabled={busy || verifyEligibleCount === 0}
          onClick={() => onAction('verify')}
          title={
            verifyEligibleCount === 0
              ? 'No selected items eligible for clinical verification'
              : `Verify ${verifyEligibleCount} eligible item(s)`
          }
        >
          <ShieldCheck className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" />
          Verify Selected ({verifyEligibleCount})
        </Button>

        <Button
          variant="accent"
          size="sm"
          disabled={busy || publishEligibleCount === 0}
          onClick={() => onAction('publish')}
          title={
            publishEligibleCount === 0
              ? 'Publish Selected only applies to records already verified (Draft/Pending Review records must be verified first)'
              : `Publish ${publishEligibleCount} already-verified item(s)`
          }
        >
          <Send className="h-3.5 w-3.5" />
          Publish Selected ({publishEligibleCount})
        </Button>

        <Button
          variant="default"
          size="sm"
          disabled={busy || verifyAndPublishEligibleCount === 0}
          onClick={() => onAction('verify_and_publish')}
          title={
            verifyAndPublishEligibleCount === 0
              ? 'No selected items can be verified and published'
              : `Verify & Publish ${verifyAndPublishEligibleCount} valid item(s)`
          }
        >
          <CheckCircle2 className="h-3.5 w-3.5" />
          Verify &amp; Publish Selected ({verifyAndPublishEligibleCount})
        </Button>

        <Button
          variant="outline"
          size="sm"
          disabled={busy || unpublishEligibleCount === 0}
          onClick={() => onAction('unpublish')}
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Unpublish Selected ({unpublishEligibleCount})
        </Button>

        <Button
          variant="outline"
          size="sm"
          disabled={busy || moveToDraftEligibleCount === 0}
          onClick={() => onAction('move_to_draft')}
        >
          <FileEdit className="h-3.5 w-3.5" />
          Move to Draft ({moveToDraftEligibleCount})
        </Button>

        <Button variant="outline" size="sm" disabled={busy} onClick={onExportSelected}>
          <Download className="h-3.5 w-3.5" />
          Export Selected JSON ({selectedCount})
        </Button>

        <Button variant="ghost" size="sm" disabled={busy} onClick={onClearSelection}>
          <X className="h-3.5 w-3.5" />
          Clear Selection
        </Button>
      </div>
    </div>
  );
};
