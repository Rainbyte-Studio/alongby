import React, { useEffect, useRef, useState } from 'react';
import { Check, Sparkles, FileText, Send, CircleDot, Lock } from 'lucide-react';
import { PLATFORM_FEE } from '../../domain/commercialPolicy';

/**
 * Product demos for the public site: short, looping walk-throughs of real Alongby
 * screens (brief, brief check, short list, proposal, phase payments) drawn in HTML.
 * Sample data only. Loops pause off-screen; visitors who prefer reduced motion see
 * the finished state.
 */

function useDemoStep(steps: number, stepMs: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setStep(steps - 1);
      return;
    }
    let timer: number | undefined;
    let visible = false;
    const tick = () => {
      setStep((s) => (s + 1) % (steps + 1));
      timer = window.setTimeout(tick, stepMs);
    };
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !visible) {
          visible = true;
          timer = window.setTimeout(tick, stepMs);
        } else if (!entry.isIntersecting && visible) {
          visible = false;
          window.clearTimeout(timer);
        }
      },
      { threshold: 0.25 }
    );
    io.observe(el);
    return () => {
      io.disconnect();
      window.clearTimeout(timer);
    };
  }, [steps, stepMs]);
  // `steps` is a hold frame showing the finished state before the loop restarts.
  return { ref, step: Math.min(step, steps - 1) };
}

const show = (on: boolean, delay = 0): React.CSSProperties => ({
  opacity: on ? 1 : 0,
  transform: on ? 'translateY(0)' : 'translateY(10px)',
  transition: `opacity 420ms ease ${delay}ms, transform 420ms ease ${delay}ms`,
});

const Stage = React.forwardRef<HTMLDivElement, { children: React.ReactNode; className?: string }>(({ children, className = '' }, ref) => (
  <div
    ref={ref}
    aria-hidden="true"
    className={`relative w-full h-full overflow-hidden rounded-[var(--radius-card)] border border-[var(--color-border)] bg-[var(--color-surface-secondary)] ${className}`}
    style={{
      backgroundImage: 'radial-gradient(var(--color-border-strong) 1px, transparent 1.2px)',
      backgroundSize: '18px 18px',
    }}
  >
    {children}
  </div>
));
Stage.displayName = 'Stage';

const Card: React.FC<{ children: React.ReactNode; className?: string; style?: React.CSSProperties }> = ({ children, className = '', style }) => (
  <div
    className={`rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] shadow-[0_8px_24px_rgba(0,0,0,0.08)] ${className}`}
    style={style}
  >
    {children}
  </div>
);

const Avatar: React.FC<{ initials: string; tone?: number }> = ({ initials, tone = 0 }) => {
  const tones = ['#2c2b2e', '#7d6550', '#5f6b5e', '#6b5a6e'];
  return (
    <span
      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold text-white"
      style={{ background: tones[tone % tones.length] }}
    >
      {initials}
    </span>
  );
};

