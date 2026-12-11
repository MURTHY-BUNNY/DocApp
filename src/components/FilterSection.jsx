export default function FilterSection({ options, active, onChange }) {
  return (
    <div className="filters" role="group" aria-label="Specialization filters">
      {options.map(option => (
        <button type="button" key={option} aria-pressed={active === option} className={active === option ? 'filter active' : 'filter'} onClick={() => onChange(option)}>{option}</button>
      ))}
    </div>
  );
}
