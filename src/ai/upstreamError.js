const FALLBACK_SUFFIX = '(키·모델·크레딧 확인)';
const MAX_ORIGINAL_MESSAGE_LENGTH = 300;

function safeString(value) {
  try {
    return String(value);
  } catch {
    return '';
  }
}

function maskSecrets(message) {
  return message.replace(/sk-[A-Za-z0-9_-]+/g, 'sk-***');
}

function truncateOriginalMessage(message) {
  return message.length > MAX_ORIGINAL_MESSAGE_LENGTH
    ? `${message.slice(0, MAX_ORIGINAL_MESSAGE_LENGTH)}…`
    : message;
}

export function describeUpstreamError(status, body) {
  const statusText = safeString(status);
  const fallback = `AI 응답 오류 ${statusText} ${FALLBACK_SUFFIX}`;

  try {
    if (typeof body !== 'string' || !body) return { message: maskSecrets(fallback), code: '' };

    const parsed = JSON.parse(body);
    const error = parsed && typeof parsed === 'object' && parsed.error && typeof parsed.error === 'object'
      ? parsed.error
      : {};

    const rawCode = error.code || error.type || '';
    const code = typeof rawCode === 'string' ? rawCode : safeString(rawCode);
    const originalMessage = typeof error.message === 'string'
      ? truncateOriginalMessage(error.message)
      : '';

    let message;
    if (code === 'insufficient_quota' || code === 'credit_balance_exhausted') {
      message = 'AI 크레딧이 소진되었습니다. 결제 페이지에서 크레딧을 충전한 뒤 다시 시도하세요. (platform.openai.com/settings/organization/billing)';
    } else if (code === 'rate_limit_exceeded' || status === 429) {
      message = '요청이 몰려 일시적으로 제한되었습니다. 1~2분 뒤 다시 시도하세요.';
    } else if (code === 'invalid_api_key' || status === 401) {
      message = 'API 키가 유효하지 않습니다. 환경변수 AI_API_KEY를 확인하세요.';
    } else if (code === 'model_not_found' || status === 404) {
      message = `모델을 찾을 수 없습니다. 환경변수의 모델 이름을 확인하세요. (원문: ${originalMessage})`;
    } else if (code === 'context_length_exceeded') {
      message = '입력이 모델의 최대 길이를 넘었습니다. 자료를 줄여 다시 시도하세요.';
    } else if (originalMessage) {
      message = `AI 응답 오류 ${statusText}: ${originalMessage}`;
    } else {
      message = fallback;
    }

    return { message: maskSecrets(message), code };
  } catch {
    // 에러 설명 자체가 실패해도 최초 업스트림 오류를 가리지 않도록 항상 안전한 문구로 닫는다.
    return { message: maskSecrets(fallback), code: '' };
  }
}
