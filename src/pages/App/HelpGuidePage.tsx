import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  HelpCircle,
  LifeBuoy,
  Lightbulb,
  MessageCircle,
  PlusCircle,
  Search,
  Shield,
  Sparkles,
  User,
} from 'lucide-react';
import {
  HELP_FAQS,
  TUTORIAL_CATEGORIES,
  helpGuideService,
  type HelpTutorial,
  type TutorialCategory,
} from '@/services/helpGuideService';
import { Badge, Button, Card, Dialog, Input } from '@/components/ui';
import { cn } from '@/lib/utilities';

const COMPLETED_KEY = 'cs_completed_tutorials_v1';

type GuideLang = 'hi' | 'en';

function renderTutorialIcon(iconName: string, className = 'h-5 w-5') {
  switch (iconName) {
    case 'user':
      return <User className={className} aria-hidden="true" />;
    case 'plus':
      return <PlusCircle className={className} aria-hidden="true" />;
    case 'lightbulb':
      return <Lightbulb className={className} aria-hidden="true" />;
    case 'message':
      return <MessageCircle className={className} aria-hidden="true" />;
    case 'shield':
      return <Shield className={className} aria-hidden="true" />;
    case 'sparkles':
      return <Sparkles className={className} aria-hidden="true" />;
    default:
      return <BookOpen className={className} aria-hidden="true" />;
  }
}

