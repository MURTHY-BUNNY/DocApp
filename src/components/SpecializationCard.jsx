import { Stethoscope, HeartPulse, Sparkles, Baby, Bone, ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';

const icons = { Stethoscope, HeartPulse, Sparkles, Baby, Bone };

export default function SpecializationCard({ item }) {
  const Icon = icons[item.icon];
  return (
    <Link className="specialty-card" to={`/doctors?specialty=${encodeURIComponent(item.name)}`}>
      <span className="specialty-icon"><Icon /></span>
      <h3>{item.name}</h3>
      <p>{item.description}</p>
      <span className="card-link">Explore <ArrowRight size={15} /></span>
    </Link>
  );
}
