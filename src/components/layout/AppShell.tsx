import React, { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  BookMarked,
  Bookmark,
  Calculator,
  Dna,
  GitBranch,
  GitCompareArrows,
  HeartPulse,
  LayoutDashboard,
  Layers,
  LogIn,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Pill,
  Repeat,
  Search,
  Shield,
  Stethoscope,
  Sun,
  TrendingDown,
  Users,
  X,
} from 'lucide-react';
import { OfflineIndicator, PWAInstallButton } from '@/src/components/pwa/PWAControls';
import { Button } from '@/src/components/ui/button';
import { useClinical } from '@/src/context/ClinicalContext';
import { cn } from '@/src/lib/utils';
import type { NavRoute } from '@/src/types/navigation';

interface NavGroup {
  label: string;
  items: Array<{
    route: NavRoute;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Clinical Reference',
    items: [
      { route: 'overview', label: 'Overview', icon: LayoutDashboard },
      { route: 'drugs', label: 'Drug Directory', icon: Pill },
      { route: 'compare', label: 'Medication Comparison', icon: GitCompareArrows },
      { route: 'saved', label: 'Favourites & Recent', icon: Bookmark },
    ],
  },
  {
    label: 'Pharmacology & Safety',
    items: [
      { route: 'receptors', label: 'Receptor Explorer', icon: Dna },
      { route: 'interactions', label: 'Drug Interactions', icon: AlertTriangle },
      { route: 'cyp450', label: 'CYP450 Explorer', icon: Layers },
      { route: 'dose-equivalence', label: 'Dose Equivalence', icon: Calculator },
      { route: 'switching', label: 'Switching & Tapering', icon: Repeat },
    ],
  },
  {
    label: 'Patient Care & Guidelines',
    items: [
      { route: 'special-populations', label: 'Special Populations', icon: Users },
      { route: 'comorbidities', label: 'Medical Comorbidities', icon: HeartPulse },
      { route: 'monitoring', label: 'Medication Monitoring', icon: Activity },
      { route: 'adverse-effects', label: 'Adverse Effects', icon: Stethoscope },
      { route: 'algorithms', label: 'Treatment Algorithms', icon: GitBranch },
      { route: 'deprescribing', label: 'Deprescribing', icon: TrendingDown },
    ],
  },
  {
    label: 'Visuals, Sources & Governance',
    items: [
      { route: 'visualizations', label: 'Visualizations', icon: BarChart3 },
      { route: 'references', label: 'Textbook Library', icon: BookMarked },
      { route: 'admin', label: 'Admin Content Studio', icon: Shield },
    ],
  },
];

const ROUTE_TITLES: Record<NavRoute, string> = {
  overview: 'Overview',
  drugs: 'Drug Directory & Monographs',
  receptors: 'Receptor Pharmacology Explorer',
  compare: 'Medication Comparison',
  'dose-equivalence': 'Dose Equivalence Reference',
  switching: 'Switching & Cross-Tapering',
  interactions: 'Drug Interaction Database',
  cyp450: 'CYP450 Enzyme Explorer',
  'special-populations': 'Special Population Prescribing',
  comorbidities: 'Medical Comorbidities',
  monitoring: 'Medication Monitoring',
  'adverse-effects': 'Adverse-Effect Management',
  visualizations: 'Psychopharmacology Visualizations',
  algorithms: 'Treatment Algorithms',
  deprescribing: 'Deprescribing & Withdrawal',
  references: 'Textbook Reference Library',
  saved: 'Favourites & Recently Viewed',
  admin: 'Admin Content Review Studio',
};

