// 모델이 생성하는 JSON·산문에는 raw NUL이 나타나지 않아 본문과 충돌하지 않는다.
export const FINISH_MARK = '\u0000';

export function encodeFinishNotice(finishReason, usage) {
  if (!finishReason && !usage) return '';
  return `${FINISH_MARK}${JSON.stringify({
    ...(finishReason ? { finishReason } : {}),
    ...(usage ? { usage } : {}),
  })}`;
}

export function splitFinishNotice(text) {
  if (typeof text !== 'string') return { content: '', finishReason: null, usage: null };

  const markIndex = text.lastIndexOf(FINISH_MARK);
  if (markIndex < 0) return { content: text, finishReason: null, usage: null };

  const content = text.slice(0, markIndex);
  try {
    const notice = JSON.parse(text.slice(markIndex + FINISH_MARK.length));
    return {
      content,
      finishReason: notice?.finishReason || null,
      usage: notice?.usage || null,
    };
  } catch {
    return { content, finishReason: null, usage: null };
  }
}

export function isTruncated(finishReason) {
  // OpenAI는 length, Anthropic은 max_tokens로 예산 초과를 알린다.
  return finishReason === 'length' || finishReason === 'max_tokens';
}
