import React, { useEffect, useState } from 'react';
import { ErrorBoundary } from '@/src/components/ErrorBoundary';
import { AppShell } from '@/src/components/layout/AppShell';
import { GlobalSearchModal } from '@/src/components/layout/GlobalSearchModal';
import { ClinicalProvider, useClinical } from '@/src/context/ClinicalContext';
import { AdminStudioModule } from '@/src/modules/admin/AdminStudioModule';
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
import {
  DeprescribingModule,
  SavedMedicationsModule,
  TextbookLibraryModule,
  TreatmentAlgorithmsModule,
  VisualizationsModule,
} from '@/src/modules/VisualizationsAlgorithmsModules';
import type { NavRoute } from '@/src/types/navigation';

const PsychRxWorkspace: React.FC = () => {
  const { loading, publishedDrugs } = useClinical();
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
      return [...prev, drugId].slice(0, 4);
    });
    setRoute('compare');
  };

  const renderRoute = () => {
    if (loading) {
      return (
        <div className="space-y-4">
          <div className="h-36 animate-pulse rounded-lg border border-border bg-card" />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-24 animate-pulse rounded-lg border border-border bg-card" />
            ))}
          </div>
        </div>
      );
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
        {renderRoute()}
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
