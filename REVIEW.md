# Code Review: frustration-detection plugin

**Reviewer**: reviewer-1
**Date**: 2026-04-01
**Scope**: Full plugin source review — hook correctness, patterns, state management, edge cases, type safety, performance

---

## 1. Hook API Correctness

### 1.1 `inbound_claim` — Inconsistent session key construction
**Severity: High**

`index.ts:34` constructs the session key as `${ctx.channelId}:${ctx.accountId}:${ctx.conversationId}`, but `before_prompt_build` at line 55 reads `ctx.sessionKey` directly. There is no guarantee these produce the same value. If the OpenClaw runtime computes `sessionKey` differently (e.g. different field order, hashing, or excluding `accountId`), the state written in `inbound_claim` will never be read in `before_prompt_build`, silently disabling all context injection.

**Recommendation**: Use `ctx.sessionKey` in both hooks, or explicitly document and assert the key format contract.

### 1.2 `inbound_claim` — Unsafe access to `event.content || event.body`
**Severity: Medium**

`index.ts:43` falls back from `event.content` to `event.body`. The `inbound_claim` event shape should be documented. If neither field exists, the empty-string fallback works, but the dual-field access suggests the author was unsure of the API contract. If the actual field is something else (e.g. `event.message.text`), all detection silently fails.

**Recommendation**: Pin to the documented event schema. Add a type import for the event shape or a runtime warning if neither field is present.

### 1.3 `inbound_claim` — Dead code for `excludeAgents`
**Severity: Low**

`index.ts:38-41` checks `cfg.excludeAgents.length > 0` but does nothing — the comment says "skip this check here". This is dead code that adds confusion. The actual filtering happens in `before_prompt_build`, which is correct, but the empty block is misleading.

**Recommendation**: Remove the dead code block entirely.

### 1.4 `before_prompt_build` — Return type assumption
**Severity: Medium**

`index.ts:70` returns `{ appendSystemContext: snippet }`. This assumes the hook runtime merges this into the prompt builder context. If the expected return shape is different (e.g. `{ systemContext: snippet }` or requires a `priority` field), injection will silently fail. No type annotation exists for the hook return.

**Recommendation**: Import and use the hook return type from the plugin SDK to get compile-time validation.

---

## 2. Pattern Matching Quality

### 2.1 English positive patterns are too aggressive — false positive risk
**Severity: High**

`en.ts:28` matches `/ok|okay|alright|got it|understood|sure/i`. This will match any message containing "ok" as a substring (e.g. "look", "book", "token", "broken"). Since `isPositive()` triggers immediate frustration decay, a frustrated user saying "this is **broken**" would have their frustration *reduced* because "ok" matches inside "broken".

**Recommendation**: Add word boundaries: `/\bok\b|\bokay\b|\balright\b/i`.

### 2.2 English frustration pattern false positives
**Severity: Medium**

`en.ts:19` matches `/(still|yet again|once again|again)\b/i` with type `repetition`. The word "still" is extremely common in non-frustrated contexts (e.g. "I'm still working on it", "still need to add tests"). Weight 0.4 is enough to push borderline cases over the `low` threshold.

**Recommendation**: Require more context around "still", e.g. `/still (not|wrong|broken|the same)/i`, or reduce weight to 0.2.

### 2.3 zh-TW positive pattern `OK` variants
**Severity: Low**

`zh-TW.ts:28` lists `OK|ok|Ok` separately instead of using the `i` flag. This misses `oK` and looks inconsistent with the English patterns.

**Recommendation**: Use a single `/ok/i` or add the `i` flag to the entire regex.

### 2.4 No regex complexity safeguard
**Severity: Low**

All patterns use simple alternations with no catastrophic backtracking risk. This is good. However, the `u` flag on zh-TW patterns is correct for Unicode, but the English patterns don't use it — this means patterns won't correctly handle Unicode word boundaries for mixed-language messages.

---

## 3. State Management

### 3.1 Unbounded `signals` array — memory leak
**Severity: High**

`session-state.ts:54` pushes new signals onto `state.signals` with no upper bound. In a long-running session with continuous frustrated messages, this array grows indefinitely. The `calculateLevel` method iterates the entire array each time. With hundreds of signals, this becomes both a memory and a performance concern.

The `decay()` method (line 95-105) only fires on positive messages, and `cleanup()` only removes entire sessions older than `maxAgeMs`. An active, persistently frustrated user will accumulate signals forever.

**Recommendation**: Cap `state.signals` to a rolling window (e.g. last 20 signals) or implement time-based signal expiry.

### 3.2 `messageTimestamps` unbounded within 60s window
**Severity: Low**

`session-state.ts:62` filters timestamps to the last 60 seconds, but this only happens during `processMessage`. If a bot or automated client sends hundreds of messages per minute, this array can still grow to hundreds of entries before being trimmed. Not a serious concern in practice, but worth noting.

### 3.3 `decay()` — Off-by-one when signals.length is 1
**Severity: Medium**

`session-state.ts:100`: `Math.floor(state.signals.length / 2)` with 1 signal gives `keepCount = 0`, then `state.signals.slice(-0)` returns the **entire array** (since `-0 === 0` and `slice(0)` returns all elements). So a single signal is never decayed by a positive message.

**Recommendation**: Handle the edge case: if `keepCount === 0`, clear the array entirely.

