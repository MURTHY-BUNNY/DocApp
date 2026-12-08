import { CalendarDays, Mail, MapPin, Phone } from 'lucide-react';
import { Link } from 'react-router-dom';

export default function Footer() {
  return (
    <footer className="footer">
      <div className="container footer-grid">
        <div>
          <Link className="brand footer-brand" to="/">
            <span className="brand-mark"><CalendarDays size={22} /></span><span>Doc<span>Care</span></span>
          </Link>
          <p>Trusted healthcare appointments made simple, secure and convenient.</p>
        </div>
        <div><h4>Quick Links</h4><Link to="/doctors">Find a Doctor</Link><Link to="/appointments">My Appointments</Link><Link to="/signup">Create Account</Link></div>
        <div><h4>Contact</h4><p><Phone size={15} /> +1 (555) 123-4567</p><p><Mail size={15} /> support@doccare.com</p><p><MapPin size={15} /> 123 Health Avenue</p></div>
      </div>
      <div className="container footer-bottom">© 2026 DocCare. All rights reserved.</div>
    </footer>
  );
}
