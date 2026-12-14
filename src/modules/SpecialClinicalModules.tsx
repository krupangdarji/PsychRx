import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import {
  ClinicalDisclaimerBanner,
  ClinicalEmptyState,
  ClinicalStatementsList,
  MissingDataRiskNotice,
  RelatedDrugsBar,
} from '@/src/components/clinical/ClinicalShared';
import { Input } from '@/src/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/src/components/ui/tabs';
import { useClinical } from '@/src/context/ClinicalContext';
import { VERIFIED_DATA_UNAVAILABLE_MESSAGE } from '@/src/data/permittedTextbooks';
import type { MonographStatementFieldKey } from '@/src/types/clinical';

/* ============================================================================
   MODULE 9: SPECIAL POPULATION PRESCRIBING
============================================================================ */
const POPULATION_TABS: Array<{
  key: MonographStatementFieldKey;
  label: string;
  categoryMatch: string;
}> = [
  { key: 'pregnancyAndLactation', label: 'Pregnancy & Lactation', categoryMatch: 'pregnan' },
  { key: 'pediatricConsiderations', label: 'Pediatric', categoryMatch: 'pediatric' },
  { key: 'geriatricConsiderations', label: 'Geriatric', categoryMatch: 'geriatric' },
];

export const SpecialPopulationsModule: React.FC<{ onSelectDrug: (id: string) => void }> = ({
  onSelectDrug,
}) => {
  const { publishedDrugs, publishedEntries } = useClinical();
  const [activeTab, setActiveTab] = useState<MonographStatementFieldKey>('pregnancyAndLactation');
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
          Aggregated textbook prescribing guidance across pregnancy, lactation, pediatric, and
          geriatric domains, dynamically sourced from published monographs and special-population
          protocols.
        </p>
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

      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as MonographStatementFieldKey)}>
        <TabsList className="w-full justify-start overflow-x-auto">
          {POPULATION_TABS.map((t) => {
            const drugCount = publishedDrugs.filter((d) => (d[t.key]?.length || 0) > 0).length;
            const entryCount = popEntries.filter((e) =>
              `${e.category || ''} ${e.title}`.toLowerCase().includes(t.categoryMatch)
            ).length;
            return (
              <TabsTrigger key={t.key} value={t.key}>
                {t.label} ({drugCount + entryCount})
              </TabsTrigger>
            );
          })}
        </TabsList>

        {POPULATION_TABS.map((tab) => {
          const allTabDrugs = publishedDrugs.filter((d) => (d[tab.key]?.length || 0) > 0);
          const allTabEntries = popEntries.filter((e) => {
            const hay = `${e.category || ''} ${e.title}`.toLowerCase();
            if (hay.includes(tab.categoryMatch)) return true;
            // Include uncategorized general special-population protocols under Pregnancy/first tab if no specific keyword matches any tab
            const matchesAny = POPULATION_TABS.some((other) => hay.includes(other.categoryMatch));
            return !matchesAny && tab.key === 'pregnancyAndLactation';
          });

          const matchingDrugs = !q
            ? allTabDrugs
            : allTabDrugs.filter(
                (d) =>
                  d.genericName.toLowerCase().includes(q) ||
                  d.drugClass.toLowerCase().includes(q) ||
                  d[tab.key].some((s) => s.text.toLowerCase().includes(q))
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
            <TabsContent key={tab.key} value={tab.key} className="space-y-5">
              {allTabDrugs.length === 0 && allTabEntries.length === 0 ? (
                <ClinicalEmptyState
                  title={`${tab.label} Prescribing Reference Empty`}
                  description={`No verified ${tab.label.toLowerCase()} guidance is published yet. Populating the corresponding monograph fields or importing special_population records will populate this view automatically.`}
                />
              ) : matchingDrugs.length === 0 && matchingEntries.length === 0 ? (
                <div className="rounded-lg border border-border bg-card p-6 text-center text-sm text-muted-foreground">
                  {VERIFIED_DATA_UNAVAILABLE_MESSAGE} No {tab.label.toLowerCase()} entries match "
                  {queryText}".
                </div>
              ) : (
                <>
                  {matchingEntries.length > 0 && (
                    <section className="space-y-3">
                      <h2 className="font-display text-sm font-semibold text-foreground">
                        Independent Special-Population Protocols
                      </h2>
                      {matchingEntries.map((entry) => (
                        <div
                          key={entry.id}
                          className="rounded-lg border border-border bg-card p-5 space-y-3"
                        >
                          <h3 className="font-display text-base font-semibold text-foreground">
                            {entry.title}
                          </h3>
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
                      ))}
                    </section>
                  )}

                  {matchingDrugs.length > 0 && (
                    <section className="space-y-3">
                      <h2 className="font-display text-sm font-semibold text-foreground">
                        Medication-Specific {tab.label} Guidance (From Published Monographs)
                      </h2>
                      {matchingDrugs.map((drug) => (
                        <div
                          key={drug.id}
                          className="rounded-lg border border-border bg-card p-5 space-y-3"
                        >
                          <div className="flex items-baseline justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => onSelectDrug(drug.id)}
                              className="font-display text-base font-semibold text-foreground hover:text-teal-700 dark:hover:text-teal-400 cursor-pointer"
                            >
                              {drug.genericName}
                            </button>
                            <span className="text-xs text-muted-foreground">{drug.drugClass}</span>
                          </div>
                          <ClinicalStatementsList statements={drug[tab.key]} />
                        </div>
                      ))}
                    </section>
                  )}
                </>
              )}
            </TabsContent>
          );
        })}
      </Tabs>

      <MissingDataRiskNotice detail="Absence of special-population notes for a medication does not indicate safety in pregnancy, lactation, pediatric, or geriatric patients." />
      <ClinicalDisclaimerBanner compact />
    </div>
  );
};

