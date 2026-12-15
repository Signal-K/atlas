import { useEffect, useMemo, useState } from 'react'
import { Lessons } from './Lessons'
import { SkyNavigationGuide } from './SkyNavigationGuide'
import { buildTrainingPath, evaluateTrainingPath, nextPathStep, type PathProfile } from '../lib/trainingPath'
import { db, type ObservationLogEntry } from '../lib/db'
import { resolveSightingKinds } from '../lib/progressSnapshot'
import { getOnboardingAnswers, type ExperienceLevel } from '../lib/onboarding'
import { getPurposeChips } from '../lib/onboardingSurvey'
import { getActiveTripPlan, type TripPlan } from '../lib/tripPlans'
import { getRecipeOpens } from '../lib/recipeOpens'
import { projectProgress, PROGRESS_SKILLS, type ProgressSkill } from '../lib/progress'
import { useAuth } from '../lib/auth'

const SKILL_LABELS: Record<ProgressSkill, string> = {
  observing: 'Observing',
  photography: 'Photography',
  planning: 'Planning',
  community: 'Community',
}

const EXPERIENCE_LABELS: Record<ExperienceLevel, string> = {
  beginner: 'Just starting out',
  casual: 'Looks up now and then',
  experienced: 'Observes regularly',
  expert: 'Years of it',
}

export function SkillsTree({ entries, userId }: { entries: ObservationLogEntry[]; userId: string }) {
  const { user } = useAuth()
  const firstTourBadge = user?.firstTourBadge ?? null
  const [sightingKinds, setSightingKinds] = useState<Record<string, string>>({})
  const [profile, setProfile] = useState<PathProfile>(() => ({
    experienceLevel: getOnboardingAnswers().experienceLevel,
    interestKinds: [],
    purposeChips: [],
  }))
  const [tripPlan, setTripPlan] = useState<TripPlan | null>(null)

  useEffect(() => {
    let active = true
    void resolveSightingKinds(entries)
      .then(kinds => { if (active) setSightingKinds(kinds) })
      .catch(() => { if (active) setSightingKinds({}) })
    return () => { active = false }
  }, [entries])

  useEffect(() => {
    let active = true
    async function load() {
      const answers = getOnboardingAnswers()
      const [favourites, purposeChips, plan] = await Promise.all([
        db.favourites.where('userId').equals(userId).and(favourite => favourite.kind === 'event_type').toArray().catch(() => []),
        getPurposeChips(userId).catch(() => []),
        getActiveTripPlan().catch(() => null),
      ])
      if (!active) return
      setProfile({
        experienceLevel: answers.experienceLevel,
        interestKinds: favourites.map(favourite => favourite.value),
        purposeChips,
      })
      setTripPlan(plan)
    }
    void load()
    const refresh = () => { void load() }
    window.addEventListener('atlas:event-preferences-changed', refresh)
    window.addEventListener('atlas:trip-plan-changed', refresh)
    window.addEventListener('atlas:workspace-state', refresh)
    return () => {
      active = false
      window.removeEventListener('atlas:event-preferences-changed', refresh)
      window.removeEventListener('atlas:trip-plan-changed', refresh)
      window.removeEventListener('atlas:workspace-state', refresh)
    }
  }, [userId])

  const steps = useMemo(
    () => evaluateTrainingPath(buildTrainingPath(profile), { observations: entries, tripPlan, firstTourBadge, sightingKinds }),
    [profile, entries, tripPlan, firstTourBadge, sightingKinds],
  )
  const nextStep = useMemo(() => nextPathStep(steps), [steps])
  const progress = useMemo(
    () => projectProgress({ observations: entries, tripPlan, firstTourBadge, sightingKinds, recipeOpens: getRecipeOpens() }),
    [entries, tripPlan, firstTourBadge, sightingKinds],
  )
  const achievedMilestones = progress.milestones.filter(milestone => milestone.achieved).length
  const maxSkill = Math.max(...PROGRESS_SKILLS.map(skill => progress.skills[skill]), 40)
  const skillScale = Math.ceil(maxSkill / 40) * 40
  const profileBits = [
    profile.experienceLevel ? EXPERIENCE_LABELS[profile.experienceLevel] : null,
    profile.interestKinds.length ? `${profile.interestKinds.length} saved ${profile.interestKinds.length === 1 ? 'interest' : 'interests'}` : null,
    profile.purposeChips.length ? profile.purposeChips[0].toLowerCase() : null,
  ].filter((value): value is string => Boolean(value))

  return <>
    <section className="skills-tree" aria-label="Observing skills">
      <section className="level-card" aria-label="Your observing level">
        <div className="briefing-heading"><h2>Level {progress.level}</h2><span className="data-label">{progress.totalPoints} pts</span></div>
        <p className="level-summary">
          {progress.nextLevelAt === null
            ? 'You have reached the top level.'
            : `${progress.pointsToNextLevel} ${progress.pointsToNextLevel === 1 ? 'point' : 'points'} to level ${progress.level + 1}.`}
          {' '}<span className="level-summary-detail">Points come from nights outside, photos, plans and community nights in your journal.</span>
        </p>
        <dl className="skill-meters">
          {PROGRESS_SKILLS.map(skill => <div key={skill}>
            <dt><span>{SKILL_LABELS[skill]}</span><span>{progress.skills[skill]} pts</span></dt>
            <dd><progress max={skillScale} value={progress.skills[skill]} aria-label={`${SKILL_LABELS[skill]} points`} /></dd>
          </div>)}
        </dl>
        <details className="milestones">
          <summary>Milestones · {achievedMilestones} of {progress.milestones.length}</summary>
          <ul>
            {progress.milestones.map(milestone => <li key={milestone.id} className={milestone.achieved ? 'is-achieved' : undefined}>
              <span aria-hidden="true">{milestone.achieved ? '✓' : '○'}</span>
              <span>{milestone.label}{milestone.achieved ? ' · Done' : ''}</span>
            </li>)}
          </ul>
        </details>
      </section>
      <div className="skills-path-head">
        <h2>Your next steps</h2>
        <p className="data-note">
          <span className="skills-path-detail">Build your observing skills through nights outside. Progress comes from your journal, not a checklist.</span>
          {profileBits.length ? ` Based on: ${profileBits.join(' · ')}.` : ''}
        </p>
      </div>
      <div className="skill-steps">
        {steps.map((step, index) => <article className="skill-node" key={step.id}>
          <span className="skill-number" aria-hidden="true">{index + 1}</span>
          <div>
            <p className="skill-status">{step.done ? 'Experienced' : nextStep?.id === step.id ? 'Next step' : 'To explore'}</p>
            <h2>{step.title}</h2>
            <p>{step.detail}</p>
          </div>
        </article>)}
      </div>
      <SkyNavigationGuide />
    </section>
    <Lessons key={userId} userId={userId} />
  </>
}
