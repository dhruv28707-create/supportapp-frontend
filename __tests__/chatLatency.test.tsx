import React from 'react';
import Renderer, { act } from 'react-test-renderer';
import { AccessibilityInfo, FlatList, TextInput, Text, TouchableOpacity } from 'react-native';
import NetInfo, { NetInfoState } from '@react-native-community/netinfo';
import { ThinkingOrb } from '../SRC/components/LoadingFeedback';
import ChatScreen from '../SRC/screens/chat';
import { saveChatMessage } from '../SRC/services/saveChatMessage';
import { apiFetch, sendChatMessage } from '../SRC/api/client';

let mockPersonality = 'Best Friend';
jest.mock('@react-navigation/native', () => ({
  useRoute: () => ({ params: { personality: mockPersonality, conversationId: 'chat' } }),
  useNavigation: () => ({}), useFocusEffect: jest.fn(),
}));
jest.mock('@react-native-community/netinfo', () => ({
  addEventListener: jest.fn(() => jest.fn()), refresh: jest.fn(async () => ({})),
}));
jest.mock('../SRC/context/TokenContext', () => ({
  useToken: () => ({ refreshPlan: () => new Promise(() => {}) }),
}));
jest.mock('../SRC/services/saveChatMessage', () => ({ saveChatMessage: jest.fn() }));
jest.mock('../SRC/api/client', () => ({ sendChatMessage: jest.fn(), apiFetch: jest.fn() }));
let mockSnapshot: (snapshot: unknown) => void;
jest.mock('@react-native-firebase/firestore', () => () => {
  const ref = {
    id: 'chat', collection: () => ref, doc: () => ref, orderBy: () => ref,
    get: async () => ({ exists: () => false }),
    onSnapshot: (callback: typeof mockSnapshot) => { mockSnapshot = callback; return jest.fn(); },
  };
  return ref;
});

test('the reply stays visible and the next send unlocks while saves and usage are pending', async () => {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
  jest.mocked(saveChatMessage).mockImplementation(() => new Promise(() => {}));
  let finish!: () => void;
  const answer = '121,931,812,224';
  jest.mocked(sendChatMessage).mockImplementation((_body, onToken) => {
    onToken?.(answer);
    return new Promise(resolve => {
      finish = () => resolve({ status: 200, body: { reply: answer } });
    });
  });
  let tree!: Renderer.ReactTestRenderer;
  await act(async () => { tree = Renderer.create(<ChatScreen />); });
  const input = () => tree.root.findByType(TextInput).props;
  const rows = () => tree.root.findByType(FlatList).props.data.map((m: { text: string }) => m.text);
  const question = 'What is 987654*123456';
  await act(async () => { input().onChangeText(question); });
  await act(async () => { input().onSubmitEditing(); });
  expect(sendChatMessage).toHaveBeenCalledTimes(1);
  expect(rows()).toContain(answer);
  const id = jest.mocked(saveChatMessage).mock.calls[0][1].id;
  await act(async () => { mockSnapshot({ docs: [{ id, data: () => ({ sender: 'user', text: question }) }] }); });
  expect(rows()).toEqual([question, answer]);
  await act(async () => { input().onChangeText('Next question'); });
  await act(async () => { finish(); });
  expect(rows()).toEqual([question, answer]);
  expect(input().value).toBe('Next question');
  expect(saveChatMessage).toHaveBeenCalledTimes(2);
  await act(async () => { input().onSubmitEditing(); });
  expect(sendChatMessage).toHaveBeenCalledTimes(2);
  await act(async () => { finish(); });
  await act(async () => { tree.unmount(); });
  jest.restoreAllMocks();
}, 20000);

test('a rolled-back Firestore write keeps the user bubble before its reply until confirmed', async () => {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
  jest.mocked(saveChatMessage).mockClear().mockImplementation(() => new Promise(() => {}));
  jest.mocked(sendChatMessage).mockResolvedValueOnce({ status: 200, body: { historySaved: true, reply: 'Hey!' } });
  let tree!: Renderer.ReactTestRenderer;
  await act(async () => { tree = Renderer.create(<ChatScreen />); });
  const input = () => tree.root.findByType(TextInput).props;
  const rows = () => tree.root.findByType(FlatList).props.data.map((m: { text: string }) => m.text);
  await act(async () => { input().onChangeText('Hello'); });
  await act(async () => { input().onSubmitEditing(); });
  const id = jest.mocked(saveChatMessage).mock.calls[0][1].id;
  const user = { id, data: () => ({ sender: 'user', text: 'Hello' }) };
  const ai = { id: 'reply-' + id, data: () => ({ sender: 'ai', text: 'Hey!' }) };
  await act(async () => { mockSnapshot({ docs: [{ ...user, metadata: { hasPendingWrites: true } }] }); });
  expect(rows()).toEqual(['Hello', 'Hey!']);
  await act(async () => { mockSnapshot({ docs: [ai] }); });
  expect(rows()).toEqual(['Hello', 'Hey!']);
  await act(async () => { mockSnapshot({ docs: [user, ai] }); });
  expect(rows()).toEqual(['Hello', 'Hey!']);
  await act(async () => { tree.unmount(); });
  jest.restoreAllMocks();
}, 20000);

