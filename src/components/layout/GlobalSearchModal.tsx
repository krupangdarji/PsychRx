import React, { useEffect, useMemo, useState } from 'react';
import { BookMarked, FileText, Pill, Search } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/src/components/ui/dialog';
import { Input } from '@/src/components/ui/input';
import { useClinical } from '@/src/context/ClinicalContext';
import { matchesDrugClassQuery } from '@/src/data/classificationRegistry';
import { matchesReceptorSearchQuery } from '@/src/data/receptorRegistry';
import type { NavRoute } from '@/src/types/navigation';

interface GlobalSearchModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelectDrug: (drugId: string) => void;
  onNavigate: (route: NavRoute) => void;
}

const QUICK_MODULES: Array<{ route: NavRoute; label: string; keywords: string }> = [
  { route: 'drugs', label: 'Drug Directory', keywords: 'medications monographs drugs' },
  { route: 'receptors', label: 'Receptor Pharmacology Explorer', keywords: 'd2 5ht binding affinity' },
  { route: 'compare', label: 'Side-by-Side Comparison', keywords: 'compare comparison matrix receptor adverse' },
  { route: 'dose-equivalence', label: 'Dose Equivalence Reference', keywords: 'equivalent dose conversion' },
  { route: 'switching', label: 'Drug Switching & Cross-Tapering', keywords: 'switch taper cross' },
  { route: 'interactions', label: 'Drug Interaction Database', keywords: 'interactions contraindications serotonin qt' },
  { route: 'cyp450', label: 'CYP450 Enzyme Explorer', keywords: 'cyp1a2 cyp2b6 cyp2c8 cyp2c9 cyp2c19 cyp2d6 cyp3a4 cyp3a5 ugt inhibitor inducer substrate' },
  { route: 'special-populations', label: 'Special Population Prescribing', keywords: 'pregnancy lactation pediatric geriatric' },
  { route: 'comorbidities', label: 'Medical Comorbidities', keywords: 'physical health medical comorbidity renal hepatic cardiac seizure' },
  { route: 'monitoring', label: 'Medication Monitoring', keywords: 'baseline followup labs ecg' },
  { route: 'adverse-effects', label: 'Adverse-Effect Management', keywords: 'side effects toxicity' },
  { route: 'visualizations', label: 'Psychopharmacology Visualizations', keywords: 'charts graphs recharts' },
  { route: 'algorithms', label: 'Disorder-Specific Treatment Algorithms', keywords: 'guidelines algorithm step' },
  { route: 'deprescribing', label: 'Deprescribing & Withdrawal', keywords: 'taper withdrawal discontinuation' },
  { route: 'references', label: 'Textbook Reference Library', keywords: 'stahl maudsley kaplan goodman apa' },
  { route: 'saved', label: 'Favourites & Recently Viewed', keywords: 'bookmarks recent saved' },
  { route: 'admin', label: 'Admin Content Review Studio', keywords: 'import json verify publish review coverage' },
];

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({
  open,
  onOpenChange,
  onSelectDrug,
  onNavigate,
}) => {
  const { publishedDrugs, publishedEntries, textbooks } = useClinical();
  const [queryText, setQueryText] = useState('');

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        onOpenChange(!open);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onOpenChange]);

  const results = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    const matchedDrugs = publishedDrugs.filter(
      (d) =>
        !q ||
        d.genericName.toLowerCase().includes(q) ||
        matchesDrugClassQuery(d, q) ||
        (d.formulations || []).some((f) => f.toLowerCase().includes(q)) ||
        (d.approvedIndications || []).some((s) => s.text.toLowerCase().includes(q)) ||
        (d.offLabelIndications || []).some((s) => s.text.toLowerCase().includes(q)) ||
        (d.receptorActivity || []).some((r) => matchesReceptorSearchQuery(r.receptor, q)) ||
        (d.cypProfile || []).some((c) => c.enzyme.toLowerCase().includes(q))
    );
    const drugs = matchedDrugs.slice(0, 8);

    const entries = publishedEntries
      .filter(
        (e) =>
          !q ||
          e.title.toLowerCase().includes(q) ||
          e.summary.toLowerCase().includes(q) ||
          e.moduleType.toLowerCase().includes(q)
      )
      .slice(0, 6);

    const books = textbooks
      .filter((t) => q && t.title.toLowerCase().includes(q))
      .slice(0, 4);

    const modules = QUICK_MODULES.filter(
      (m) =>
        !q ||
        m.label.toLowerCase().includes(q) ||
        m.keywords.toLowerCase().includes(q)
    ).slice(0, 6);

    return { drugs, totalDrugMatches: matchedDrugs.length, entries, books, modules };
  }, [queryText, publishedDrugs, publishedEntries, textbooks]);

  const mapModuleTypeToRoute = (type: string): NavRoute => {
    const map: Record<string, NavRoute> = {
      interaction: 'interactions',
      cyp450: 'cyp450',
      receptor: 'receptors',
      algorithm: 'algorithms',
      comorbidity: 'comorbidities',
      adverse_effect: 'adverse-effects',
      monitoring_protocol: 'monitoring',
      deprescribing: 'deprescribing',
      switching: 'switching',
      dose_equivalence: 'dose-equivalence',
      special_population: 'special-populations',
    };
    return map[type] || 'overview';
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl p-0 overflow-hidden">
        <DialogHeader className="sr-only">
          <DialogTitle>Global Clinical Search</DialogTitle>
        </DialogHeader>
        <div className="flex items-center border-b border-border px-4 py-3">
          <Search className="mr-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            autoFocus
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="Search monographs, indications, receptors, CYP450, or textbooks..."
            className="border-0 bg-transparent px-0 shadow-none focus-visible:ring-0"
          />
        </div>

        <div className="max-h-96 overflow-y-auto p-4 space-y-5 text-sm">
          {/* Published Monographs */}
          {results.drugs.length > 0 && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold text-muted-foreground">
                <span>Published Monographs</span>
                <span className="font-mono font-normal tabular-nums">
                  {results.totalDrugMatches > results.drugs.length
                    ? `Showing ${results.drugs.length} of ${results.totalDrugMatches}`
                    : `${results.totalDrugMatches} match${results.totalDrugMatches === 1 ? '' : 'es'}`}
                </span>
              </div>
              {results.drugs.map((drug) => (
                <button
                  key={drug.id}
                  type="button"
                  onClick={() => {
                    onSelectDrug(drug.id);
                    onOpenChange(false);
                  }}
                  className="flex w-full items-center justify-between rounded-md px-3 py-2 text-left hover:bg-muted cursor-pointer"
                >
                  <span className="flex items-center gap-2 font-medium text-foreground">
                    <Pill className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                    {drug.genericName}
                  </span>
                  <span className="text-xs text-muted-foreground">{drug.drugClass}</span>
                </button>
              ))}
            </div>
          )}

          {/* Published Clinical Entries */}
          {results.entries.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-muted-foreground">Clinical Reference Entries</p>
              {results.entries.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => {
                    onNavigate(mapModuleTypeToRoute(entry.moduleType));
                    onOpenChange(false);
                  }}
                  className="flex w-full items-center justify-between rounded-md px-3 py-2 text-left hover:bg-muted cursor-pointer"
                >
                  <span className="flex items-center gap-2 font-medium text-foreground">
                    <FileText className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                    {entry.title}
                  </span>
                  <span className="font-mono text-xs text-muted-foreground">
                    {entry.moduleType}
                  </span>
                </button>
              ))}
            </div>
          )}

          {/* Textbooks */}
          {results.books.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-muted-foreground">Permitted Textbooks</p>
              {results.books.map((book) => (
                <button
                  key={book.id}
                  type="button"
                  onClick={() => {
                    onNavigate('references');
                    onOpenChange(false);
                  }}
                  className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left hover:bg-muted cursor-pointer"
                >
                  <BookMarked className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                  <span className="text-foreground">{book.title}</span>
                </button>
              ))}
            </div>
          )}

          {/* Modules Navigation */}
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-muted-foreground">Toolkit Modules</p>
            {results.modules.map((m) => (
              <button
                key={m.route}
                type="button"
                onClick={() => {
                  onNavigate(m.route);
                  onOpenChange(false);
                }}
                className="flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-foreground hover:bg-muted cursor-pointer"
              >
                <span>{m.label}</span>
                <span className="text-xs text-muted-foreground">Open</span>
              </button>
            ))}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
