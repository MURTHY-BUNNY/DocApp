import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import ErrorBoundary from './components/ErrorBoundary';
import ProtectedRoute from './components/ProtectedRoute';
import Home from './pages/Home';
import About from './pages/About';
import Contact from './pages/Contact';
import NotFound from './pages/NotFound';
import { Signup, Login } from './pages/Auth';
import FindDoctors from './pages/FindDoctors';
import DoctorProfile from './pages/DoctorProfile';
import BookAppointment from './pages/BookAppointment';
import Confirmation from './pages/Confirmation';
import MyAppointments from './pages/MyAppointments';
import RoleDashboard from './pages/RoleDashboard';
import AdminLogin from './pages/AdminLogin';
import AdminDashboard from './pages/AdminDashboard';
import './styles/global.css';
import './styles/portal.css';

function AppRoutes() {
  const location = useLocation();
  const isAdminPath = location.pathname.startsWith('/admin');

  return (
    <ErrorBoundary>
      {!isAdminPath && <Navbar />}
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/about" element={<About />} />
          <Route path="/contact" element={<Contact />} />
          <Route path="/signup" element={<Signup />} />
          <Route path="/signin" element={<Login />} />
          <Route path="/admin/login" element={<AdminLogin />} />
          <Route path="/admin" element={<Navigate to="/admin/dashboard" replace />} />
          <Route path="/admin/dashboard" element={<ProtectedRoute allowedRole="admin"><AdminDashboard /></ProtectedRoute>} />
          <Route path="/login" element={<Navigate to="/signin" replace />} />
          <Route path="/doctor/dashboard" element={<RoleDashboard role="doctor" />} />
          <Route path="/receptionist/dashboard" element={<RoleDashboard role="receptionist" />} />
          <Route path="/patient/dashboard" element={<RoleDashboard role="patient" />} />
          <Route path="/doctors" element={<FindDoctors />} />
          <Route path="/doctors/:id" element={<DoctorProfile />} />
          <Route path="/book/:id" element={<ProtectedRoute allowedRole="patient"><BookAppointment /></ProtectedRoute>} />
          <Route path="/confirmation" element={<ProtectedRoute allowedRole="patient"><Confirmation /></ProtectedRoute>} />
          <Route path="/appointments" element={<ProtectedRoute allowedRole="patient"><MyAppointments /></ProtectedRoute>} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      {!isAdminPath && <Footer />}
    </ErrorBoundary>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  );
}
