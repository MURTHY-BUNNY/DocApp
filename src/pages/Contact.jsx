import { useState } from 'react';
import { Mail, MessageSquareText } from 'lucide-react';
import { FeatureNotice, PageIntro } from '../components/PortalUI';
import apiClient from '../services/apiClient';

export default function Contact() {
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async event => {
    event.preventDefault();
    setError('');
    setSaving(true);
    const form = new FormData(event.currentTarget);
    try {
      await apiClient.post('/support/contact', {
        name: form.get('name'),
        email: form.get('email'),
        subject: 'Website enquiry',
        message: form.get('message'),
      });
      setSubmitted(true);
      event.currentTarget.reset();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="public-page">
      <section className="public-hero">
        <div className="container public-hero-content">
          <PageIntro
            eyebrow="Contact DocCare"
            title="How can we help?"
            description="Submit a support enquiry through the DocCare support service."
          />
        </div>
      </section>
      <section className="container contact-layout public-section">
        <div className="contact-copy">
          <span className="contact-icon"><MessageSquareText size={23} /></span>
          <h2>We’re here to help</h2>
          <p>Messages are stored securely for DocCare support follow-up. Do not include sensitive medical or payment details.</p>
          <FeatureNotice variant="warning">
            Do not enter medical, payment, password, or other sensitive information in this form.
          </FeatureNotice>
        </div>
        <form className="contact-form" onSubmit={handleSubmit}>
          <label className="form-field">Your name
            <input name="name" autoComplete="name" required maxLength={120} />
          </label>
          <label className="form-field">Email address
            <input name="email" type="email" autoComplete="email" required maxLength={254} />
          </label>
          <label className="form-field">Message
            <textarea name="message" rows="5" required maxLength={1000} />
          </label>
          {submitted && (
            <div className="feature-notice warning" role="status">
              <Mail size={18} aria-hidden="true" />
              <p>Your enquiry was submitted successfully.</p>
            </div>
          )}
          {error && <p className="error" role="alert">{error}</p>}
          <button className="btn btn-primary" type="submit" disabled={saving}>{saving ? 'Submitting…' : 'Submit enquiry'}</button>
        </form>
      </section>
    </main>
  );
}
