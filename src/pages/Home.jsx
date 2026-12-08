import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, CalendarCheck, Search, ShieldCheck, Clock3 } from 'lucide-react';
import { doctors, specializations } from '../data/doctors';
import DoctorCard from '../components/DoctorCard';
import SpecializationCard from '../components/SpecializationCard';
import SearchBar from '../components/SearchBar';
import { useState } from 'react';

export default function Home() {
  const [search, setSearch] = useState('');
  const [location, setLocation] = useState('');
  const [heroImage, setHeroImage] = useState('/images/doctor-clinical.jpg');
  const navigate = useNavigate();
  const submit = e => { e.preventDefault(); navigate(`/doctors?q=${encodeURIComponent(search)}&location=${encodeURIComponent(location)}`); };
  return (
    <>
      <section className="hero-section">
        <div className="container hero-grid">
          <div className="hero-copy">
            <span className="eyebrow"><ShieldCheck size={16} /> Trusted care, close to you</span>
            <h1>Your health deserves <span>expert attention.</span></h1>
            <p>Find the right doctor, compare specialists and book your appointment in minutes.</p>
            <div className="hero-actions"><Link className="btn btn-primary btn-large" to="/doctors"><CalendarCheck size={18} /> Book an Appointment</Link><a className="text-link" href="#how-it-works">How it works <ArrowRight size={16} /></a></div>
            <div className="trust-row"><div><strong>50+</strong><span>Specialists</span></div><div><strong>10k+</strong><span>Happy patients</span></div><div><strong>4.9</strong><span>Average rating</span></div></div>
          </div>
          <div className="hero-visual">
            <div className="hero-image"><img src={heroImage} alt="Doctors working together in a clinical environment" onError={() => setHeroImage('/images/doctor-clinical-fallback.jpg')} /></div>
            <div className="floating-card top"><span><CalendarCheck /></span><div><strong>Easy Booking</strong><small>Appointments in minutes</small></div></div>
            <div className="floating-card bottom"><span><Clock3 /></span><div><strong>Flexible Timing</strong><small>Find a slot that fits</small></div></div>
          </div>
        </div>
      </section>
      <section className="search-section"><div className="container"><form onSubmit={submit}><SearchBar value={search} onChange={setSearch} location={location} onLocationChange={setLocation} large /><button className="btn btn-primary search-submit"><Search size={18} /> Search Doctors</button></form></div></section>
      <section className="section"><div className="container"><div className="section-heading"><div><span className="eyebrow">Our specialties</span><h2>Find care for every need</h2></div><Link className="text-link" to="/doctors">View all doctors <ArrowRight size={16} /></Link></div><div className="specialty-grid">{specializations.map(item => <SpecializationCard key={item.name} item={item} />)}</div></div></section>
      <section className="section soft-section"><div className="container"><div className="section-heading"><div><span className="eyebrow">Top rated</span><h2>Featured doctors</h2></div><Link className="text-link" to="/doctors">View all <ArrowRight size={16} /></Link></div><div className="doctor-grid">{doctors.slice(0, 4).map(doctor => <DoctorCard key={doctor.id} doctor={doctor} />)}</div></div></section>
      <section className="section" id="how-it-works"><div className="container"><div className="center-heading"><span className="eyebrow">Simple process</span><h2>How it works</h2><p>Quality care is only three steps away.</p></div><div className="steps"><article><span>01</span><Search /><h3>Find your doctor</h3><p>Search by specialty, location or doctor name.</p></article><article><span>02</span><CalendarCheck /><h3>Choose a time</h3><p>Select an available date and convenient slot.</p></article><article><span>03</span><ShieldCheck /><h3>Confirm booking</h3><p>Review your details and secure your appointment.</p></article></div></div></section>
    </>
  );
}
