import React, { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Button } from '../components/ui/Button';
import { InvitationDemo, PathDemo, RecordDemo, ShortlistDemo } from '../components/demos/ProductDemos';
import { MATCHING_FACTORS, clientFeeLine, faqItems, paymentPoints, professionalCostPoints, twoPhaseText } from '../content/pricingCopy';

type PageKind = 'how' | 'clients' | 'professionals' | 'about';
interface ContentPageProps {
  kind: PageKind;
  onOpenAuth?: (mode?: 'signin' | 'signup', role?: 'client' | 'professional') => void;
}

const howSteps = [
  { title: 'Start with a project brief', text: 'Describe the outcome you want, the services you need, your preferred timeline and an indicative budget. The guided brief helps make the scope understandable to everyone reviewing it. You can save your progress before submitting.' },
  { title: 'Review and matching', text: 'A submitted brief goes through a suitability review. Alongby considers professional expertise, experience, budget alignment and declared availability before inviting relevant specialists to respond. Invited professionals decide for themselves whether to quote.' },
  { title: 'Compare a short list', text: 'Professionals who receive an invitation can review the requirements and choose to quote or decline. When enough suitable responses have been reviewed, a short list of usually two or three professionals is shared with the client.' },
  { title: 'Choose and define the work', text: 'The client selects a preferred professional. The next step is a structured proposal setting out deliverables, assumptions, exclusions, timeline, revision allowances and agreed fees. A brief or an indicative quote is not itself an agreement.' },
  { title: 'Confirm the agreement', text: 'Both parties review and accept the resulting contract. Acceptance is recorded, so decisions stay traceable and both sides share one reference for the engagement.' },
  { title: 'Work in two phases', text: twoPhaseText },
] as const;

const clientFeatures = [
  { title: 'Brief once, explain clearly', text: 'A guided flow captures objectives, deliverables, reference material, budget expectations and timing without relying on scattered messages.' },
  { title: 'A short list, not a public bidding feed', text: 'Rather than receiving unlimited unsolicited pitches, you evaluate a small group of professionals who have seen your requirements and chosen to respond.' },
  { title: 'Compare offers with context', text: 'Look beyond price by reviewing relevant skills, experience, approach and estimated timing alongside each quote.' },
  { title: 'Agree before work begins', text: 'Selected projects progress to a proposal and contract that make scope boundaries, revisions, milestones and commercial terms explicit.' },
] as const;

const professionalFeatures = [
  { title: 'Show the work you do best', text: 'Present your services, experience, portfolio, working languages and minimum project budget in a professional profile.' },
  { title: 'Keep your availability current', text: 'Set your availability and capacity so invitations can take your schedule into account.' },
  { title: 'Review before you quote', text: 'Invitations include a structured brief and indicative budget. Assess the fit, decide whether to respond and submit a tailored fee, timeline and approach.' },
  { title: 'Move forward on clear terms', text: 'If selected, collaborate on a defined proposal and review the contract before formally accepting the engagement.' },
] as const;

const values = [
  { title: 'A smaller, better set of choices', text: 'Thoughtful matching matters more than a long directory. We want clients to spend their time evaluating fit, not filtering noise.' },
  { title: 'Respect for professional expertise', text: 'Independent specialists deserve enough context to decide whether a project is right for them before investing in a quote.' },
  { title: 'Clarity before commitment', text: 'Budgets, quotes, proposals and signed terms serve different purposes. Each should be understandable at the moment it matters.' },
  { title: 'A connected project record', text: 'Important decisions and acceptance steps belong with the project, so both parties can see what was agreed.' },
] as const;

const pageData: Record<PageKind, { eyebrow: string; title: string; intro: string; Demo: React.FC }> = {
  how: {
    eyebrow: 'How Alongby works',
    title: 'From the first brief to a clear agreement.',
    intro: 'Alongby brings project definition, professional matching, proposals and agreement into one guided experience. Here is what happens at each stage and what you can expect.',
    Demo: PathDemo,
  },
  clients: {
    eyebrow: 'For clients',
    title: 'The right professional, with a clearer path forward.',
    intro: 'Launching a website, shaping a brand or building an app? Describe the work once, compare a short list of suitable specialists and agree on clear terms before anything starts.',
    Demo: ShortlistDemo,
  },
  professionals: {
    eyebrow: 'For professionals',
    title: 'Relevant opportunities. Clear expectations.',
    intro: 'Alongby is for independent digital and creative professionals who want to evaluate serious project briefs on their merits. Build a considered profile, keep your availability up to date and respond when the work genuinely fits.',
    Demo: InvitationDemo,
  },
  about: {
    eyebrow: 'Our approach',
    title: 'Better collaboration begins before the work.',
    intro: 'Good projects need more than a talented professional. They need shared context, realistic expectations and an agreed way forward. Alongby is designed to make those foundations easier to establish.',
    Demo: RecordDemo,
  },
};

