import React, { useMemo, useState } from 'react';
import { Bookmark, Clock, ExternalLink, Info, Lock, Search } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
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
  MissingDataRiskNotice,
  RelatedDrugsBar,
  VerificationBadge,
} from '@/src/components/clinical/ClinicalShared';
import { Button } from '@/src/components/ui/button';
import { Input } from '@/src/components/ui/input';
import { useClinical } from '@/src/context/ClinicalContext';
import { resolveDrugClassification } from '@/src/data/classificationRegistry';
import {
  formatReferenceSourceType,
  isClinicalGuidelineSourceType,
  isRegulatorySourceType,
  NO_REFERENCED_DATA_MESSAGE,
  PENDING_REFERENCE_MESSAGE,
  VERIFIED_DATA_UNAVAILABLE_MESSAGE,
} from '@/src/data/permittedTextbooks';
import { normalizeReceptorTarget } from '@/src/data/receptorRegistry';
import {
  evaluateVerificationSummary,
  extractSwitchingProtocols,
  extractTreatmentAlgorithms,
  PRIORITY_ALGORITHM_DISORDERS,
  SWITCHING_METHOD_LABELS,
} from '@/src/lib/clinicalKnowledgeEngine';
import { extractAllPublishedCitations } from '@/src/lib/moduleCoverage';
import { isValidOfficialSourceUrl } from '@/src/lib/validation';

