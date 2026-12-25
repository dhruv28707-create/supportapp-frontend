import { isTransientNetworkError } from '../SRC/utils/network';
import { sendChatMessage } from '../SRC/api/client';

test('recognizes transient network failures for retry', () => {
  expect(isTransientNetworkError(new Error('Network request failed'))).toBe(true);
  expect(isTransientNetworkError({ name: 'AbortError' })).toBe(true);
  expect(isTransientNetworkError(new Error('Invalid AI response'))).toBe(false);
});

describe('stream delivery', () => {
  const original = global.XMLHttpRequest;
  let xhr: XMLHttpRequest;
  beforeEach(() => {
    jest.useFakeTimers();
    xhr = { open: jest.fn(), setRequestHeader: jest.fn(), send: jest.fn(), abort: jest.fn(),
      status: 200, responseText: '' } as unknown as XMLHttpRequest;
    global.XMLHttpRequest = jest.fn(() => xhr) as unknown as typeof XMLHttpRequest;
  });
  afterEach(() => {
    global.XMLHttpRequest = original;
    jest.useRealTimers();
  });

  test('delivers a split first event before the final frame', async () => {
    const onToken = jest.fn();
    const pending = sendChatMessage({ message: '2+3' }, onToken);
    await jest.advanceTimersByTimeAsync(0);
    for (const text of ['da', 'ta: {"token":"5"}\n\n']) {
      Object.assign(xhr, { readyState: 3, responseText: xhr.responseText + text });
      xhr.onreadystatechange?.(new Event('readystatechange'));
    }
    expect(onToken).toHaveBeenCalledWith('5');
    Object.assign(xhr, { readyState: 4, responseText: xhr.responseText + 'data: [DONE]\n\n' });
    xhr.onreadystatechange?.(new Event('readystatechange'));
    await expect(pending).resolves.toMatchObject({ body: { reply: '5' } });
    expect(onToken).toHaveBeenCalledTimes(1);
  });

  test('releases a stalled request even when native abort fires no callback', async () => {
    const check = expect(sendChatMessage({ message: 'Hello' })).rejects.toThrow('Chat stream timeout');
    await jest.advanceTimersByTimeAsync(35001);
    await check;
    expect(xhr.abort).toHaveBeenCalledTimes(1);
  });

  test('checks the same pending turn and accepts a saved JSON reply', async () => {
    const request = sendChatMessage({ turnId: 'turn-001', message: 'Hello' });
    await jest.advanceTimersByTimeAsync(0);
    Object.assign(xhr, { status: 409, readyState: 4, responseText: '{"code":"turn_pending"}' });
    xhr.onreadystatechange?.(new Event('readystatechange'));
    await jest.advanceTimersByTimeAsync(1000);
    expect(xhr.send).toHaveBeenCalledTimes(2);
    expect(jest.mocked(xhr.send).mock.calls[0]).toEqual(jest.mocked(xhr.send).mock.calls[1]);
    Object.assign(xhr, { status: 200, readyState: 4, responseText: '{"reply":"Hey","historySaved":true}' });
    xhr.onreadystatechange?.(new Event('readystatechange'));
    await expect(request).resolves.toMatchObject({ body: { reply: 'Hey', historySaved: true } });
  });

  test('never saves a truncated stream as a finished reply', async () => {
    const request = sendChatMessage({ turnId: 'turn-001', message: 'Hello' });
    await jest.advanceTimersByTimeAsync(0);
    Object.assign(xhr, { readyState: 4, responseText: 'data: {"token":"part"}\n\n' });
    xhr.onreadystatechange?.(new Event('readystatechange'));
    await expect(request).rejects.toThrow('incomplete reply');
  });

  test.each([true, false])('disconnect cancels without waiting for idle, before send = %s', async before => {
    const controller = new AbortController();
    const pending = sendChatMessage({ message: 'Hello' }, undefined, controller.signal);
    if (!before) await jest.advanceTimersByTimeAsync(0);
    controller.abort();
    await expect(pending).rejects.toThrow('Chat request aborted');
    expect(xhr.send).toHaveBeenCalledTimes(before ? 0 : 1);
    expect(xhr.abort).toHaveBeenCalledTimes(before ? 0 : 1);
  });
});