const detailSections = {
  clients: [
    { title: 'Digital work, without the guesswork', text: 'Describe your goals and requirements through a structured brief. Alongby reviews the project before identifying specialists whose expertise and stated parameters may align.' },
    { title: 'Your choice, with the information you need', text: 'Compare a short list with relevant credentials, approach notes and project-specific quotes. You choose whom to work with; the platform never assigns a professional automatically.' },
    { title: 'From quote to working agreement', text: 'Once you make a selection, the proposal sets out what will be delivered, when, under which assumptions and on what commercial terms. Both parties then review the contract before the engagement moves ahead.' },
  ],
  professionals: [
    { title: 'Be discovered for the right reasons', text: 'Your profile communicates your primary disciplines, skills and relevant experience. Matching considers the requirements of the project alongside the information you have provided.' },
    { title: 'Decide where to invest your time', text: 'An invitation lets you inspect the brief and budget context privately. You can submit a tailored quote or decline when availability, budget or scope does not fit.' },
    { title: 'Work from agreed scope', text: 'If a client selects you, a structured proposal establishes deliverables, timeline, revision terms and milestones. Contract acceptance records the agreement before the work continues.' },
  ],
} as const;

const SectionGrid: React.FC<{ items: readonly { title: string; text: string }[] }> = ({ items }) => (
  <div className="grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-9">
    {items.map((item, index) => (
      <article key={item.title} className="border-t border-[var(--color-border-strong)] pt-5 min-w-0">
        <span className="font-serif text-base text-[var(--color-text-muted)] tabular-nums">{String(index + 1).padStart(2, '0')}</span>
        <h3 className="mt-4 mb-2 typo-card-title text-[var(--color-text-primary)]">{item.title}</h3>
        <p className="text-sm sm:text-base leading-relaxed text-[var(--color-text-secondary)] max-w-xl">{item.text}</p>
      </article>
    ))}
  </div>
);

const BulletList: React.FC<{ items: readonly string[] }> = ({ items }) => (
  <ul className="max-w-3xl space-y-3">
    {items.map((item) => (
      <li key={item} className="flex gap-3 text-sm sm:text-base leading-relaxed text-[var(--color-text-secondary)]">
        <span aria-hidden="true" className="mt-[0.6em] h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--color-text-primary)]" />
        <span>{item}</span>
      </li>
    ))}
  </ul>
);

