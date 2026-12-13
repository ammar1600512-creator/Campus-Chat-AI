import AsyncStorage from '@react-native-async-storage/async-storage';
import type {
  StudyChatRequestMessagesItemRole,
  StudyChatRequestMode,
} from '@workspace/api-client-react';

export type StudyMessage = {
  id: string;
  role: StudyChatRequestMessagesItemRole;
  content: string;
};

export type Conversation = {
  id: string;
  title: string;
  updatedAt: string;
  mode: StudyChatRequestMode;
  messages: StudyMessage[];
};

const STORAGE_KEY = 'campus-ai-conversations-v1';

export async function loadConversations(): Promise<Conversation[]> {
  const stored = await AsyncStorage.getItem(STORAGE_KEY);
  if (!stored) return [];
  const parsed: unknown = JSON.parse(stored);
  if (!Array.isArray(parsed)) {
    throw new Error('Saved chat history has an unexpected format.');
  }
  return parsed as Conversation[];
}

export async function saveConversations(
  conversations: Conversation[],
): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(conversations));
}
