import { useLayoutEffect } from "react";

const activities = new Set<symbol>();

export function holdOfflineActivity() {
  const id = Symbol();
  activities.add(id);
  return () => { activities.delete(id); };
}

export const canSwitchOfflineVersion = () => activities.size === 0;

export function useOfflineActivity(busy: boolean) {
  useLayoutEffect(() => busy ? holdOfflineActivity() : undefined, [busy]);
}
