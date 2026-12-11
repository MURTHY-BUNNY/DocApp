import { Link } from 'react-router-dom';
import { ArrowLeft, Search } from 'lucide-react';

export default function NotFound() {
  return (
    <main className="error-boundary-page">
      <section className="error-boundary-card">
        <span className="portal-empty-icon"><Search size={24} aria-hidden="true" /></span>
        <span className="eyebrow">404 · Page not found</span>
        <h1>This page isn’t available</h1>
        <p>Check the address or return to the DocCare home page.</p>
        <Link className="btn btn-primary" to="/"><ArrowLeft size={16} /> Go to home</Link>
      </section>
    </main>
  );
}
