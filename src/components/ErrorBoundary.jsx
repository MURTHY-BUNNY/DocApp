import { Component } from 'react';
import { Link } from 'react-router-dom';

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="error-boundary-page">
          <section className="error-boundary-card" role="alert">
            <span className="eyebrow">Something went wrong</span>
            <h1>This page could not be displayed</h1>
            <p>Reload the page or return to DocCare home. If the problem persists, try again later.</p>
            <div className="error-boundary-actions">
              <button className="btn btn-primary" type="button" onClick={() => window.location.reload()}>Reload page</button>
              <Link className="btn btn-outline" to="/">Return home</Link>
            </div>
          </section>
        </main>
      );
    }

    return this.props.children;
  }
}
