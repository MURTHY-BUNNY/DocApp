import { AlertCircle, Info, Stethoscope } from 'lucide-react';

export function PageIntro({ eyebrow, title, description, actions }) {
  return (
    <header className="portal-page-intro">
      <div>
        {eyebrow && <span className="eyebrow">{eyebrow}</span>}
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {actions && <div className="portal-intro-actions">{actions}</div>}
    </header>
  );
}

export function FeatureNotice({ children, variant = 'info' }) {
  const Icon = variant === 'warning' ? AlertCircle : Info;
  return (
    <div className={`feature-notice ${variant}`} role="note">
      <Icon size={18} aria-hidden="true" />
      <p>{children}</p>
    </div>
  );
}

export function EmptyState({ title, description, icon: Icon = Stethoscope, action }) {
  return (
    <section className="portal-empty-state">
      <span className="portal-empty-icon"><Icon size={24} aria-hidden="true" /></span>
      <h2>{title}</h2>
      <p>{description}</p>
      {action && <div className="portal-empty-action">{action}</div>}
    </section>
  );
}
