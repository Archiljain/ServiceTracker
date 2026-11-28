import React, { useState, useEffect } from 'react';
import { Outlet, Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { authService } from '../services/auth';
import type { SystemHealth } from '../types';
import { 
  Wrench, 
  LayoutDashboard, 
  Users, 
  LogOut 
} from 'lucide-react';

export const MainLayout: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [health, setHealth] = useState<SystemHealth | null>(null);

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

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans text-slate-800">
      <header className="bg-slate-900 border-b border-slate-800 text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 bg-blue-600 rounded flex items-center justify-center text-white shadow-inner">
              <Wrench className="w-5 h-5" />
            </div>
            <div>
              <span className="text-base font-bold tracking-tight text-white">ServiceTrack</span>
              <span className="ml-2 text-xs font-mono uppercase bg-slate-800 text-slate-300 px-1.5 py-0.5 rounded border border-slate-700">
                Industrial
              </span>
            </div>
          </div>

          <div className="flex items-center space-x-6">
            <div className="hidden sm:flex items-center space-x-2 text-xs bg-slate-800 border border-slate-700/60 px-2.5 py-1 rounded-full">
              {health?.database === 'healthy' ? (
                <>
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                  <span className="text-slate-300">DB Connected</span>
                </>
              ) : (
                <>
                  <span className="w-2 h-2 rounded-full bg-amber-500"></span>
                  <span className="text-slate-400">Connecting...</span>
                </>
              )}
            </div>

            <div className="flex items-center space-x-3 pl-4 border-l border-slate-800">
              <div className="text-right">
                <div className="text-sm font-semibold text-white leading-tight">{user?.full_name}</div>
                <div className="text-xs text-blue-400 font-medium capitalize">{user?.role}</div>
              </div>
              <button
                onClick={handleLogout}
                title="Sign out"
                className="p-1.5 rounded text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </header>

      <div className="flex-1 flex max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 gap-6">
        <aside className="w-60 flex-shrink-0">
          <nav className="space-y-1">
            <Link
              to="/"
              className={`flex items-center space-x-3 px-3 py-2.5 text-sm font-medium rounded-md transition-colors ${
                location.pathname === '/' 
                  ? 'bg-blue-50 text-blue-700 font-semibold border-l-4 border-blue-600 rounded-l-none' 
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <LayoutDashboard className="w-4 h-4" />
              <span>Dashboard Overview</span>
            </Link>

            {user?.role === 'admin' && (
              <Link
                to="/users"
                className={`flex items-center space-x-3 px-3 py-2.5 text-sm font-medium rounded-md transition-colors ${
                  location.pathname === '/users' 
                    ? 'bg-blue-50 text-blue-700 font-semibold border-l-4 border-blue-600 rounded-l-none' 
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Users className="w-4 h-4" />
                <span>Staff Management</span>
              </Link>
            )}

            <div className="pt-4 mt-4 border-t border-slate-200">
              <div className="px-3 py-2 text-xs font-semibold text-slate-400 uppercase tracking-wider">
                Sprint 1 Foundation
              </div>
              <div className="px-3 py-2 text-xs text-slate-500 leading-relaxed">
                Core services online. Repair intake and mobile views will unlock in Sprint 2.
              </div>
            </div>
          </nav>
        </aside>

        <main className="flex-1 min-w-0">
          <Outlet />
        </main>
      </div>

      <footer className="bg-white border-t border-slate-200 text-xs text-slate-500 py-3">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between">
          <div>ServiceTrack System Foundation • Sprint 1</div>
          <div className="flex items-center space-x-4">
            <span>FastAPI Backend</span>
            <span>•</span>
            <span>PostgreSQL / Supabase</span>
            <span>•</span>
            <span>React + Vite</span>
          </div>
        </div>
      </footer>
    </div>
  );
};