const Pill: React.FC<{ children: React.ReactNode; tone?: 'neutral' | 'success' | 'info' }> = ({ children, tone = 'neutral' }) => {
  const map = {
    neutral: 'bg-[var(--color-surface-secondary)] text-[var(--color-text-secondary)] border-[var(--color-border)]',
    success: 'bg-[var(--color-success-bg)] text-[var(--color-success-text)] border-[var(--color-success-border)]',
    info: 'bg-[var(--color-info-bg)] text-[var(--color-info-text)] border-[var(--color-info-border)]',
  } as const;
  return <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap ${map[tone]}`}>{children}</span>;
};

const Label: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--color-text-muted)]">{children}</p>
);

const Example: React.FC = () => (
  <span className="absolute bottom-2.5 right-3 text-[10px] text-[var(--color-text-muted)]">Example project</span>
);

const eur = (n: number) => `€${n.toLocaleString('en-IE')}`;
const SHORTLIST = [
  { initials: 'MK', name: 'Maria K.', role: 'Web designer', quote: 2100, weeks: 5 },
  { initials: 'DP', name: 'Dimitris P.', role: 'Full-stack developer', quote: 2350, weeks: 6 },
  { initials: 'AL', name: 'Anna L.', role: 'Web & brand studio', quote: 1950, weeks: 6 },
];

/* ------------------------------------------------------------------ */
/* Hero: brief → brief check → short list → selection → phases        */
/* ------------------------------------------------------------------ */
export const HeroDemo: React.FC = () => {
  const { ref, step } = useDemoStep(5, 2300);
  const chosen = SHORTLIST[0];
  const half = Math.round(chosen.quote / 2);
  return (
    <Stage ref={ref}>
      <div className="absolute inset-0 p-4 sm:p-6">
        <Card className="absolute left-[5%] top-[6%] w-[80%] max-w-[380px] p-4" style={show(step < 4)}>
          <div className="flex items-center justify-between gap-2">
            <Label>Project brief</Label>
            <Pill tone={step >= 1 ? 'info' : 'neutral'}>{step >= 1 ? 'Checked' : 'Draft'}</Pill>
          </div>
          <p className="mt-2 text-sm font-semibold text-[var(--color-text-primary)]">Website for a family bakery</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Pill>Websites</Pill>
            <Pill>Business website</Pill>
            <Pill>{eur(1800)}–{eur(2400)}</Pill>
            <Pill>6 weeks</Pill>
          </div>
          <div className="mt-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-secondary)] p-2.5" style={show(step >= 1, 100)}>
            <p className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--color-text-primary)]">
              <Sparkles className="h-3.5 w-3.5" /> Brief check · 2 questions
            </p>
            <p className="mt-1 text-[11px] leading-snug text-[var(--color-text-secondary)]">Do you need online orders, or a menu and opening hours only?</p>
          </div>
        </Card>

        <Card className="absolute right-[4%] top-[47%] w-[82%] max-w-[360px] p-4" style={show(step >= 2)}>
          <div className="flex items-center justify-between">
            <Label>Your short list</Label>
            <span className="text-[10px] text-[var(--color-text-muted)]">3 quotes</span>
          </div>
          <ul className="mt-2.5 space-y-2">
            {SHORTLIST.map((p, i) => {
              const selected = step >= 3 && i === 0;
              return (
                <li
                  key={p.initials}
                  className={`flex items-center gap-2.5 rounded-lg border p-2 transition-colors duration-300 ${selected ? 'border-[var(--color-text-primary)]' : 'border-transparent'}`}
                  style={show(step >= 2, 120 + i * 120)}
                >
                  <Avatar initials={p.initials} tone={i} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-[var(--color-text-primary)]">{p.name}</p>
                    <p className="truncate text-[10px] text-[var(--color-text-muted)]">{p.role}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs font-semibold tabular-nums text-[var(--color-text-primary)]">{eur(p.quote)}</p>
                    <p className="text-[10px] text-[var(--color-text-muted)]">{p.weeks} weeks</p>
                  </div>
                  {selected && <Check className="h-4 w-4 text-[var(--color-text-primary)]" />}
                </li>
              );
            })}
          </ul>
        </Card>

        <Card className="absolute left-[5%] top-[6%] w-[80%] max-w-[380px] p-4" style={show(step >= 4)}>
          <Label>Proposal accepted · {chosen.name}</Label>
          <div className="mt-2 space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[var(--color-text-secondary)]">Phase 1 · {eur(half)}</span>
              <Pill tone="success"><Check className="h-3 w-3" /> Paid</Pill>
            </div>
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[var(--color-text-secondary)]">Phase 2 · {eur(chosen.quote - half)}</span>
              <Pill>Before it starts</Pill>
            </div>
          </div>
        </Card>
      </div>
      <Example />
    </Stage>
  );
};

/* ------------------------------------------------------------------ */
/* Clients: compare a short list                                      */
/* ------------------------------------------------------------------ */
export const ShortlistDemo: React.FC = () => {
  const { ref, step } = useDemoStep(4, 1900);
  return (
    <Stage ref={ref}>
      <div className="absolute inset-0 flex items-center justify-center p-4 sm:p-6">
        <div className="grid w-full max-w-[520px] grid-cols-3 gap-2 sm:gap-3">
          {SHORTLIST.map((p, i) => {
            const focus = step === i;
            const selected = step === 3 && i === 0;
            return (
              <Card
                key={p.initials}
                className={`p-2.5 sm:p-3.5 transition-[transform,border-color] duration-300 ${focus || selected ? '-translate-y-1 border-[var(--color-text-primary)]' : ''}`}
                style={show(true, i * 120)}
              >
                <Avatar initials={p.initials} tone={i} />
                <p className="mt-2 truncate text-xs font-semibold text-[var(--color-text-primary)]">{p.name}</p>
                <p className="truncate text-[10px] text-[var(--color-text-muted)]">{p.role}</p>
                <p className="mt-3 text-sm font-semibold tabular-nums text-[var(--color-text-primary)]">{eur(p.quote)}</p>
                <p className="text-[10px] text-[var(--color-text-muted)]">{p.weeks} weeks · 2 revisions</p>
                <div className="mt-3 h-5">
                  {selected ? <Pill tone="success"><Check className="h-3 w-3" /> Selected</Pill> : <span className="text-[10px] text-[var(--color-text-muted)]">{i + 2} similar projects</span>}
                </div>
              </Card>
            );
          })}
        </div>
      </div>
      <Example />
    </Stage>
  );
};

/* ------------------------------------------------------------------ */
/* Professionals: invitation → review → quote                         */
/* ------------------------------------------------------------------ */
export const InvitationDemo: React.FC = () => {
  const { ref, step } = useDemoStep(4, 2000);
  const quote = 2400;
  const fee = PLATFORM_FEE.payer === 'professional' ? Math.round((quote * PLATFORM_FEE.percentage) / 100) : 0;
  return (
    <Stage ref={ref}>
      <div className="absolute inset-0 flex items-center justify-center p-4 sm:p-6">
        <Card className="w-full max-w-[360px] p-4" style={show(true)}>
          <div className="flex items-center justify-between gap-2">
            <Label>New invitation</Label>
            <Pill tone="info"><Lock className="h-3 w-3" /> Private</Pill>
          </div>
          <p className="mt-2 text-sm font-semibold text-[var(--color-text-primary)]">Online shop redesign</p>
          <p className="text-[11px] text-[var(--color-text-muted)]">E-commerce · {eur(2000)}–{eur(3000)} · Start in 2 weeks</p>
          <ul className="mt-3 space-y-1.5 text-[11px] text-[var(--color-text-secondary)]">
            {['Goals and deliverables', 'Existing assets', 'Timeline and budget'].map((t, i) => (
              <li key={t} className="flex items-center gap-2" style={show(step >= 1, i * 140)}>
                <Check className="h-3.5 w-3.5 text-[var(--color-text-primary)]" /> {t}
              </li>
            ))}
          </ul>
          <div className="mt-3 border-t border-[var(--color-border)] pt-3" style={show(step >= 2)}>
            <div className="flex items-center justify-between text-xs">
              <span className="text-[var(--color-text-secondary)]">Your quote</span>
              <span className="font-semibold tabular-nums text-[var(--color-text-primary)]">{eur(quote)}</span>
            </div>
            {fee > 0 && (
              <div className="mt-1 flex items-center justify-between text-[11px] text-[var(--color-text-muted)]">
                <span>You receive after the {PLATFORM_FEE.percentage}% fee</span>
                <span className="tabular-nums">{eur(quote - fee)}</span>
              </div>
            )}
          </div>
          <div className="mt-3 flex items-center justify-end" style={show(step >= 3)}>
            <Pill tone="success"><Send className="h-3 w-3" /> Quote sent</Pill>
          </div>
        </Card>
      </div>
      <Example />
    </Stage>
  );
};

/* ------------------------------------------------------------------ */
/* How it works: the project path                                     */
/* ------------------------------------------------------------------ */
const PATH = ['Brief submitted', 'Professionals invited', 'Short list shared', 'Proposal accepted', 'Contract signed', 'Phase 1 delivered'];
export const PathDemo: React.FC = () => {
  const { ref, step } = useDemoStep(PATH.length, 1500);
  return (
    <Stage ref={ref}>
      <div className="absolute inset-0 flex items-center justify-center p-4 sm:p-6">
        <Card className="w-full max-w-[340px] p-4" style={show(true)}>
          <Label>Project progress</Label>
          <ol className="mt-3 space-y-2.5">
            {PATH.map((t, i) => {
              const done = i < step;
              const current = i === step;
              return (
                <li key={t} className="flex items-center gap-2.5 text-xs">
                  <span
                    className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors duration-300 ${
                      done ? 'border-[var(--color-text-primary)] bg-[var(--color-text-primary)] text-[var(--color-surface)]' : 'border-[var(--color-border-strong)] text-[var(--color-text-muted)]'
                    }`}
                  >
                    {done ? <Check className="h-3 w-3" /> : current ? <CircleDot className="h-3 w-3 text-[var(--color-text-primary)]" /> : null}
                  </span>
                  <span className={done || current ? 'font-semibold text-[var(--color-text-primary)]' : 'text-[var(--color-text-muted)]'}>{t}</span>
                </li>
              );
            })}
          </ol>
        </Card>
      </div>
      <Example />
    </Stage>
  );
};

