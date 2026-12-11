import React, { useState } from 'react';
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
  const { loading } = useClinical();
  const [route, setRoute] = useState<NavRoute>('overview');
  const [selectedDrugId, setSelectedDrugId] = useState<string | null>(null);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);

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
          />
        );
      case 'dose-equivalence':
        return <DoseEquivalenceModule />;
      case 'switching':
        return <DrugSwitchingModule onSelectDrug={openDrugMonograph} />;
      case 'interactions':
        return <DrugInteractionsModule onSelectDrug={openDrugMonograph} />;
      case 'cyp450':
        return <Cyp450ExplorerModule onSelectDrug={openDrugMonograph} />;
      case 'special-populations':
        return <SpecialPopulationsModule onSelectDrug={openDrugMonograph} />;
      case 'comorbidities':
        return <MedicalComorbiditiesModule />;
      case 'monitoring':
        return <MedicationMonitoringModule onSelectDrug={openDrugMonograph} />;
      case 'adverse-effects':
        return <AdverseEffectsModule onSelectDrug={openDrugMonograph} />;
      case 'visualizations':
        return <VisualizationsModule />;
      case 'algorithms':
        return <TreatmentAlgorithmsModule />;
      case 'deprescribing':
        return <DeprescribingModule onSelectDrug={openDrugMonograph} />;
      case 'references':
        return <TextbookLibraryModule />;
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