/* ============================================================================
   MODULE 10: MEDICAL COMORBIDITIES
============================================================================ */
const COMORBIDITY_TABS: Array<{
  key: MonographStatementFieldKey;
  label: string;
  categoryMatch: string[];
}> = [
  { key: 'renalImpairment', label: 'Renal Impairment', categoryMatch: ['renal', 'kidney'] },
  { key: 'hepaticImpairment', label: 'Hepatic Impairment', categoryMatch: ['hepatic', 'liver'] },
  {
    key: 'cardiacConsiderations',
    label: 'Cardiac Considerations',
    categoryMatch: ['cardiac', 'cardio', 'qtc', 'heart'],
  },
  {
    key: 'seizureConsiderations',
    label: 'Seizure Considerations',
    categoryMatch: ['seizure', 'epilep', 'neurolog'],
  },
];

export const MedicalComorbiditiesModule: React.FC<{ onSelectDrug: (id: string) => void }> = ({
  onSelectDrug,
}) => {
  const { publishedDrugs, publishedEntries } = useClinical();
  const [activeTab, setActiveTab] = useState<string>('renalImpairment');
  const [queryText, setQueryText] = useState('');

  const comorbidityEntries = useMemo(
    () => publishedEntries.filter((e) => e.moduleType === 'comorbidity'),
    [publishedEntries]
  );

  // Any comorbidity entries that don't specifically match the 4 organ-system keywords (e.g., diabetes, metabolic, respiratory)
  const generalComorbidityEntries = useMemo(
    () =>
      comorbidityEntries.filter((e) => {
        const hay = `${e.category || ''} ${e.title}`.toLowerCase();
        return !COMORBIDITY_TABS.some((tab) =>
          tab.categoryMatch.some((kw) => hay.includes(kw))
        );
      }),
    [comorbidityEntries]
  );

  const q = queryText.trim().toLowerCase();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
          Medical Comorbidities
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Psychotropic prescribing guidance across renal, hepatic, cardiac, seizure, and general
          physical health comorbidities, dynamically populated from published drug monographs and
          independent comorbidity guidelines.
        </p>
      </div>

      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={queryText}
          onChange={(e) => setQueryText(e.target.value)}
          placeholder="Filter medications, organ impairment, QTc, or comorbidity notes..."
          className="pl-9"
        />
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="w-full justify-start overflow-x-auto">
          {COMORBIDITY_TABS.map((tab) => {
            const drugCount = publishedDrugs.filter((d) => (d[tab.key]?.length || 0) > 0).length;
            const entryCount = comorbidityEntries.filter((e) => {
              const hay = `${e.category || ''} ${e.title}`.toLowerCase();
              return tab.categoryMatch.some((kw) => hay.includes(kw));
            }).length;
            return (
              <TabsTrigger key={tab.key} value={tab.key}>
                {tab.label} ({drugCount + entryCount})
              </TabsTrigger>
            );
          })}
          <TabsTrigger value="general_protocols">
            Other Physical Health ({generalComorbidityEntries.length})
          </TabsTrigger>
        </TabsList>

        {COMORBIDITY_TABS.map((tab) => {
          const allTabDrugs = publishedDrugs.filter((d) => (d[tab.key]?.length || 0) > 0);
          const allTabEntries = comorbidityEntries.filter((e) => {
            const hay = `${e.category || ''} ${e.title}`.toLowerCase();
            return tab.categoryMatch.some((kw) => hay.includes(kw));
          });

          const matchingDrugs = !q
            ? allTabDrugs
            : allTabDrugs.filter(
                (d) =>
                  d.genericName.toLowerCase().includes(q) ||
                  d.drugClass.toLowerCase().includes(q) ||
                  d[tab.key].some((s) => s.text.toLowerCase().includes(q))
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
            <TabsContent key={tab.key} value={tab.key} className="space-y-5">
              {allTabDrugs.length === 0 && allTabEntries.length === 0 ? (
                <ClinicalEmptyState
                  title={`${tab.label} Reference Empty`}
                  description={`No verified ${tab.label.toLowerCase()} guidance is published yet. Populating monograph ${tab.key} fields or importing comorbidity records will populate this view automatically.`}
                />
              ) : matchingDrugs.length === 0 && matchingEntries.length === 0 ? (
                <div className="rounded-lg border border-border bg-card p-6 text-center text-sm text-muted-foreground">
                  {VERIFIED_DATA_UNAVAILABLE_MESSAGE} No {tab.label.toLowerCase()} records match "
                  {queryText}".
                </div>
              ) : (
                <>
                  {matchingEntries.length > 0 && (
                    <section className="space-y-3">
                      <h2 className="font-display text-sm font-semibold text-foreground">
                        Independent Comorbidity Guidelines
                      </h2>
                      {matchingEntries.map((entry) => (
                        <div
                          key={entry.id}
                          className="rounded-lg border border-border bg-card p-5 space-y-3"
                        >
                          <div className="flex flex-wrap items-baseline justify-between gap-2">
                            <h3 className="font-display text-base font-semibold text-foreground">
                              {entry.title}
                            </h3>
                            <span className="text-xs text-muted-foreground">
                              {entry.category || tab.label}
                            </span>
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
                      ))}
                    </section>
                  )}

                  {matchingDrugs.length > 0 && (
                    <section className="space-y-3">
                      <h2 className="font-display text-sm font-semibold text-foreground">
                        Medication-Specific {tab.label} Guidance (From Published Monographs)
                      </h2>
                      {matchingDrugs.map((drug) => (
                        <div
                          key={drug.id}
                          className="rounded-lg border border-border bg-card p-5 space-y-3"
                        >
                          <div className="flex items-baseline justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => onSelectDrug(drug.id)}
                              className="font-display text-base font-semibold text-foreground hover:text-teal-700 dark:hover:text-teal-400 cursor-pointer"
                            >
                              {drug.genericName}
                            </button>
                            <span className="text-xs text-muted-foreground">{drug.drugClass}</span>
                          </div>
                          <ClinicalStatementsList statements={drug[tab.key]} />
                        </div>
                      ))}
                    </section>
                  )}
                </>
              )}
            </TabsContent>
          );
        })}

        <TabsContent value="general_protocols" className="space-y-4">
          {generalComorbidityEntries.length === 0 ? (
            <ClinicalEmptyState
              title="Additional Physical Health Protocols Awaiting Verification"
              description="Import verified comorbidity entries (moduleType: 'comorbidity') for conditions such as diabetes, dyslipidemia, endocrine, or respiratory disease from approved textbooks such as The Maudsley Practice Guidelines for Physical Health Conditions in Psychiatry."
            />
          ) : (
            <div className="space-y-4">
              {generalComorbidityEntries
                .filter(
                  (e) =>
                    !q ||
                    e.title.toLowerCase().includes(q) ||
                    e.summary.toLowerCase().includes(q) ||
                    e.statements.some((s) => s.text.toLowerCase().includes(q))
                )
                .map((entry) => (
                  <div
                    key={entry.id}
                    className="rounded-lg border border-border bg-card p-5 space-y-3"
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h2 className="font-display text-base font-semibold text-foreground">
                        {entry.title}
                      </h2>
                      <span className="text-xs text-muted-foreground">
                        {entry.category || 'Physical Health'}
                      </span>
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
                ))}
            </div>
          )}
        </TabsContent>
      </Tabs>

      <MissingDataRiskNotice detail="Unlisted organ impairment or comorbidity guidance does not imply that dose adjustment is unnecessary." />
      <ClinicalDisclaimerBanner compact />
    </div>
  );
};

