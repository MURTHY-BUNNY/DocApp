import { CalendarDays, ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';

export default function Footer() {
  return (
    <footer className="footer">
      <div className="container footer-grid">
        <div>
          <Link className="brand footer-brand" to="/">
            <span className="brand-mark"><CalendarDays size={22} /></span><span>Doc<span>Care</span></span>
          </Link>
          <p>Secure access to doctors, appointments, medical records, and clinic services.</p>
        </div>
        <div><h4>Explore</h4><Link to="/doctors">Find a Doctor</Link><Link to="/about">About DocCare</Link><Link to="/signup">Create Account</Link></div>
        <div><h4>Support</h4><p>Send a support enquiry securely.</p><Link className="footer-contact-link" to="/contact">Contact DocCare <ArrowRight size={14} /></Link></div>
      </div>
      <div className="container footer-bottom">DocCare healthcare platform preview · Account services use the connected backend.</div>
    </footer>
  );
}
