/**
 * Frustration Detection Plugin
 *
 * Detects user frustration via pattern matching (zh-TW + en) and injects
 * empathetic context into agent system prompts. No LLM calls — pure regex,
 * executes in < 5ms.
 *
 * Hooks:
 *   - inbound_claim: analyze incoming message for frustration signals
 *   - before_prompt_build: inject context snippet when frustration >= threshold
 */
import type { OpenClawPluginApi } from 'openclaw/plugin-sdk';
import { SessionStateManager } from './src/session-state.js';
import { generateContextSnippet } from './src/context-injector.js';
import type { FrustrationConfig, FrustrationLevel } from './src/types.js';
import { DEFAULT_CONFIG } from './src/types.js';

const LEVEL_ORDER: FrustrationLevel[] = ['none', 'low', 'medium', 'high'];

function meetsThreshold(current: FrustrationLevel, threshold: FrustrationLevel): boolean {
  return LEVEL_ORDER.indexOf(current) >= LEVEL_ORDER.indexOf(threshold);
}

export default function register(api: OpenClawPluginApi) {
  const cfg: FrustrationConfig = { ...DEFAULT_CONFIG, ...(api.pluginConfig as Partial<FrustrationConfig>) };
  const stateManager = new SessionStateManager(cfg);
  const log = api.logger;

  // Periodic cleanup of stale session states (every 5 min)
  const cleanupInterval = setInterval(() => stateManager.cleanup(cfg.decaySeconds * 2 * 1000), 300_000);

  // Hook 1: Analyze incoming messages for frustration
  api.on('inbound_claim', (event, ctx) => {
    const sessionKey = `${ctx.channelId}:${ctx.accountId}:${ctx.conversationId}`;
    const agentId = sessionKey; // approximation — will be refined when agent context is available

    // Skip excluded agents
    if (cfg.excludeAgents.length > 0) {
      // We don't have agentId in inbound_claim context, so skip this check here.
      // Filtering by agent happens in before_prompt_build.
    }

    const content = event.content || event.body || '';
    if (!content.trim()) return;

    const { level, score } = stateManager.processMessage(sessionKey, content);

    if (cfg.logging && level !== 'none') {
      log.info(`[frustration] ${sessionKey}: level=${level} score=${score.toFixed(2)}`);
    }
  });

  // Hook 2: Inject context into agent prompt when frustration is detected
  api.on('before_prompt_build', (_event, ctx) => {
    if (!ctx.sessionKey) return;

    // Skip excluded agents
    if (ctx.agentId && cfg.excludeAgents.includes(ctx.agentId)) return;

    const level = stateManager.getLevel(ctx.sessionKey);
    if (!meetsThreshold(level, cfg.injectThreshold)) return;

    const snippet = generateContextSnippet(level);
    if (!snippet) return;

    if (cfg.logging) {
      log.info(`[frustration] Injecting ${level} context for ${ctx.sessionKey}`);
    }

    return { appendSystemContext: snippet };
  });

  // Cleanup on gateway stop
  api.on('gateway_stop', () => {
    clearInterval(cleanupInterval);
  });
}
