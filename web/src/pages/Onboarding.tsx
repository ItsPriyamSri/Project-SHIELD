import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Film, GraduationCap, ImageIcon, ArrowRight } from 'lucide-react'
import type { Me, WorkspaceMode } from '@shield/shared'
import { useUpdateMe } from '../api'
import { Button, ErrorNote, FingerprintChip, Toggle, cx } from '../components/ui'

const MODES: { id: WorkspaceMode; icon: typeof Film; title: string; body: string; detail: string }[] = [
  { id: 'creator', icon: ImageIcon, title: 'My videos and photos', body: 'YouTube videos, photography, illustration.', detail: 'A feed of where your work showed up, with plain-language verdicts.' },
  { id: 'course', icon: GraduationCap, title: 'Online courses', body: 'Paid video lessons that leak to Telegram groups.', detail: 'Courses with lessons in order; one notice per leaking channel.' },
  { id: 'catalog', icon: Film, title: 'Films or series', body: 'A catalog of titles and episodes.', detail: 'A dense work queue with bulk actions and keyboard review.' },
]

/** Onboarding (DESIGN §6.2): question 1 sets the workspace mode; creators are asked about image search with its disclosure. */
export function Onboarding({ me }: { me: Me }) {
  const update = useUpdateMe()
  const navigate = useNavigate()
  const [mode, setMode] = useState<WorkspaceMode | null>(null)
  const [step, setStep] = useState<1 | 2>(1)
  const [lens, setLens] = useState(false)
  const lensAvailable = me.instance.sources.lens

  const finish = (m: WorkspaceMode, lensOn: boolean) => update.mutate({
    workspace_mode: m,
    experience: m === 'catalog' ? 'pro' : 'guided',
    density: m === 'catalog' ? 'compact' : 'comfortable',
    lens_enabled: lensOn,
  }, { onSuccess: () => navigate('/library?upload=1', { replace: true }) })

  return (
    <main className="mx-auto flex min-h-dvh max-w-[860px] flex-col justify-center gap-10 px-6 py-16">
      <div className="flex items-center gap-2.5"><FingerprintChip hash="e3a1c47d" size="lg" /><span className="font-semibold">Shield</span><span className="ml-auto text-cap text-fg-3 num">Step {step} of {mode === 'creator' && lensAvailable ? 2 : 1}</span></div>
      {step === 1 ? (
        <section className="flex flex-col gap-6" aria-labelledby="q1">
          <div className="flex flex-col gap-2">
            <h1 id="q1" className="text-display font-semibold tracking-[-0.02em]">What are you protecting?</h1>
            <p className="text-fg-2">This sets up your home screen and words. You can change it any time in Settings.</p>
          </div>
          <div role="radiogroup" aria-labelledby="q1" className="grid gap-3 md:grid-cols-3">
            {MODES.map((m) => (
              <button key={m.id} role="radio" aria-checked={mode === m.id} onClick={() => setMode(m.id)}
                className={cx('group flex flex-col items-start gap-3 rounded-card border p-5 text-left transition-[border-color,background-color] duration-150',
                  mode === m.id ? 'border-accent bg-accent-subtle/40' : 'border-line-2 bg-surface hover:border-line-3 hover:bg-elevated')}>
                <m.icon className={cx('size-5', mode === m.id ? 'text-accent-text' : 'text-fg-2')} strokeWidth={1.5} aria-hidden />
                <span className="text-heading font-semibold">{m.title}</span>
                <span className="text-small text-fg-2">{m.body}</span>
                <span className="mt-auto border-t border-line pt-3 text-cap text-fg-3">{m.detail}</span>
              </button>
            ))}
          </div>
          {update.isError ? <ErrorNote error={update.error} /> : null}
          <Button variant="primary" className="w-fit" disabled={!mode} loading={update.isPending}
            onClick={() => (mode === 'creator' && lensAvailable ? setStep(2) : finish(mode!, false))}>
            Continue <ArrowRight className="size-4" aria-hidden />
          </Button>
        </section>
      ) : (
        <section className="flex max-w-[60ch] flex-col gap-6" aria-labelledby="q2">
          <h1 id="q2" className="text-display font-semibold tracking-[-0.02em]">Search by picture, too?</h1>
          <p className="text-fg-2">People rarely put your name on a reposted photo, so word search misses most of them. Image search finds copies by how they look.</p>
          <div className="flex flex-col gap-3 rounded-card border border-line-2 bg-surface p-5">
            <div className="flex items-center justify-between gap-4">
              <span className="font-medium">Use Google Lens image search</span>
              <Toggle checked={lens} onChange={setLens} label="Use Google Lens image search" />
            </div>
            <p className="text-small text-fg-3">What leaves Shield: one still frame per item, sent to Google through SerpApi via a link that expires in an hour. Your original files and fingerprints never leave Shield.</p>
          </div>
          <div className="flex gap-2">
            <Button variant="primary" loading={update.isPending} onClick={() => finish('creator', lens)}>Finish <ArrowRight className="size-4" aria-hidden /></Button>
            <Button variant="ghost" onClick={() => setStep(1)}>Back</Button>
          </div>
        </section>
      )}
    </main>
  )
}
