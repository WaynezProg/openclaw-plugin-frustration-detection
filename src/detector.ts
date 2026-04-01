import type { FrustrationPattern, FrustrationSignal, FrustrationLevel, FrustrationConfig } from './types.js';
import { loadPatterns, loadPositivePatterns } from './patterns/index.js';

const SENSITIVITY_MULTIPLIER: Record<string, number> = {
  low: 0.7,
  medium: 1.0,
  high: 1.3,
};

const LEVEL_THRESHOLDS = {
  high: 0.8,
  medium: 0.5,
  low: 0.3,
};

const MAX_RECENT_MESSAGES = 5;
const RAPID_FIRE_WINDOW_MS = 30_000;  // 30s
const RAPID_FIRE_COUNT = 3;
const SHORT_MESSAGE_LENGTH = 10;

export class FrustrationDetector {
  private patterns: FrustrationPattern[];
  private positivePatterns: RegExp[];
  private sensitivity: number;

  constructor(config: FrustrationConfig) {
    this.patterns = loadPatterns(config.languages);
    this.positivePatterns = loadPositivePatterns(config.languages);
    this.sensitivity = SENSITIVITY_MULTIPLIER[config.sensitivity] ?? 1.0;
  }

  /**
   * Detect frustration signals from a message.
   * Returns signals found — caller manages state accumulation.
   */
  detectSignals(message: string): FrustrationSignal[] {
    const signals: FrustrationSignal[] = [];

    for (const pattern of this.patterns) {
      const match = pattern.regex.exec(message);
      if (match) {
        signals.push({
          type: pattern.type,
          confidence: pattern.weight * this.sensitivity,
          trigger: match[0],
        });
      }
    }

    return signals;
  }

  /**
   * Check if message contains positive/calming signals.
   */
  isPositive(message: string): boolean {
    return this.positivePatterns.some(p => p.test(message));
  }

  /**
   * Detect repetition by comparing with recent messages.
   * Simple normalized substring/equality check.
   */
  detectRepetition(message: string, recentMessages: string[]): FrustrationSignal | null {
    if (recentMessages.length < 2) return null;

    const normalized = message.trim().toLowerCase();
    let repeatCount = 0;
    for (const prev of recentMessages) {
      if (prev.trim().toLowerCase() === normalized) repeatCount++;
    }

    if (repeatCount >= 2) {
      return {
        type: 'repetition',
        confidence: Math.min(1, 0.4 + repeatCount * 0.15) * this.sensitivity,
        trigger: `repeated ${repeatCount + 1} times`,
      };
    }
    return null;
  }

  /**
   * Detect rapid-fire short messages (frustration indicator).
   */
  detectRapidFire(timestamps: number[], now: number): FrustrationSignal | null {
    const recent = timestamps.filter(t => now - t < RAPID_FIRE_WINDOW_MS);
    if (recent.length >= RAPID_FIRE_COUNT) {
      return {
        type: 'escalation',
        confidence: 0.4 * this.sensitivity,
        trigger: `${recent.length} messages in ${RAPID_FIRE_WINDOW_MS / 1000}s`,
      };
    }
    return null;
  }

  /**
   * Calculate frustration level from accumulated signals.
   */
  calculateLevel(signals: FrustrationSignal[]): { level: FrustrationLevel; score: number } {
    const score = Math.min(1, signals.reduce((sum, s) => sum + s.confidence, 0));

    let level: FrustrationLevel = 'none';
    if (score >= LEVEL_THRESHOLDS.high) level = 'high';
    else if (score >= LEVEL_THRESHOLDS.medium) level = 'medium';
    else if (score >= LEVEL_THRESHOLDS.low) level = 'low';

    return { level, score };
  }
}

export { MAX_RECENT_MESSAGES, RAPID_FIRE_WINDOW_MS };
