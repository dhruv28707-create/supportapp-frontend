import firestore, { FirebaseFirestoreTypes } from "@react-native-firebase/firestore";

type ChatTurn = {
  id: string;
  sender: "user" | "ai";
  text: string;
};

// Keep the message and the conversation preview in sync with one commit.
export async function saveChatMessage(
  conversation: FirebaseFirestoreTypes.DocumentReference,
  message: ChatTurn,
  personality: string,
  religionSubType?: string | null,
  newTitle?: string,
) {
  const batch = firestore().batch();
  const timestamp = firestore.FieldValue.serverTimestamp();
  const isUser = message.sender === "user";
  batch.set(conversation.collection("messages").doc(message.id), {
    text: message.text,
    content: message.text,
    sender: message.sender,
    role: isUser ? "user" : "assistant",
    personality,
    ...(religionSubType ? { religionSubType } : {}),
    createdAt: timestamp,
  });
  batch.set(conversation, {
    ...(newTitle ? { title: newTitle, createdAt: timestamp } : {}),
    ...(isUser ? { personality } : {}),
    updatedAt: timestamp,
    lastMessage: message.text,
    messageCount: firestore.FieldValue.increment(1),
  }, { merge: true });
  return batch.commit();
}