### 3.4 `cleanup()` interval vs `gateway_stop` — potential timer leak
**Severity: Medium**

`index.ts:30` sets up a `setInterval` and line 74 clears it on `gateway_stop`. If `gateway_stop` is never fired (e.g. process crash, plugin hot-reload), the interval keeps running and holds a reference to the `stateManager`, preventing garbage collection of the entire plugin.

**Recommendation**: Also consider using `WeakRef` or a `dispose()` pattern, and document the cleanup contract.

---

## 4. Edge Cases

### 4.1 Empty/whitespace messages
**Severity: Low**

`index.ts:44` handles `!content.trim()` correctly by returning early. Good.

### 4.2 Very long messages — regex performance
**Severity: Medium**

No message length cap before running regex matching. A single 1MB message would be tested against all patterns sequentially. With ~25 patterns total, this means ~25 regex executions on a 1MB string. While the regexes are simple, this could exceed the claimed < 5ms budget on a single call.

**Recommendation**: Truncate messages to a reasonable length (e.g. 2000 chars) before pattern matching. Frustration signals are almost always in the first few sentences.

### 4.3 Rapid session creation
**Severity: Medium**

There is no limit on the number of sessions in the `Map`. A flood of unique session keys (e.g. from anonymous users or a session-per-request architecture) will grow the map indefinitely until the next cleanup interval (every 5 min). In the worst case, this could consume significant memory.

**Recommendation**: Add a max session count with LRU eviction, or reduce the cleanup interval.

### 4.4 `reset()` after decay timeout discards `recentMessages`
**Severity: Low**

`session-state.ts:27-29`: After a decay timeout, the entire session is reset. The next message starts with no history, so repetition detection won't work for the first few messages of the "new" session even if the user is repeating the same thing they said before the timeout.

---

## 5. Type Safety

### 5.1 Unsafe cast: `api.pluginConfig as Partial<FrustrationConfig>`
**Severity: Medium**

`index.ts:25` casts `api.pluginConfig` to `Partial<FrustrationConfig>`. If `pluginConfig` contains unexpected types (e.g. `sensitivity: 123` instead of a string), the spread will silently accept invalid values. No runtime validation is performed.

**Recommendation**: Add a validation layer (e.g. zod schema) or at least runtime type checks for critical fields like `sensitivity` and `injectThreshold`.

### 5.2 `SENSITIVITY_MULTIPLIER` uses `Record<string, number>` instead of typed key
**Severity: Low**

`detector.ts:4` uses `Record<string, number>` instead of `Record<FrustrationConfig['sensitivity'], number>`. The fallback `?? 1.0` on line 29 silently handles invalid keys, but a type-safe key would catch config errors at compile time.

### 5.3 No `any` types found
**Severity: N/A**

No explicit `any` usage detected. Good.

---

## 6. Performance

### 6.1 Can this run < 5ms?
**Severity: Medium**

For typical messages (< 500 chars), yes — ~25 simple regex executions on short strings will complete well under 5ms. However:

- **Long messages** (> 10KB): No truncation means all regexes run on the full string. Could exceed 5ms.
- **`calculateLevel`** iterates all accumulated signals (unbounded array per §3.1). With hundreds of signals, `Array.reduce` adds up.
- **`detectRepetition`** does `O(n)` string normalization and comparison against recent messages — bounded by `MAX_RECENT_MESSAGES = 5`, so this is fine.
- **`messageTimestamps.filter`** runs on every message — bounded by 60s window, acceptable.

**Overall**: The < 5ms claim holds for normal usage but breaks down under adversarial conditions (long messages, long sessions without positive signals).

### 6.2 Patterns compiled once at construction
**Severity: N/A (positive)**

Regex patterns are compiled at module load time (literal regex in source), and the `FrustrationDetector` is instantiated once per plugin registration. No per-message regex compilation. This is correct and efficient.

---

## Summary

| # | Finding | Severity |
|---|---------|----------|
| 1.1 | Session key mismatch between hooks | **High** |
| 1.2 | Untyped event field access | Medium |
| 1.3 | Dead code for excludeAgents | Low |
| 1.4 | Untyped hook return value | Medium |
| 2.1 | Positive pattern "ok" matches substrings (e.g. "broken") | **High** |
| 2.2 | "still" pattern too broad | Medium |
| 2.3 | zh-TW OK pattern inconsistency | Low |
| 2.4 | Missing `u` flag on English patterns | Low |
| 3.1 | Unbounded signals array — memory leak | **High** |
| 3.2 | messageTimestamps growth within window | Low |
| 3.3 | `decay()` off-by-one with `slice(-0)` | Medium |
| 3.4 | Timer leak if gateway_stop not fired | Medium |
| 4.1 | Empty messages handled correctly | N/A |
| 4.2 | No message length cap before regex | Medium |
| 4.3 | No max session count — memory risk | Medium |
| 4.4 | Reset discards repetition history | Low |
| 5.1 | Unsafe pluginConfig cast | Medium |
| 5.2 | Loose typing on SENSITIVITY_MULTIPLIER | Low |
| 5.3 | No `any` types | N/A |
| 6.1 | < 5ms claim fragile under edge cases | Medium |
| 6.2 | Patterns compiled once — efficient | N/A |

**High-severity items (3)**: Session key mismatch (#1.1), positive pattern false match (#2.1), unbounded signals array (#3.1). These should be fixed before shipping.
