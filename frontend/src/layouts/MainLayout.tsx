import React, { useState, useEffect } from 'react';
import { Outlet, Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useLanguage } from '../hooks/useLanguage';
import { authService } from '../services/auth';
import type { SystemHealth } from '../types';
import { 
  LayoutDashboard, 
  ClipboardList, 
  PlusCircle, 
  Users, 
  Lock,
  BarChart3, 
  Settings, 
  Search, 
  Bell, 
  LogOut,
  ChevronRight,
  Menu,
  X,
  Languages
} from 'lucide-react';

export const MainLayout: React.FC = () => {
  const { user, logout } = useAuth();
  const { isHi, toggleLang } = useLanguage();
  const navigate = useNavigate();
  const location = useLocation();
  const [health, setHealth] = useState<SystemHealth | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [notificationOpen, setNotificationOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    authService.checkHealth().then(setHealth).catch(() => {
      setHealth({
        status: 'degraded',
        service: 'ServiceTrack',
        environment: 'offline',
        database: 'unreachable'
      });
    });
  }, []);

  // Close mobile menu on route change
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      navigate(`/service-requests?q=${encodeURIComponent(searchQuery.trim())}`);
    }
  };

  const navItems: Array<{ name: string; path: string; icon: React.ComponentType<{ className?: string }>; locked?: boolean }> = [
    { name: isHi ? 'डैशबोर्ड' : 'Dashboard', path: '/', icon: LayoutDashboard },
    { 
      name: isHi ? 'सर्विस अनुरोध' : 'Service Requests', 
      path: '/service-requests', 
      icon: ClipboardList, 
    },
    { name: isHi ? 'नया सर्विस अनुरोध' : 'New Service Request', path: '/service-requests/new', icon: PlusCircle },
    { name: isHi ? 'ग्राहक' : 'Customers', path: '/customers', icon: Users, locked: true },
    { name: isHi ? 'रिपोर्ट्स' : 'Reports', path: '/reports', icon: BarChart3, locked: true },
    { name: isHi ? 'सेटिंग्स' : 'Settings', path: '/settings', icon: Settings, locked: true },
  ];

  return (
    <div className="min-h-screen bg-slate-50 flex font-sans text-slate-800 antialiased">
      {/* Mobile Backdrop */}
      {mobileMenuOpen && (
        <div 
          onClick={() => setMobileMenuOpen(false)}
          className="fixed inset-0 bg-slate-950/60 z-30 lg:hidden backdrop-blur-sm transition-opacity"
        />
      )}

      {/* 1. Navy / Dark Blue Sidebar (Fixed on mobile drawer, sticky locked on lg screens) */}
      <aside className={`
        fixed inset-y-0 left-0 z-40 w-64 bg-slate-900 border-r border-slate-800 flex flex-col flex-shrink-0 transition-transform duration-200 ease-in-out
        lg:sticky lg:top-0 lg:h-screen lg:translate-x-0
        ${mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'}
      `}>
        {/* Brand Header */}
        <div className="h-16 flex items-center justify-between px-6 border-b border-slate-800 bg-slate-950/60">
          <div className="flex items-center">
            <div className="w-9 h-9 bg-white rounded-md flex items-center justify-center p-0.5 shadow-sm mr-3 flex-shrink-0 overflow-hidden">
              <img src="/logo.png" alt="Shanta Marketing" className="w-full h-full object-contain" />
            </div>
            <div className="flex flex-col">
              <span className="text-base font-bold tracking-tight text-white leading-tight">ServiceTrack</span>
              <span className="text-[10px] uppercase font-mono text-slate-400 tracking-wider">Industrial Machinery</span>
            </div>
          </div>
          <button
            onClick={() => setMobileMenuOpen(false)}
            className="p-1 rounded text-slate-400 hover:text-white lg:hidden"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Sidebar Navigation */}
        <div className="flex-1 py-5 px-3 space-y-1 overflow-y-auto">
          <div className="px-3 pb-2 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
            {isHi ? 'ऑफ़िस संचालन' : 'Office Operations'}
          </div>
          {navItems.map((item) => {
            const Icon = item.icon;
            if (item.locked) {
              return (
                <div
                  key={item.name}
                  title="Coming soon"
                  aria-disabled="true"
                  className="flex items-center justify-between px-3 py-2.5 rounded-md text-sm font-medium text-slate-500 cursor-not-allowed select-none opacity-75"
                >
                  <div className="flex items-center space-x-3 truncate">
                    <Icon className="w-4 h-4 flex-shrink-0 text-slate-600" />
                    <span className="truncate">{item.name}</span>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500 bg-slate-800/80 px-1.5 py-0.5 rounded">
                    <Lock className="w-2.5 h-2.5" />
                    <span>Soon</span>
                  </span>
                </div>
              );
            }
            const isActive = location.pathname === item.path;
            return (
              <Link
                key={item.name}
                to={item.path}
                className={`group flex items-center justify-between px-3 py-2.5 rounded-md text-sm font-medium transition-all ${
                  isActive
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                }`}
              >
                <div className="flex items-center space-x-3 truncate">
                  <Icon className={`w-4 h-4 flex-shrink-0 ${isActive ? 'text-white' : 'text-slate-400 group-hover:text-slate-200'}`} />
                  <span className="truncate">{item.name}</span>
                </div>
                {isActive && <ChevronRight className="w-3.5 h-3.5 text-blue-200" />}
              </Link>
            );
          })}

          {user?.role === 'admin' && (
            <div className="pt-4 mt-4 border-t border-slate-800">
              <div className="px-3 pb-2 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                {isHi ? 'प्रशासन' : 'Administration'}
              </div>
              <Link
                to="/users"
                className={`flex items-center justify-between px-3 py-2.5 rounded-md text-sm font-medium transition-all ${
                  location.pathname === '/users'
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                }`}
              >
                <div className="flex items-center space-x-3">
                  <Users className="w-4 h-4 text-slate-400" />
                  <span>{isHi ? 'स्टाफ प्रबंधन' : 'Staff Management'}</span>
                </div>
                <span className="text-[10px] bg-purple-900/60 text-purple-300 px-1.5 py-0.5 rounded border border-purple-700">
                  Admin
                </span>
              </Link>
            </div>
          )}
        </div>

        {/* Database Status in Sidebar Bottom */}
        <div className="p-4 border-t border-slate-800 bg-slate-950/40">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span className="text-[11px] font-mono">{isHi ? 'डेटाबेस स्थिति:' : 'DB Connectivity:'}</span>
            <div className="flex items-center space-x-1.5">
              <span className={`w-2 h-2 rounded-full ${health?.database === 'healthy' ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'}`} />
              <span className="text-slate-300 font-medium capitalize">{health?.database || 'Connecting'}</span>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Container */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* 2. Top Header with Hamburger, Search, Notifications, Profile */}
        <header className="h-16 bg-white border-b border-slate-200 flex items-center justify-between px-4 sm:px-6 z-10">
          <div className="flex items-center space-x-3 flex-1 max-w-lg">
            {/* Hamburger Button (Mobile / Tablet) */}
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="p-2 -ml-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md lg:hidden"
              title="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            {/* Search bar */}
            <form onSubmit={handleSearchSubmit} className="relative flex-1">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                <Search className="w-4 h-4" />
              </div>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={isHi ? 'सर्विस आईडी, मशीन या ग्राहक खोजें...' : 'Search by Service ID, machine, customer...'}
                className="w-full pl-9 pr-3 py-1.5 sm:py-2 border border-slate-300 rounded-md text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-600 focus:border-blue-600 bg-slate-50/50"
              />
            </form>
          </div>

          {/* Right Header: Language Toggle, Notifications & User Profile */}
          <div className="flex items-center space-x-2 sm:space-x-3 ml-3">
            {/* Hindi / English Language Toggle */}
            <button
              type="button"
              onClick={toggleLang}
              title={isHi ? 'Switch to English' : 'हिंदी में बदलें'}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 transition-colors cursor-pointer"
            >
              <Languages className="w-3.5 h-3.5 text-blue-600" />
              <span>{isHi ? 'EN' : 'हिंदी'}</span>
            </button>

            {/* Notification bell */}
            <div className="relative">
              <button
                onClick={() => setNotificationOpen(!notificationOpen)}
                className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-full relative transition-colors"
                title="Notifications"
              >
                <Bell className="w-5 h-5" />
                <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-blue-600 rounded-full ring-2 ring-white"></span>
              </button>

              {notificationOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-white rounded-lg shadow-lg border border-slate-200 py-2 z-50">
                  <div className="px-4 py-2 border-b border-slate-100 text-xs font-semibold uppercase tracking-wider text-slate-600">
                    Notifications
                  </div>
                  <div className="divide-y divide-slate-100 text-xs">
                    <div className="px-4 py-2.5 hover:bg-slate-50">
                      <p className="font-semibold text-slate-800">Machine Intake Completed</p>
                      <p className="text-slate-500">SR-2026-0891 (Atlas Copco GA 37) registered</p>
                      <span className="text-[10px] text-slate-400">10 mins ago</span>
                    </div>
                    <div className="px-4 py-2.5 hover:bg-slate-50">
                      <p className="font-semibold text-slate-800">Diagnosis Pending Approval</p>
                      <p className="text-slate-500">SR-2026-0890 quotation ready for customer</p>
                      <span className="text-[10px] text-slate-400">25 mins ago</span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* User Profile */}
            <div className="flex items-center space-x-2 sm:space-x-3 pl-2 sm:pl-4 border-l border-slate-200">
              <div className="w-8 h-8 rounded-full bg-slate-800 text-white flex items-center justify-center font-bold text-xs uppercase shadow-sm flex-shrink-0">
                {user?.full_name?.charAt(0) || 'U'}
              </div>
              <div className="hidden md:block text-left">
                <div className="text-sm font-semibold text-slate-900 leading-tight">{user?.full_name}</div>
                <div className="text-xs text-blue-600 font-medium capitalize">{user?.role} Portal</div>
              </div>
              <button
                onClick={handleLogout}
                title="Sign out of portal"
                className="p-1.5 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </header>

        {/* 3. Main Outlet Page */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 md:p-8 bg-slate-50">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
