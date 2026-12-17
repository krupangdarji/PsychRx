import React, { Suspense, lazy, useEffect, useState } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { ErrorBoundary } from '@/src/components/ErrorBoundary';
import { AppShell } from '@/src/components/layout/AppShell';
import { GlobalSearchModal } from '@/src/components/layout/GlobalSearchModal';
import { Button } from '@/src/components/ui/button';
import { ClinicalProvider, useClinical } from '@/src/context/ClinicalContext';
import { DashboardHome } from '@/src/modules/DashboardHome';
import { DrugDirectoryModule } from '@/src/modules/DrugDirectoryModule';
import {
  Cyp450ExplorerModule,
  DrugInteractionsModule,
} from '@/src/modules/InteractionsCypModules';
import {
  DoseEquivalenceModule,
  DrugSwitchingModule,
  MedicationComparisonModule,
  ReceptorExplorerModule,
} from '@/src/modules/PharmacologyModules';
import {
  AdverseEffectsModule,
  MedicalComorbiditiesModule,
  MedicationMonitoringModule,
  SpecialPopulationsModule,
} from '@/src/modules/SpecialClinicalModules';
import type { NavRoute } from '@/src/types/navigation';

const AdminStudioModule = lazy(() =>
  import('@/src/modules/admin/AdminStudioModule').then((m) => ({ default: m.AdminStudioModule }))
);
const VisualizationsModule = lazy(() =>
  import('@/src/modules/VisualizationsAlgorithmsModules').then((m) => ({
    default: m.VisualizationsModule,
  }))
);
const TreatmentAlgorithmsModule = lazy(() =>
  import('@/src/modules/VisualizationsAlgorithmsModules').then((m) => ({
    default: m.TreatmentAlgorithmsModule,
  }))
);
const DeprescribingModule = lazy(() =>
  import('@/src/modules/VisualizationsAlgorithmsModules').then((m) => ({
    default: m.DeprescribingModule,
  }))
);
const TextbookLibraryModule = lazy(() =>
  import('@/src/modules/VisualizationsAlgorithmsModules').then((m) => ({
    default: m.TextbookLibraryModule,
  }))
);
const SavedMedicationsModule = lazy(() =>
  import('@/src/modules/VisualizationsAlgorithmsModules').then((m) => ({
    default: m.SavedMedicationsModule,
  }))
);

const RouteLoadingFallback = () => (
  <div className="space-y-4">
    <div className="h-36 animate-pulse rounded-lg border border-border bg-card" />
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {[1, 2, 3, 4].map((n) => (
        <div key={n} className="h-24 animate-pulse rounded-lg border border-border bg-card" />
      ))}
    </div>
  </div>
);

