import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { LEGAL_DOCUMENTS, LEGAL_UPDATED, type LegalBlock } from '../content/legal';

interface LegalPageProps {
  doc: keyof typeof LEGAL_DOCUMENTS;
}

const Block: React.FC<{ block: LegalBlock }> = ({ block }) =>
  typeof block === 'string' ? (
    <p className="text-sm sm:text-base leading-relaxed text-[var(--color-text-secondary)]">{block}</p>
  ) : (
    <ul className="list-disc pl-5 space-y-2 text-sm sm:text-base leading-relaxed text-[var(--color-text-secondary)]">
      {block.list.map((item) => <li key={item}>{item}</li>)}
    </ul>
  );

export const LegalPage: React.FC<LegalPageProps> = ({ doc }) => {
  const page = LEGAL_DOCUMENTS[doc];
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
    document.title = `${page.title} · Alongby`;
  }, [page.title]);

  return (
    <div className="min-w-0 bg-[var(--color-bg-app)] text-[var(--color-text-primary)]">
      <article className="max-w-3xl mx-auto px-4 sm:px-6 py-16 sm:py-24">
        <Link to="/" className="inline-flex text-xs font-semibold text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] underline underline-offset-4 mb-10">Back to Alongby</Link>
        <h1 className="typo-page-title mb-3">{page.title}</h1>
        <p className="text-xs text-[var(--color-text-muted)] mb-8">Last updated {LEGAL_UPDATED}</p>
        <p className="text-base sm:text-lg leading-relaxed text-[var(--color-text-secondary)] mb-12">{page.intro}</p>
        <div className="space-y-10">
          {page.sections.map((section) => (
            <section key={section.heading} className="space-y-3">
              <h2 className="typo-card-title text-[var(--color-text-primary)]">{section.heading}</h2>
              {section.body.map((block, i) => <Block key={i} block={block} />)}
            </section>
          ))}
        </div>
        <nav aria-label="Legal" className="mt-16 pt-6 border-t border-[var(--color-border)] flex flex-wrap gap-x-6 gap-y-2 text-sm">
          <Link to="/terms" className="underline underline-offset-4">Terms of Service</Link>
          <Link to="/privacy" className="underline underline-offset-4">Privacy Policy</Link>
          <Link to="/cookies" className="underline underline-offset-4">Cookie Policy</Link>
        </nav>
      </article>
    </div>
  );
};
