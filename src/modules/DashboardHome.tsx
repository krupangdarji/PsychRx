import React from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  BookMarked,
  Bookmark,
  Calculator,
  Dna,
  GitBranch,
  GitCompareArrows,
  HeartPulse,
  Layers,
  Pill,
  Repeat,
  ShieldCheck,
  Stethoscope,
  TrendingDown,
  Users,
} from 'lucide-react';
import {
  ClinicalDisclaimerBanner,
  ClinicalEmptyState,
} from '@/src/components/clinical/ClinicalShared';
import { Button } from '@/src/components/ui/button';
import { useClinical } from '@/src/context/ClinicalContext';
import type { NavRoute } from '@/src/types/navigation';

interface DashboardHomeProps {
  onNavigate: (route: NavRoute) => void;
  onSelectDrug: (drugId: string) => void;
  onOpenSearch: () => void;
}

const MODULE_CARDS: Array<{
  route: NavRoute;
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    route: 'drugs',
    title: 'Drug Directory & Monographs',
    subtitle: '36-field textbook-referenced medication monographs',
    icon: Pill,
  },
  {
    route: 'receptors',
    title: 'Receptor Pharmacology',
    subtitle: 'Verified binding profiles separated from occupancy',
    icon: Dna,
  },
  {
    route: 'compare',
    title: 'Medication Comparison',
    subtitle: 'Side-by-side monograph matrix up to 4 agents',
    icon: GitCompareArrows,
  },
  {
    route: 'dose-equivalence',
    title: 'Dose Equivalence',
    subtitle: 'Locked calculator pending verified textbook tables',
    icon: Calculator,
  },
  {
    route: 'switching',
    title: 'Switching & Cross-Tapering',
    subtitle: 'Validated transition guidance and safety locks',
    icon: Repeat,
  },
  {
    route: 'interactions',
    title: 'Drug Interactions',
    subtitle: 'Textbook-cited pharmacokinetic and PD warnings',
    icon: AlertTriangle,
  },
  {
    route: 'cyp450',
    title: 'CYP450 Enzyme Explorer',
    subtitle: 'Substrates, inhibitors, and inducers matrix',
    icon: Layers,
  },
  {
    route: 'special-populations',
    title: 'Special Populations',
    subtitle: 'Pregnancy, pediatric, geriatric, renal, hepatic, cardiac',
    icon: Users,
  },
  {
    route: 'comorbidities',
    title: 'Medical Comorbidities',
    subtitle: 'Physical health considerations in psychiatric care',
    icon: HeartPulse,
  },
  {
    route: 'monitoring',
    title: 'Medication Monitoring',
    subtitle: 'Baseline and follow-up clinical parameters',
    icon: Activity,
  },
  {
    route: 'adverse-effects',
    title: 'Adverse-Effect Management',
    subtitle: 'Structured textbook mitigation strategies',
    icon: Stethoscope,
  },
  {
    route: 'visualizations',
    title: 'Clinical Visualizations',
    subtitle: 'Dynamic Recharts views from verified records',
    icon: BarChart3,
  },
  {
    route: 'algorithms',
    title: 'Treatment Algorithms',
    subtitle: 'Disorder-specific stepped decision references',
    icon: GitBranch,
  },
  {
    route: 'deprescribing',
    title: 'Deprescribing & Withdrawal',
    subtitle: 'Tapering frameworks and withdrawal monitoring',
    icon: TrendingDown,
  },
  {
    route: 'references',
    title: 'Reference Library',
    subtitle: 'Permitted textbooks, regulatory labeling & citation index',
    icon: BookMarked,
  },
  {
    route: 'saved',
    title: 'Favourites & Recent',
    subtitle: 'Quick access to saved clinician monographs',
    icon: Bookmark,
  },
];

