import { useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Newspaper,
  FilePlus2,
  Sparkles,
  CheckSquare,
  Link2,
  FileSpreadsheet,
  Settings,
  LogIn,
  ShieldCheck,
  Search,
  Menu,
  X,
  PanelLeftClose,
  PanelLeftOpen,
  Wifi,
  WifiOff,
  BookOpen,
} from 'lucide-react';
import ThemeToggle from '../components/ThemeToggle.jsx';
import { useNewsroom } from '../context/NewsroomContext.jsx';
import { useBackendHealth } from '../hooks/useBackendHealth.js';
import { clientEnv } from '../utils/env.js';

const PRIMARY_NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/articles', label: 'Articles', icon: Newspaper },
  { to: '/submit', label: 'Submit Article', icon: FilePlus2 },
  { to: '/ai-analysis', label: 'AI Analysis', icon: Sparkles },
  { to: '/claim-verification', label: 'Claim Verification', icon: CheckSquare },
  { to: '/evidence', label: 'Evidence', icon: Link2 },
  { to: '/reports', label: 'Reports', icon: FileSpreadsheet },
  { to: '/settings', label: 'Profile & Settings', icon: Settings },
];

const SECONDARY_NAV = [
  { to: '/editorial-rules', label: 'Editorial Rules', icon: BookOpen },
  { to: '/login', label: 'Account & Sign-In', icon: LogIn },
];

const ROUTE_TITLES = {
  '/': 'Editorial Dashboard',
  '/articles': 'Articles Queue',
  '/submit': 'Submit Draft Article',
  '/ai-analysis': 'AI Claim Analysis',
  '/claim-verification': 'Claim Verification',
  '/evidence': 'Evidence Management',
  '/reports': 'Verification Reports',
  '/settings': 'Profile & Settings',
  '/editorial-rules': 'Editorial Rules',
  '/login': 'Account Sign-In',
};