const personalities = ['Father', 'Mother', 'Brother', 'Sister', 'Best Friend', 'Mentor', 'Guide_spiritual', 'Guide_humanity', 'Stranger'];

test.each(personalities)('%s closes before first token and reopens without resending', async personality => {
  mockPersonality = personality;
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
  jest.mocked(saveChatMessage).mockClear().mockResolvedValue(undefined);
  jest.mocked(apiFetch).mockClear();
  jest.mocked(sendChatMessage).mockClear().mockImplementation((_body, _token, signal) =>
    new Promise((_resolve, reject) => {
      signal?.addEventListener('abort', () => reject(new Error('Chat request aborted')));
    }));
  let tree!: Renderer.ReactTestRenderer;
  try {
    await act(async () => { tree = Renderer.create(<ChatScreen />); });
    await act(async () => { tree.root.findByType(TextInput).props.onChangeText('Hello'); });
    await act(async () => { tree.root.findByType(TextInput).props.onSubmitEditing(); });
    const [{ turnId }, , signal] = jest.mocked(sendChatMessage).mock.calls[0];
    const listener = mockSnapshot;
    await act(async () => { tree.unmount(); });
    expect(signal?.aborted).toBe(true);
    expect(apiFetch).not.toHaveBeenCalled();
    await act(async () => { tree = Renderer.create(<ChatScreen />); });
    const rows = () => tree.root.findByType(FlatList).props.data
      .filter((m: { isConversationMessage: boolean }) => m.isConversationMessage)
      .map((m: { text: string }) => m.text);
    if (personality === 'Stranger') {
      expect(mockSnapshot).toBe(listener);
      expect(rows()).toEqual([]);
      expect(saveChatMessage).not.toHaveBeenCalled();
    } else {
      const user = { id: turnId, data: () => ({ sender: 'user', text: 'Hello' }) };
      const ai = { id: 'reply-' + turnId, data: () => ({ sender: 'ai', text: 'Hi!' }) };
      await act(async () => { mockSnapshot({ docs: [user] }); });
      expect(rows()).toEqual(['Hello']);
      await act(async () => { mockSnapshot({ docs: [ai, user] }); });
      await act(async () => { mockSnapshot({ docs: [user, ai] }); });
      expect(rows()).toEqual(['Hello', 'Hi!']);
      expect(saveChatMessage).toHaveBeenCalledTimes(1);
    }
    expect(sendChatMessage).toHaveBeenCalledTimes(1);
  } finally {
    await act(async () => { tree?.unmount(); });
    mockPersonality = 'Best Friend';
    jest.restoreAllMocks();
  }
});

test('only an explicit Stop sends the active saved turn to the cancellation endpoint', async () => {
  jest.useFakeTimers();
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
  jest.mocked(apiFetch).mockClear().mockResolvedValue({ status: 204 } as Response);
  jest.mocked(sendChatMessage).mockClear().mockImplementation((_body, _token, signal) =>
    new Promise((_resolve, reject) => {
      signal?.addEventListener('abort', () => reject(new Error('Chat request aborted')));
    }));
  let tree!: Renderer.ReactTestRenderer;
  try {
    await act(async () => { tree = Renderer.create(<ChatScreen />); });
    await act(async () => { tree.root.findByType(TextInput).props.onChangeText('Hello'); });
    await act(async () => { tree.root.findByType(TextInput).props.onSubmitEditing(); });
    await act(async () => { await jest.advanceTimersByTimeAsync(5000); });
    const stop = tree.root.findAllByType(TouchableOpacity)
      .find(button => button.findAllByType(Text).some(t => t.props.children === 'Stop'));
    await act(async () => { stop!.props.onPress(); });
    const [{ turnId, threadId }, , signal] = jest.mocked(sendChatMessage).mock.calls[0];
    expect(signal?.aborted).toBe(true);
    expect(apiFetch).toHaveBeenCalledWith('/api/chat/stop', {
      method: 'POST', body: JSON.stringify({ turnId, threadId }),
    });
    expect(sendChatMessage).toHaveBeenCalledTimes(1);
  } finally {
    await act(async () => { tree?.unmount(); });
    jest.restoreAllMocks();
    jest.useRealTimers();
  }
});

