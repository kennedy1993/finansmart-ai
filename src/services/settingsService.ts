import { localKeyValueStore } from './storage/localStorageStore';

/** O histórico do chat fica neste navegador, separado por usuário, e é apagado no logout. */
const chatKey = (userId: string) => `assistant-chat:${userId}`;

export const settingsService = {
  getChat<V>(userId: string, fallback: V): V {
    return localKeyValueStore.get<V>(chatKey(userId), fallback);
  },
  saveChat<V>(userId: string, messages: V) {
    localKeyValueStore.set(chatKey(userId), messages);
  },
  clearChat(userId: string) {
    localKeyValueStore.remove(chatKey(userId));
  },
};