export default function AppLayout() {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [quickSearch, setQuickSearch] = useState('');

  const { previewUser, isLiveMode, signOutPreview } = useNewsroom();
  const { data: healthData, loading: healthLoading } = useBackendHealth();
  const location = useLocation();
  const navigate = useNavigate();

  const currentPageTitle =
    ROUTE_TITLES[location.pathname] ||
    (location.pathname.startsWith('/articles/') ? 'Article Details' : 'AI Newsroom');

  const handleQuickSearch = (e) => {
    e.preventDefault();
    const query = quickSearch.trim();
    navigate(query ? `/articles?q=${encodeURIComponent(query)}` : '/articles');
    setMobileMenuOpen(false);
  };

  const renderNavLinks = (collapsed = false) => (
    <div className="space-y-6">
      <div className="space-y-1">
        {!collapsed && (
          <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
            Newsroom Desk
          </p>
        )}
        {PRIMARY_NAV.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            onClick={() => setMobileMenuOpen(false)}
            title={collapsed ? label : undefined}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
                collapsed ? 'justify-center px-2' : ''
              } ${
                isActive
                  ? 'bg-blue-600 text-white shadow-xs dark:bg-blue-600'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/80 dark:hover:text-white'
              }`
            }
          >
            <Icon className="h-4 w-4 shrink-0" />
            {!collapsed && <span className="truncate">{label}</span>}
          </NavLink>
        ))}
      </div>

      <div className="space-y-1 border-t border-slate-200 pt-4 dark:border-slate-800">
        {!collapsed && (
          <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
            Governance
          </p>
        )}
        {SECONDARY_NAV.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            onClick={() => setMobileMenuOpen(false)}
            title={collapsed ? label : undefined}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
                collapsed ? 'justify-center px-2' : ''
              } ${
                isActive
                  ? 'bg-blue-600 text-white shadow-xs dark:bg-blue-600'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/80 dark:hover:text-white'
              }`
            }
          >
            <Icon className="h-4 w-4 shrink-0" />
            {!collapsed && <span className="truncate">{label}</span>}
          </NavLink>
        ))}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#0B1120] dark:text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex flex-col justify-between shrink-0 border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 transition-all duration-200 ${
          sidebarCollapsed ? 'w-[72px]' : 'w-64'
        }`}
      >
        <div className="p-3.5">
          <div
            className={`flex items-center ${
              sidebarCollapsed ? 'justify-center' : 'justify-between'
            } px-1.5 py-2 mb-5`}
          >
            <NavLink to="/" className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white shadow-xs">
                <ShieldCheck className="h-4.5 w-4.5" />
              </div>
              {!sidebarCollapsed && (
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold tracking-tight text-slate-900 dark:text-white">
                    {clientEnv.appName}
                  </p>
                  <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                    Case Study No. 168
                  </p>
                </div>
              )}
            </NavLink>
            {!sidebarCollapsed && (
              <button
                type="button"
                onClick={() => setSidebarCollapsed(true)}
                aria-label="Collapse sidebar"
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <PanelLeftClose className="h-4 w-4" />
              </button>
            )}
          </div>

          {sidebarCollapsed && (
            <button
              type="button"
              onClick={() => setSidebarCollapsed(false)}
              aria-label="Expand sidebar"
              className="mb-4 flex w-full items-center justify-center rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          )}

          <nav aria-label="Primary sidebar navigation">{renderNavLinks(sidebarCollapsed)}</nav>
        </div>

        <div className="border-t border-slate-200 p-3.5 dark:border-slate-800">
          {!sidebarCollapsed ? (
            <div className="rounded-lg bg-slate-50 p-2.5 text-xs dark:bg-slate-800/70">
              <p className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                {previewUser.isAuthenticated ? previewUser.name : 'Guest Preview'}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 capitalize">
                {previewUser.isAuthenticated
                  ? `${previewUser.role.replace('_', ' ')}${isLiveMode ? '' : ' (Unconfigured)'}`
                  : 'Not signed in'}
              </p>
              {isLiveMode && (
                <button
                  type="button"
                  onClick={signOutPreview}
                  className="mt-2 w-full rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  Sign Out
                </button>
              )}
            </div>
          ) : (
            <div className="flex justify-center">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-100 text-xs font-bold text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                {(previewUser.name || 'G').charAt(0)}
              </span>
            </div>
          )}
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 flex w-72 max-w-[85vw] flex-col justify-between bg-white p-4 shadow-xl dark:bg-slate-900">
            <div>
              <div className="mb-6 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white">
                    <ShieldCheck className="h-4.5 w-4.5" />
                  </div>
                  <div>
                    <p className="text-sm font-bold">{clientEnv.appName}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Case Study No. 168
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close navigation menu"
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <nav aria-label="Mobile navigation">{renderNavLinks(false)}</nav>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Navigation Bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white/90 px-4 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/90 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 lg:hidden dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Menu className="h-4 w-4" />
            </button>
            <h2 className="truncate text-sm font-semibold text-slate-900 sm:text-base dark:text-slate-100">
              {currentPageTitle}
            </h2>
          </div>

          <form onSubmit={handleQuickSearch} className="hidden md:flex flex-1 max-w-sm">
            <div className="relative w-full">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="topbar-quick-search"
                name="quickSearch"
                type="search"
                value={quickSearch}
                onChange={(e) => setQuickSearch(e.target.value)}
                placeholder="Search articles, authors, beats..."
                aria-label="Quick search articles"
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100 dark:focus:bg-slate-900"
              />
            </div>
          </form>

          <div className="flex items-center gap-2.5">
            <NavLink
              to="/settings"
              title="Backend Health Status"
              className={`hidden sm:inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${
                healthData
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/70 dark:bg-emerald-950/50 dark:text-emerald-300'
                  : 'border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              {healthData ? (
                <Wifi className="h-3 w-3" />
              ) : (
                <WifiOff className="h-3 w-3" />
              )}
              <span>
                {healthLoading ? 'API...' : healthData ? 'API Live' : 'API Offline'}
              </span>
            </NavLink>

            <ThemeToggle />

            <NavLink
              to="/login"
              className="hidden sm:inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-blue-600 text-[10px] font-bold text-white">
                {(previewUser.name || 'G').charAt(0)}
              </span>
              <span className="max-w-[110px] truncate">
                {previewUser.isAuthenticated ? previewUser.name : 'Sign In'}
              </span>
            </NavLink>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
