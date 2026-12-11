import React, { useMemo, useState } from 'react';
import {
  ClinicalDisclaimerBanner,
  ClinicalEmptyState,
  ClinicalStatementsList,
} from '@/src/components/clinical/ClinicalShared';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/src/components/ui/tabs';
import { useClinical } from '@/src/context/ClinicalContext';
import type { MonographStatementFieldKey } from '@/src/types/clinical';

/* ============================================================================
   MODULE 9: SPECIAL POPULATION PRESCRIBING
============================================================================ */
const POPULATION_TABS: Array<{
  key: MonographStatementFieldKey;
  label: string;
  categoryMatch: string;
}> = [
  { key: 'pregnancyAndLactation', label: 'Pregnancy & Lactation', categoryMatch: 'pregnancy' },
  { key: 'pediatricConsiderations', label: 'Pediatric', categoryMatch: 'pediatric' },
  { key: 'geriatricConsiderations', label: 'Geriatric', categoryMatch: 'geriatric' },
  { key: 'renalImpairment', label: 'Renal Impairment', categoryMatch: 'renal' },
  { key: 'hepaticImpairment', label: 'Hepatic Impairment', categoryMatch: 'hepatic' },
  { key: 'cardiacConsiderations', label: 'Cardiac', categoryMatch: 'cardiac' },
  { key: 'seizureConsiderations', label: 'Seizure', categoryMatch: 'seizure' },
];

