import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, CalendarCheck, Search, ShieldCheck, Clock3 } from 'lucide-react';
import { specializations } from '../data/doctors';
import DoctorCard from '../components/DoctorCard';
import SpecializationCard from '../components/SpecializationCard';
import SearchBar from '../components/SearchBar';
import { EmptyState } from '../components/PortalUI';
import { listDoctors } from '../services/doctorService';

export default function Home() {
  const [search, setSearch] = useState('');
  const [location, setLocation] = useState('');
  const [heroImage, setHeroImage] = useState('/images/doctor-clinical.jpg');
  const [retry, setRetry] = useState(0);
  const [directoryState, setDirectoryState] = useState({ retry: -1, doctors: [], error: '' });
  const directoryResult = directoryState.retry === retry ? directoryState : null;
  const doctors = directoryResult?.doctors || [];
  const directoryLoading = directoryResult === null;
  const directoryError = directoryResult?.error || '';
  const navigate = useNavigate();
  const submit = e => { e.preventDefault(); navigate(`/doctors?q=${encodeURIComponent(search)}&location=${encodeURIComponent(location)}`); };

  useEffect(() => {
    const controller = new AbortController();
    listDoctors({ page: 1, limit: 4, sortBy: 'name' }, controller.signal)
      .then(result => setDirectoryState({ retry, doctors: result.doctors, error: '' }))
      .catch(error => {
        if (!controller.signal.aborted) setDirectoryState({ retry, doctors: [], error: error.message });
      });
    return () => controller.abort();
  }, [retry]);

  return (
    <>
      <section className="hero-section">
        <div className="container hero-grid">
          <div className="hero-copy">
            <span className="eyebrow"><ShieldCheck size={16} /> Trusted care, close to you</span>
            <h1>Your health deserves <span>expert attention.</span></h1>
            <p>Explore public profiles for active doctors approved to appear in the DocCare directory.</p>
            <div className="hero-actions"><Link className="btn btn-primary btn-large" to="/doctors"><CalendarCheck size={18} /> Browse Doctors</Link><a className="text-link" href="#how-it-works">Explore DocCare <ArrowRight size={16} /></a></div>
            <div className="trust-row"><div><strong>Public profiles</strong><span>Approved doctors</span></div><div><strong>Secure</strong><span>Role-based sign-in</span></div><div><strong>Live search</strong><span>Directory filters</span></div></div>
          </div>
          <div className="hero-visual">
            <div className="hero-image"><img src={heroImage} alt="Doctors working together in a clinical environment" onError={() => setHeroImage('/images/doctor-clinical-fallback.jpg')} /></div>
            <div className="floating-card top"><span><CalendarCheck /></span><div><strong>Doctor directory</strong><small>Approved profiles to explore</small></div></div>
            <div className="floating-card bottom"><span><Clock3 /></span><div><strong>Clinic tools</strong><small>Backend integration in progress</small></div></div>
          </div>
        </div>
      </section>
      <section className="search-section"><div className="container"><form onSubmit={submit}><SearchBar value={search} onChange={setSearch} location={location} onLocationChange={setLocation} large /><button className="btn btn-primary search-submit"><Search size={18} /> Search Doctors</button></form></div></section>
      <section className="section"><div className="container"><div className="section-heading"><div><span className="eyebrow">Our specialties</span><h2>Find care for every need</h2></div><Link className="text-link" to="/doctors">View all doctors <ArrowRight size={16} /></Link></div><div className="specialty-grid">{specializations.map(item => <SpecializationCard key={item.name} item={item} />)}</div></div></section>
      <section className="section soft-section">
        <div className="container">
          <div className="section-heading"><div><span className="eyebrow">Approved directory</span><h2>Explore doctor profiles</h2></div><Link className="text-link" to="/doctors">Browse directory <ArrowRight size={16} /></Link></div>
          {directoryLoading && <p role="status">Loading doctor profiles…</p>}
          {!directoryLoading && directoryError && (
            <div className="directory-error" role="alert">
              <p>{directoryError}</p>
              <button className="btn btn-outline" type="button" onClick={() => setRetry(value => value + 1)}>Try again</button>
            </div>
          )}
          {!directoryLoading && !directoryError && doctors.length > 0 && (
            <div className="doctor-grid">{doctors.map(doctor => <DoctorCard key={doctor.id} doctor={doctor} />)}</div>
          )}
          {!directoryLoading && !directoryError && doctors.length === 0 && (
            <EmptyState title="No approved doctors listed yet" description="Doctor profiles will appear here after they are approved and published." />
          )}
        </div>
      </section>
      <section className="section" id="how-it-works"><div className="container"><div className="center-heading"><span className="eyebrow">Available today</span><h2>Explore DocCare</h2><p>See what is connected now and what is being prepared.</p></div><div className="steps"><article><span>01</span><Search /><h3>Browse the directory</h3><p>Search approved doctor profiles by name, specialization, location, experience, or fee.</p></article><article><span>02</span><ShieldCheck /><h3>Use secure sign-in</h3><p>Patient access requires password validation and the configured MSG91 verification flow.</p></article><article><span>03</span><CalendarCheck /><h3>Clinic tools are next</h3><p>Appointment and management workflows need dedicated backend APIs before they can save data.</p></article></div></div></section>
      <section className="home-info-band"><div className="container"><div><span className="eyebrow">Learn more</span><h2>Questions about what is available?</h2><p>Read about the current DocCare experience or see the contact workflow status.</p></div><div className="public-cta-actions"><Link className="btn btn-outline" to="/about">About DocCare</Link><Link className="btn btn-primary" to="/contact">Contact Us</Link></div></div></section>
    </>
  );
}