const PsychRxWorkspace: React.FC = () => {
  const { loading, dataError, authError, publishedDrugs, refreshData } = useClinical();
  const [route, setRoute] = useState<NavRoute>('overview');
  const [selectedDrugId, setSelectedDrugId] = useState<string | null>(null);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);

  // Automatic synchronization: prune any drug selection or comparison slot if a monograph is unpublished or removed
  useEffect(() => {
    if (loading) return;
    const publishedSet = new Set(publishedDrugs.map((d) => d.id));
    if (selectedDrugId && !publishedSet.has(selectedDrugId)) {
      setSelectedDrugId(null);
    }
    setCompareIds((prev) => {
      const next = prev.filter((id) => publishedSet.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [loading, publishedDrugs, selectedDrugId]);

  const openDrugMonograph = (drugId: string) => {
    setSelectedDrugId(drugId);
    setRoute('drugs');
  };

  const handleNavigate = (nextRoute: NavRoute) => {
    if (nextRoute !== 'drugs') {
      setSelectedDrugId(null);
    }
    setRoute(nextRoute);
  };

  const handleAddToCompare = (drugId: string) => {
    setCompareIds((prev) => {
      if (prev.includes(drugId)) return prev;
      return [...prev, drugId].slice(0, 5);
    });
    setRoute('compare');
  };

  const renderRoute = () => {
    if (loading) {
      return <RouteLoadingFallback />;
    }

    switch (route) {
      case 'overview':
        return (
          <DashboardHome
            onNavigate={handleNavigate}
            onSelectDrug={openDrugMonograph}
            onOpenSearch={() => setSearchOpen(true)}
          />
        );
      case 'drugs':
        return (
          <DrugDirectoryModule
            selectedDrugId={selectedDrugId}
            onSelectDrug={setSelectedDrugId}
            onCompareDrug={handleAddToCompare}
            onNavigate={handleNavigate}
          />
        );
      case 'receptors':
        return <ReceptorExplorerModule onSelectDrug={openDrugMonograph} />;
      case 'compare':
        return (
          <MedicationComparisonModule
            initialSelectedIds={compareIds}
            onUpdateSelectedIds={setCompareIds}
            onSelectDrug={openDrugMonograph}
          />
        );
      case 'dose-equivalence':
        return <DoseEquivalenceModule onSelectDrug={openDrugMonograph} />;
      case 'switching':
        return <DrugSwitchingModule onSelectDrug={openDrugMonograph} />;
      case 'interactions':
        return <DrugInteractionsModule onSelectDrug={openDrugMonograph} />;
      case 'cyp450':
        return <Cyp450ExplorerModule onSelectDrug={openDrugMonograph} />;
      case 'special-populations':
        return <SpecialPopulationsModule onSelectDrug={openDrugMonograph} />;
      case 'comorbidities':
        return <MedicalComorbiditiesModule onSelectDrug={openDrugMonograph} />;
      case 'monitoring':
        return <MedicationMonitoringModule onSelectDrug={openDrugMonograph} />;
      case 'adverse-effects':
        return <AdverseEffectsModule onSelectDrug={openDrugMonograph} />;
      case 'visualizations':
        return <VisualizationsModule />;
      case 'algorithms':
        return <TreatmentAlgorithmsModule onSelectDrug={openDrugMonograph} />;
      case 'deprescribing':
        return <DeprescribingModule onSelectDrug={openDrugMonograph} />;
      case 'references':
        return <TextbookLibraryModule onSelectDrug={openDrugMonograph} />;
      case 'saved':
        return <SavedMedicationsModule onSelectDrug={openDrugMonograph} />;
      case 'admin':
        return <AdminStudioModule />;
      default:
        return (
          <DashboardHome
            onNavigate={handleNavigate}
            onSelectDrug={openDrugMonograph}
            onOpenSearch={() => setSearchOpen(true)}
          />
        );
    }
  };

  return (
    <>
      <AppShell
        activeRoute={route}
        onNavigate={handleNavigate}
        onOpenSearch={() => setSearchOpen(true)}
      >
        {(dataError || authError) && (
          <div
            role="alert"
            className="mb-5 flex flex-col gap-2 rounded-lg border border-red-500/40 bg-red-50/70 px-4 py-3 text-xs text-red-900 sm:flex-row sm:items-center sm:justify-between dark:bg-red-950/30 dark:text-red-200"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-700 dark:text-red-400" />
              <div className="space-y-0.5">
                <p className="font-semibold">
                  {dataError ? 'Clinical Database Sync Issue' : 'Authentication Notice'}
                </p>
                <p className="opacity-90">{dataError || authError}</p>
              </div>
            </div>
            {dataError && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => void refreshData()}
                className="shrink-0 self-start sm:self-center"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Retry Sync
              </Button>
            )}
          </div>
        )}
        <Suspense fallback={<RouteLoadingFallback />}>{renderRoute()}</Suspense>
      </AppShell>

      <GlobalSearchModal
        open={searchOpen}
        onOpenChange={setSearchOpen}
        onSelectDrug={openDrugMonograph}
        onNavigate={handleNavigate}
      />
    </>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <ClinicalProvider>
        <PsychRxWorkspace />
      </ClinicalProvider>
    </ErrorBoundary>
  );
}
