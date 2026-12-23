import { Lessons } from './Lessons'
import { buildTrainingPath, evaluateTrainingPath } from '../lib/trainingPath'
import type { ObservationLogEntry } from '../lib/db'
import { useEffect, useState } from 'react'
import { resolveSightingKinds } from '../lib/progressSnapshot'
import { getOnboardingAnswers } from '../lib/onboarding'
import { getPurposeChips } from '../lib/onboardingSurvey'
import { getFavouriteEventTypes } from '../lib/favourites'
import { getActiveTripPlan } from '../lib/tripPlans'
import { pb } from '../lib/pocketbase'
import { TripSuggestions } from './TripSuggestions'
import type { CurrentLocation } from '../lib/currentLocation'

export function SkillsTree({ entries, userId, city, entitled, onUpgrade }: {
  entries: ObservationLogEntry[]
  userId: string
  city: CurrentLocation
  entitled: boolean
  onUpgrade: () => void
}) {
  const [steps, setSteps] = useState(() => evaluateTrainingPath(buildTrainingPath({ experienceLevel: null, interestKinds: [], purposeChips: [] }), { observations: entries }))
  useEffect(() => {
    let active = true
    void Promise.all([
      resolveSightingKinds(entries),
      getPurposeChips(userId),
      getFavouriteEventTypes(),
      userId === 'local' ? Promise.resolve(null) : getActiveTripPlan(),
    ]).then(([kinds, purposeChips, interestKinds, tripPlan]) => {
      if (!active) return
      const answers = getOnboardingAnswers()
      const storedExperience = pb.authStore.record?.experience_level
      const experienceLevel = storedExperience === 'beginner' || storedExperience === 'casual'
        || storedExperience === 'experienced' || storedExperience === 'expert'
        ? storedExperience : answers.experienceLevel
      const templates = buildTrainingPath({ experienceLevel, interestKinds, purposeChips })
      setSteps(evaluateTrainingPath(templates, { observations: entries, sightingKinds: kinds, tripPlan }))
    }).catch(() => {
      if (!active) return
      const answers = getOnboardingAnswers()
      setSteps(evaluateTrainingPath(buildTrainingPath({ experienceLevel: answers.experienceLevel, interestKinds: [], purposeChips: [] }), { observations: entries }))
    })
    return () => { active = false }
  }, [entries, userId])
  const needsTrip = steps.some(step => step.criterion.type === 'trip' && !step.done)
  return <><section className="skills-tree" aria-label="Observing skills"><p className="document-intro">Build your observing skills through nights outside. Progress comes from your journal, not a checklist.</p>{steps.map((step, index) => <article className="skill-node" key={step.id}><span className="skill-number" aria-hidden="true">{index + 1}</span><div><p className="skill-status">{step.done ? 'Experienced' : 'To explore'}</p><h2>{step.title}</h2><p>{step.detail}</p></div></article>)}</section>{needsTrip && <TripSuggestions city={city} entitled={entitled} onUpgrade={onUpgrade} />}<Lessons key={userId} userId={userId} /></>
}
