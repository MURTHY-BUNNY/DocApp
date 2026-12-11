import { Link } from 'react-router-dom';
import { ArrowRight, HeartHandshake, ShieldCheck, Stethoscope } from 'lucide-react';
import { FeatureNotice, PageIntro } from '../components/PortalUI';

const principles = [
  {
    icon: Stethoscope,
    title: 'Care that is easy to find',
    description: 'Explore the current doctor directory and review profile information before choosing where to seek care.',
  },
  {
    icon: ShieldCheck,
    title: 'Security before convenience',
    description: 'Patient sign-in uses a backend session and requires the configured MSG91 verification flow before issuing a DocCare session.',
  },
  {
    icon: HeartHandshake,
    title: 'Built to grow responsibly',
    description: 'Clinical and operational workflows will become available when their authenticated backend services are implemented.',
  },
];

export default function About() {
  return (
    <main className="public-page">
      <section className="public-hero">
        <div className="container public-hero-content">
          <PageIntro
            eyebrow="About DocCare"
            title="A clearer way to navigate care"
            description="DocCare brings care discovery and secure account access together in one healthcare platform."
          />
          <FeatureNotice>
            DocCare includes MongoDB-backed authentication, doctor profiles, appointments, medical records, prescriptions, notifications, and support enquiries.
          </FeatureNotice>
        </div>
      </section>
      <section className="container public-section">
        <div className="public-principles">
          {principles.map(({ icon: Icon, title, description }) => (
            <article className="public-principle-card" key={title}>
              <span className="public-principle-icon"><Icon size={22} aria-hidden="true" /></span>
              <h2>{title}</h2>
              <p>{description}</p>
            </article>
          ))}
        </div>
        <div className="public-cta">
          <div>
            <span className="eyebrow">Explore DocCare</span>
            <h2>Start with the services available today</h2>
            <p>Browse approved doctors or create an account to use the available secure services.</p>
          </div>
          <div className="public-cta-actions">
            <Link className="btn btn-primary" to="/doctors">Find Doctors <ArrowRight size={16} /></Link>
            <Link className="btn btn-outline" to="/signup">Create an account</Link>
          </div>
        </div>
      </section>
    </main>
  );
}
