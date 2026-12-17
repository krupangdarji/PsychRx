import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Printer,
  Search,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import {
  ClinicalDisclaimerBanner,
  ClinicalEmptyState,
  ClinicalStatementsList,
  MissingDataRiskNotice,
  RelatedDrugsBar,
  VerificationBadge,
} from '@/src/components/clinical/ClinicalShared';
import { Button } from '@/src/components/ui/button';
import { Input } from '@/src/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/src/components/ui/tabs';
import { useClinical } from '@/src/context/ClinicalContext';
import { NO_REFERENCED_DATA_MESSAGE, VERIFIED_DATA_UNAVAILABLE_MESSAGE } from '@/src/data/permittedTextbooks';
import {
  ADVERSE_EFFECT_INDEX_TERMS,
  evaluateVerificationSummary,
  extractDrugStatementsForSpecialPopulation,
  extractStructuredMonitoringPathways,
  findMedicationsForComorbidity,
  MEDICAL_COMORBIDITY_CONDITIONS,
  MONITORING_PRIORITY_COHORTS,
  SPECIAL_POPULATION_CATEGORIES,
  type MonitoringPriorityCohort,
  type SpecialPopulationCategory,
} from '@/src/lib/clinicalKnowledgeEngine';
import { isClinicalEntryClinicallyVerified } from '@/src/lib/validation';