/* ============================================================================
   MODULE 11: MEDICATION MONITORING
============================================================================ */
export const MedicationMonitoringModule: React.FC<{ onSelectDrug: (id: string) => void }> = ({
  onSelectDrug,
}) => {
  const { publishedDrugs, publishedEntries } = useClinical();
  const [queryText, setQueryText] = useState('');

  const protocols = useMemo(
    () => publishedEntries.filter((e) => e.moduleType === 'monitoring_protocol'),
    [publishedEntries]
  );
  const drugsWithMonitoring = useMemo(
    () =>
      publishedDrugs.filter(
        (d) => (d.baselineMonitoring?.length || 0) > 0 || (d.followUpMonitoring?.length || 0) > 0
      ),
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

  const filteredDrugs = useMemo(
    () =>
      !q
        ? drugsWithMonitoring
        : drugsWithMonitoring.filter(
            (d) =>
              d.genericName.toLowerCase().includes(q) ||
              d.drugClass.toLowerCase().includes(q) ||
              d.baselineMonitoring.some((s) => s.text.toLowerCase().includes(q)) ||
              d.followUpMonitoring.some((s) => s.text.toLowerCase().includes(q))
          ),
    [drugsWithMonitoring, q]
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
          Medication Monitoring
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Baseline laboratory investigations, ECG parameters, metabolic tracking, and follow-up
          monitoring schedules dynamically aggregated from published monographs and clinical
          monitoring protocols.
        </p>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="Search medication, lab test (CBC, ECG, lipids, prolactin)..."
            className="pl-9"
          />
        </div>
        <p className="text-xs text-muted-foreground tabular-nums">
          {filteredProtocols.length} independent{' '}
          {filteredProtocols.length === 1 ? 'protocol' : 'protocols'} · {filteredDrugs.length}{' '}
          monograph {filteredDrugs.length === 1 ? 'schedule' : 'schedules'}
        </p>
      </div>

      {protocols.length === 0 && drugsWithMonitoring.length === 0 ? (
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
              {filteredProtocols.map((entry) => (
                <div key={entry.id} className="rounded-lg border border-border bg-card p-5 space-y-3">
                  <h3 className="font-display text-base font-semibold text-foreground">
                    {entry.title}
                  </h3>
                  {entry.summary && <p className="text-sm text-muted-foreground">{entry.summary}</p>}
                  <ClinicalStatementsList statements={entry.statements} />
                  <RelatedDrugsBar
                    slugs={entry.relatedDrugSlugs}
                    publishedDrugs={publishedDrugs}
                    onSelectDrug={onSelectDrug}
                  />
                </div>
              ))}
            </section>
          )}

          {filteredDrugs.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-display text-sm font-semibold text-foreground">
                Medication-Specific Baseline & Follow-Up Monitoring (From Published Monographs)
              </h2>
              {filteredDrugs.map((drug) => (
                <div key={drug.id} className="rounded-lg border border-border bg-card p-5 space-y-4">
                  <div className="flex items-baseline justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectDrug(drug.id)}
                      className="font-display text-base font-semibold text-foreground hover:text-teal-700 dark:hover:text-teal-400 cursor-pointer"
                    >
                      {drug.genericName}
                    </button>
                    <span className="text-xs text-muted-foreground">{drug.drugClass}</span>
                  </div>
                  <div className="grid gap-4 lg:grid-cols-2">
                    <div className="space-y-2">
                      <h3 className="text-xs font-semibold text-muted-foreground">
                        Baseline Monitoring
                      </h3>
                      <ClinicalStatementsList statements={drug.baselineMonitoring} />
                    </div>
                    <div className="space-y-2">
                      <h3 className="text-xs font-semibold text-muted-foreground">
                        Follow-Up Monitoring
                      </h3>
                      <ClinicalStatementsList statements={drug.followUpMonitoring} />
                    </div>
                  </div>
                </div>
              ))}
            </section>
          )}

          {filteredProtocols.length === 0 && filteredDrugs.length === 0 && (
            <div className="rounded-lg border border-border bg-card p-6 text-center text-sm text-muted-foreground">
              {VERIFIED_DATA_UNAVAILABLE_MESSAGE} No monitoring records match "{queryText}".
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
   MODULE 12: ADVERSE-EFFECT MANAGEMENT
============================================================================ */
export const AdverseEffectsModule: React.FC<{ onSelectDrug: (id: string) => void }> = ({
  onSelectDrug,
}) => {
  const { publishedDrugs, publishedEntries } = useClinical();
  const [queryText, setQueryText] = useState('');
  const [scopeFilter, setScopeFilter] = useState<'all' | 'serious' | 'common'>('all');

  const entries = useMemo(
    () => publishedEntries.filter((e) => e.moduleType === 'adverse_effect'),
    [publishedEntries]
  );
  const drugsWithAe = useMemo(
    () =>
      publishedDrugs.filter(
        (d) =>
          (d.commonAdverseEffects?.length || 0) > 0 || (d.seriousAdverseEffects?.length || 0) > 0
      ),
    [publishedDrugs]
  );

  const q = queryText.trim().toLowerCase();

  const filteredEntries = useMemo(
    () =>
      !q
        ? entries
        : entries.filter(
            (e) =>
              e.title.toLowerCase().includes(q) ||
              e.summary.toLowerCase().includes(q) ||
              e.relatedDrugSlugs.some((s) => s.toLowerCase().includes(q)) ||
              e.statements.some((s) => s.text.toLowerCase().includes(q))
          ),
    [entries, q]
  );

  const filteredDrugs = useMemo(
    () =>
      drugsWithAe.filter((d) => {
        if (scopeFilter === 'serious' && (d.seriousAdverseEffects?.length || 0) === 0) return false;
        if (scopeFilter === 'common' && (d.commonAdverseEffects?.length || 0) === 0) return false;
        if (!q) return true;
        return (
          d.genericName.toLowerCase().includes(q) ||
          d.drugClass.toLowerCase().includes(q) ||
          d.commonAdverseEffects.some((s) => s.text.toLowerCase().includes(q)) ||
          d.seriousAdverseEffects.some((s) => s.text.toLowerCase().includes(q))
        );
      }),
    [drugsWithAe, scopeFilter, q]
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
          Adverse-Effect Management
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Textbook-verified management references for psychotropic adverse effects and serious
          safety syndromes, combining independent protocols and monograph adverse-effect profiles.
        </p>
      </div>

      <div className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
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
                Independent Adverse-Effect Management Protocols
              </h2>
              {filteredEntries.map((entry) => (
                <div key={entry.id} className="rounded-lg border border-border bg-card p-5 space-y-3">
                  <h3 className="font-display text-base font-semibold text-foreground">
                    {entry.title}
                  </h3>
                  {entry.summary && <p className="text-sm text-muted-foreground">{entry.summary}</p>}
                  <ClinicalStatementsList statements={entry.statements} />
                  <RelatedDrugsBar
                    slugs={entry.relatedDrugSlugs}
                    publishedDrugs={publishedDrugs}
                    onSelectDrug={onSelectDrug}
                  />
                </div>
              ))}
            </section>
          )}

          {filteredDrugs.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-display text-sm font-semibold text-foreground">
                Medication-Specific Adverse-Effect Profiles (From Published Monographs)
              </h2>
              {filteredDrugs.map((drug) => (
                <div key={drug.id} className="rounded-lg border border-border bg-card p-5 space-y-4">
                  <div className="flex items-baseline justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectDrug(drug.id)}
                      className="font-display text-base font-semibold text-foreground hover:text-teal-700 dark:hover:text-teal-400 cursor-pointer"
                    >
                      {drug.genericName} — Adverse Effect Profile
                    </button>
                    <span className="text-xs text-muted-foreground">{drug.drugClass}</span>
                  </div>
                  <div
                    className={`grid gap-4 ${
                      scopeFilter === 'all' ? 'lg:grid-cols-2' : 'grid-cols-1'
                    }`}
                  >
                    {scopeFilter !== 'serious' && (
                      <div className="space-y-2">
                        <h3 className="text-xs font-semibold text-muted-foreground">
                          Common Adverse Effects
                        </h3>
                        <ClinicalStatementsList statements={drug.commonAdverseEffects} />
                      </div>
                    )}
                    {scopeFilter !== 'common' && (
                      <div className="space-y-2">
                        <h3 className="text-xs font-semibold text-muted-foreground">
                          Serious Adverse Effects
                        </h3>
                        <ClinicalStatementsList statements={drug.seriousAdverseEffects} />
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </section>
          )}

          {filteredEntries.length === 0 && filteredDrugs.length === 0 && (
            <div className="rounded-lg border border-border bg-card p-6 text-center text-sm text-muted-foreground">
              {VERIFIED_DATA_UNAVAILABLE_MESSAGE} No adverse-effect records match the current
              filter.
            </div>
          )}
        </div>
      )}

      <MissingDataRiskNotice detail="Absence of a listed adverse effect does not rule out rare or serious idiosyncratic reactions." />
      <ClinicalDisclaimerBanner compact />
    </div>
  );
};
