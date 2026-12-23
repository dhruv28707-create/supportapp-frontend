import firestore from '@react-native-firebase/firestore';
import { saveChatMessage } from '../SRC/services/saveChatMessage';

test.each(['user', 'ai'] as const)('saves the %s turn and preview in one commit', async sender => {
  const db = firestore();
  const conversation = db.collection('conversations').doc('chat');
  const messages = conversation.collection('messages');
  jest.mocked(conversation.collection).mockReturnValue(messages);
  const batch = db.batch();
  batch.set = jest.fn();
  jest.mocked(db.batch).mockReturnValue(batch);
  jest.mocked(firestore).mockReturnValueOnce(db);
  const first = sender === 'user';

  await saveChatMessage(conversation, { id: 'turn', sender, text: 'Hello' },
    'Brother', undefined, first ? 'New chat' : undefined);

  expect(messages.doc).toHaveBeenCalledWith('turn');
  expect(batch.set).toHaveBeenCalledTimes(2);
  expect(batch.set).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
    content: 'Hello', sender, role: first ? 'user' : 'assistant', personality: 'Brother',
  }));
  expect(batch.set).toHaveBeenCalledWith(conversation, {
    ...(first ? { title: 'New chat', createdAt: expect.any(Date), personality: 'Brother' } : {}),
    lastMessage: 'Hello', updatedAt: expect.any(Date), messageCount: 1,
  }, { merge: true });
  expect(batch.commit).toHaveBeenCalledTimes(1);
});