test.each(personalities)(
  '%s retries once on reconnect and restores only saved turns in order', async personality => {
  mockPersonality = personality;
  const privateChat = personality === 'Stranger';
  jest.useFakeTimers();
  jest.mocked(saveChatMessage).mockClear().mockResolvedValue(undefined);
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
  jest.mocked(sendChatMessage).mockClear().mockImplementation((_body, _token, signal) =>
    new Promise((_resolve, reject) => {
      signal?.addEventListener('abort', () => reject(new Error('Chat request aborted')));
    }));
  let tree!: Renderer.ReactTestRenderer;
  try {
    await act(async () => { tree = Renderer.create(<ChatScreen />); });
    const update = jest.mocked(NetInfo.addEventListener).mock.calls.slice(-1)[0][0];
    const input = () => tree.root.findByType(TextInput).props;
    const labels = () => tree.root.findAllByType(Text).map(t => t.props.children).join(' ');
    await act(async () => { input().onChangeText('Hello'); });
    await act(async () => { input().onSubmitEditing(); });
    expect(tree.root.findAllByType(ThinkingOrb)).toHaveLength(1);
    await act(async () => { await jest.advanceTimersByTimeAsync(5000); });
    expect(labels()).toContain('Still waiting');
    expect(NetInfo.refresh).toHaveBeenCalled();
    expect(labels()).not.toContain("You're offline");
    await act(async () => { update({ isConnected: false } as NetInfoState); });
    expect(labels()).toContain('will retry');
    expect(tree.root.findAllByType(ThinkingOrb)).toHaveLength(0);
    expect(jest.mocked(sendChatMessage).mock.calls[0][2]?.aborted).toBe(true);
    const original = jest.mocked(sendChatMessage).mock.calls[0][0];
    expect(original.turnId).toBeTruthy();
    const [base, path] = personality.split('_');
    expect(original.personality).toBe(base);
    expect(original.religionSubType).toBe(path);
    expect(original.threadId).toBe(privateChat ? undefined : 'chat');
    const docs = [
      { id: original.turnId, data: () => ({ sender: 'user', text: 'Hello' }) },
      { id: 'reply-' + original.turnId, data: () => ({ sender: 'ai', text: 'Hey!' }) },
    ];
    if (!privateChat) await act(async () => { mockSnapshot({ docs }); });
    jest.mocked(sendChatMessage).mockResolvedValueOnce({ status: 200, body: { historySaved: !privateChat, reply: 'Hey!' } });
    await act(async () => { input().onChangeText('Keep my draft'); });
    for (let i = 0; i < 2; i++) {
      await act(async () => { update({ isConnected: true, isInternetReachable: true } as NetInfoState); });
    }
    expect(sendChatMessage).toHaveBeenCalledTimes(2);
    expect(jest.mocked(sendChatMessage).mock.calls[1][0]).toEqual(original);
    expect(saveChatMessage).toHaveBeenCalledTimes(privateChat ? 0 : 1);
    expect(input().value).toBe('Keep my draft');
    const rows = () => tree.root.findByType(FlatList).props.data
      .filter((m: { isConversationMessage: boolean }) => m.isConversationMessage)
      .map((m: { text: string }) => m.text);
    expect(rows()).toEqual(['Hello', 'Hey!']);
    jest.mocked(sendChatMessage).mockImplementationOnce(async () => {
      await new Promise(resolve => setTimeout(resolve, 8000));
      return { status: 200, body: { historySaved: !privateChat, reply: 'Second answer' } };
    });
    await act(async () => { input().onSubmitEditing(); });
    const second = jest.mocked(sendChatMessage).mock.calls[2][0];
    expect(second.turnId).not.toBe(original.turnId);
    await act(async () => { await jest.advanceTimersByTimeAsync(8000); });
    const expected = ['Hello', 'Hey!', 'Keep my draft', 'Second answer'];
    expect(rows()).toEqual(expected);
    expect(saveChatMessage).toHaveBeenCalledTimes(privateChat ? 0 : 2);
    const previousListener = mockSnapshot;
    await act(async () => { tree.unmount(); });
    await act(async () => { tree = Renderer.create(<ChatScreen />); });
    if (privateChat) {
      expect(mockSnapshot).toBe(previousListener);
      expect(rows()).toEqual([]);
    } else {
      expect(mockSnapshot).not.toBe(previousListener);
      const complete = [...docs,
        { id: second.turnId, data: () => ({ sender: 'user', text: 'Keep my draft' }) },
        { id: 'reply-' + second.turnId, data: () => ({ sender: 'ai', text: 'Second answer' }) }];
      await act(async () => { mockSnapshot({ docs }); });
      await act(async () => { mockSnapshot({ docs: complete }); });
      await act(async () => { mockSnapshot({ docs: complete }); });
      expect(rows()).toEqual(expected);
      // A pending serverTimestamp or clock skew can put a reply first.
      await act(async () => { mockSnapshot({ docs: [...docs, complete[3], complete[2]] }); });
      expect(rows()).toEqual(expected);
    }
  } finally {
    await act(async () => { tree?.unmount(); });
    mockPersonality = 'Best Friend';
    jest.restoreAllMocks();
    jest.useRealTimers();
  }
});
