import React, { useMemo, useState } from 'react';
import { Bookmark, Clock, Info, Search } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  CitationRow,
  ClinicalDisclaimerBanner,
  ClinicalEmptyState,
  ClinicalStatementsList,
} from '@/src/components/clinical/ClinicalShared';
import { Button } from '@/src/components/ui/button';
import { Input } from '@/src/components/ui/input';
import { useClinical } from '@/src/context/ClinicalContext';
import { PENDING_REFERENCE_MESSAGE } from '@/src/data/permittedTextbooks';
import type { TextbookCitation } from '@/src/types/clinical';

/* ============================================================================
   MODULE 13: PSYCHOPHARMACOLOGY VISUALIZATIONS (RECHARTS)
============================================================================ */
export const VisualizationsModule: React.FC = () => {
  const { publishedDrugs } = useClinical();

  const classDistribution = useMemo(() => {
    const counts = new Map<string, number>();
    for (const d of publishedDrugs) {
      counts.set(d.drugClass, (counts.get(d.drugClass) || 0) + 1);
    }
    return Array.from(counts.entries()).map(([name, count]) => ({ name, count }));
  }, [publishedDrugs]);

  const halfLifeData = useMemo(() => {
    return publishedDrugs
      .filter((d) => typeof d.halfLifeHoursNumeric === 'number' && d.halfLifeHoursNumeric > 0)
      .map((d) => ({
        name: d.genericName,
        hours: d.halfLifeHoursNumeric as number,
      }));
  }, [publishedDrugs]);

  const receptorCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const d of publishedDrugs) {
      for (const r of d.receptorActivity || []) {
        map.set(r.receptor, (map.get(r.receptor) || 0) + 1);
      }
    }
    return Array.from(map.entries())
      .map(([receptor, monographs]) => ({ receptor, monographs }))
      .sort((a, b) => b.monographs - a.monographs)
      .slice(0, 12);
  }, [publishedDrugs]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
          Psychopharmacology Visualizations
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Interactive Recharts visualizations rendered exclusively from verified numerical and
          categorical fields inside published database records.
        </p>
      </div>

      <div className="rounded-lg border border-teal-600/30 bg-teal-50/50 p-4 dark:bg-teal-950/20">
        <div className="flex items-start gap-2.5 text-xs text-foreground">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-teal-700 dark:text-teal-400" />
          <p className="leading-relaxed">
            <strong>Visualization Safeguard:</strong> Dose-dependent receptor occupancy graphs are
            intentionally disabled unless backed by verified textbook PET occupancy datasets. In
            vitro receptor annotations never represent clinical occupancy percentages.
          </p>
        </div>
      </div>

      {publishedDrugs.length === 0 ? (
        <ClinicalEmptyState
          title="No Verified Clinical Data to Visualize"
          description="Charts will automatically generate once verified drug monographs containing drugClass, halfLifeHoursNumeric, and receptorActivity records are published."
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Chart 1: Drug Class Distribution */}
          <div className="rounded-lg border border-border bg-card p-5">
            <h2 className="font-display text-sm font-semibold text-foreground">
              Published Monographs by Drug Class
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Count of verified monographs currently published in PsychRx
            </p>
            <div className="mt-4 h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={classDistribution} margin={{ top: 8, right: 16, left: 0, bottom: 24 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--card)',
                      borderColor: 'var(--border)',
                      borderRadius: '6px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="count" name="Monographs" fill="#0D9488" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Chart 2: Verified Half-Life Comparison */}
          <div className="rounded-lg border border-border bg-card p-5">
            <h2 className="font-display text-sm font-semibold text-foreground">
              Verified Elimination Half-Life Comparison (Hours)
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Displays only monographs with verified numeric half-life values
            </p>
            {halfLifeData.length === 0 ? (
              <div className="mt-4 flex h-64 items-center justify-center rounded-md border border-dashed border-border text-xs text-muted-foreground">
                No published monographs currently specify a verified numeric half-life.
              </div>
            ) : (
              <div className="mt-4 h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={halfLifeData} margin={{ top: 8, right: 16, left: 0, bottom: 24 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} />
                    <YAxis tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--card)',
                        borderColor: 'var(--border)',
                        borderRadius: '6px',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="hours" name="Half-Life (h)" fill="#0B1F3A" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {/* Chart 3: Receptor Annotation Coverage */}
          <div className="rounded-lg border border-border bg-card p-5 lg:col-span-2">
            <h2 className="font-display text-sm font-semibold text-foreground">
              Receptor Annotation Coverage Across Published Monographs
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Number of published monographs citing each receptor target (annotation count only — not
              clinical receptor occupancy)
            </p>
            {receptorCounts.length === 0 ? (
              <div className="mt-4 flex h-56 items-center justify-center rounded-md border border-dashed border-border text-xs text-muted-foreground">
                No verified receptor activity annotations published yet.
              </div>
            ) : (
              <div className="mt-4 h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={receptorCounts} margin={{ top: 8, right: 16, left: 0, bottom: 24 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                    <XAxis dataKey="receptor" tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--card)',
                        borderColor: 'var(--border)',
                        borderRadius: '6px',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="monographs" name="Annotated Monographs" fill="#0D9488" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>
      )}

      <ClinicalDisclaimerBanner compact />
    </div>
  );
};