/* ============================================================================
   MODULE 9: SPECIAL POPULATION PRESCRIBING (6 DISTINCT CATEGORIES)
============================================================================ */
export const SpecialPopulationsModule: React.FC<{ onSelectDrug: (id: string) => void }> = ({
  onSelectDrug,
}) => {
  const { publishedDrugs, publishedEntries } = useClinical();
  const [activeTab, setActiveTab] = useState<SpecialPopulationCategory>('pregnancy');
  const [queryText, setQueryText] = useState('');

  const popEntries = useMemo(
    () => publishedEntries.filter((e) => e.moduleType === 'special_population'),
    [publishedEntries]
  );

  const q = queryText.trim().toLowerCase();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
          Special Population Prescribing
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Prescribing guidance separated into 6 clinical populations—Pregnancy, Lactation, Children
          & Adolescents, Older Adults, Renal Impairment, and Hepatic Impairment—sourced directly
          from published monographs and verified special-population protocols.
        </p>
      </div>

      <div className="rounded-lg border border-amber-500/30 bg-amber-50/50 px-4 py-3 text-xs text-foreground dark:bg-amber-950/20">
        <span className="font-semibold text-amber-900 dark:text-amber-300">
          Individualized Risk-Benefit Notice:{' '}
        </span>
        <span className="text-muted-foreground">
          No psychotropic medication is labeled universally safe in pregnancy or lactation. Prescribing
          decisions require individualized maternal-fetal or infant risk-benefit assessment against
          untreated maternal illness using regulatory and primary textbook sources.
        </span>
      </div>

      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={queryText}
          onChange={(e) => setQueryText(e.target.value)}
          placeholder="Filter medications or special-population guidance..."
          className="pl-9"
        />
      </div>

      <Tabs
        value={activeTab}
        onValueChange={(v) => setActiveTab(v as SpecialPopulationCategory)}
      >
        <TabsList className="w-full justify-start overflow-x-auto">
          {SPECIAL_POPULATION_CATEGORIES.map((cat) => {
            const drugCount = publishedDrugs.filter(
              (d) => extractDrugStatementsForSpecialPopulation(d, cat.id).length > 0
            ).length;
            const entryCount = popEntries.filter((e) => {
              const hay = `${e.category || ''} ${e.title}`.toLowerCase();
              return cat.keywords.some((kw) => hay.includes(kw));
            }).length;
            return (
              <TabsTrigger key={cat.id} value={cat.id}>
                {cat.label} ({drugCount + entryCount})
              </TabsTrigger>
            );
          })}
        </TabsList>

        {SPECIAL_POPULATION_CATEGORIES.map((cat) => {
          const allTabDrugs = publishedDrugs
            .map((drug) => ({
              drug,
              statements: extractDrugStatementsForSpecialPopulation(drug, cat.id),
            }))
            .filter((item) => item.statements.length > 0);

          const allTabEntries = popEntries.filter((e) => {
            const hay = `${e.category || ''} ${e.title}`.toLowerCase();
            if (cat.keywords.some((kw) => hay.includes(kw))) return true;
            const matchesAnyOther = SPECIAL_POPULATION_CATEGORIES.some((other) =>
              other.keywords.some((kw) => hay.includes(kw))
            );
            return !matchesAnyOther && cat.id === 'pregnancy';
          });

          const matchingDrugs = !q
            ? allTabDrugs
            : allTabDrugs.filter(
                ({ drug, statements }) =>
                  drug.genericName.toLowerCase().includes(q) ||
                  drug.drugClass.toLowerCase().includes(q) ||
                  statements.some((s) => s.text.toLowerCase().includes(q))
              );

          const matchingEntries = !q
            ? allTabEntries
            : allTabEntries.filter(
                (e) =>
                  e.title.toLowerCase().includes(q) ||
                  e.summary.toLowerCase().includes(q) ||
                  e.statements.some((s) => s.text.toLowerCase().includes(q))
              );

          return (
            <TabsContent key={cat.id} value={cat.id} className="space-y-5">
              {allTabDrugs.length === 0 && allTabEntries.length === 0 ? (
                <ClinicalEmptyState
                  title={`${cat.label} Prescribing Reference Empty`}
                  description={`No verified ${cat.label.toLowerCase()} guidance is published yet. Populating the corresponding monograph fields or importing verified special_population records will populate this view automatically.`}
                />
              ) : matchingDrugs.length === 0 && matchingEntries.length === 0 ? (
                <div className="rounded-lg border border-border bg-card p-6 text-center text-sm text-muted-foreground">
                  {VERIFIED_DATA_UNAVAILABLE_MESSAGE} No {cat.label.toLowerCase()} entries match "
                  {queryText}".
                </div>
              ) : (
                <>
                  {matchingEntries.length > 0 && (
                    <section className="space-y-3">
                      <h2 className="font-display text-sm font-semibold text-foreground">
                        Independent {cat.label} Protocols
                      </h2>
                      {matchingEntries.map((entry) => {
                        const refs = [
                          ...(entry.references || []),
                          ...(entry.statements || []).flatMap((s) => s.references || []),
                        ];
                        const ver = evaluateVerificationSummary(refs, entry);
                        return (
                          <div
                            key={entry.id}
                            className="rounded-lg border border-border bg-card p-5 space-y-3"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <h3 className="font-display text-base font-semibold text-foreground">
                                {entry.title}
                              </h3>
                              <VerificationBadge
                                state={ver.state}
                                label={ver.label}
                                authorityLabel={ver.authorityLabel}
                              />
                            </div>
                            {entry.summary && (
                              <p className="text-sm text-muted-foreground">{entry.summary}</p>
                            )}
                            <ClinicalStatementsList statements={entry.statements} />
                            <RelatedDrugsBar
                              slugs={entry.relatedDrugSlugs}
                              publishedDrugs={publishedDrugs}
                              onSelectDrug={onSelectDrug}
                            />
                          </div>
                        );
                      })}
                    </section>
                  )}

                  {matchingDrugs.length > 0 && (
                    <section className="space-y-3">
                      <h2 className="font-display text-sm font-semibold text-foreground">
                        Medication-Specific {cat.label} Guidance ({matchingDrugs.length} Monographs)
                      </h2>
                      {matchingDrugs.map(({ drug, statements }) => {
                        const refs = statements.flatMap((s) => s.references || []);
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
                                  {drug.genericName}
                                </button>
                                <span className="ml-2 text-xs text-muted-foreground">
                                  {drug.drugClass}
                                </span>
                              </div>
                              <VerificationBadge
                                state={ver.state}
                                label={ver.label}
                                authorityLabel={ver.authorityLabel}
                              />
                            </div>
                            <ClinicalStatementsList statements={statements} />
                          </div>
                        );
                      })}
                    </section>
                  )}
                </>
              )}
            </TabsContent>
          );
        })}
      </Tabs>

      <MissingDataRiskNotice detail="Absence of special-population notes for a medication does not indicate safety in pregnancy, lactation, pediatric, geriatric, renal, or hepatic impairment populations." />
      <ClinicalDisclaimerBanner compact />
    </div>
  );
};

