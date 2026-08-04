// No real auth in this prototype — a single browser-local pointer to
// "the membership I just signed up for" stands in for a logged-in session.
const KEY = "platter.subscriptionId";

export function getStoredSubscriptionId(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(KEY);
}

export function setStoredSubscriptionId(id: string): void {
  window.localStorage.setItem(KEY, id);
}

export function clearStoredSubscriptionId(): void {
  window.localStorage.removeItem(KEY);
}