/* ============================================================================
   MODULE 14: DISORDER-SPECIFIC TREATMENT ALGORITHMS
============================================================================ */
export const TreatmentAlgorithmsModule: React.FC = () => {
  const { publishedEntries } = useClinical();
  const algorithms = useMemo(
    () => publishedEntries.filter((e) => e.moduleType === 'algorithm'),
    [publishedEntries]
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
          Disorder-Specific Treatment Algorithms
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Step-wise clinical reference frameworks structured strictly from approved psychiatric
          textbooks and practice guidelines.
        </p>
      </div>

      {algorithms.length === 0 ? (
        <ClinicalEmptyState
          title="No Verified Treatment Algorithms Published"
          description="Import verified disorder-specific treatment algorithms (moduleType: 'algorithm') with step-level textbook references via the Admin Content Review Studio."
        />
      ) : (
        <div className="space-y-4">
          {algorithms.map((alg) => (
            <div key={alg.id} className="rounded-lg border border-border bg-card p-5 space-y-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-display text-base font-semibold text-foreground">{alg.title}</h2>
                <span className="text-xs text-muted-foreground">
                  {alg.category || 'Disorder Algorithm'} · Reviewed{' '}
                  {alg.lastReviewedDate || PENDING_REFERENCE_MESSAGE}
                </span>
              </div>
              {alg.summary && <p className="text-sm text-muted-foreground">{alg.summary}</p>}
              <ClinicalStatementsList statements={alg.statements} />
            </div>
          ))}
        </div>
      )}

      <ClinicalDisclaimerBanner compact />
    </div>
  );
};

/* ============================================================================
   MODULE 15: DEPRESCRIBING AND WITHDRAWAL
============================================================================ */
export const DeprescribingModule: React.FC<{ onSelectDrug: (id: string) => void }> = ({
  onSelectDrug,
}) => {
  const { publishedDrugs, publishedEntries } = useClinical();
  const entries = useMemo(
    () => publishedEntries.filter((e) => e.moduleType === 'deprescribing'),
    [publishedEntries]
  );
  const drugsWithDeprescribing = useMemo(
    () => publishedDrugs.filter((d) => (d.deprescribingConsiderations?.length || 0) > 0),
    [publishedDrugs]
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
          Deprescribing & Withdrawal
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Textbook-referenced tapering principles, discontinuation symptom recognition, and
          hyperbolic tapering references derived from approved deprescribing guidelines.
        </p>
      </div>

      {entries.length === 0 && drugsWithDeprescribing.length === 0 ? (
        <ClinicalEmptyState
          title="Deprescribing Reference Empty"
          description="Import verified deprescribing entries (moduleType: 'deprescribing') or drug monographs with deprescribingConsiderations cited from approved textbooks such as The Maudsley Deprescribing Guidelines."
        />
      ) : (
        <div className="space-y-4">
          {entries.map((entry) => (
            <div key={entry.id} className="rounded-lg border border-border bg-card p-5 space-y-3">
              <h2 className="font-display text-base font-semibold text-foreground">{entry.title}</h2>
              {entry.summary && <p className="text-sm text-muted-foreground">{entry.summary}</p>}
              <ClinicalStatementsList statements={entry.statements} />
            </div>
          ))}
          {drugsWithDeprescribing.map((drug) => (
            <div key={drug.id} className="rounded-lg border border-border bg-card p-5 space-y-3">
              <button
                type="button"
                onClick={() => onSelectDrug(drug.id)}
                className="font-display text-base font-semibold text-foreground hover:text-teal-700 dark:hover:text-teal-400 cursor-pointer"
              >
                {drug.genericName} — Deprescribing Considerations
              </button>
              <ClinicalStatementsList statements={drug.deprescribingConsiderations} />
            </div>
          ))}
        </div>
      )}

      <ClinicalDisclaimerBanner compact />
    </div>
  );
};

