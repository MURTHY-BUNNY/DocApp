import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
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
import './styles/global.css';
import './styles/portal.css';

export default function App() {
  return (
    <BrowserRouter>
      <ErrorBoundary>
        <Navbar />
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/about" element={<About />} />
          <Route path="/contact" element={<Contact />} />
          <Route path="/signup" element={<Signup />} />
          <Route path="/signin" element={<Login />} />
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
        <Footer />
      </ErrorBoundary>
    </BrowserRouter>
  );
}
