import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import Navbar from './components/Navbar';
import ProtectedRoute from './components/ProtectedRoute';
import { AuthProvider } from './context/AuthContext';
import AdminDashboard from './pages/AdminDashboard';
import BookingReceipt from './pages/BookingReceipt';
import CustomerDashboard from './pages/CustomerDashboard';
import Landing from './pages/Landing';
import Login from './pages/Login';
import ProviderApply from './pages/ProviderApply';
import ProviderDashboard from './pages/ProviderDashboard';
import Register from './pages/Register';

export default function App() {
  // Vite exposes the deployment base (e.g. "/sahulatfrontend/" on GitHub
  // Pages). React Router needs it without the trailing slash.
  const basename = import.meta.env.BASE_URL.replace(/\/+$/, '') || '/';

  return (
    <AuthProvider>
      <BrowserRouter basename={basename}>
        <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
          <Navbar />
          <main className="flex-1">
            <Routes>
              <Route path="/" element={<Landing />} />
              <Route path="/login" element={<Login />} />
              <Route path="/register" element={<Register />} />

              <Route
                path="/customer"
                element={
                  <ProtectedRoute allowedRoles={['Customer']}>
                    <CustomerDashboard />
                  </ProtectedRoute>
                }
              />

              <Route
                path="/provider"
                element={
                  <ProtectedRoute allowedRoles={['Provider']}>
                    <ProviderDashboard />
                  </ProtectedRoute>
                }
              />

              <Route
                path="/provider/apply"
                element={
                  <ProtectedRoute allowedRoles={['Provider']}>
                    <ProviderApply />
                  </ProtectedRoute>
                }
              />

              <Route
                path="/admin"
                element={
                  <ProtectedRoute allowedRoles={['Admin']}>
                    <AdminDashboard />
                  </ProtectedRoute>
                }
              />

              <Route
                path="/receipt/:bookingId"
                element={
                  <ProtectedRoute allowedRoles={['Customer', 'Provider', 'Admin']}>
                    <BookingReceipt />
                  </ProtectedRoute>
                }
              />

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </main>

          <footer className="border-t border-slate-200 bg-white no-print">
            <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
              <span>Sahulat Services Platform</span>
              <span>Verified Home & Technical Dispatch</span>
            </div>
          </footer>
        </div>
      </BrowserRouter>
    </AuthProvider>
  );
}
