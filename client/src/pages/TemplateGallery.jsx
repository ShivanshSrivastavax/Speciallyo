import React from 'react';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import LetterEnvelope from '../components/LetterEnvelope';
import { letterTemplates, templatePath } from '../proposals/presets';
import { useAuthStore } from '../store/authStore';

export default function TemplateGallery() {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  return (
    <section className="site-shell site-page">
      <h1 className="site-heading">Proposal templates</h1>
      <p className="site-muted mt-3 mb-7">Pick a starting point and make the letter yours.</p>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {letterTemplates.map((template) => (
          <article key={template.id} className="site-panel grid content-start gap-4">
            <div className="letter-theme template-art" data-letter-theme={template.theme}>
              <LetterEnvelope theme={template.theme} />
            </div>
            <div>
              <h2 className="font-semibold text-xl">{template.name}</h2>
              <p className="site-muted mt-1 text-sm">{template.description}</p>
            </div>
            <div className="flex flex-wrap gap-2 items-center">
              <Link className="site-button" to={isAuthenticated ? templatePath(template.id) : '/register'}
                state={{ from: templatePath(template.id) }} aria-label={`Use ${template.name}`}>
                Use template <ArrowRight size={16} />
              </Link>
              <Link className="site-button site-button-light" to={`/demo?template=${template.id}`} aria-label={`Preview ${template.name}`}>Preview</Link>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