export const SpecialPopulationsModule: React.FC<{ onSelectDrug: (id: string) => void }> = ({
  onSelectDrug,
}) => {
  const { publishedDrugs, publishedEntries } = useClinical();
  const [activeTab, setActiveTab] = useState<MonographStatementFieldKey>('pregnancyAndLactation');

  const popEntries = useMemo(
    () => publishedEntries.filter((e) => e.moduleType === 'special_population'),
    [publishedEntries]
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
          Special Population Prescribing
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Aggregated textbook prescribing guidance across perinatal, pediatric, geriatric, renal,
          hepatic, cardiac, and seizure risk domains.
        </p>
      </div>

      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as MonographStatementFieldKey)}>
        <TabsList className="w-full justify-start overflow-x-auto">
          {POPULATION_TABS.map((t) => (
            <TabsTrigger key={t.key} value={t.key}>
              {t.label}
            </TabsTrigger>
          ))}
        </TabsList>

        {POPULATION_TABS.map((tab) => {
          const matchingDrugs = publishedDrugs.filter((d) => (d[tab.key]?.length || 0) > 0);
          const matchingEntries = popEntries.filter((e) =>
            (e.category || e.title).toLowerCase().includes(tab.categoryMatch)
          );

          return (
            <TabsContent key={tab.key} value={tab.key} className="space-y-4">
              {matchingDrugs.length === 0 && matchingEntries.length === 0 ? (
                <ClinicalEmptyState
                  title={`${tab.label} Prescribing Reference Empty`}
                  description={`No verified ${tab.label.toLowerCase()} guidance is published yet. Populating the corresponding monograph fields or importing special_population records will populate this view automatically.`}
                />
              ) : (
                <>
                  {matchingEntries.map((entry) => (
                    <div key={entry.id} className="rounded-lg border border-border bg-card p-5 space-y-3">
                      <h2 className="font-display text-base font-semibold text-foreground">
                        {entry.title}
                      </h2>
                      {entry.summary && (
                        <p className="text-sm text-muted-foreground">{entry.summary}</p>
                      )}
                      <ClinicalStatementsList statements={entry.statements} />
                    </div>
                  ))}
                  {matchingDrugs.map((drug) => (
                    <div key={drug.id} className="rounded-lg border border-border bg-card p-5 space-y-3">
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
                </>
              )}
            </TabsContent>
          );
        })}
      </Tabs>

      <ClinicalDisclaimerBanner compact />
    </div>
  );
};

/* ============================================================================
   MODULE 10: MEDICAL COMORBIDITIES
============================================================================ */
export const MedicalComorbiditiesModule: React.FC = () => {
  const { publishedEntries } = useClinical();
  const entries = useMemo(
    () => publishedEntries.filter((e) => e.moduleType === 'comorbidity'),
    [publishedEntries]
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
          Medical Comorbidities
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Psychotropic prescribing guidance in co-occurring physical health conditions derived from
          approved physical health and psychopharmacology guidelines.
        </p>
      </div>

      {entries.length === 0 ? (
        <ClinicalEmptyState
          title="Medical Comorbidities Reference Empty"
          description="Import verified comorbidity entries (moduleType: 'comorbidity') derived from approved textbooks such as The Maudsley Practice Guidelines for Physical Health Conditions in Psychiatry."
        />
      ) : (
        <div className="space-y-4">
          {entries.map((entry) => (
            <div key={entry.id} className="rounded-lg border border-border bg-card p-5 space-y-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-display text-base font-semibold text-foreground">{entry.title}</h2>
                <span className="text-xs text-muted-foreground">{entry.category || 'Physical Health'}</span>
              </div>
              {entry.summary && <p className="text-sm text-muted-foreground">{entry.summary}</p>}
              <ClinicalStatementsList statements={entry.statements} />
            </div>
          ))}
        </div>
      )}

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

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
          Medication Monitoring
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Baseline laboratory investigations, ECG parameters, metabolic tracking, and follow-up
          monitoring schedules derived from verified monographs and guidelines.
        </p>
      </div>

      {protocols.length === 0 && drugsWithMonitoring.length === 0 ? (
        <ClinicalEmptyState
          title="No Verified Monitoring Protocols Published"
          description="Publish drug monographs with baselineMonitoring/followUpMonitoring statements or import dedicated monitoring_protocol records to populate this schedule explorer."
        />
      ) : (
        <div className="space-y-5">
          {protocols.map((entry) => (
            <div key={entry.id} className="rounded-lg border border-border bg-card p-5 space-y-3">
              <h2 className="font-display text-base font-semibold text-foreground">{entry.title}</h2>
              {entry.summary && <p className="text-sm text-muted-foreground">{entry.summary}</p>}
              <ClinicalStatementsList statements={entry.statements} />
            </div>
          ))}

          {drugsWithMonitoring.map((drug) => (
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
                  <h3 className="text-xs font-semibold text-muted-foreground">Baseline Monitoring</h3>
                  <ClinicalStatementsList statements={drug.baselineMonitoring} />
                </div>
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold text-muted-foreground">Follow-Up Monitoring</h3>
                  <ClinicalStatementsList statements={drug.followUpMonitoring} />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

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

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
          Adverse-Effect Management
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Textbook-verified management references for psychotropic adverse effects and serious
          safety syndromes.
        </p>
      </div>

      {entries.length === 0 && drugsWithAe.length === 0 ? (
        <ClinicalEmptyState
          title="Adverse-Effect Reference Empty"
          description="Import verified adverse_effect guidance entries or publish drug monographs with adverse effect fields to populate this module."
        />
      ) : (
        <div className="space-y-5">
          {entries.map((entry) => (
            <div key={entry.id} className="rounded-lg border border-border bg-card p-5 space-y-3">
              <h2 className="font-display text-base font-semibold text-foreground">{entry.title}</h2>
              {entry.summary && <p className="text-sm text-muted-foreground">{entry.summary}</p>}
              <ClinicalStatementsList statements={entry.statements} />
            </div>
          ))}
          {drugsWithAe.map((drug) => (
            <div key={drug.id} className="rounded-lg border border-border bg-card p-5 space-y-4">
              <button
                type="button"
                onClick={() => onSelectDrug(drug.id)}
                className="font-display text-base font-semibold text-foreground hover:text-teal-700 dark:hover:text-teal-400 cursor-pointer"
              >
                {drug.genericName} — Adverse Effect Profile
              </button>
              <div className="grid gap-4 lg:grid-cols-2">
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold text-muted-foreground">Common Adverse Effects</h3>
                  <ClinicalStatementsList statements={drug.commonAdverseEffects} />
                </div>
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold text-muted-foreground">Serious Adverse Effects</h3>
                  <ClinicalStatementsList statements={drug.seriousAdverseEffects} />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <ClinicalDisclaimerBanner compact />
    </div>
  );
};
