import type { FrustrationLevel } from './types.js';

const CONTEXT_TEMPLATES: Record<string, string> = {
  medium: `[Context: The user may be feeling frustrated (confidence: medium).
Please:
- Confirm you understand their request (rephrase if needed)
- Be more specific in your response, avoid vague suggestions
- If you made an error earlier, acknowledge it directly
- Stay patient and constructive]`,

  high: `[Context: The user appears frustrated (confidence: high).
Please:
- First acknowledge their concern explicitly
- Restate what you understand they want
- Give a concrete, actionable response
- If previous attempts failed, try a different approach
- Be direct and avoid filler — every sentence should add value]`,
};

/**
 * Generate the system context snippet to inject based on frustration level.
 * Returns null if no injection needed.
 */
export function generateContextSnippet(level: FrustrationLevel): string | null {
  return CONTEXT_TEMPLATES[level] ?? null;
}