/* ============================================================================
   MODULE 10: MEDICAL COMORBIDITIES (ALL 15 CLINICAL CONDITIONS)
============================================================================ */
export const MedicalComorbiditiesModule: React.FC<{ onSelectDrug: (id: string) => void }> = ({
  onSelectDrug,
}) => {
  const { publishedDrugs, publishedEntries } = useClinical();
  const [selectedConditionId, setSelectedConditionId] = useState<string>('ckd');
  const [queryText, setQueryText] = useState('');

  const comorbidityEntries = useMemo(
    () => publishedEntries.filter((e) => e.moduleType === 'comorbidity'),
    [publishedEntries]
  );

  const conditionCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const cond of MEDICAL_COMORBIDITY_CONDITIONS) {
      const medHits = findMedicationsForComorbidity(publishedDrugs, cond).length;
      const entryHits = comorbidityEntries.filter((e) => {
        const hay = `${e.category || ''} ${e.title} ${e.summary}`.toLowerCase();
        return cond.keywords.some((kw) => hay.includes(kw));
      }).length;
      map.set(cond.id, medHits + entryHits);
    }
    return map;
  }, [publishedDrugs, comorbidityEntries]);

  const activeCondition = useMemo(
    () =>
      MEDICAL_COMORBIDITY_CONDITIONS.find((c) => c.id === selectedConditionId) ||
      MEDICAL_COMORBIDITY_CONDITIONS[0],
    [selectedConditionId]
  );

  const matchedDrugs = useMemo(
    () =>
      selectedConditionId === 'other_protocols'
        ? []
        : findMedicationsForComorbidity(publishedDrugs, activeCondition, queryText),
    [publishedDrugs, activeCondition, queryText, selectedConditionId]
  );

  const matchedEntries = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    const list =
      selectedConditionId === 'other_protocols'
        ? comorbidityEntries
        : comorbidityEntries.filter((e) => {
            const hay = `${e.category || ''} ${e.title} ${e.summary}`.toLowerCase();
            return activeCondition.keywords.some((kw) => hay.includes(kw));
          });
    if (!q) return list;
    return list.filter(
      (e) =>
        e.title.toLowerCase().includes(q) ||
        e.summary.toLowerCase().includes(q) ||
        e.statements.some((s) => s.text.toLowerCase().includes(q))
    );
  }, [comorbidityEntries, activeCondition, selectedConditionId, queryText]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
          Medical Comorbidity Explorer
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Cross-referenced psychotropic prescribing considerations across 15 medical comorbidity
          domains, dynamically sourced from published monograph organ-system, precaution, interaction,
          and monitoring fields.
        </p>
      </div>

      <div className="rounded-lg border border-amber-500/30 bg-amber-50/50 px-4 py-3 text-xs text-foreground dark:bg-amber-950/20">
        <span className="font-semibold text-amber-900 dark:text-amber-300">
          Clinical Governance Notice:{' '}
        </span>
        <span className="text-muted-foreground">
          PsychRx surfaces documented comorbidity risks, contraindications, and monitoring statements
          without assigning unreviewed &ldquo;safest&rdquo; or &ldquo;first-line&rdquo; comparative
          rankings.
        </span>
      </div>

      <div className="rounded-lg border border-border bg-card p-4 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="Filter medications or statements within selected comorbidity..."
              className="pl-9"
            />
          </div>
          <span className="text-xs text-muted-foreground tabular-nums">
            15 indexed comorbidity domains · {publishedDrugs.length} monographs searched
          </span>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {MEDICAL_COMORBIDITY_CONDITIONS.map((cond) => {
            const count = conditionCounts.get(cond.id) || 0;
            const active = selectedConditionId === cond.id;
            return (
              <button
                key={cond.id}
                type="button"
                onClick={() => setSelectedConditionId(cond.id)}
                className={`rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'border-teal-600 bg-teal-50/60 text-teal-800 dark:bg-teal-950/40 dark:text-teal-300'
                    : 'border-border bg-background text-foreground hover:bg-muted'
                }`}
              >
                {cond.label} <span className="font-mono opacity-75">({count})</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setSelectedConditionId('other_protocols')}
            className={`rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              selectedConditionId === 'other_protocols'
                ? 'border-teal-600 bg-teal-50/60 text-teal-800 dark:bg-teal-950/40 dark:text-teal-300'
                : 'border-border bg-background text-foreground hover:bg-muted'
            }`}
          >
            Independent Guidelines <span className="font-mono opacity-75">({comorbidityEntries.length})</span>
          </button>
        </div>
      </div>

      {matchedEntries.length === 0 && matchedDrugs.length === 0 ? (
        <ClinicalEmptyState
          title={
            selectedConditionId === 'other_protocols'
              ? 'No Independent Comorbidity Guidelines Published'
              : `No Referenced Matches for ${activeCondition.label}`
          }
          description={
            selectedConditionId === 'other_protocols'
              ? 'Import verified comorbidity guidelines (moduleType: "comorbidity") via the Admin Content Review Studio.'
              : `${NO_REFERENCED_DATA_MESSAGE} No published monographs or independent guidelines currently match ${activeCondition.label}${queryText ? ` with "${queryText}"` : ''}.`
          }
        />
      ) : (
        <div className="space-y-5">
          {matchedEntries.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-display text-sm font-semibold text-foreground">
                Independent Comorbidity Protocols ({matchedEntries.length})
              </h2>
              {matchedEntries.map((entry) => {
                const refs = [
                  ...(entry.references || []),
                  ...(entry.statements || []).flatMap((s) => s.references || []),
                ];
                const ver = evaluateVerificationSummary(refs, entry);
                return (
                  <div
                    key={entry.id}
                    className="rounded-lg border border-border bg-card p-5 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <h3 className="font-display text-base font-semibold text-foreground">
                        {entry.title}
                      </h3>
                      <VerificationBadge
                        state={ver.state}
                        label={ver.label}
                        authorityLabel={ver.authorityLabel}
                      />
                    </div>
                    {entry.summary && (
                      <p className="text-sm text-muted-foreground">{entry.summary}</p>
                    )}
                    <ClinicalStatementsList statements={entry.statements} />
                    <RelatedDrugsBar
                      slugs={entry.relatedDrugSlugs}
                      publishedDrugs={publishedDrugs}
                      onSelectDrug={onSelectDrug}
                    />
                  </div>
                );
              })}
            </section>
          )}

          {matchedDrugs.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-display text-sm font-semibold text-foreground">
                {activeCondition.label} — Matched Monograph Statements ({matchedDrugs.length}{' '}
                Medications)
              </h2>
              {matchedDrugs.map(({ drug, matchedStatements }) => {
                const refs = matchedStatements.flatMap((s) => s.references || []);
                const ver = evaluateVerificationSummary(refs, drug);
                const distinctSections = Array.from(
                  new Set(matchedStatements.map((s) => s.sourceSection))
                );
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
                          {drug.genericName}
                        </button>
                        <span className="ml-2 text-xs text-muted-foreground">{drug.drugClass}</span>
                        <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                          Source sections: {distinctSections.join(', ')}
                        </p>
                      </div>
                      <VerificationBadge
                        state={ver.state}
                        label={ver.label}
                        authorityLabel={ver.authorityLabel}
                      />
                    </div>
                    <ClinicalStatementsList statements={matchedStatements} />
                  </div>
                );
              })}
            </section>
          )}
        </div>
      )}

      <MissingDataRiskNotice detail="Unlisted organ impairment or comorbidity guidance does not imply that dose adjustment is unnecessary or that a medication is safe." />
      <ClinicalDisclaimerBanner compact />
    </div>
  );
};

