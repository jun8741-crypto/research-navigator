const STORAGE_KEY = 'app_key';
const PROMPT_MESSAGE = '접근 패스코드를 입력하세요';

export function createAppKeyFetch({ fetchImpl, storage, promptFn }) {
  // 한 흐름의 여러 API 호출이 취소 뒤 대화상자를 연쇄적으로 띄우지 않도록 인스턴스에 상태를 둔다.
  let declined = false;

  const storedAppKey = () => storage.getItem(STORAGE_KEY) || '';

  const askAppKey = () => {
    const key = (promptFn(PROMPT_MESSAGE) || '').trim();
    if (key) storage.setItem(STORAGE_KEY, key);
    else declined = true;
    return key;
  };

  const apiFetch = async (url, body) => {
    const send = (key) => fetchImpl(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-app-key': key },
      body: JSON.stringify(body),
    });

    const response = await send(storedAppKey());
    // 호출자가 스트림을 그대로 읽어야 하므로 상태코드만 보고, 재시도는 이 분기에서 한 번만 한다.
    if (response.status !== 401 || declined) return response;

    // 거절된 저장 키는 다음 호출에서도 실패하므로 새 입력을 받기 전에 제거한다.
    storage.removeItem(STORAGE_KEY);
    const key = askAppKey();
    if (!key) return response;
    const retryResponse = await send(key);
    // 재시도까지 거절된 키를 남기면 다음 호출이 같은 실패를 반복하므로 정책 모듈 안에서 정리한다.
    if (retryResponse.status === 401) storage.removeItem(STORAGE_KEY);
    return retryResponse;
  };

  return { apiFetch, isDeclined: () => declined };
}