export const ContentPage: React.FC<ContentPageProps> = ({ kind, onOpenAuth }) => {
  const location = useLocation();
  const { currentUser, userProfile } = useAuth();
  const page = pageData[kind];

  useEffect(() => {
    if (!location.hash) {
      window.scrollTo({ top: 0, behavior: 'auto' });
      return;
    }
    const id = location.hash.slice(1);
    const frame = window.requestAnimationFrame(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: 'auto', block: 'start' });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [location.pathname, location.hash]);

  const dashboardPath = !userProfile
    ? '/'
    : userProfile.onboardingStatus === 'pending'
      ? `/onboarding/${userProfile.role === 'client' ? 'client' : 'professional'}`
      : userProfile.role === 'admin'
        ? '/admin'
        : `/${userProfile.role}`;

  return (
    <div className="min-w-0 bg-[var(--color-bg-app)] text-[var(--color-text-primary)]">
      <section className="bg-[var(--color-surface)] border-b border-[var(--color-border)] px-4 sm:px-6 lg:px-8 pt-16 pb-16 sm:pt-24 sm:pb-24">
        <div className="max-w-7xl mx-auto">
          <Link to="/" className="inline-flex items-center text-xs font-semibold text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] mb-10 underline underline-offset-4">Back to Alongby</Link>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-16 items-center">
            <div className="lg:col-span-7">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--color-text-muted)] mb-4">{page.eyebrow}</p>
              <h1 className="typo-hero max-w-4xl mb-6">{page.title}</h1>
              <p className="text-base sm:text-lg text-[var(--color-text-secondary)] max-w-2xl leading-relaxed">{page.intro}</p>
            </div>
            <div className="lg:col-span-5 aspect-[1/1] sm:aspect-[5/3] lg:aspect-[4/3]">
              <page.Demo />
            </div>
          </div>
        </div>
      </section>

      {kind === 'how' && (
        <>
          <section className="px-4 sm:px-6 lg:px-8 py-16 sm:py-24">
            <div className="max-w-7xl mx-auto">
              <h2 className="typo-section-heading mb-10">Your project, step by step</h2>
              <ol className="grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-10">
                {howSteps.map((step, index) => (
                  <li key={step.title} id={index === 4 ? 'agreements' : undefined} className="scroll-mt-24 border-t border-[var(--color-border-strong)] pt-5">
                    <span className="font-serif text-base text-[var(--color-text-muted)]">{String(index + 1).padStart(2, '0')}</span>
                    <h3 className="typo-card-title mt-4 mb-2">{step.title}</h3>
                    <p className="text-sm sm:text-base leading-relaxed text-[var(--color-text-secondary)] max-w-xl">{step.text}</p>
                  </li>
                ))}
              </ol>
            </div>
          </section>
          <section id="payments" className="scroll-mt-24 px-4 sm:px-6 lg:px-8 py-16 sm:py-20 bg-[var(--color-surface)] border-y border-[var(--color-border)]">
            <div className="max-w-7xl mx-auto">
              <h2 className="typo-section-heading mb-6">Budgets and payments</h2>
              <BulletList items={paymentPoints} />
            </div>
          </section>
          <section id="faq" className="scroll-mt-24 px-4 sm:px-6 lg:px-8 py-16 sm:py-24">
            <div className="max-w-7xl mx-auto">
              <h2 className="typo-section-heading mb-8">Questions people ask</h2>
              <div className="max-w-3xl divide-y divide-[var(--color-border)] border-y border-[var(--color-border)]">
                {faqItems.map((item) => (
                  <details key={item.q} className="group py-5">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-6 text-base font-semibold text-[var(--color-text-primary)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--color-primary)] [&::-webkit-details-marker]:hidden">
                      {item.q}
                      <span aria-hidden="true" className="text-xl leading-none text-[var(--color-text-muted)] transition-transform group-open:rotate-45">+</span>
                    </summary>
                    <p className="mt-3 text-sm sm:text-base leading-relaxed text-[var(--color-text-secondary)]">{item.a}</p>
                  </details>
                ))}
              </div>
            </div>
          </section>
        </>
      )}

      {kind === 'clients' && (
        <>
          <section className="px-4 sm:px-6 lg:px-8 py-16 sm:py-24"><div className="max-w-7xl mx-auto">
            <h2 className="typo-section-heading mb-3">What you gain</h2>
            <p className="mb-10 text-sm sm:text-base font-semibold text-[var(--color-text-primary)]">{clientFeeLine}</p>
            <SectionGrid items={clientFeatures} />
          </div></section>
          <section className="px-4 sm:px-6 lg:px-8 py-16 sm:py-20 bg-[var(--color-surface)] border-y border-[var(--color-border)]"><div className="max-w-7xl mx-auto">
            <h2 className="typo-section-heading mb-10">A more considered way to commission</h2><SectionGrid items={detailSections.clients} />
          </div></section>
          <section className="px-4 sm:px-6 lg:px-8 py-16 sm:py-20"><div className="max-w-7xl mx-auto max-w-3xl">
            <h2 className="typo-section-heading mb-4">Check your brief before you submit</h2>
            <p className="text-sm sm:text-base leading-relaxed text-[var(--color-text-secondary)] max-w-3xl">On the last step of the brief you can ask for a quick check. It lists the questions a professional would likely ask, such as missing features, unclear goals or a budget that looks low for the scope, and links each one to the right step. The check is optional and never blocks submission. Only the project scope is checked, without your name, business name or contact details.</p>
          </div></section>
        </>
      )}

      {kind === 'professionals' && (
        <>
          <section className="px-4 sm:px-6 lg:px-8 py-16 sm:py-24"><div className="max-w-7xl mx-auto">
            <h2 className="typo-section-heading mb-10">Built around your practice</h2><SectionGrid items={professionalFeatures} />
          </div></section>
          <section id="pricing" className="scroll-mt-24 px-4 sm:px-6 lg:px-8 py-16 sm:py-20 bg-[var(--color-surface)] border-y border-[var(--color-border)]"><div className="max-w-7xl mx-auto">
            <h2 className="typo-section-heading mb-6">What it costs</h2><BulletList items={professionalCostPoints} />
          </div></section>
          <section className="px-4 sm:px-6 lg:px-8 py-16 sm:py-20"><div className="max-w-7xl mx-auto">
            <h2 className="typo-section-heading mb-10">From invitation to agreement</h2><SectionGrid items={detailSections.professionals} />
          </div></section>
          <section id="matching" className="scroll-mt-24 px-4 sm:px-6 lg:px-8 py-16 sm:py-20 bg-[var(--color-surface)] border-y border-[var(--color-border)]"><div className="max-w-7xl mx-auto">
            <h2 className="typo-section-heading mb-4">How invitations are decided</h2>
            <p className="mb-8 text-sm sm:text-base leading-relaxed text-[var(--color-text-secondary)] max-w-3xl">First, eligibility: the service, your availability and your minimum project budget must fit the brief. Eligible professionals are then ranked on the factors below. An AI model may add a short, explained ranking for the administrator, but an administrator always decides who is invited. No one can pay for a better position.</p>
            <ul className="max-w-3xl divide-y divide-[var(--color-border)] border-y border-[var(--color-border)]">
              {MATCHING_FACTORS.map((f) => (
                <li key={f.label} className="flex items-start justify-between gap-6 py-3.5">
                  <div>
                    <p className="text-sm font-semibold text-[var(--color-text-primary)]">{f.label}</p>
                    <p className="text-sm text-[var(--color-text-secondary)]">{f.detail}</p>
                  </div>
                  <span className="shrink-0 text-sm tabular-nums text-[var(--color-text-muted)]">{f.weight}%</span>
                </li>
              ))}
            </ul>
          </div></section>
        </>
      )}

      {kind === 'about' && (
        <section className="px-4 sm:px-6 lg:px-8 py-16 sm:py-24"><div className="max-w-7xl mx-auto">
          <h2 className="typo-section-heading mb-10">What guides Alongby</h2><SectionGrid items={values} />
          <div className="mt-16 border-t border-[var(--color-border)] pt-9 max-w-3xl">
            <h2 className="typo-section-heading mb-4">A practical idea of trust</h2>
            <p className="text-sm sm:text-base leading-relaxed text-[var(--color-text-secondary)]">Trust grows when the process is visible. Alongby connects the initial brief with professional responses, a defined proposal, documented acceptance and the subsequent project record. It is designed to reduce uncertainty, not promise that every project will be a perfect match.</p>
          </div>
          <div className="mt-12 border-t border-[var(--color-border)] pt-9 max-w-3xl">
            <h2 className="typo-section-heading mb-4">Who is behind Alongby</h2>
            <p className="text-sm sm:text-base leading-relaxed text-[var(--color-text-secondary)]">Alongby is built in Athens, Greece. Every brief is reviewed before any professional is invited to quote, and an administrator approves every invitation.</p>
          </div>
        </div></section>
      )}

      <section className="px-4 sm:px-6 lg:px-8 py-16 sm:py-20 bg-[var(--color-surface-secondary)]">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <h2 className="typo-section-heading mb-3">Ready to start?</h2>
            <p className="text-sm sm:text-base text-[var(--color-text-secondary)] max-w-xl leading-relaxed">Start a brief for your project, or introduce your practice as a professional.</p>
          </div>
          {currentUser && userProfile ? (
            <Link to={dashboardPath} className="inline-flex items-center gap-2 text-sm font-semibold underline underline-offset-4">Go to your workspace <ArrowRight className="w-4 h-4" aria-hidden="true" /></Link>
          ) : (
            <div className="flex flex-col sm:flex-row gap-3">
              <Button variant="primary" size="lg" onClick={() => onOpenAuth?.('signup', 'client')} rightIcon={<ArrowRight className="w-4 h-4" />}>Start a project</Button>
              <Button variant="outline" size="lg" onClick={() => onOpenAuth?.('signup', 'professional')}>Join as a professional</Button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