export const DashboardHome: React.FC<DashboardHomeProps> = ({
  onNavigate,
  onSelectDrug,
  onOpenSearch,
}) => {
  const { publishedDrugs, publishedEntries, textbooks, favourites, isAdmin } = useClinical();

  const publishedTextbooksCount = textbooks.filter((t) => t.permitted).length;

  return (
    <div className="space-y-8">
      {/* Primary Hero Anchor */}
      <section className="rounded-lg border border-border bg-card p-6 sm:p-8">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl space-y-2.5">
            <p className="text-xs font-medium text-teal-700 dark:text-teal-400">
              Developed by a Psychiatrist, for Psychiatrists · Dr. Krupang Darji
            </p>
            <h1 className="font-display text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              PsychRx — Clinical Psychopharmacology Toolkit
            </h1>
            <p className="text-sm text-muted-foreground leading-relaxed">
              A textbook-verified clinical reference architecture for consultant psychiatrists,
              psychiatry residents, medical officers, and medical students. Every clinical entry
              requires structured textbook attribution and reviewer sign-off prior to publication.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Button variant="default" onClick={onOpenSearch}>
              Search Clinical Database
            </Button>
            <Button
              variant="outline"
              onClick={() => onNavigate(isAdmin ? 'admin' : 'references')}
            >
              {isAdmin ? 'Open Content Review Studio' : 'View Permitted Textbooks'}
            </Button>
          </div>
        </div>

        {/* Clean 4-column tabular KPI row separated by hairline divider */}
        <div className="mt-6 grid grid-cols-2 gap-4 border-t border-border pt-6 lg:grid-cols-4">
          <div>
            <p className="text-xs text-muted-foreground">Published Monographs</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-foreground">
              {publishedDrugs.length}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Clinical Module Entries</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-foreground">
              {publishedEntries.length}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Permitted Reference Sources</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-foreground">
              {publishedTextbooksCount}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Saved Favourites</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-foreground">
              {favourites.length}
            </p>
          </div>
        </div>
      </section>

      {/* Published Medications Quick Access or Strict Empty State */}
      <section className="space-y-3">
        <div className="flex items-baseline justify-between">
          <h2 className="font-display text-base font-semibold text-foreground">
            Published Drug Monographs
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('drugs')}
            className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:underline dark:text-teal-400 cursor-pointer"
          >
            View directory
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {publishedDrugs.length === 0 ? (
          <ClinicalEmptyState
            title="No Published Drug Monographs Yet"
            description="PsychRx ships with zero AI-generated pharmacology content. Import developer-supplied, textbook-referenced JSON monographs through the Administrative Content Review Studio to populate the directory."
            secondaryNote="All unpublished drafts remain strictly hidden from public clinicians until reviewed and marked Published."
            actionLabel={isAdmin ? 'Import Clinical JSON in Admin Studio' : 'Review Permitted Textbook Policy'}
            onAction={() => onNavigate(isAdmin ? 'admin' : 'references')}
          />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {publishedDrugs.slice(0, 6).map((drug) => (
              <button
                key={drug.id}
                type="button"
                onClick={() => onSelectDrug(drug.id)}
                className="flex flex-col items-start rounded-lg border border-border bg-card p-4 text-left transition-colors hover:border-teal-600/50 hover:bg-muted/30 cursor-pointer"
              >
                <span className="text-xs text-muted-foreground">
                  {drug.drugClass} · v{drug.version}
                </span>
                <span className="mt-1 font-display text-base font-semibold text-foreground">
                  {drug.genericName}
                </span>
                <span className="mt-2 text-xs text-muted-foreground">
                  {drug.references?.length || 0} textbook citations · Reviewed{' '}
                  {drug.lastReviewedDate || 'Pending'}
                </span>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Core Clinical Modules Directory */}
      <section className="space-y-3">
        <div className="flex items-baseline justify-between">
          <h2 className="font-display text-base font-semibold text-foreground">
            Clinical Reference Modules
          </h2>
          <span className="text-xs text-muted-foreground">
            Database-driven architecture · 17 core modules
          </span>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {MODULE_CARDS.map((mod) => {
            const Icon = mod.icon;
            return (
              <button
                key={mod.route}
                type="button"
                onClick={() => onNavigate(mod.route)}
                className="group flex flex-col items-start rounded-lg border border-border bg-card p-4 text-left transition-colors hover:border-teal-600/50 hover:bg-muted/25 cursor-pointer"
              >
                <Icon className="h-4 w-4 text-teal-700 dark:text-teal-400" />
                <span className="mt-3 font-display text-sm font-semibold text-foreground group-hover:text-teal-700 dark:group-hover:text-teal-400">
                  {mod.title}
                </span>
                <span className="mt-1 text-xs text-muted-foreground leading-relaxed">
                  {mod.subtitle}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Governance & Ecosystem Interoperability */}
      <section className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-lg border border-border bg-card p-5 space-y-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-teal-700 dark:text-teal-400" />
            <h3 className="font-display text-sm font-semibold text-foreground">
              Strict Textbook-Only Verification Standard
            </h3>
          </div>
          <p className="text-xs text-muted-foreground leading-relaxed">
            All pharmacological summaries, dosing schedules, receptor binding entries, and
            interaction warnings must originate exclusively from developer-approved psychopharmacology
            textbooks and official regulatory product information. Divergent source recommendations
            are preserved separately with individual citations.
          </p>
        </div>

        <div className="rounded-lg border border-border bg-card p-5 space-y-2">
          <h3 className="font-display text-sm font-semibold text-foreground">
            Clinical Ecosystem Interoperability
          </h3>
          <p className="text-xs text-muted-foreground leading-relaxed">
            PsychRx monographs include normalized identifiers and optional interoperability
            mappings (<span className="font-mono">interoperabilityCodes</span>) designed for future
            integration with <strong>Antarman Clinic Management</strong> and{' '}
            <strong>Psychiatry Clinical Scales</strong>.
          </p>
        </div>
      </section>

      <ClinicalDisclaimerBanner />
    </div>
  );
};