/* ============================================================================
   MODULE 16: TEXTBOOK REFERENCE LIBRARY
============================================================================ */
export const TextbookLibraryModule: React.FC = () => {
  const { textbooks, publishedDrugs, publishedEntries } = useClinical();
  const [citationSearch, setCitationSearch] = useState('');

  const allCitations = useMemo(() => {
    const out: Array<{ sourceLabel: string; citation: TextbookCitation }> = [];
    for (const d of publishedDrugs) {
      for (const ref of d.references || []) {
        out.push({ sourceLabel: `Monograph: ${d.genericName}`, citation: ref });
      }
    }
    for (const e of publishedEntries) {
      for (const ref of e.references || []) {
        out.push({ sourceLabel: `Entry: ${e.title}`, citation: ref });
      }
    }
    return out;
  }, [publishedDrugs, publishedEntries]);

  const filteredCitations = useMemo(() => {
    const q = citationSearch.trim().toLowerCase();
    if (!q) return allCitations;
    return allCitations.filter(
      (item) =>
        item.sourceLabel.toLowerCase().includes(q) ||
        item.citation.textbookTitle.toLowerCase().includes(q) ||
        item.citation.chapter.toLowerCase().includes(q)
    );
  }, [allCitations, citationSearch]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
          Textbook Reference Library
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Approved primary reference textbooks governing all PsychRx clinical content. Edition
          numbers, publication years, chapters, and page numbers are populated solely from verified
          developer-supplied citations.
        </p>
      </div>

      {/* 9 Permitted Textbooks Table */}
      <div className="overflow-x-auto rounded-lg border border-border bg-card">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-border bg-muted/50 text-muted-foreground">
            <tr>
              <th className="px-4 py-3 font-medium">Code</th>
              <th className="px-4 py-3 font-medium">Permitted Reference Textbook</th>
              <th className="px-4 py-3 font-medium">Author / Editor</th>
              <th className="px-4 py-3 font-medium">Edition & Year</th>
              <th className="px-4 py-3 font-medium">Policy Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {textbooks.map((book) => (
              <tr key={book.id} className="hover:bg-muted/25">
                <td className="px-4 py-3 font-mono font-medium text-muted-foreground whitespace-nowrap">
                  {book.shortCode}
                </td>
                <td className="px-4 py-3 font-medium text-foreground">{book.title}</td>
                <td className="px-4 py-3 text-muted-foreground">
                  {book.authorsOrEditors || PENDING_REFERENCE_MESSAGE}
                </td>
                <td className="px-4 py-3 font-mono tabular-nums text-muted-foreground">
                  {book.edition || book.publicationYear
                    ? [book.edition && `Ed. ${book.edition}`, book.publicationYear]
                        .filter(Boolean)
                        .join(' · ')
                    : PENDING_REFERENCE_MESSAGE}
                </td>
                <td className="px-4 py-3 text-teal-700 dark:text-teal-400 font-medium whitespace-nowrap">
                  {book.permitted ? 'Permitted Source' : 'Restricted'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Linked Citations Index */}
      <section className="space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="font-display text-base font-semibold text-foreground">
            Published Citation Index
          </h2>
          <div className="relative w-full max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={citationSearch}
              onChange={(e) => setCitationSearch(e.target.value)}
              placeholder="Search textbook or chapter..."
              className="pl-9 h-9 text-xs"
            />
          </div>
        </div>

        {filteredCitations.length === 0 ? (
          <ClinicalEmptyState
            title="No Linked Citations Published Yet"
            description="Structured citations with edition, chapter, section, and printed page numbers will be indexed here automatically as verified monographs are published."
          />
        ) : (
          <div className="rounded-lg border border-border bg-card p-5 space-y-2">
            {filteredCitations.map((item, idx) => (
              <div key={`${item.citation.id}-${idx}`} className="border-b border-border pb-3 last:border-b-0 last:pb-0">
                <p className="text-xs font-semibold text-teal-700 dark:text-teal-400">
                  {item.sourceLabel}
                </p>
                <CitationRow citation={item.citation} />
              </div>
            ))}
          </div>
        )}
      </section>

      <ClinicalDisclaimerBanner compact />
    </div>
  );
};

/* ============================================================================
   MODULE 17: FAVOURITES AND RECENTLY VIEWED MEDICATIONS
============================================================================ */
export const SavedMedicationsModule: React.FC<{ onSelectDrug: (id: string) => void }> = ({
  onSelectDrug,
}) => {
  const { publishedDrugs, favourites, recentlyViewed, toggleFavourite, user } = useClinical();

  const favDrugs = useMemo(
    () =>
      favourites
        .map((id) => publishedDrugs.find((d) => d.id === id))
        .filter((d): d is NonNullable<typeof d> => Boolean(d)),
    [favourites, publishedDrugs]
  );

  const recentDrugs = useMemo(
    () =>
      recentlyViewed
        .map((id) => publishedDrugs.find((d) => d.id === id))
        .filter((d): d is NonNullable<typeof d> => Boolean(d)),
    [recentlyViewed, publishedDrugs]
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
          Favourites & Recently Viewed
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {user
            ? 'Synced across your signed-in clinical workspace.'
            : 'Saved locally on this device. Sign in to sync bookmarks across devices.'}
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-lg border border-border bg-card p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <div className="flex items-center gap-2">
              <Bookmark className="h-4 w-4 text-teal-700 dark:text-teal-400" />
              <h2 className="font-display text-sm font-semibold text-foreground">
                Favourite Medications
              </h2>
            </div>
            <span className="font-mono text-xs tabular-nums text-muted-foreground">
              {favDrugs.length}
            </span>
          </div>

          {favDrugs.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No favourite medications saved yet. Open any published monograph and select Save
              Favourite.
            </p>
          ) : (
            <div className="divide-y divide-border">
              {favDrugs.map((drug) => (
                <div key={drug.id} className="flex items-center justify-between py-2.5">
                  <button
                    type="button"
                    onClick={() => onSelectDrug(drug.id)}
                    className="text-left cursor-pointer"
                  >
                    <p className="font-medium text-sm text-foreground hover:text-teal-700 dark:hover:text-teal-400">
                      {drug.genericName}
                    </p>
                    <p className="text-xs text-muted-foreground">{drug.drugClass}</p>
                  </button>
                  <Button variant="ghost" size="sm" onClick={() => toggleFavourite(drug.id)}>
                    Remove
                  </Button>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-lg border border-border bg-card p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-teal-700 dark:text-teal-400" />
              <h2 className="font-display text-sm font-semibold text-foreground">
                Recently Viewed
              </h2>
            </div>
            <span className="font-mono text-xs tabular-nums text-muted-foreground">
              {recentDrugs.length}
            </span>
          </div>

          {recentDrugs.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Medications you inspect in the Drug Directory will appear here for rapid bedside
              recall.
            </p>
          ) : (
            <div className="divide-y divide-border">
              {recentDrugs.map((drug) => (
                <div key={drug.id} className="flex items-center justify-between py-2.5">
                  <button
                    type="button"
                    onClick={() => onSelectDrug(drug.id)}
                    className="text-left cursor-pointer"
                  >
                    <p className="font-medium text-sm text-foreground hover:text-teal-700 dark:hover:text-teal-400">
                      {drug.genericName}
                    </p>
                    <p className="text-xs text-muted-foreground">{drug.drugClass}</p>
                  </button>
                  <Button variant="outline" size="sm" onClick={() => onSelectDrug(drug.id)}>
                    Open
                  </Button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
