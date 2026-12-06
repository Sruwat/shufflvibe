import * as SecureStore from "expo-secure-store";

export function getItemAsync(key: string) {
  return SecureStore.getItemAsync(key);
}

export function setItemAsync(key: string, value: string) {
  return SecureStore.setItemAsync(key, value);
}

export function deleteItemAsync(key: string) {
  return SecureStore.deleteItemAsync(key);
}
