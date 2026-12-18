const emptyUsage = () => ({
  promptTokens: 0,
  completionTokens: 0,
  reasoningTokens: 0,
  totalTokens: 0,
});

function finiteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

export function extractUsage(chunk, isAnthropic) {
  try {
    if (!chunk || typeof chunk !== 'object' || Array.isArray(chunk)) return null;

    if (isAnthropic) {
      if (chunk.type === 'message_start' && chunk.message?.usage) {
        const promptTokens = finiteNumber(chunk.message.usage.input_tokens);
        return { ...emptyUsage(), promptTokens, totalTokens: promptTokens };
      }
      if (chunk.type === 'message_delta' && chunk.usage) {
        const completionTokens = finiteNumber(chunk.usage.output_tokens);
        return { ...emptyUsage(), completionTokens, totalTokens: completionTokens };
      }
      return null;
    }

    if (!chunk.usage || typeof chunk.usage !== 'object') return null;
    const promptTokens = finiteNumber(chunk.usage.prompt_tokens);
    const completionTokens = finiteNumber(chunk.usage.completion_tokens);
    const reasoningTokens = finiteNumber(chunk.usage.completion_tokens_details?.reasoning_tokens);
    const totalTokens = Object.hasOwn(chunk.usage, 'total_tokens')
      ? finiteNumber(chunk.usage.total_tokens)
      : promptTokens + completionTokens;
    return { promptTokens, completionTokens, reasoningTokens, totalTokens };
  } catch {
    return null;
  }
}

export function mergeUsage(acc, part) {
  try {
    const accValid = acc && typeof acc === 'object' && !Array.isArray(acc);
    const partValid = part && typeof part === 'object' && !Array.isArray(part);
    if (!accValid && !partValid) return null;

    return {
      promptTokens: finiteNumber(acc?.promptTokens) + finiteNumber(part?.promptTokens),
      completionTokens: finiteNumber(acc?.completionTokens) + finiteNumber(part?.completionTokens),
      reasoningTokens: finiteNumber(acc?.reasoningTokens) + finiteNumber(part?.reasoningTokens),
      totalTokens: finiteNumber(acc?.totalTokens) + finiteNumber(part?.totalTokens),
    };
  } catch {
    return null;
  }
}
