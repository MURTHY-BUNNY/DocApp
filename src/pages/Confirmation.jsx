import { Link } from 'react-router-dom';
import { AlertCircle } from 'lucide-react';
import { FeatureNotice } from '../components/PortalUI';

export default function Confirmation() {
  return (
    <main className="confirmation-page">
      <div className="confirmation-card">
        <span className="success-icon unavailable-icon"><AlertCircle /></span>
        <h1>Appointment not confirmed</h1>
        <p className="success-copy">This page does not represent a saved appointment. DocCare’s backend does not currently provide booking or confirmation services.</p>
        <FeatureNotice variant="warning">No appointment was submitted, confirmed, or stored.</FeatureNotice>
        <div className="confirmation-actions">
          <Link className="btn btn-primary" to="/doctors">Browse doctors</Link>
          <Link className="btn btn-outline" to="/">Back to Home</Link>
        </div>
      </div>
    </main>
  );
}