/* ============================================================================
   MODULE 11: MEDICATION MONITORING (STRUCTURED PATHWAYS + PRINT CHECKLIST)
============================================================================ */
export const MedicationMonitoringModule: React.FC<{ onSelectDrug: (id: string) => void }> = ({
  onSelectDrug,
}) => {
  const { publishedDrugs, publishedEntries } = useClinical();
  const [queryText, setQueryText] = useState('');
  const [activeCohort, setActiveCohort] = useState<MonitoringPriorityCohort>('all');

  const protocols = useMemo(
    () => publishedEntries.filter((e) => e.moduleType === 'monitoring_protocol'),
    [publishedEntries]
  );

  const structuredPathways = useMemo(
    () => extractStructuredMonitoringPathways(publishedDrugs),
    [publishedDrugs]
  );

  const q = queryText.trim().toLowerCase();

  const filteredProtocols = useMemo(
    () =>
      !q
        ? protocols
        : protocols.filter(
            (e) =>
              e.title.toLowerCase().includes(q) ||
              e.summary.toLowerCase().includes(q) ||
              e.relatedDrugSlugs.some((s) => s.toLowerCase().includes(q)) ||
              e.statements.some((s) => s.text.toLowerCase().includes(q))
          ),
    [protocols, q]
  );

  const filteredPathways = useMemo(
    () =>
      structuredPathways.filter((pw) => {
        if (activeCohort !== 'all' && !pw.cohorts.includes(activeCohort)) return false;
        if (!q) return true;
        return (
          pw.drug.genericName.toLowerCase().includes(q) ||
          pw.drug.drugClass.toLowerCase().includes(q) ||
          pw.baselineInvestigations.some((s) => s.text.toLowerCase().includes(q)) ||
          pw.followUpInvestigations.some((s) => s.text.toLowerCase().includes(q)) ||
          pw.warningSigns.some((s) => s.text.toLowerCase().includes(q))
        );
      }),
    [structuredPathways, activeCohort, q]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
            Medication Monitoring & Safety Surveillance
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Structured baseline investigations, follow-up intervals, serum concentration surveillance,
            action thresholds, and special-population modifications sourced from published monographs.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => window.print()}
          className="no-print shrink-0"
        >
          <Printer className="h-3.5 w-3.5" />
          Print Checklist
        </Button>
      </div>

      {/* Priority Cohort Filters + Search */}
      <div className="no-print rounded-lg border border-border bg-card p-4 space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="Search medication, lab test (CBC, ECG, lipids, serum level)..."
              className="pl-9"
            />
          </div>
          <p className="text-xs text-muted-foreground tabular-nums">
            {filteredProtocols.length} independent protocols · {filteredPathways.length} structured
            medication pathways
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {MONITORING_PRIORITY_COHORTS.map((cohort) => {
            const count =
              cohort.id === 'all'
                ? structuredPathways.length
                : structuredPathways.filter((pw) => pw.cohorts.includes(cohort.id)).length;
            const active = activeCohort === cohort.id;
            return (
              <button
                key={cohort.id}
                type="button"
                onClick={() => setActiveCohort(cohort.id)}
                className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'border-teal-600 bg-teal-50/60 text-teal-800 dark:bg-teal-950/40 dark:text-teal-300'
                    : 'border-border bg-background text-foreground hover:bg-muted'
                }`}
              >
                {cohort.label} <span className="font-mono opacity-75">({count})</span>
              </button>
            );
          })}
        </div>
      </div>

      {protocols.length === 0 && structuredPathways.length === 0 ? (
        <ClinicalEmptyState
          title="No Verified Monitoring Protocols Published"
          description="Publish drug monographs with baselineMonitoring/followUpMonitoring statements or import dedicated monitoring_protocol records to populate this schedule explorer."
        />
      ) : (
        <div className="space-y-6">
          {filteredProtocols.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-display text-sm font-semibold text-foreground">
                Independent Clinical Monitoring Protocols
              </h2>
              {filteredProtocols.map((entry) => {
                const refs = [
                  ...(entry.references || []),
                  ...(entry.statements || []).flatMap((s) => s.references || []),
                ];
                const ver = evaluateVerificationSummary(refs, entry);
                return (
                  <div
                    key={entry.id}
                    className="rounded-lg border border-border bg-card p-5 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <h3 className="font-display text-base font-semibold text-foreground">
                        {entry.title}
                      </h3>
                      <VerificationBadge
                        state={ver.state}
                        label={ver.label}
                        authorityLabel={ver.authorityLabel}
                      />
                    </div>
                    {entry.summary && (
                      <p className="text-sm text-muted-foreground">{entry.summary}</p>
                    )}
                    <ClinicalStatementsList statements={entry.statements} />
                    <RelatedDrugsBar
                      slugs={entry.relatedDrugSlugs}
                      publishedDrugs={publishedDrugs}
                      onSelectDrug={onSelectDrug}
                    />
                  </div>
                );
              })}
            </section>
          )}

          {filteredPathways.length > 0 && (
            <section className="space-y-4">
              <h2 className="font-display text-sm font-semibold text-foreground">
                Medication-Specific Structured Monitoring Pathways ({filteredPathways.length})
              </h2>
              {filteredPathways.map((pw) => (
                <div
                  key={pw.drug.id}
                  className="rounded-lg border border-border bg-card p-5 space-y-4 print-break-inside-avoid"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border pb-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onSelectDrug(pw.drug.id)}
                          className="font-display text-base font-semibold text-foreground hover:text-teal-700 dark:hover:text-teal-400 cursor-pointer"
                        >
                          {pw.drug.genericName}
                        </button>
                        <span className="text-xs text-muted-foreground">{pw.drug.drugClass}</span>
                      </div>
                      <p className="mt-1 text-xs font-medium text-teal-700 dark:text-teal-400">
                        {pw.authorityLabel}
                      </p>
                    </div>
                    <VerificationBadge
                      state={pw.verification.state}
                      label={pw.verification.label}
                      authorityLabel={pw.verification.authorityLabel}
                    />
                  </div>

                  {/* Extracted Intervals & Serum Concentration Surveillance */}
                  {(pw.explicitIntervalsFound.length > 0 ||
                    pw.serumConcentrationMonitoring.length > 0) && (
                    <div className="grid gap-3 md:grid-cols-2 rounded-md border border-border bg-muted/20 p-3 text-xs">
                      <div>
                        <p className="font-semibold text-foreground">
                          Documented Monitoring Intervals
                        </p>
                        <p className="mt-1 text-muted-foreground">
                          {pw.explicitIntervalsFound.length > 0
                            ? pw.explicitIntervalsFound.join(' · ')
                            : 'See full baseline/follow-up statements below'}
                        </p>
                      </div>
                      <div>
                        <p className="font-semibold text-foreground">
                          Serum / Plasma Concentration Monitoring
                        </p>
                        <p className="mt-1 text-muted-foreground">
                          {pw.serumConcentrationMonitoring.length > 0
                            ? pw.serumConcentrationMonitoring[0]
                            : 'Not specified in structured monitoring statements'}
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Baseline vs Follow-up */}
                  <div className="grid gap-4 lg:grid-cols-2">
                    <div className="space-y-2">
                      <h3 className="text-xs font-semibold text-muted-foreground">
                        Baseline Investigations
                      </h3>
                      <ClinicalStatementsList statements={pw.baselineInvestigations} />
                    </div>
                    <div className="space-y-2">
                      <h3 className="text-xs font-semibold text-muted-foreground">
                        Follow-Up Investigations
                      </h3>
                      <ClinicalStatementsList statements={pw.followUpInvestigations} />
                    </div>
                  </div>

                  {/* Action Thresholds, Warning Signs, Special Population Modifications */}
                  {(pw.actionThresholdsFound.length > 0 ||
                    pw.warningSigns.length > 0 ||
                    pw.specialPopulationModifications.length > 0) && (
                    <div className="grid gap-4 border-t border-border pt-3 lg:grid-cols-3 text-xs">
                      <div className="space-y-1.5">
                        <h4 className="font-semibold text-foreground flex items-center gap-1.5">
                          <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                          Source-Supported Action Thresholds
                        </h4>
                        {pw.actionThresholdsFound.length === 0 ? (
                          <p className="text-muted-foreground italic">{NO_REFERENCED_DATA_MESSAGE}</p>
                        ) : (
                          <ul className="space-y-1 text-muted-foreground list-disc pl-4">
                            {pw.actionThresholdsFound.map((t, i) => (
                              <li key={i}>{t}</li>
                            ))}
                          </ul>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <h4 className="font-semibold text-foreground flex items-center gap-1.5">
                          <ShieldAlert className="h-3.5 w-3.5 text-red-600" />
                          Serious Warning Signs
                        </h4>
                        {pw.warningSigns.length === 0 ? (
                          <p className="text-muted-foreground italic">{NO_REFERENCED_DATA_MESSAGE}</p>
                        ) : (
                          <ul className="space-y-1 text-muted-foreground list-disc pl-4">
                            {pw.warningSigns.map((ws) => (
                              <li key={ws.id}>
                                {ws.label ? `${ws.label}: ` : ''}
                                {ws.text}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <h4 className="font-semibold text-foreground flex items-center gap-1.5">
                          <Activity className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" />
                          Special Population Modifications
                        </h4>
                        {pw.specialPopulationModifications.length === 0 ? (
                          <p className="text-muted-foreground italic">{NO_REFERENCED_DATA_MESSAGE}</p>
                        ) : (
                          <ul className="space-y-1 text-muted-foreground list-disc pl-4">
                            {pw.specialPopulationModifications.map((mod, i) => (
                              <li key={i}>{mod}</li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </section>
          )}

          {filteredProtocols.length === 0 && filteredPathways.length === 0 && (
            <div className="rounded-lg border border-border bg-card p-6 text-center text-sm text-muted-foreground">
              {VERIFIED_DATA_UNAVAILABLE_MESSAGE} No monitoring records match the selected cohort or
              search "{queryText}".
            </div>
          )}
        </div>
      )}

      <MissingDataRiskNotice detail="Unlisted monitoring parameters do not waive baseline or ongoing clinical and laboratory surveillance." />
      <ClinicalDisclaimerBanner compact />
    </div>
  );
};

/* ============================================================================
   MODULE 12: ADVERSE-EFFECT MANAGEMENT (16 INDEXED EFFECTS + REVERSE LOOKUP)
============================================================================ */
export const AdverseEffectsModule: React.FC<{ onSelectDrug: (id: string) => void }> = ({
  onSelectDrug,
}) => {
  const { publishedDrugs, publishedEntries } = useClinical();
  const [queryText, setQueryText] = useState('');
  const [selectedEffectId, setSelectedEffectId] = useState<string>('ALL');
  const [scopeFilter, setScopeFilter] = useState<'all' | 'serious' | 'common'>('all');

  const entries = useMemo(
    () => publishedEntries.filter((e) => e.moduleType === 'adverse_effect'),
    [publishedEntries]
  );

  const selectedEffectTerm = useMemo(
    () => ADVERSE_EFFECT_INDEX_TERMS.find((t) => t.id === selectedEffectId) || null,
    [selectedEffectId]
  );

  const drugsWithAe = useMemo(
    () =>
      publishedDrugs.filter(
        (d) =>
          (d.commonAdverseEffects?.length || 0) > 0 || (d.seriousAdverseEffects?.length || 0) > 0
      ),
    [publishedDrugs]
  );

  const effectMatchCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const term of ADVERSE_EFFECT_INDEX_TERMS) {
      const hitCount = drugsWithAe.filter((d) => {
        const hay = [...(d.seriousAdverseEffects || []), ...(d.commonAdverseEffects || [])]
          .map((s) => `${s.label || ''} ${s.text}`)
          .join(' ')
          .toLowerCase();
        return term.keywords.some((kw) => hay.includes(kw));
      }).length;
      counts.set(term.id, hitCount);
    }
    return counts;
  }, [drugsWithAe]);

  const q = queryText.trim().toLowerCase();

  const filteredEntries = useMemo(
    () =>
      entries.filter((e) => {
        const hay = `${e.title} ${e.summary} ${e.category || ''} ${e.statements
          .map((s) => s.text)
          .join(' ')}`.toLowerCase();
        if (selectedEffectTerm && !selectedEffectTerm.keywords.some((kw) => hay.includes(kw))) {
          return false;
        }
        if (!q) return true;
        return (
          hay.includes(q) ||
          e.relatedDrugSlugs.some((s) => s.toLowerCase().includes(q))
        );
      }),
    [entries, selectedEffectTerm, q]
  );

  const filteredDrugs = useMemo(() => {
    return drugsWithAe
      .map((drug) => {
        let serious = drug.seriousAdverseEffects || [];
        let common = drug.commonAdverseEffects || [];

        if (selectedEffectTerm) {
          serious = serious.filter((s) =>
            selectedEffectTerm.keywords.some((kw) =>
              `${s.label || ''} ${s.text}`.toLowerCase().includes(kw)
            )
          );
          common = common.filter((s) =>
            selectedEffectTerm.keywords.some((kw) =>
              `${s.label || ''} ${s.text}`.toLowerCase().includes(kw)
            )
          );
        }

        if (scopeFilter === 'serious') common = [];
        if (scopeFilter === 'common') serious = [];

        return { drug, serious, common };
      })
      .filter(({ drug, serious, common }) => {
        if (serious.length === 0 && common.length === 0) return false;
        if (!q) return true;
        return (
          drug.genericName.toLowerCase().includes(q) ||
          drug.drugClass.toLowerCase().includes(q) ||
          serious.some((s) => s.text.toLowerCase().includes(q)) ||
          common.some((s) => s.text.toLowerCase().includes(q))
        );
      });
  }, [drugsWithAe, selectedEffectTerm, scopeFilter, q]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
          Adverse-Effect Reverse Index & Management
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Reverse-search psychotropic medications across 16 clinical adverse-effect domains with
          strict separation between Common and Serious/Boxed reactions. Unverified numerical
          incidence rates are never synthesized.
        </p>
      </div>

      <div className="rounded-lg border border-border bg-card p-4 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="Search medication or adverse effect (e.g., akathisia, agranulocytosis, QTc)..."
              className="pl-9"
            />
          </div>
          <div className="flex items-center gap-1 rounded-md bg-muted p-1">
            {(
              [
                { id: 'all', label: 'All Effects' },
                { id: 'serious', label: 'Serious Only' },
                { id: 'common', label: 'Common Only' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setScopeFilter(opt.id)}
                className={`rounded px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  scopeFilter === opt.id
                    ? 'bg-card text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedEffectId('ALL')}
            className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
              selectedEffectId === 'ALL'
                ? 'border-teal-600 bg-teal-50/60 text-teal-800 dark:bg-teal-950/40 dark:text-teal-300'
                : 'border-border bg-background text-foreground hover:bg-muted'
            }`}
          >
            All Domains <span className="font-mono opacity-75">({drugsWithAe.length})</span>
          </button>
          {ADVERSE_EFFECT_INDEX_TERMS.map((term) => {
            const count = effectMatchCounts.get(term.id) || 0;
            const active = selectedEffectId === term.id;
            return (
              <button
                key={term.id}
                type="button"
                onClick={() => setSelectedEffectId(term.id)}
                className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'border-teal-600 bg-teal-50/60 text-teal-800 dark:bg-teal-950/40 dark:text-teal-300'
                    : 'border-border bg-background text-foreground hover:bg-muted'
                }`}
              >
                {term.label} <span className="font-mono opacity-75">({count})</span>
              </button>
            );
          })}
        </div>
      </div>

      {entries.length === 0 && drugsWithAe.length === 0 ? (
        <ClinicalEmptyState
          title="Adverse-Effect Reference Empty"
          description="Import verified adverse_effect guidance entries or publish drug monographs with adverse effect fields to populate this module."
        />
      ) : (
        <div className="space-y-6">
          {filteredEntries.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-display text-sm font-semibold text-foreground">
                Verified Adverse-Effect Management Protocols
              </h2>
              {filteredEntries.map((entry) => {
                const isVerified = isClinicalEntryClinicallyVerified(entry);
                const refs = [
                  ...(entry.references || []),
                  ...(entry.statements || []).flatMap((s) => s.references || []),
                ];
                const ver = evaluateVerificationSummary(refs, entry);
                return (
                  <div
                    key={entry.id}
                    className="rounded-lg border border-border bg-card p-5 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <h3 className="font-display text-base font-semibold text-foreground">
                        {entry.title}
                      </h3>
                      <VerificationBadge
                        state={ver.state}
                        label={ver.label}
                        authorityLabel={ver.authorityLabel}
                      />
                    </div>
                    {!isVerified ? (
                      <p className="text-xs text-amber-700 dark:text-amber-300">
                        <ShieldCheck className="mr-1 inline h-3.5 w-3.5" />
                        Management protocol requires completed nested citation sign-off before
                        clinical recommendations display as verified.
                      </p>
                    ) : (
                      <>
                        {entry.summary && (
                          <p className="text-sm text-muted-foreground">{entry.summary}</p>
                        )}
                        <ClinicalStatementsList statements={entry.statements} />
                        <RelatedDrugsBar
                          slugs={entry.relatedDrugSlugs}
                          publishedDrugs={publishedDrugs}
                          onSelectDrug={onSelectDrug}
                        />
                      </>
                    )}
                  </div>
                );
              })}
            </section>
          )}

          {filteredDrugs.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-display text-sm font-semibold text-foreground">
                Medication Adverse-Effect Profiles ({filteredDrugs.length} Monographs)
              </h2>
              {filteredDrugs.map(({ drug, serious, common }) => {
                const refs = [...serious, ...common].flatMap((s) => s.references || []);
                const ver = evaluateVerificationSummary(refs, drug);
                return (
                  <div
                    key={drug.id}
                    className="rounded-lg border border-border bg-card p-5 space-y-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <button
                          type="button"
                          onClick={() => onSelectDrug(drug.id)}
                          className="font-display text-base font-semibold text-foreground hover:text-teal-700 dark:hover:text-teal-400 cursor-pointer"
                        >
                          {drug.genericName}
                        </button>
                        <span className="ml-2 text-xs text-muted-foreground">{drug.drugClass}</span>
                      </div>
                      <VerificationBadge
                        state={ver.state}
                        label={ver.label}
                        authorityLabel={ver.authorityLabel}
                      />
                    </div>
                    <div
                      className={`grid gap-4 ${
                        scopeFilter === 'all' ? 'lg:grid-cols-2' : 'grid-cols-1'
                      }`}
                    >
                      {scopeFilter !== 'serious' && (
                        <div className="space-y-2">
                          <h3 className="text-xs font-semibold text-muted-foreground">
                            Common Adverse Effects ({common.length})
                          </h3>
                          <ClinicalStatementsList statements={common} />
                        </div>
                      )}
                      {scopeFilter !== 'common' && (
                        <div className="space-y-2">
                          <h3 className="text-xs font-semibold text-red-700 dark:text-red-400">
                            Serious / Safety-Critical Adverse Effects ({serious.length})
                          </h3>
                          <ClinicalStatementsList statements={serious} />
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </section>
          )}

          {filteredEntries.length === 0 && filteredDrugs.length === 0 && (
            <div className="rounded-lg border border-border bg-card p-6 text-center text-sm text-muted-foreground">
              {VERIFIED_DATA_UNAVAILABLE_MESSAGE} No adverse-effect records match the current filter.
            </div>
          )}
        </div>
      )}

      <MissingDataRiskNotice detail="Absence of a listed adverse effect does not rule out rare or serious idiosyncratic reactions, nor does PsychRx assign unverified incidence percentages." />
      <ClinicalDisclaimerBanner compact />
    </div>
  );
};