export function HelpGuidePage() {
  const [lang, setLang] = useState<GuideLang>('hi');
  const [tutorials, setTutorials] = useState<HelpTutorial[]>([]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<TutorialCategory | 'all'>('all');
  const [activeTutorial, setActiveTutorial] = useState<HelpTutorial | null>(null);
  const [stepIdx, setStepIdx] = useState(0);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [completedIds, setCompletedIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(COMPLETED_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    let active = true;
    void helpGuideService.listTutorials(false).then((res) => {
      if (active && res.ok) setTutorials(res.data);
    });
    return () => {
      active = false;
    };
  }, []);

  const markCompleted = (id: string) => {
    setCompletedIds((prev) => {
      if (prev.includes(id)) return prev;
      const next = [...prev, id];
      try {
        localStorage.setItem(COMPLETED_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tutorials.filter((t) => {
      if (category !== 'all' && t.category !== category) return false;
      if (!q) return true;
      const hay = `${t.title_en} ${t.title_hi} ${t.summary_en} ${t.summary_hi}`.toLowerCase();
      return hay.includes(q);
    });
  }, [tutorials, category, search]);

  const progressPct =
    tutorials.length > 0 ? Math.round((completedIds.length / tutorials.length) * 100) : 0;

  const openTutorial = (t: HelpTutorial) => {
    setActiveTutorial(t);
    setStepIdx(0);
  };

  const currentStep = activeTutorial?.steps?.[stepIdx] ?? null;

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-5 pb-20">
      {/* Header Banner */}
      <Card className="flex flex-col gap-4 rounded-3xl border border-[var(--color-accent-blue-border)] bg-gradient-to-br from-[#F4F9FF] via-white to-[#EAF4FF] p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-accent-blue-soft)] px-3 py-1 text-[11px] font-semibold text-[var(--color-accent-blue)]">
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
              {lang === 'hi' ? 'शुरुआती लोगों के लिए पूरी गाइड' : 'Interactive Beginner Guide'}
            </p>
            <h1 className="mt-2 text-2xl font-bold tracking-tight text-[var(--color-text-primary)] sm:text-3xl">
              {lang === 'hi' ? 'Help & Guide (मदद और गाइड)' : 'Help & Guide'}
            </h1>
            <p className="mt-1 max-w-xl text-sm text-[var(--color-text-secondary)]">
              {lang === 'hi'
                ? 'Crowd Solve के हर फीचर को आसान हिंदी और अंग्रेजी में step-by-step सीखें।'
                : 'Learn every Crowd Solve feature step-by-step in simple English and Hindi.'}
            </p>
          </div>

          <div className="inline-flex rounded-full border border-[var(--color-border-subtle)] bg-white p-1 shadow-sm">
            <button
              type="button"
              onClick={() => setLang('hi')}
              className={cn(
                'cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors',
                lang === 'hi' ? 'bg-[#1D6BFF] text-white' : 'text-[var(--color-text-secondary)]',
              )}
            >
              हिंदी
            </button>
            <button
              type="button"
              onClick={() => setLang('en')}
              className={cn(
                'cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors',
                lang === 'en' ? 'bg-[#1D6BFF] text-white' : 'text-[var(--color-text-secondary)]',
              )}
            >
              English
            </button>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-xs font-medium text-[var(--color-text-secondary)]">
            <span>
              {lang === 'hi'
                ? `आपकी प्रोग्रेस: ${completedIds.length}/${tutorials.length} पूरे हुए`
                : `Progress: ${completedIds.length}/${tutorials.length} completed`}
            </span>
            <span className="font-bold text-[var(--color-accent-blue)]">{progressPct}%</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-[#DCEEFF]">
            <div
              className="h-full rounded-full bg-[#1D6BFF] transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      </Card>

      {/* Search & Category Pills */}
      <div className="flex flex-col gap-3">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-text-muted)]"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              lang === 'hi' ? 'कोई फीचर या मदद खोजें...' : 'Search tutorials or help topics...'
            }
            className="pl-10"
          />
        </div>

        <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setCategory('all')}
            className={cn(
              'shrink-0 cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors',
              category === 'all'
                ? 'bg-[#1D6BFF] text-white'
                : 'border border-[var(--color-border-subtle)] bg-white text-[var(--color-text-secondary)]',
            )}
          >
            {lang === 'hi' ? 'सभी' : 'All'}
          </button>
          {TUTORIAL_CATEGORIES.map((c) => (
            <button
              key={c.key}
              type="button"
              onClick={() => setCategory(c.key)}
              className={cn(
                'shrink-0 cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors',
                category === c.key
                  ? 'bg-[#1D6BFF] text-white'
                  : 'border border-[var(--color-border-subtle)] bg-white text-[var(--color-text-secondary)]',
              )}
            >
              {lang === 'hi' ? c.label_hi : c.label_en}
            </button>
          ))}
        </div>
      </div>

      {/* Tutorial Cards */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
        {filtered.map((t) => {
          const isDone = completedIds.includes(t.id);
          return (
            <Card
              key={t.id}
              interactive
              className="flex flex-col justify-between gap-3 rounded-2xl border border-[var(--color-border-subtle)] bg-white p-4 hover:border-[var(--color-accent-blue-border)]"
            >
              <div className="flex flex-col gap-2">
                <div className="flex items-start justify-between gap-2">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--color-accent-blue-soft)] text-[var(--color-accent-blue)]">
                    {renderTutorialIcon(t.icon_name)}
                  </span>
                  {isDone ? (
                    <Badge tone="success">
                      <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                      {lang === 'hi' ? 'पूरा हुआ' : 'Done'}
                    </Badge>
                  ) : (
                    <Badge tone="neutral">
                      {t.steps.length} {lang === 'hi' ? 'स्टेप्स' : 'steps'}
                    </Badge>
                  )}
                </div>
                <h2 className="text-base font-bold text-[var(--color-text-primary)]">
                  {lang === 'hi' ? t.title_hi : t.title_en}
                </h2>
                <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
                  {lang === 'hi' ? t.summary_hi : t.summary_en}
                </p>
              </div>
              <div className="flex items-center justify-between gap-2 pt-1">
                <Button size="sm" variant="primary" onClick={() => openTutorial(t)}>
                  {lang === 'hi' ? 'गाइड शुरू करें' : 'Start Guide'}
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
                {t.try_route && (
                  <Link to={t.try_route}>
                    <Button size="sm" variant="ghost">
                      {lang === 'hi' ? t.try_label_hi || 'ट्राई करें' : t.try_label_en || 'Try It'}
                    </Button>
                  </Link>
                )}
              </div>
            </Card>
          );
        })}
      </div>

      {/* Frequently Asked Questions */}
      <Card className="flex flex-col gap-3 rounded-2xl border border-[var(--color-border-subtle)] bg-white p-5">
        <h2 className="flex items-center gap-2 text-lg font-bold text-[var(--color-text-primary)]">
          <HelpCircle className="h-5 w-5 text-[var(--color-accent-blue)]" aria-hidden="true" />
          {lang === 'hi' ? 'अक्सर पूछे जाने वाले सवाल (FAQ)' : 'Frequently Asked Questions'}
        </h2>
        <div className="flex flex-col divide-y divide-[var(--color-border-subtle)]">
          {HELP_FAQS.map((faq, idx) => {
            const expanded = openFaq === idx;
            return (
              <div key={idx} className="py-2.5">
                <button
                  type="button"
                  onClick={() => setOpenFaq(expanded ? null : idx)}
                  className="flex w-full cursor-pointer items-center justify-between gap-2 text-left text-sm font-semibold text-[var(--color-text-primary)]"
                >
                  <span>{lang === 'hi' ? faq.q_hi : faq.q_en}</span>
                  <ChevronDown
                    className={cn(
                      'h-4 w-4 shrink-0 text-[var(--color-text-muted)] transition-transform',
                      expanded && 'rotate-180',
                    )}
                    aria-hidden="true"
                  />
                </button>
                {expanded && (
                  <p className="mt-1.5 text-xs leading-relaxed text-[var(--color-text-secondary)]">
                    {lang === 'hi' ? faq.a_hi : faq.a_en}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </Card>

      {/* Contact Support & Ideas */}
      <Card className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--color-border-subtle)] bg-[#F5F9FF] p-5">
        <div>
          <h2 className="flex items-center gap-2 text-base font-bold text-[var(--color-text-primary)]">
            <LifeBuoy className="h-4 w-4 text-[var(--color-accent-blue)]" aria-hidden="true" />
            {lang === 'hi' ? 'और मदद चाहिए?' : 'Still need help?'}
          </h2>
          <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
            {lang === 'hi'
              ? 'कोई नया फीचर सुझाएं या सहायता केंद्र खोलें।'
              : 'Suggest a new feature or visit our support center.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/feature-requests">
            <Button size="sm" variant="primary">
              {lang === 'hi' ? 'फीचर सुझाएं' : 'Suggest Feature'}
            </Button>
          </Link>
          <Link to="/help">
            <Button size="sm" variant="secondary">
              {lang === 'hi' ? 'सपोर्ट पेज' : 'Help Center'}
            </Button>
          </Link>
        </div>
      </Card>

      {/* Interactive Step-by-Step Dialog */}
      <Dialog
        open={Boolean(activeTutorial)}
        onClose={() => setActiveTutorial(null)}
        title={activeTutorial ? (lang === 'hi' ? activeTutorial.title_hi : activeTutorial.title_en) : ''}
        description={
          activeTutorial
            ? `${lang === 'hi' ? 'स्टेप' : 'Step'} ${stepIdx + 1} / ${activeTutorial.steps.length}`
            : undefined
        }
        className="max-w-lg"
      >
        {activeTutorial && currentStep && (
          <div className="flex flex-col gap-4">
            <div className="flex gap-1">
              {activeTutorial.steps.map((_, i) => (
                <span
                  key={i}
                  className={cn(
                    'h-1.5 flex-1 rounded-full transition-colors',
                    i <= stepIdx ? 'bg-[#1D6BFF]' : 'bg-[#DCEEFF]',
                  )}
                />
              ))}
            </div>

            <div className="flex flex-col gap-2.5 rounded-2xl border border-[var(--color-accent-blue-border)] bg-[#F5F9FF] p-4">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#1D6BFF] text-xs font-bold text-white">
                  {stepIdx + 1}
                </span>
                <h3 className="text-base font-bold text-[var(--color-text-primary)]">
                  {lang === 'hi' ? currentStep.title_hi : currentStep.title_en}
                </h3>
              </div>
              <p className="text-sm leading-relaxed text-[var(--color-text-secondary)]">
                {lang === 'hi' ? currentStep.body_hi : currentStep.body_en}
              </p>
              {currentStep.highlight && (
                <div className="mt-1 inline-flex w-fit items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-semibold text-[#1D6BFF] shadow-sm ring-1 ring-[#DCEEFF]">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  {currentStep.highlight}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button
                size="sm"
                variant="secondary"
                disabled={stepIdx === 0}
                onClick={() => setStepIdx((p) => Math.max(0, p - 1))}
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                {lang === 'hi' ? 'पिछला' : 'Previous'}
              </Button>

              <div className="flex flex-wrap items-center gap-2">
                {activeTutorial.try_route && (
                  <Link to={activeTutorial.try_route} onClick={() => setActiveTutorial(null)}>
                    <Button size="sm" variant="ghost">
                      {lang === 'hi'
                        ? activeTutorial.try_label_hi || 'अभी ट्राई करें'
                        : activeTutorial.try_label_en || 'Try It Now'}
                    </Button>
                  </Link>
                )}

                {stepIdx < activeTutorial.steps.length - 1 ? (
                  <Button size="sm" variant="primary" onClick={() => setStepIdx((p) => p + 1)}>
                    {lang === 'hi' ? 'अगला' : 'Next'}
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={() => {
                      markCompleted(activeTutorial.id);
                      setActiveTutorial(null);
                    }}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    {lang === 'hi' ? 'पूरा करें' : 'Complete'}
                  </Button>
                )}
              </div>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}
