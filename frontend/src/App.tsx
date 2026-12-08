import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './hooks/useAuth';
import { LanguageProvider } from './hooks/useLanguage';
import { ProtectedRoute } from './components/ProtectedRoute';
import { MainLayout } from './layouts/MainLayout';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { ServiceRequestsPage } from './pages/ServiceRequestsPage';
import { NewServiceRequestPage } from './pages/NewServiceRequestPage';
import { ServiceRequestDetailPage } from './pages/ServiceRequestDetailPage';
import { UsersPage } from './pages/UsersPage';
import { TechnicianQueuePage } from './pages/TechnicianQueuePage';
import { TechnicianJobDetailPage } from './pages/TechnicianJobDetailPage';
import { PublicTrackingPage } from './pages/PublicTrackingPage';
import { PlaceholderPage } from './pages/PlaceholderPage';
import { PwaUpdateBanner } from './components/PwaUpdateBanner';

export function App() {
  return (
    <LanguageProvider>
      <AuthProvider>
      <BrowserRouter>
        <Routes>
          {/* Public Customer Tracking Route - No authentication or app install required */}
          <Route path="/track/:trackingToken" element={<PublicTrackingPage />} />
          <Route path="/track" element={<PublicTrackingPage />} />

          {/* Authentication Route */}
          <Route path="/login" element={<LoginPage />} />

          {/* Technician Mobile-First Portal Routes */}
          <Route
            path="/technicians"
            element={
              <ProtectedRoute allowedRoles={['technician', 'admin', 'office']}>
                <TechnicianQueuePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/technician"
            element={
              <ProtectedRoute allowedRoles={['technician', 'admin']}>
                <TechnicianQueuePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/technician/jobs/:id"
            element={
              <ProtectedRoute allowedRoles={['technician', 'admin']}>
                <TechnicianJobDetailPage />
              </ProtectedRoute>
            }
          />

          {/* Office & Admin Desktop Layout Routes */}
          <Route
            path="/"
            element={
              <ProtectedRoute allowedRoles={['admin', 'office']}>
                <MainLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<DashboardPage />} />
            <Route path="service-requests" element={<ServiceRequestsPage />} />
            <Route path="service-requests/new" element={<NewServiceRequestPage />} />
            <Route path="service-requests/:id" element={<ServiceRequestDetailPage />} />
            <Route path="customers" element={<PlaceholderPage />} />
            <Route path="reports" element={<PlaceholderPage />} />
            <Route path="settings" element={<PlaceholderPage />} />
            <Route
              path="users"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <UsersPage />
                </ProtectedRoute>
              }
            />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        <PwaUpdateBanner />
      </BrowserRouter>
    </AuthProvider>
    </LanguageProvider>
  );
}

export default App;