/* ============================================================================
   MODULE 13: PSYCHOPHARMACOLOGY VISUALIZATIONS (RECHARTS)
============================================================================ */
export const VisualizationsModule: React.FC = () => {
  const { publishedDrugs } = useClinical();

  const classDistribution = useMemo(() => {
    const counts = new Map<string, number>();
    for (const d of publishedDrugs) {
      const primary = resolveDrugClassification(d).primaryClass;
      counts.set(primary, (counts.get(primary) || 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);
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
    const map = new Map<string, Set<string>>();
    for (const d of publishedDrugs) {
      for (const r of d.receptorActivity || []) {
        const canonical = r.canonicalTarget || normalizeReceptorTarget(r.receptor).canonicalName;
        if (!canonical) continue;
        const drugSet = map.get(canonical) || new Set<string>();
        drugSet.add(d.id);
        map.set(canonical, drugSet);
      }
    }
    return Array.from(map.entries())
      .map(([receptor, drugSet]) => ({ receptor, monographs: drugSet.size }))
      .sort((a, b) => b.monographs - a.monographs)
      .slice(0, 12);
  }, [publishedDrugs]);

  const cypInvolvement = useMemo(() => {
    const map = new Map<
      string,
      { enzyme: string; substrates: number; inhibitors: number; inducers: number }
    >();
    for (const d of publishedDrugs) {
      for (const c of d.cypProfile || []) {
        const key = c.enzyme.trim().toUpperCase();
        if (!key) continue;
        const entry = map.get(key) || {
          enzyme: c.enzyme.trim(),
          substrates: 0,
          inhibitors: 0,
          inducers: 0,
        };
        if (c.role === 'substrate') entry.substrates += 1;
        else if (c.role === 'inhibitor') entry.inhibitors += 1;
        else if (c.role === 'inducer') entry.inducers += 1;
        map.set(key, entry);
      }
    }
    return Array.from(map.values())
      .sort(
        (a, b) =>
          b.substrates + b.inhibitors + b.inducers - (a.substrates + a.inhibitors + a.inducers)
      )
      .slice(0, 10);
  }, [publishedDrugs]);

  const safetyCoverage = useMemo(() => {
    if (publishedDrugs.length === 0) return [];
    return [
      {
        domain: 'Serious AE',
        count: publishedDrugs.filter((d) => (d.seriousAdverseEffects?.length || 0) > 0).length,
      },
      {
        domain: 'Contraind.',
        count: publishedDrugs.filter((d) => (d.contraindications?.length || 0) > 0).length,
      },
      {
        domain: 'Interactions',
        count: publishedDrugs.filter((d) => (d.drugInteractions?.length || 0) > 0).length,
      },
      {
        domain: 'Monitoring',
        count: publishedDrugs.filter(
          (d) => (d.baselineMonitoring?.length || 0) > 0 || (d.followUpMonitoring?.length || 0) > 0
        ).length,
      },
      {
        domain: 'Organ Risk',
        count: publishedDrugs.filter(
          (d) =>
            (d.renalImpairment?.length || 0) > 0 ||
            (d.hepaticImpairment?.length || 0) > 0 ||
            (d.cardiacConsiderations?.length || 0) > 0 ||
            (d.seizureConsiderations?.length || 0) > 0
        ).length,
      },
      {
        domain: 'Switching',
        count: publishedDrugs.filter((d) => (d.switchingConsiderations?.length || 0) > 0).length,
      },
      {
        domain: 'Deprescribing',
        count: publishedDrugs.filter((d) => (d.deprescribingConsiderations?.length || 0) > 0)
          .length,
      },
    ];
  }, [publishedDrugs]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
          Psychopharmacology Visualizations
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Interactive Recharts visualizations dynamically generated exclusively from verified
          numerical and structured pharmacology and safety fields inside published database records.
        </p>
      </div>

      <div className="rounded-lg border border-teal-600/30 bg-teal-50/50 p-4 dark:bg-teal-950/20">
        <div className="flex items-start gap-2.5 text-xs text-foreground">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-teal-700 dark:text-teal-400" />
          <p className="leading-relaxed">
            <strong>Visualization Safeguard:</strong> Dose-dependent receptor occupancy graphs are
            intentionally disabled unless backed by verified textbook PET occupancy datasets. In
            vitro receptor counts and CYP450 pathway counts represent verified textbook annotations
            only — never clinical occupancy percentages or interaction severity scores.
          </p>
        </div>
      </div>

      {publishedDrugs.length === 0 ? (
        <ClinicalEmptyState
          title="No Verified Clinical Data to Visualize"
          description="Charts will automatically generate once verified drug monographs containing drugClass, halfLifeHoursNumeric, receptorActivity, cypProfile, and safety fields are published."
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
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

          <div className="rounded-lg border border-border bg-card p-5">
            <h2 className="font-display text-sm font-semibold text-foreground">
              Verified Elimination Half-Life Comparison (Hours)
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Displays only monographs with verified numeric half-life values ({halfLifeData.length}{' '}
              of {publishedDrugs.length} published)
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

          <div className="rounded-lg border border-border bg-card p-5">
            <h2 className="font-display text-sm font-semibold text-foreground">
              Receptor Annotation Coverage Across Published Monographs
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Published monographs citing each receptor target (annotation count only — not clinical
              occupancy)
            </p>
            {receptorCounts.length === 0 ? (
              <div className="mt-4 flex h-64 items-center justify-center rounded-md border border-dashed border-border text-xs text-muted-foreground">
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

          <div className="rounded-lg border border-border bg-card p-5">
            <h2 className="font-display text-sm font-semibold text-foreground">
              CYP450 Isoenzyme Pathway Annotations
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Count of verified substrate, inhibitor, and inducer annotations per isoenzyme (pathway
              count only — distinct from clinical interactions)
            </p>
            {cypInvolvement.length === 0 ? (
              <div className="mt-4 flex h-64 items-center justify-center rounded-md border border-dashed border-border text-xs text-muted-foreground">
                No verified CYP450 pathway annotations published yet.
              </div>
            ) : (
              <div className="mt-4 h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={cypInvolvement} margin={{ top: 8, right: 16, left: 0, bottom: 24 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                    <XAxis dataKey="enzyme" tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--card)',
                        borderColor: 'var(--border)',
                        borderRadius: '6px',
                        fontSize: '12px',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Bar dataKey="substrates" name="Substrates" fill="#0D9488" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="inhibitors" name="Inhibitors" fill="#0B1F3A" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="inducers" name="Inducers" fill="#D97706" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div className="rounded-lg border border-border bg-card p-5 lg:col-span-2">
            <h2 className="font-display text-sm font-semibold text-foreground">
              Verified Safety & Clinical Domain Population Across Published Monographs
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Number of published monographs (out of {publishedDrugs.length}) containing verified
              statements in each clinical safety domain
            </p>
            <div className="mt-4 h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={safetyCoverage} margin={{ top: 8, right: 16, left: 0, bottom: 24 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="domain" tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} />
                  <YAxis
                    allowDecimals={false}
                    domain={[0, Math.max(publishedDrugs.length, 1)]}
                    tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--card)',
                      borderColor: 'var(--border)',
                      borderRadius: '6px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar
                    dataKey="count"
                    name="Published Monographs Populated"
                    fill="#0F766E"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      <MissingDataRiskNotice detail="Lower bar counts reflect unpopulated structured fields in the current dataset rather than lower clinical relevance." />
      <ClinicalDisclaimerBanner compact />
    </div>
  );
};

/* ============================================================================
   MODULE 14: DISORDER-SPECIFIC TREATMENT ALGORITHMS (STRICTLY VERIFICATION-GATED)
============================================================================ */
export const TreatmentAlgorithmsModule: React.FC<{ onSelectDrug?: (id: string) => void }> = ({
  onSelectDrug,
}) => {
  const { publishedDrugs, publishedEntries } = useClinical();
  const [selectedDisorder, setSelectedDisorder] = useState<string>('ALL');
  const [phaseFilter, setPhaseFilter] = useState<string>('');
  const [populationFilter, setPopulationFilter] = useState<string>('');
  const [queryText, setQueryText] = useState('');

  const parsedAlgorithms = useMemo(
    () => extractTreatmentAlgorithms(publishedEntries),
    [publishedEntries]
  );
  const verifiedAlgorithms = useMemo(
    () => parsedAlgorithms.filter((a) => a.isVerifiedAlgorithm && a.structured),
    [parsedAlgorithms]
  );
  const blockedAlgorithms = useMemo(
    () => parsedAlgorithms.filter((a) => !(a.isVerifiedAlgorithm && a.structured)),
    [parsedAlgorithms]
  );

  const q = queryText.trim().toLowerCase();
  const filteredVerified = useMemo(() => {
    return verifiedAlgorithms.filter((alg) => {
      const s = alg.structured!;
      if (
        selectedDisorder !== 'ALL' &&
        !s.diagnosis.toLowerCase().includes(selectedDisorder.toLowerCase())
      ) {
        return false;
      }
      if (
        phaseFilter.trim() &&
        !s.illnessPhase.toLowerCase().includes(phaseFilter.trim().toLowerCase())
      ) {
        return false;
      }
      if (
        populationFilter.trim() &&
        !s.population.toLowerCase().includes(populationFilter.trim().toLowerCase())
      ) {
        return false;
      }
      if (!q) return true;
      return (
        alg.entry.title.toLowerCase().includes(q) ||
        s.diagnosis.toLowerCase().includes(q) ||
        s.sourceGuideline.toLowerCase().includes(q) ||
        s.treatmentSteps.some(
          (st) => st.title.toLowerCase().includes(q) || st.recommendations.toLowerCase().includes(q)
        )
      );
    });
  }, [verifiedAlgorithms, selectedDisorder, phaseFilter, populationFilter, q]);

  const missingDisorders = useMemo(() => {
    return PRIORITY_ALGORITHM_DISORDERS.filter(
      (disorder) =>
        !verifiedAlgorithms.some((alg) =>
          (alg.structured?.diagnosis || alg.entry.title)
            .toLowerCase()
            .includes(disorder.toLowerCase())
        )
    );
  }, [verifiedAlgorithms]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
          Disorder-Specific Treatment Algorithms
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Stepwise clinical algorithm framework across 13 psychiatric disorders, strictly gated on
          guideline provenance, edition/year metadata, supporting citations, and completed clinical
          reviewer sign-off.
        </p>
      </div>

      {/* Verification Gate Status */}
      <div className="rounded-lg border border-amber-500/30 bg-amber-50/50 p-4 dark:bg-amber-950/20 space-y-3">
        <div className="flex items-start gap-2.5 text-xs">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" />
          <div className="space-y-1">
            <p className="font-semibold text-foreground">
              Verification Gate: Guideline Provenance & Clinical Sign-Off Required
            </p>
            <p className="text-muted-foreground leading-relaxed">
              Verified active algorithms: <strong className="text-foreground">{verifiedAlgorithms.length}</strong>{' '}
              (Blocked pending metadata/citation sign-off:{' '}
              <strong className="text-foreground">{blockedAlgorithms.length}</strong>
              ). Treatment hierarchies are never automatically inferred or synthesized from drug
              monograph indication lists.
            </p>
          </div>
        </div>

        {blockedAlgorithms.length > 0 && (
          <div className="border-t border-amber-500/25 pt-3 space-y-1.5 text-xs">
            <p className="font-semibold text-foreground">
              Blocked Published Algorithms ({blockedAlgorithms.length})
            </p>
            <div className="space-y-1.5">
              {blockedAlgorithms.map((alg) => (
                <div
                  key={alg.entry.id}
                  className="flex flex-wrap items-baseline justify-between gap-2 rounded bg-background/70 px-3 py-2 border border-amber-500/20"
                >
                  <div className="min-w-0">
                    <span className="font-medium text-foreground">{alg.entry.title}</span>
                    <span className="ml-2 font-mono text-[11px] tabular-nums text-muted-foreground">
                      ({alg.citationStats.verified}/{alg.citationStats.total} verified citations)
                    </span>
                  </div>
                  <div className="text-[11px] text-amber-800 dark:text-amber-300">
                    {alg.blockReasons.length > 0
                      ? alg.blockReasons.map((r) => r.label).join(' · ')
                      : 'Invalid algorithm metadata'}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 13 Priority Disorder Filter Bar */}
      <div className="rounded-lg border border-border bg-card p-4 space-y-3">
        <div className="grid gap-3 md:grid-cols-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="Search guideline, disorder, or treatment step..."
              className="pl-9"
            />
          </div>
          <Input
            value={phaseFilter}
            onChange={(e) => setPhaseFilter(e.target.value)}
            placeholder="Filter illness phase (e.g., Acute, Maintenance)..."
          />
          <Input
            value={populationFilter}
            onChange={(e) => setPopulationFilter(e.target.value)}
            placeholder="Filter population (e.g., Adult, Geriatric)..."
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedDisorder('ALL')}
            className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
              selectedDisorder === 'ALL'
                ? 'border-teal-600 bg-teal-50/60 text-teal-800 dark:bg-teal-950/40 dark:text-teal-300'
                : 'border-border bg-background text-foreground hover:bg-muted'
            }`}
          >
            All 13 Priority Disorders ({verifiedAlgorithms.length})
          </button>
          {PRIORITY_ALGORITHM_DISORDERS.map((disorder) => {
            const count = verifiedAlgorithms.filter((alg) =>
              (alg.structured?.diagnosis || '').toLowerCase().includes(disorder.toLowerCase())
            ).length;
            const active = selectedDisorder === disorder;
            return (
              <button
                key={disorder}
                type="button"
                onClick={() => setSelectedDisorder(disorder)}
                className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'border-teal-600 bg-teal-50/60 text-teal-800 dark:bg-teal-950/40 dark:text-teal-300'
                    : 'border-border bg-background text-foreground hover:bg-muted'
                }`}
              >
                {disorder} <span className="font-mono opacity-75">({count})</span>
              </button>
            );
          })}
        </div>
      </div>

      {filteredVerified.length === 0 ? (
        <ClinicalEmptyState
          title={
            selectedDisorder === 'ALL'
              ? 'Verified Treatment Algorithm Datasets Unavailable'
              : `${selectedDisorder} Algorithm Awaiting Verified Dataset`
          }
          description="Stepwise treatment algorithms require imported ClinicalEntry records (moduleType: 'algorithm') containing structured diagnosis, illnessPhase, population, sourceGuideline, guidelineEditionAndYear, treatmentSteps, prerequisites, exceptions, contraindications, monitoring, verified citations, and clinical reviewer approval."
          secondaryNote={`Disorders currently without verified guideline-cited algorithm datasets (${missingDisorders.length}/13): ${missingDisorders.join(', ')}.`}
        />
      ) : (
        <div className="space-y-4">
          {filteredVerified.map((alg) => {
            const s = alg.structured!;
            const refs = [
              ...(alg.entry.references || []),
              ...alg.entry.statements.flatMap((st) => st.references || []),
            ];
            const ver = evaluateVerificationSummary(refs, alg.entry);
            return (
              <div
                key={alg.entry.id}
                className="rounded-lg border border-border bg-card p-5 space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border pb-3">
                  <div>
                    <h2 className="font-display text-base font-semibold text-foreground">
                      {alg.entry.title}
                    </h2>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      <strong>Diagnosis:</strong> {s.diagnosis} · <strong>Phase:</strong>{' '}
                      {s.illnessPhase} · <strong>Population:</strong> {s.population}
                    </p>
                    <p className="mt-0.5 text-xs text-teal-700 dark:text-teal-400">
                      <strong>Source Guideline:</strong> {s.sourceGuideline} ({s.guidelineEditionAndYear})
                    </p>
                  </div>
                  <VerificationBadge
                    state={ver.state}
                    label={ver.label}
                    authorityLabel={ver.authorityLabel}
                  />
                </div>

                {/* Stepwise Treatment Recommendations */}
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold text-foreground">
                    Stepwise Guideline Sequence
                  </h3>
                  <div className="space-y-2">
                    {s.treatmentSteps.map((step) => (
                      <div
                        key={step.stepNumber}
                        className="rounded-md border border-border bg-muted/25 p-3 text-xs"
                      >
                        <p className="font-semibold text-foreground">
                          Step {step.stepNumber}: {step.title}
                        </p>
                        <p className="mt-1 text-muted-foreground leading-relaxed">
                          {step.recommendations}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Prerequisites, Exceptions, Contraindications, Monitoring */}
                <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4 text-xs border-t border-border pt-3">
                  <div>
                    <p className="font-semibold text-foreground">Prerequisites</p>
                    <p className="mt-1 text-muted-foreground">
                      {s.prerequisites || NO_REFERENCED_DATA_MESSAGE}
                    </p>
                  </div>
                  <div>
                    <p className="font-semibold text-foreground">Exceptions</p>
                    <p className="mt-1 text-muted-foreground">
                      {s.exceptions || NO_REFERENCED_DATA_MESSAGE}
                    </p>
                  </div>
                  <div>
                    <p className="font-semibold text-foreground">Contraindications</p>
                    <p className="mt-1 text-muted-foreground">
                      {s.contraindications || NO_REFERENCED_DATA_MESSAGE}
                    </p>
                  </div>
                  <div>
                    <p className="font-semibold text-foreground">Monitoring</p>
                    <p className="mt-1 text-muted-foreground">
                      {s.monitoring || NO_REFERENCED_DATA_MESSAGE}
                    </p>
                  </div>
                </div>

                {alg.entry.statements.length > 0 && (
                  <ClinicalStatementsList statements={alg.entry.statements} />
                )}

                {refs.length > 0 && (
                  <div className="border-t border-border pt-3 space-y-1">
                    <p className="text-xs font-semibold text-foreground">Supporting Citations</p>
                    {refs.map((r) => (
                      <CitationRow key={r.id} citation={r} />
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground border-t border-border pt-2">
                  <span>
                    Clinical Reviewer: {alg.entry.reviewerName} · Reviewed{' '}
                    {alg.entry.lastReviewedDate || PENDING_REFERENCE_MESSAGE}
                  </span>
                </div>

                <RelatedDrugsBar
                  slugs={alg.entry.relatedDrugSlugs}
                  publishedDrugs={publishedDrugs}
                  onSelectDrug={onSelectDrug}
                />
              </div>
            );
          })}
        </div>
      )}

      <MissingDataRiskNotice detail="Treatment algorithms are never automatically generated from drug monograph indications or ranking heuristics." />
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
  const [queryText, setQueryText] = useState('');
  const [methodFilter, setMethodFilter] = useState<string>('ALL');

  const parsedProtocols = useMemo(
    () => extractSwitchingProtocols(publishedEntries, 'deprescribing'),
    [publishedEntries]
  );
  const verifiedProtocols = useMemo(
    () => parsedProtocols.filter((p) => p.isVerifiedProtocol),
    [parsedProtocols]
  );
  const drugsWithDeprescribing = useMemo(
    () => publishedDrugs.filter((d) => (d.deprescribingConsiderations?.length || 0) > 0),
    [publishedDrugs]
  );

  const q = queryText.trim().toLowerCase();

  const filteredEntries = useMemo(
    () =>
      verifiedProtocols.filter((p) => {
        if (
          methodFilter !== 'ALL' &&
          p.structured?.switchingMethod !== methodFilter
        ) {
          return false;
        }
        if (!q) return true;
        const e = p.entry;
        return (
          e.title.toLowerCase().includes(q) ||
          e.summary.toLowerCase().includes(q) ||
          e.relatedDrugSlugs.some((s) => s.toLowerCase().includes(q)) ||
          e.statements.some((s) => s.text.toLowerCase().includes(q))
        );
      }),
    [verifiedProtocols, methodFilter, q]
  );

  const filteredDrugs = useMemo(
    () =>
      methodFilter !== 'ALL'
        ? []
        : !q
          ? drugsWithDeprescribing
          : drugsWithDeprescribing.filter(
              (d) =>
                d.genericName.toLowerCase().includes(q) ||
                d.drugClass.toLowerCase().includes(q) ||
                d.deprescribingConsiderations.some((s) => s.text.toLowerCase().includes(q))
            ),
    [drugsWithDeprescribing, methodFilter, q]
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
          Deprescribing & Withdrawal
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Textbook-referenced tapering principles, discontinuation symptom recognition, and
          hyperbolic tapering references dynamically combined from verified deprescribing protocols
          and published monographs.
        </p>
      </div>

      <div className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="Search medication, withdrawal syndrome, or tapering guidance..."
            className="pl-9"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter withdrawal protocol method"
            value={methodFilter}
            onChange={(e) => setMethodFilter(e.target.value)}
            className="h-9 rounded-md border border-input bg-card px-2.5 text-xs text-foreground"
          >
            <option value="ALL">All Monograph & Protocol Views</option>
            <option value="discontinuation_taper">
              {SWITCHING_METHOD_LABELS.discontinuation_taper}
            </option>
            <option value="withdrawal_monitoring">
              {SWITCHING_METHOD_LABELS.withdrawal_monitoring}
            </option>
          </select>
          <p className="text-xs text-muted-foreground tabular-nums">
            {filteredEntries.length} verified protocols · {filteredDrugs.length} monograph profiles
          </p>
        </div>
      </div>

      {parsedProtocols.length === 0 && drugsWithDeprescribing.length === 0 ? (
        <ClinicalEmptyState
          title="Deprescribing Reference Empty"
          description="Import verified deprescribing entries (moduleType: 'deprescribing') or drug monographs with deprescribingConsiderations cited from approved textbooks such as The Maudsley Deprescribing Guidelines."
        />
      ) : (
        <div className="space-y-6">
          {filteredEntries.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-display text-sm font-semibold text-foreground">
                Verified Independent Deprescribing & Tapering Protocols
              </h2>
              {filteredEntries.map((item) => {
                const refs = [
                  ...(item.entry.references || []),
                  ...(item.entry.statements || []).flatMap((s) => s.references || []),
                ];
                const ver = evaluateVerificationSummary(refs, item.entry);
                return (
                  <div
                    key={item.entry.id}
                    className="rounded-lg border border-border bg-card p-5 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <h3 className="font-display text-base font-semibold text-foreground">
                        {item.entry.title}
                      </h3>
                      <VerificationBadge
                        state={ver.state}
                        label={ver.label}
                        authorityLabel={ver.authorityLabel}
                      />
                    </div>
                    {item.structured && (
                      <div className="grid gap-3 sm:grid-cols-3 text-xs rounded-md border border-border bg-muted/20 p-3">
                        <div>
                          <span className="font-semibold">Medication:</span>{' '}
                          {item.structured.startingMedication}
                        </div>
                        <div>
                          <span className="font-semibold">Method:</span>{' '}
                          {SWITCHING_METHOD_LABELS[item.structured.switchingMethod] ||
                            item.structured.switchingMethod}
                        </div>
                        <div>
                          <span className="font-semibold">Population:</span>{' '}
                          {item.structured.population}
                        </div>
                      </div>
                    )}
                    {item.entry.summary && (
                      <p className="text-sm text-muted-foreground">{item.entry.summary}</p>
                    )}
                    <ClinicalStatementsList statements={item.entry.statements} />
                    <RelatedDrugsBar
                      slugs={item.entry.relatedDrugSlugs}
                      publishedDrugs={publishedDrugs}
                      onSelectDrug={onSelectDrug}
                    />
                  </div>
                );
              })}
            </section>
          )}

          {filteredDrugs.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-display text-sm font-semibold text-foreground">
                Medication-Specific Deprescribing Considerations ({filteredDrugs.length} Monographs)
              </h2>
              {filteredDrugs.map((drug) => {
                const refs = (drug.deprescribingConsiderations || []).flatMap(
                  (s) => s.references || []
                );
                const ver = evaluateVerificationSummary(refs, drug);
                return (
                  <div
                    key={drug.id}
                    className="rounded-lg border border-border bg-card p-5 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <button
                          type="button"
                          onClick={() => onSelectDrug(drug.id)}
                          className="font-display text-base font-semibold text-foreground hover:text-teal-700 dark:hover:text-teal-400 cursor-pointer"
                        >
                          {drug.genericName} — Deprescribing Considerations
                        </button>
                        <span className="ml-2 text-xs text-muted-foreground">{drug.drugClass}</span>
                      </div>
                      <VerificationBadge
                        state={ver.state}
                        label={ver.label}
                        authorityLabel={ver.authorityLabel}
                      />
                    </div>
                    <ClinicalStatementsList statements={drug.deprescribingConsiderations} />
                  </div>
                );
              })}
            </section>
          )}

          {filteredEntries.length === 0 && filteredDrugs.length === 0 && (
            <div className="rounded-lg border border-border bg-card p-6 text-center text-sm text-muted-foreground">
              {VERIFIED_DATA_UNAVAILABLE_MESSAGE} No deprescribing records match "{queryText}".
            </div>
          )}
        </div>
      )}

      <MissingDataRiskNotice detail="Unlisted deprescribing guidance does not imply that abrupt discontinuation is free of withdrawal or relapse risk." />
      <ClinicalDisclaimerBanner compact />
    </div>
  );
};

/* ============================================================================
   MODULE 16: TEXTBOOK REFERENCE LIBRARY
============================================================================ */
export const TextbookLibraryModule: React.FC<{ onSelectDrug?: (id: string) => void }> = ({
  onSelectDrug,
}) => {
  const { textbooks, publishedDrugs, publishedEntries } = useClinical();
  const [citationSearch, setCitationSearch] = useState('');
  const [selectedBookTitle, setSelectedBookTitle] = useState<string>('ALL');

  const indexed = useMemo(
    () => extractAllPublishedCitations(publishedDrugs, publishedEntries),
    [publishedDrugs, publishedEntries]
  );

  const filteredCitations = useMemo(() => {
    const q = citationSearch.trim().toLowerCase();
    return indexed.items.filter((item) => {
      if (
        selectedBookTitle !== 'ALL' &&
        item.citation.textbookTitle.trim().toLowerCase() !== selectedBookTitle.toLowerCase()
      ) {
        return false;
      }
      if (!q) return true;
      return (
        item.sourceLabel.toLowerCase().includes(q) ||
        item.sectionLabel.toLowerCase().includes(q) ||
        item.citation.textbookTitle.toLowerCase().includes(q) ||
        item.citation.chapter.toLowerCase().includes(q) ||
        item.citation.section.toLowerCase().includes(q) ||
        item.citation.pageNumber.toLowerCase().includes(q)
      );
    });
  }, [indexed.items, citationSearch, selectedBookTitle]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
          Reference Library (Textbooks & Regulatory Sources)
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Approved primary reference textbooks and official regulatory prescribing information
          governing all PsychRx clinical content, dynamically linked to monograph, statement,
          receptor, CYP450, and clinical entry citations.
        </p>
      </div>

      <div className="overflow-x-auto rounded-lg border border-border bg-card">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-border bg-muted/50 text-muted-foreground">
            <tr>
              <th className="px-4 py-3 font-medium">Code</th>
              <th className="px-4 py-3 font-medium">Permitted Source Title</th>
              <th className="px-4 py-3 font-medium">Source Type / Jurisdiction</th>
              <th className="px-4 py-3 font-medium">Author / Publisher</th>
              <th className="px-4 py-3 font-medium">Edition / Official Source</th>
              <th className="px-4 py-3 font-medium text-right">Indexed Citations</th>
              <th className="px-4 py-3 font-medium">Policy Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {textbooks.map((book) => {
              const normTitle = book.title.trim().toLowerCase();
              const citationCount = indexed.countsByTextbookTitle.get(normTitle) || 0;
              const recordCount = indexed.uniqueSourcesByTextbookTitle.get(normTitle) || 0;
              const isRegulatory = isRegulatorySourceType(book.sourceType);
              const isGuideline = isClinicalGuidelineSourceType(book.sourceType);
              return (
                <tr key={book.id} className="hover:bg-muted/25">
                  <td className="px-4 py-3 font-mono font-medium text-muted-foreground whitespace-nowrap">
                    {book.shortCode}
                  </td>
                  <td className="px-4 py-3 font-medium text-foreground">
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedBookTitle(
                          selectedBookTitle === book.title ? 'ALL' : book.title
                        )
                      }
                      className="text-left hover:text-teal-700 dark:hover:text-teal-400 cursor-pointer"
                    >
                      {book.title}
                    </button>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">
                    <span className="font-medium text-foreground">
                      {formatReferenceSourceType(book.sourceType)}
                    </span>
                    {book.jurisdiction ? ` · ${book.jurisdiction}` : ''}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {isRegulatory || isGuideline
                      ? book.publisher || book.authorsOrEditors || 'Publisher required on citation'
                      : book.authorsOrEditors || PENDING_REFERENCE_MESSAGE}
                  </td>
                  <td className="px-4 py-3 font-mono tabular-nums text-muted-foreground">
                    {isRegulatory ? (
                      isValidOfficialSourceUrl(book.officialSourceUrl) ? (
                        <a
                          href={book.officialSourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-teal-700 hover:underline dark:text-teal-400"
                        >
                          Official SmPC
                          <ExternalLink className="h-3 w-3 shrink-0" />
                        </a>
                      ) : (
                        book.revisionDate || 'Section & URL cited per entry'
                      )
                    ) : isGuideline ? (
                      <div className="space-y-0.5">
                        <div>
                          {[book.edition, book.publicationYear].filter(Boolean).join(' · ') ||
                            'Issue & year cited per entry'}
                        </div>
                        {isValidOfficialSourceUrl(book.officialSourceUrl) && (
                          <a
                            href={book.officialSourceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-teal-700 hover:underline dark:text-teal-400"
                          >
                            DOI Link
                            <ExternalLink className="h-3 w-3 shrink-0" />
                          </a>
                        )}
                      </div>
                    ) : book.edition || book.publicationYear ? (
                      [book.edition && `Ed. ${book.edition}`, book.publicationYear]
                        .filter(Boolean)
                        .join(' · ')
                    ) : (
                      PENDING_REFERENCE_MESSAGE
                    )}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-foreground whitespace-nowrap">
                    {citationCount > 0
                      ? `${citationCount} (${recordCount} ${recordCount === 1 ? 'record' : 'records'})`
                      : '0'}
                  </td>
                  <td className="px-4 py-3 text-teal-700 dark:text-teal-400 font-medium whitespace-nowrap">
                    {book.permitted
                      ? isRegulatory
                        ? 'Permitted Regulatory Source'
                        : 'Permitted Source'
                      : 'Restricted'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <section className="space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-foreground">
              Published Citation Index ({filteredCitations.length} of {indexed.items.length})
            </h2>
            <p className="text-xs text-muted-foreground">
              Aggregates verified monograph, statement-level, receptor, CYP450, and clinical
              protocol citations.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedBookTitle}
              onChange={(e) => setSelectedBookTitle(e.target.value)}
              className="h-9 max-w-xs rounded-md border border-input bg-card px-2.5 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="ALL">All Permitted Sources</option>
              {textbooks.map((b) => (
                <option key={b.id} value={b.title}>
                  {b.shortCode} — {b.title}
                </option>
              ))}
            </select>
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={citationSearch}
                onChange={(e) => setCitationSearch(e.target.value)}
                placeholder="Search drug, section, chapter, page..."
                className="pl-9 h-9 text-xs"
              />
            </div>
          </div>
        </div>

        {indexed.items.length === 0 ? (
          <ClinicalEmptyState
            title="No Linked Citations Published Yet"
            description="Structured citations with edition, chapter, section, and printed page numbers will be indexed here automatically as verified monographs are published."
          />
        ) : filteredCitations.length === 0 ? (
          <div className="rounded-lg border border-border bg-card p-6 text-center text-sm text-muted-foreground">
            No published citations match the current textbook or search filter.
          </div>
        ) : (
          <div className="rounded-lg border border-border bg-card p-5 space-y-3">
            {filteredCitations.slice(0, 120).map((item) => (
              <div
                key={item.key}
                className="border-b border-border pb-3 last:border-b-0 last:pb-0"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                  {item.drugId && onSelectDrug ? (
                    <button
                      type="button"
                      onClick={() => onSelectDrug(item.drugId!)}
                      className="font-semibold text-teal-700 hover:underline dark:text-teal-400 cursor-pointer"
                    >
                      {item.sourceLabel}
                    </button>
                  ) : (
                    <span className="font-semibold text-teal-700 dark:text-teal-400">
                      {item.sourceLabel}
                    </span>
                  )}
                  <span className="text-muted-foreground">{item.sectionLabel}</span>
                </div>
                <CitationRow citation={item.citation} />
              </div>
            ))}
            {filteredCitations.length > 120 && (
              <p className="pt-2 text-xs text-muted-foreground">
                Showing first 120 of {filteredCitations.length} matching citations. Narrow by
                textbook or search term to inspect specific statements.
              </p>
            )}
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
