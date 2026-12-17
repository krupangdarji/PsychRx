import React, { useMemo, useState } from 'react';
import { Bookmark, BookmarkCheck, GitCompareArrows, Search } from 'lucide-react';
import {
  ClinicalDisclaimerBanner,
  ClinicalEmptyState,
  StatusText,
} from '@/src/components/clinical/ClinicalShared';
import { DrugMonographView } from '@/src/components/clinical/DrugMonographView';
import { Button } from '@/src/components/ui/button';
import { Input } from '@/src/components/ui/input';
import { useClinical } from '@/src/context/ClinicalContext';
import {
  matchesDrugClassQuery,
  PRIMARY_CLASS_ORDER,
  resolveDrugClassification,
} from '@/src/data/classificationRegistry';
import { NO_REFERENCED_DATA_MESSAGE } from '@/src/data/permittedTextbooks';
import type { NavRoute } from '@/src/types/navigation';

interface DrugDirectoryModuleProps {
  selectedDrugId: string | null;
  onSelectDrug: (id: string | null) => void;
  onCompareDrug: (id: string) => void;
  onNavigate: (route: NavRoute) => void;
}

export const DrugDirectoryModule: React.FC<DrugDirectoryModuleProps> = ({
  selectedDrugId,
  onSelectDrug,
  onCompareDrug,
  onNavigate,
}) => {
  const { publishedDrugs, favourites, toggleFavourite, isAdmin } = useClinical();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedClass, setSelectedClass] = useState<string>('all');

  const activeDrug = useMemo(
    () => publishedDrugs.find((d) => d.id === selectedDrugId) || null,
    [publishedDrugs, selectedDrugId]
  );

  const drugClasses = useMemo(() => {
    const classes = Array.from(
      new Set(publishedDrugs.map((d) => resolveDrugClassification(d).primaryClass).filter(Boolean))
    );
    return classes.sort((a, b) => {
      const ia = PRIMARY_CLASS_ORDER.indexOf(a);
      const ib = PRIMARY_CLASS_ORDER.indexOf(b);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.localeCompare(b);
    });
  }, [publishedDrugs]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return publishedDrugs.filter((d) => {
      const cls = resolveDrugClassification(d);
      if (selectedClass !== 'all' && cls.primaryClass !== selectedClass) return false;
      if (!q) return true;
      return (
        d.genericName.toLowerCase().includes(q) ||
        matchesDrugClassQuery(d, q) ||
        d.formulations.some((f) => f.toLowerCase().includes(q))
      );
    });
  }, [publishedDrugs, searchQuery, selectedClass]);

  if (activeDrug) {
    return (
      <DrugMonographView
        drug={activeDrug}
        onBack={() => onSelectDrug(null)}
        onCompare={onCompareDrug}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
            Drug Directory
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Browse verified, published psychotropic medication monographs dynamically generated from
            the centralized clinical database.
          </p>
        </div>
        <span className="font-mono text-xs tabular-nums text-muted-foreground">
          {filtered.length} of {publishedDrugs.length} published monographs
        </span>
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter by generic name, drug class, or formulation..."
            className="pl-9"
          />
        </div>

        {drugClasses.length > 0 && (
          <div className="flex flex-wrap items-center gap-1 rounded-md bg-muted p-1">
            <button
              type="button"
              onClick={() => setSelectedClass('all')}
              className={`rounded px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                selectedClass === 'all'
                  ? 'bg-card text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              All Classes
            </button>
            {drugClasses.map((cls) => (
              <button
                key={cls}
                type="button"
                onClick={() => setSelectedClass(cls)}
                className={`rounded px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  selectedClass === cls
                    ? 'bg-card text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {cls}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Directory Table or Empty State */}
      {publishedDrugs.length === 0 ? (
        <ClinicalEmptyState
          title="Drug Directory Ready for Textbook Import"
          description="No published medication monographs are currently in the centralized clinical database. Once monographs are imported, reviewed, and published via the Admin Content Review Studio, each medication page will be automatically generated with all 36 structured clinical fields."
          actionLabel={isAdmin ? 'Open Admin Import Studio' : 'View Reference Policy'}
          onAction={() => onNavigate(isAdmin ? 'admin' : 'references')}
        />
      ) : filtered.length === 0 ? (
        <div className="rounded-lg border border-border bg-card p-8 text-center">
          <p className="text-sm font-medium text-foreground">No published monographs match your filter.</p>
          <Button
            variant="outline"
            size="sm"
            className="mt-3"
            onClick={() => {
              setSearchQuery('');
              setSelectedClass('all');
            }}
          >
            Reset Filters
          </Button>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border bg-card">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border bg-muted/50 text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">Generic Name</th>
                <th className="px-4 py-3 font-medium">Drug Class</th>
                <th className="px-4 py-3 font-medium">Formulations</th>
                <th className="px-4 py-3 font-medium">Status & Review</th>
                <th className="px-4 py-3 font-medium text-right">Refs</th>
                <th className="px-4 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.map((drug) => {
                const isFav = favourites.includes(drug.id);
                return (
                  <tr key={drug.id} className="hover:bg-muted/25">
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => onSelectDrug(drug.id)}
                        className="font-display font-semibold text-foreground hover:text-teal-700 dark:hover:text-teal-400 cursor-pointer text-left"
                      >
                        {drug.genericName}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      {drug.drugClass}
                      {drug.subClass ? ` / ${drug.subClass}` : ''}
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground max-w-xs truncate">
                      {drug.formulations.length > 0
                        ? drug.formulations.join(', ')
                        : NO_REFERENCED_DATA_MESSAGE}
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground whitespace-nowrap">
                      <StatusText status={drug.verificationStatus} /> ·{' '}
                      <span className="font-mono tabular-nums">
                        {drug.lastReviewedDate || 'Date pending'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-muted-foreground">
                      {drug.references?.length || 0}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={isFav ? 'Remove favourite' : 'Add favourite'}
                          onClick={() => toggleFavourite(drug.id)}
                        >
                          {isFav ? (
                            <BookmarkCheck className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                          ) : (
                            <Bookmark className="h-4 w-4" />
                          )}
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label="Compare medication"
                          onClick={() => onCompareDrug(drug.id)}
                        >
                          <GitCompareArrows className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => onSelectDrug(drug.id)}
                        >
                          Open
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

      <ClinicalDisclaimerBanner compact />
    </div>
  );
};
