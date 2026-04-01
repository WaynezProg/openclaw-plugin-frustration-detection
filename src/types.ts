export type FrustrationSignalType = 'explicit' | 'repetition' | 'escalation' | 'abandonment';
export type FrustrationLevel = 'none' | 'low' | 'medium' | 'high';

export interface FrustrationPattern {
  regex: RegExp;
  type: FrustrationSignalType;
  weight: number;
}

export interface FrustrationSignal {
  type: FrustrationSignalType;
  confidence: number;
  trigger: string;
}

export interface SessionFrustrationState {
  level: FrustrationLevel;
  score: number;
  signals: FrustrationSignal[];
  lastMessageTime: number;
  recentMessages: string[];       // last N messages for repetition detection
  messageTimestamps: number[];    // for rapid-fire detection
}

export interface FrustrationConfig {
  sensitivity: 'low' | 'medium' | 'high';
  injectThreshold: FrustrationLevel;
  languages: string[];
  decaySeconds: number;
  logging: boolean;
  excludeAgents: string[];
}

export const DEFAULT_CONFIG: FrustrationConfig = {
  sensitivity: 'medium',
  injectThreshold: 'medium',
  languages: ['zh-TW', 'en'],
  decaySeconds: 300,
  logging: true,
  excludeAgents: [],
};
