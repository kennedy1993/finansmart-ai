import type { UserProfile } from '@/domain/types';
import { localKeyValueStore } from './storage/localStorageStore';

const KEYS = {
  profile: 'profile',
  initialized: 'initialized',
  chat: 'assistant-chat',
} as const;

export const settingsService = {
  getProfile(): UserProfile {
    return localKeyValueStore.get<UserProfile>(KEYS.profile, { name: '' });
  },
  saveProfile(profile: UserProfile) {
    localKeyValueStore.set(KEYS.profile, profile);
  },
  /** Indica se o app já foi aberto antes (para semear os dados de demonstração só uma vez). */
  isInitialized(): boolean {
    return localKeyValueStore.get<boolean>(KEYS.initialized, false);
  },
  markInitialized() {
    localKeyValueStore.set(KEYS.initialized, true);
  },
  getChat<V>(fallback: V): V {
    return localKeyValueStore.get<V>(KEYS.chat, fallback);
  },
  saveChat<V>(messages: V) {
    localKeyValueStore.set(KEYS.chat, messages);
  },
  clearChat() {
    localKeyValueStore.remove(KEYS.chat);
  },
};
