import type { FrustrationPattern } from '../types.js';
import { patterns as zhTW, positivePatterns as zhTWPositive } from './zh-TW.js';
import { patterns as en, positivePatterns as enPositive } from './en.js';

const PATTERN_MAP: Record<string, FrustrationPattern[]> = {
  'zh-TW': zhTW,
  'en': en,
};

const POSITIVE_MAP: Record<string, RegExp[]> = {
  'zh-TW': zhTWPositive,
  'en': enPositive,
};

export function loadPatterns(languages: string[]): FrustrationPattern[] {
  const result: FrustrationPattern[] = [];
  for (const lang of languages) {
    const patterns = PATTERN_MAP[lang];
    if (patterns) result.push(...patterns);
  }
  return result;
}

export function loadPositivePatterns(languages: string[]): RegExp[] {
  const result: RegExp[] = [];
  for (const lang of languages) {
    const patterns = POSITIVE_MAP[lang];
    if (patterns) result.push(...patterns);
  }
  return result;
}
