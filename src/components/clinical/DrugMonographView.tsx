import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  BookmarkCheck,
  Download,
  GitCompareArrows,
  Info,
  Printer,
} from 'lucide-react';
import {
  CitationRow,
  ClinicalDisclaimerBanner,
  ClinicalStatementsList,
  StatusText,
} from '@/src/components/clinical/ClinicalShared';
import { Button } from '@/src/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/src/components/ui/tabs';
import { useClinical } from '@/src/context/ClinicalContext';
import { resolveDrugClassification } from '@/src/data/classificationRegistry';
import {
  NO_REFERENCED_DATA_MESSAGE,
  PENDING_REFERENCE_MESSAGE,
} from '@/src/data/permittedTextbooks';
import { normalizeReceptorTarget, TARGET_TYPE_LABELS } from '@/src/data/receptorRegistry';
import {
  formatCypRole,
  formatCypStrength,
  formatReceptorAction,
} from '@/src/lib/clinicalFormatters';
import { MONOGRAPH_STATEMENT_FIELDS, type DrugMonograph } from '@/src/types/clinical';

interface DrugMonographViewProps {
  drug: DrugMonograph;
  onBack: () => void;
  onCompare: (drugId: string) => void;
}

export const DrugMonographView: React.FC<DrugMonographViewProps> = ({
  drug,
  onBack,
  onCompare,
}) => {
  const { favourites, toggleFavourite, recordRecentlyViewed } = useClinical();
  const [activeTab, setActiveTab] = useState('overview');
  const isFavourite = favourites.includes(drug.id);

  useEffect(() => {
    recordRecentlyViewed(drug.id);
  }, [drug.id, recordRecentlyViewed]);

  const exportMonographJson = () => {
    const blob = new Blob([JSON.stringify(drug, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `psychrx-monograph-${drug.slug}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const ackByKey = new Map(
    (drug.unsupportedSectionAcknowledgements || []).map((a) => [a.fieldKey, a])
  );

  const renderAcknowledgementNote = (fieldKey: string) => {
    const ack = ackByKey.get(fieldKey);
    if (!ack) return null;
    const reasonText =
      ack.reason === 'unsupported_in_sources'
        ? 'Unsupported in available approved sources'
        : ack.reason === 'individualized_concentration_guided'
          ? 'Concentration-guided / individualized dosing (no fixed numeric maximum applicable)'
          : ack.reason === 'non_cyp_metabolism'
            ? 'Non-CYP-mediated metabolism (no CYP450 substrate/inhibitor/inducer rows applicable)'
            : 'Not applicable to this agent';
    return (
      <p className="text-xs text-muted-foreground">
        Reviewer acknowledgement ({ack.acknowledgedBy}, {ack.acknowledgedAt}): {reasonText}
        {ack.note ? ` — ${ack.note}` : ''}
      </p>
    );
  };

  const renderSectionFields = (
    section: 'overview' | 'dosing' | 'pharmacology' | 'safety' | 'populations' | 'monitoring' | 'transitions'
  ) => {
    const fields = MONOGRAPH_STATEMENT_FIELDS.filter((f) => f.section === section);
    return (
      <div className="space-y-6">
        {fields.map((field) => {
          const stmts = drug[field.key] || [];
          return (
            <section key={field.key} className="space-y-2.5">
              <div className="flex items-baseline justify-between border-b border-border pb-2">
                <h3 className="font-display text-sm font-semibold text-foreground">{field.label}</h3>
                <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                  {stmts.length} entries
                </span>
              </div>
              <ClinicalStatementsList statements={stmts} />
              {stmts.length === 0 && renderAcknowledgementNote(field.key)}
            </section>
          );
        })}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Top action strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="ghost" size="sm" onClick={onBack}>
          <ArrowLeft className="h-4 w-4" />
          Back to Drug Directory
        </Button>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant={isFavourite ? 'accent' : 'outline'}
            size="sm"
            onClick={() => toggleFavourite(drug.id)}
          >
            {isFavourite ? <BookmarkCheck className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}
            {isFavourite ? 'Saved' : 'Save Favourite'}
          </Button>
          <Button variant="outline" size="sm" onClick={() => onCompare(drug.id)}>
            <GitCompareArrows className="h-4 w-4" />
            Compare
          </Button>
          <Button variant="outline" size="sm" onClick={exportMonographJson}>
            <Download className="h-4 w-4" />
            JSON
          </Button>
          <Button variant="outline" size="sm" onClick={() => window.print()}>
            <Printer className="h-4 w-4" />
            Print
          </Button>
        </div>
      </div>

      {/* Monograph identity header */}
      {(() => {
        const resolvedClass = resolveDrugClassification(drug);
        return (
          <div className="rounded-lg border border-border bg-card p-6">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
              <span className="font-medium text-foreground">{resolvedClass.primaryClass}</span>
              {resolvedClass.pharmacologicalSubclass && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{resolvedClass.pharmacologicalSubclass}</span>
                </>
              )}
              {resolvedClass.isFragmentedRawClass && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Source class: {resolvedClass.rawDrugClass}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <StatusText status={drug.verificationStatus} />
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">v{drug.version}</span>
              <span aria-hidden="true">·</span>
              <span>
                Last reviewed: {drug.lastReviewedDate || PENDING_REFERENCE_MESSAGE}
              </span>
            </div>

        <h1 className="mt-2 font-display text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          {drug.genericName}
        </h1>

        <div className="mt-4 grid gap-4 border-t border-border pt-4 text-xs sm:grid-cols-3">
          <div>
            <p className="text-muted-foreground">Formulations</p>
            <p className="mt-1 font-medium text-foreground">
              {drug.formulations && drug.formulations.length > 0
                ? drug.formulations.join(', ')
                : NO_REFERENCED_DATA_MESSAGE}
            </p>
            {(!drug.formulations || drug.formulations.length === 0) &&
              renderAcknowledgementNote('formulations')}
          </div>
          <div>
            <p className="text-muted-foreground">Clinical Reviewer</p>
            <p className="mt-1 font-medium text-foreground">
              {drug.reviewerName || PENDING_REFERENCE_MESSAGE}
            </p>
          </div>
          <div>
            <p className="text-muted-foreground">Attached Source Citations</p>
            <p className="mt-1 font-mono font-medium tabular-nums text-foreground">
              {drug.references?.length || 0} monograph references
            </p>
          </div>
        </div>
      </div>
        );
      })()}

      {/* Structured 36-field clinical tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="w-full justify-start overflow-x-auto">
          <TabsTrigger value="overview">Overview & Indications</TabsTrigger>
          <TabsTrigger value="dosing">Dosage & Titration</TabsTrigger>
          <TabsTrigger value="pharmacology">PK, CYP450 & Receptors</TabsTrigger>
          <TabsTrigger value="safety">Adverse Effects & Interactions</TabsTrigger>
          <TabsTrigger value="populations">Special Populations & Organ Systems</TabsTrigger>
          <TabsTrigger value="monitoring">Monitoring</TabsTrigger>
          <TabsTrigger value="transitions">Switching, Deprescribing & Pearls</TabsTrigger>
          <TabsTrigger value="references">References</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="rounded-lg border border-border bg-card p-6">
          {renderSectionFields('overview')}
        </TabsContent>

        <TabsContent value="dosing" className="rounded-lg border border-border bg-card p-6">
          {renderSectionFields('dosing')}
        </TabsContent>

        <TabsContent value="pharmacology" className="space-y-6 rounded-lg border border-border bg-card p-6">
          {renderSectionFields('pharmacology')}

          {/* Receptor Activity Table */}
          <section className="space-y-3 border-t border-border pt-6">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="font-display text-sm font-semibold text-foreground">
                Receptor Activity
              </h3>
              <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                <Info className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                In vitro receptor affinity is not equivalent to clinical receptor occupancy.
              </span>
            </div>

            {drug.receptorActivity && drug.receptorActivity.length > 0 ? (
              <div className="overflow-x-auto rounded-md border border-border">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-border bg-muted/50 text-muted-foreground">
                    <tr>
                      <th className="px-3.5 py-2.5 font-medium">Target</th>
                      <th className="px-3.5 py-2.5 font-medium">Type</th>
                      <th className="px-3.5 py-2.5 font-medium">Action</th>
                      <th className="px-3.5 py-2.5 font-medium">Textbook Affinity Summary</th>
                      <th className="px-3.5 py-2.5 font-medium">Clinical Correlate</th>
                      <th className="px-3.5 py-2.5 font-medium text-right">Refs</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {drug.receptorActivity.map((r) => {
                      const norm = normalizeReceptorTarget(r.receptor);
                      return (
                        <tr key={r.id} className="hover:bg-muted/30">
                          <td className="px-3.5 py-2.5 font-mono font-medium text-foreground">
                            <div>{norm.canonicalName}</div>
                            {(norm.wasNormalized || norm.subtypeDetail) && (
                              <div className="font-sans text-[11px] font-normal text-muted-foreground">
                                Source: {r.receptor}
                              </div>
                            )}
                          </td>
                          <td className="px-3.5 py-2.5 text-muted-foreground whitespace-nowrap">
                            {TARGET_TYPE_LABELS[r.targetType || norm.targetType]}
                          </td>
                          <td className="px-3.5 py-2.5 text-foreground">
                            {formatReceptorAction(r.action)}
                          </td>
                          <td className="px-3.5 py-2.5 text-foreground">
                            {r.affinitySummary || NO_REFERENCED_DATA_MESSAGE}
                          </td>
                          <td className="px-3.5 py-2.5 text-muted-foreground">
                            {r.clinicalCorrelate || '—'}
                          </td>
                          <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-muted-foreground">
                            {r.references?.length || 0}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="space-y-1.5">
                <p className="text-sm text-muted-foreground italic">{NO_REFERENCED_DATA_MESSAGE}</p>
                {renderAcknowledgementNote('receptorActivity')}
              </div>
            )}
          </section>

          {/* CYP450 Profile Table */}
          <section className="space-y-3 border-t border-border pt-6">
            <h3 className="font-display text-sm font-semibold text-foreground">
              CYP450 & Metabolic Enzyme Profile
            </h3>
            {drug.cypProfile && drug.cypProfile.length > 0 ? (
              <div className="overflow-x-auto rounded-md border border-border">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-border bg-muted/50 text-muted-foreground">
                    <tr>
                      <th className="px-3.5 py-2.5 font-medium">Enzyme</th>
                      <th className="px-3.5 py-2.5 font-medium">Role</th>
                      <th className="px-3.5 py-2.5 font-medium">Strength</th>
                      <th className="px-3.5 py-2.5 font-medium">Clinical Note</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {drug.cypProfile.map((c) => (
                      <tr key={c.id} className="hover:bg-muted/30">
                        <td className="px-3.5 py-2.5 font-mono font-medium text-foreground">
                          {c.enzyme}
                        </td>
                        <td className="px-3.5 py-2.5 text-foreground">{formatCypRole(c.role)}</td>
                        <td className="px-3.5 py-2.5 text-muted-foreground">
                          {formatCypStrength(c.strength)}
                        </td>
                        <td className="px-3.5 py-2.5 text-muted-foreground">
                          {c.clinicalNote || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="space-y-1.5">
                <p className="text-sm text-muted-foreground italic">{NO_REFERENCED_DATA_MESSAGE}</p>
                {renderAcknowledgementNote('cypProfile')}
              </div>
            )}
          </section>
        </TabsContent>

        <TabsContent value="safety" className="rounded-lg border border-border bg-card p-6">
          {renderSectionFields('safety')}
        </TabsContent>

        <TabsContent value="populations" className="rounded-lg border border-border bg-card p-6">
          {renderSectionFields('populations')}
        </TabsContent>

        <TabsContent value="monitoring" className="rounded-lg border border-border bg-card p-6">
          {renderSectionFields('monitoring')}
        </TabsContent>

        <TabsContent value="transitions" className="rounded-lg border border-border bg-card p-6">
          {renderSectionFields('transitions')}
        </TabsContent>

        <TabsContent value="references" className="rounded-lg border border-border bg-card p-6">
          <h3 className="font-display text-sm font-semibold text-foreground">
            Monograph Textbook & Regulatory References
          </h3>
          <div className="mt-3">
            {drug.references && drug.references.length > 0 ? (
              drug.references.map((citation) => <CitationRow key={citation.id} citation={citation} />)
            ) : (
              <p className="text-sm text-muted-foreground italic">{NO_REFERENCED_DATA_MESSAGE}</p>
            )}
          </div>
        </TabsContent>
      </Tabs>

      <ClinicalDisclaimerBanner />
    </div>
  );
};
