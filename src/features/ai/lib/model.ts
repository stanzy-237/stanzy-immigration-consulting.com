/**
 * The one place that names the model every Outil IA uses (ADR 0010). Every
 * call goes through Vercel AI Gateway: only providers with zero data
 * retention and no prompt training, no reasoning. Without `models` or
 * `order`, the Gateway falls back to the same model at another provider, so
 * an outage never changes the output.
 */
export const AI_MODEL = 'anthropic/claude-haiku-5.5';

export const AI_CALL = {
  model: AI_MODEL,
  reasoning: 'none',
  providerOptions: {
    gateway: { zeroDataRetention: true, disallowPromptTraining: true },
  },
} as const;
