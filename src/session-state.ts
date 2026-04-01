import type { SessionFrustrationState, FrustrationSignal, FrustrationLevel, FrustrationConfig } from './types.js';
import { FrustrationDetector, MAX_RECENT_MESSAGES } from './detector.js';

/**
 * Manages per-session frustration state using an in-memory Map.
 * State is ephemeral — lost on gateway restart, recalculated per message.
 */
export class SessionStateManager {
  private states = new Map<string, SessionFrustrationState>();
  /** Reverse index: conversationId → sessionKey for cross-hook key matching */
  private conversationIndex = new Map<string, string>();
  private detector: FrustrationDetector;
  private decayMs: number;

  constructor(config: FrustrationConfig) {
    this.detector = new FrustrationDetector(config);
    this.decayMs = config.decaySeconds * 1000;
  }

  /** Register a conversationId → sessionKey mapping for fallback lookups */
  registerConversation(conversationId: string, sessionKey: string): void {
    this.conversationIndex.set(conversationId, sessionKey);
  }

  /** Resolve a sessionKey, falling back to conversationId reverse index */
  private resolveKey(sessionKey: string): string {
    if (this.states.has(sessionKey)) return sessionKey;
    // Try extracting conversationId from the last segment
    const parts = sessionKey.split(':');
    const convId = parts[parts.length - 1];
    const mapped = this.conversationIndex.get(convId) ?? this.conversationIndex.get(sessionKey);
    return mapped ?? sessionKey;
  }

  /**
   * Process an incoming message and update frustration state for the session.
   * Returns the updated frustration level.
   */
  processMessage(sessionKey: string, message: string): { level: FrustrationLevel; score: number } {
    const now = Date.now();
    const state = this.getOrCreate(sessionKey);

    // Check for time-based decay first
    if (state.lastMessageTime > 0 && now - state.lastMessageTime > this.decayMs) {
      this.reset(sessionKey);
      return { level: 'none', score: 0 };
    }

    // Positive signal → immediate decay
    if (this.detector.isPositive(message)) {
      this.decay(sessionKey);
      const s = this.states.get(sessionKey)!;
      return this.detector.calculateLevel(s.signals);
    }

    // Detect new signals
    const newSignals = this.detector.detectSignals(message);

    // Repetition detection
    const repSignal = this.detector.detectRepetition(message, state.recentMessages);
    if (repSignal) newSignals.push(repSignal);

    // Rapid-fire detection (short messages)
    if (message.length <= 10) {
      state.messageTimestamps.push(now);
      const rfSignal = this.detector.detectRapidFire(state.messageTimestamps, now);
      if (rfSignal) newSignals.push(rfSignal);
    }

    // Update state
    state.signals.push(...newSignals);
    state.recentMessages.push(message);
    if (state.recentMessages.length > MAX_RECENT_MESSAGES) {
      state.recentMessages.shift();
    }
    state.lastMessageTime = now;

    // Keep only recent timestamps (cleanup)
    state.messageTimestamps = state.messageTimestamps.filter(t => now - t < 60_000);

    const result = this.detector.calculateLevel(state.signals);
    state.level = result.level;
    state.score = result.score;

    return result;
  }

  getLevel(sessionKey: string): FrustrationLevel {
    const key = this.resolveKey(sessionKey);
    return this.states.get(key)?.level ?? 'none';
  }

  getScore(sessionKey: string): number {
    const key = this.resolveKey(sessionKey);
    return this.states.get(key)?.score ?? 0;
  }

  private getOrCreate(sessionKey: string): SessionFrustrationState {
    let state = this.states.get(sessionKey);
    if (!state) {
      state = {
        level: 'none',
        score: 0,
        signals: [],
        lastMessageTime: 0,
        recentMessages: [],
        messageTimestamps: [],
      };
      this.states.set(sessionKey, state);
    }
    return state;
  }

  private decay(sessionKey: string): void {
    const state = this.states.get(sessionKey);
    if (!state) return;

    // Drop oldest half of signals on positive message
    const keepCount = Math.floor(state.signals.length / 2);
    state.signals = state.signals.slice(-keepCount);
    const result = this.detector.calculateLevel(state.signals);
    state.level = result.level;
    state.score = result.score;
  }

  private reset(sessionKey: string): void {
    this.states.delete(sessionKey);
  }

  /** Cleanup stale sessions (call periodically). */
  cleanup(maxAgeMs: number = 600_000): void {
    const now = Date.now();
    for (const [key, state] of this.states) {
      if (now - state.lastMessageTime > maxAgeMs) {
        this.states.delete(key);
      }
    }
  }
}
