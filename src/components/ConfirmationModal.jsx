import { AlertTriangle, X } from 'lucide-react';

export default function ConfirmationModal({ open, onClose, onConfirm, title = 'Cancel appointment?', message = 'Are you sure you want to cancel this appointment? This action cannot be undone.' }) {
  if (!open) return null;
  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={onClose}>
      <div className="modal" role="dialog" aria-modal="true" onMouseDown={e => e.stopPropagation()}>
        <button className="modal-close" aria-label="Close" onClick={onClose}><X /></button>
        <span className="modal-icon"><AlertTriangle /></span>
        <h3>{title}</h3><p>{message}</p>
        <div className="modal-actions"><button className="btn btn-outline" onClick={onClose}>Keep Appointment</button><button className="btn btn-danger" onClick={onConfirm}>Yes, Cancel</button></div>
      </div>
    </div>
  );
}
