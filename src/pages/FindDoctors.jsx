import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { doctors } from '../data/doctors';
import DoctorCard from '../components/DoctorCard';
import SearchBar from '../components/SearchBar';
import FilterSection from '../components/FilterSection';

export default function FindDoctors() {
  const [params] = useSearchParams();
  const [query, setQuery] = useState(params.get('q') || '');
  const [location, setLocation] = useState(params.get('location') || '');
  const [filter, setFilter] = useState(params.get('specialty') || 'All');
  useEffect(() => { if (params.get('specialty')) setFilter(params.get('specialty')); }, [params]);
  const filtered = doctors.filter(d => {
    const text = `${d.name} ${d.specialization}`.toLowerCase();
    return (filter === 'All' || d.specialization === filter) && text.includes(query.toLowerCase());
  });
  return (
    <main className="page">
      <section className="page-header"><div className="container"><span className="eyebrow">Find the right specialist</span><h1>Doctors near you</h1><p>Browse our experienced healthcare professionals.</p></div></section>
      <div className="container find-layout">
        <aside className="filter-sidebar"><h3>Specialization</h3><FilterSection options={['All', 'General Medicine', 'Cardiology', 'Dermatology', 'Pediatrics', 'Orthopedics']} active={filter} onChange={setFilter} /></aside>
        <section className="results">
          <SearchBar value={query} onChange={setQuery} location={location} onLocationChange={setLocation} />
          <div className="results-heading"><h2>{filtered.length} doctors found</h2><span>Available this week</span></div>
          <div className="doctor-grid find-grid">{filtered.map(doctor => <DoctorCard key={doctor.id} doctor={doctor} />)}</div>
          {!filtered.length && <div className="empty-state"><h3>No doctors found</h3><p>Try changing your search or specialization.</p></div>}
        </section>
      </div>
    </main>
  );
}