/* ------------------------------------------------------------------ */
/* About: the connected project record                                */
/* ------------------------------------------------------------------ */
const RECORD = [
  { when: 'Mon 10:12', what: 'Brief submitted', who: 'Client' },
  { when: 'Tue 16:40', what: 'Quote received', who: 'Maria K.' },
  { when: 'Thu 09:05', what: 'Proposal v2 accepted', who: 'Both parties' },
  { when: 'Thu 11:30', what: 'Contract signed', who: 'Both parties' },
];
export const RecordDemo: React.FC = () => {
  const { ref, step } = useDemoStep(RECORD.length, 1700);
  return (
    <Stage ref={ref}>
      <div className="absolute inset-0 flex items-center justify-center p-4 sm:p-6">
        <Card className="w-full max-w-[360px] p-4" style={show(true)}>
          <div className="flex items-center justify-between">
            <Label>Project record</Label>
            <FileText className="h-4 w-4 text-[var(--color-text-muted)]" />
          </div>
          <ul className="mt-3 space-y-0">
            {RECORD.map((r, i) => (
              <li key={r.what} className="flex gap-3 border-l border-[var(--color-border-strong)] pl-3 pb-3 last:pb-0" style={show(i <= step, 60)}>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[var(--color-text-primary)]">{r.what}</p>
                  <p className="text-[10px] text-[var(--color-text-muted)]">{r.when} · {r.who}</p>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      </div>
      <Example />
    </Stage>
  );
};
