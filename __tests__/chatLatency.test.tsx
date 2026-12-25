import React from 'react';
import Renderer, { act } from 'react-test-renderer';
import { AccessibilityInfo, FlatList, TextInput } from 'react-native';
import ChatScreen from '../SRC/screens/chat';
import { saveChatMessage } from '../SRC/services/saveChatMessage';
import { sendChatMessage } from '../SRC/api/client';

jest.mock('@react-navigation/native', () => ({
  useRoute: () => ({ params: { personality: 'Best Friend', conversationId: 'chat' } }),
  useNavigation: () => ({}), useFocusEffect: jest.fn(),
}));
jest.mock('../SRC/hooks/useCountdown', () => ({ useCountdown: () => 0, useOnlineStatus: () => true }));
jest.mock('../SRC/context/TokenContext', () => ({
  useToken: () => ({ refreshPlan: () => new Promise(() => {}) }),
}));
jest.mock('../SRC/services/saveChatMessage', () => ({ saveChatMessage: jest.fn() }));
jest.mock('../SRC/api/client', () => ({ sendChatMessage: jest.fn() }));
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
