import type { FrustrationPattern } from '../types.js';

export const patterns: FrustrationPattern[] = [
  // explicit
  { regex: /that'?s (not|wrong)|you'?re (wrong|not listening)/i, type: 'explicit', weight: 0.7 },
  { regex: /wtf|ffs|damn it|for (fuck|god)'?s sake/i, type: 'explicit', weight: 0.9 },
  { regex: /this is (wrong|broken|terrible|awful|useless)/i, type: 'explicit', weight: 0.75 },
  { regex: /are you (even|actually) (listening|reading)/i, type: 'explicit', weight: 0.8 },
  { regex: /what the hell|jesus christ|oh my god/i, type: 'explicit', weight: 0.7 },

  // abandonment
  { regex: /never ?mind|forget it|i'?ll do it myself/i, type: 'abandonment', weight: 0.8 },
  { regex: /don'?t bother|give up|scrap (it|this)/i, type: 'abandonment', weight: 0.7 },

  // escalation
  { regex: /i (already|just) (said|told|asked|mentioned)/i, type: 'escalation', weight: 0.6 },
  { regex: /how many times/i, type: 'escalation', weight: 0.7 },
  { regex: /i keep (telling|saying|asking)/i, type: 'escalation', weight: 0.65 },
  { regex: /(still|yet again|once again|again)\b/i, type: 'repetition', weight: 0.4 },

  // repetition
  { regex: /same (mistake|error|issue|problem|bug)/i, type: 'repetition', weight: 0.5 },
];

export const positivePatterns: RegExp[] = [
  /thanks?|thank you|great|perfect|nice|good job|well done|awesome|excellent/i,
  /that'?s (right|correct|better|good)|works? (now|fine|great)/i,
  /ok|okay|alright|got it|understood|sure/i,
];
