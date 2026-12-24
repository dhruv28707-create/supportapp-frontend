import { withAuthLimit } from '../SRC/services/authAttempts';

afterEach(() => jest.restoreAllMocks());

test('a server cooldown stops the Firebase call and displays the server wait', async () => {
  const call = jest.fn();
  const network = jest.spyOn(global, 'fetch').mockResolvedValue({
    status: 429, json: async () => ({ error: 'Try again in 3 min.' }),
  } as Response);
  await expect(withAuthLimit('login', call, 'a@example.org')).rejects.toThrow('3 min');
  expect(call).not.toHaveBeenCalled();
  expect(JSON.parse(network.mock.calls[0][1]!.body as string)).toEqual({
    action: 'login', provider: 'password', email: 'a@example.org',
  });
});

test('requests a new server decision on each attempt, including Google', async () => {
  const network = jest.spyOn(global, 'fetch').mockResolvedValue({ status: 204 } as Response);
  const call = jest.fn(async () => 'ok');
  await expect(withAuthLimit('register', call)).resolves.toBe('ok');
  await expect(withAuthLimit('reset', call, 'a@example.org')).resolves.toBe('ok');
  expect(network).toHaveBeenCalledTimes(2);
  expect(call).toHaveBeenCalledTimes(2);
});
