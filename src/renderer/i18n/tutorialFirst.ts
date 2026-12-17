import type { SupportedLanguage } from './resources'
import type { TutorialDict } from './tutorial'
import firstTutorial from '../../shared/tutorial/firstTutorial.json'

/** Shared with the website; edit src/shared/tutorial/firstTutorial.json only. */
export const tutorialFirst = firstTutorial as Record<SupportedLanguage, TutorialDict>
