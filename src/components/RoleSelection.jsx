import { useRef } from 'react';
import { ClipboardList, Stethoscope, UserRound } from 'lucide-react';

const roles = [
  { id: 'doctor', label: 'Doctor', detail: 'Manage your practice and patient care.', Icon: Stethoscope },
  { id: 'patient', label: 'Patient', detail: 'Find care and manage your appointments.', Icon: UserRound },
  { id: 'receptionist', label: 'Receptionist', detail: 'Coordinate visits and support your clinic.', Icon: ClipboardList },
];

export default function RoleSelection({ selectedRole, onSelect }) {
  const buttons = useRef([]);
  const selectedIndex = roles.findIndex(role => role.id === selectedRole);

  const handleKeyDown = (event, index) => {
    let nextIndex = index;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') nextIndex = (index + 1) % roles.length;
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') nextIndex = (index + roles.length - 1) % roles.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = roles.length - 1;
    else return;
    event.preventDefault();
    onSelect(roles[nextIndex].id);
    buttons.current[nextIndex]?.focus();
  };

  return (
    <div className="role-selection" role="radiogroup" aria-label="Select your account type">
      {roles.map(({ id, label, detail, Icon }, index) => (
        <button
          className={`role-card${selectedRole === id ? ' selected' : ''}`}
          type="button"
          role="radio"
          aria-checked={selectedRole === id}
          tabIndex={selectedIndex === index || (selectedIndex === -1 && index === 0) ? 0 : -1}
          key={id}
          onClick={() => onSelect(id)}
          onKeyDown={event => handleKeyDown(event, index)}
          ref={element => { buttons.current[index] = element; }}
        >
          <span className="role-icon"><Icon size={21} aria-hidden="true" /></span>
          <span className="role-copy"><strong>{label}</strong><small>{detail}</small></span>
          <span className="role-indicator" aria-hidden="true" />
        </button>
      ))}
    </div>
  );
}