interface AppShellProps {
  activeRoute: NavRoute;
  onNavigate: (route: NavRoute) => void;
  onOpenSearch: () => void;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  activeRoute,
  onNavigate,
  onOpenSearch,
  children,
}) => {
  const { user, isAdmin, theme, toggleTheme, signInWithGoogle, signOutUser } = useClinical();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const renderSidebarNav = (isMobile = false) => (
    <div className="flex h-full flex-col bg-[#0B1F3A] text-slate-100">
      {/* Brand Lockup */}
      <div className="flex h-15 items-center justify-between border-b border-white/10 px-4">
        <button
          type="button"
          onClick={() => {
            onNavigate('overview');
            setMobileOpen(false);
          }}
          className="flex items-center gap-2.5 text-left cursor-pointer whitespace-nowrap overflow-hidden"
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-teal-600 font-display text-sm font-bold text-white">
            Ψ
          </span>
          {(!collapsed || isMobile) && (
            <span className="font-display text-base font-bold tracking-tight text-white">
              PsychRx
            </span>
          )}
        </button>

        {isMobile ? (
          <button
            type="button"
            aria-label="Close navigation menu"
            onClick={() => setMobileOpen(false)}
            className="rounded-md p-1.5 text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        ) : (
          <button
            type="button"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            onClick={() => setCollapsed((c) => !c)}
            className="hidden rounded-md p-1.5 text-slate-300 hover:bg-white/10 hover:text-white lg:inline-flex cursor-pointer"
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>
        )}
      </div>

      {/* Scrollable Navigation Groups */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-4 space-y-5" aria-label="Primary Clinical Modules">
        {NAV_GROUPS.map((group) => (
          <div key={group.label} className="space-y-1">
            {(!collapsed || isMobile) && (
              <p className="px-2.5 pb-1 text-[11px] font-medium text-slate-400">
                {group.label}
              </p>
            )}
            {group.items.map((item) => {
              const Icon = item.icon;
              const active = activeRoute === item.route;
              return (
                <button
                  key={item.route}
                  type="button"
                  title={collapsed && !isMobile ? item.label : undefined}
                  onClick={() => {
                    onNavigate(item.route);
                    setMobileOpen(false);
                  }}
                  className={cn(
                    'flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-xs font-medium transition-colors duration-150 cursor-pointer whitespace-nowrap',
                    active
                      ? 'bg-teal-600 text-white'
                      : 'text-slate-300 hover:bg-white/8 hover:text-white',
                    collapsed && !isMobile && 'justify-center px-0'
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Quiet Developer Attribution Footer */}
      {(!collapsed || isMobile) && (
        <div className="border-t border-white/10 px-4 py-3 text-[11px] text-slate-400">
          <p className="font-medium text-slate-200">Dr. Krupang Darji</p>
          <p className="mt-0.5">Clinical Psychopharmacology</p>
        </div>
      )}
    </div>
  );

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'hidden shrink-0 border-r border-border lg:sticky lg:top-0 lg:block lg:h-screen transition-[width] duration-150',
          collapsed ? 'w-[68px]' : 'w-[256px]'
        )}
      >
        {renderSidebarNav(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 h-full w-72 max-w-[85vw] shadow-xl">
            {renderSidebarNav(true)}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Clean Contextual Top Bar */}
        <header className="sticky top-0 z-30 flex h-15 items-center justify-between gap-4 border-b border-border bg-card/95 px-4 backdrop-blur-xs sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileOpen(true)}
              className="rounded-md p-2 text-foreground hover:bg-muted lg:hidden cursor-pointer"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
              <span className="hidden font-medium text-foreground sm:inline whitespace-nowrap">
                PsychRx
              </span>
              <span className="hidden sm:inline" aria-hidden="true">
                /
              </span>
              <span className="truncate font-medium text-foreground">
                {ROUTE_TITLES[activeRoute]}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenSearch}
              className="flex h-9 items-center gap-2 rounded-md border border-border bg-background px-3 text-xs text-muted-foreground hover:border-teal-600/50 hover:text-foreground cursor-pointer whitespace-nowrap shrink-0"
            >
              <Search className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Search PsychRx...</span>
              <kbd className="hidden rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] md:inline">
                Ctrl K
              </kbd>
            </button>

            <PWAInstallButton compact />

            <Button
              variant="ghost"
              size="icon"
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              onClick={toggleTheme}
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>

            {user ? (
              <div className="flex items-center gap-2">
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => onNavigate('admin')}
                    className="hidden text-xs font-medium text-teal-700 hover:underline dark:text-teal-400 md:inline whitespace-nowrap cursor-pointer"
                  >
                    Reviewer
                  </button>
                )}
                <Button variant="outline" size="sm" onClick={() => void signOutUser()}>
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Sign Out</span>
                </Button>
              </div>
            ) : (
              <Button variant="default" size="sm" onClick={() => void signInWithGoogle()}>
                <LogIn className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Sign In</span>
              </Button>
            )}
          </div>
        </header>

        {/* Main Viewport */}
        <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>

        {/* Minimal Institutional Footer */}
        <footer className="border-t border-border bg-card/50 px-4 py-4 text-xs text-muted-foreground sm:px-6">
          <div className="mx-auto flex max-w-[1280px] flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <span>
              PsychRx — Clinical Psychopharmacology Toolkit · Developed by Dr. Krupang Darji
            </span>
            <span>Strict Textbook-Only Reference Standard · Not an Autonomous Prescribing System</span>
          </div>
        </footer>
      </div>

      <OfflineIndicator />
    </div>
  );
};
