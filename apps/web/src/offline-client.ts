import { canSwitchOfflineVersion } from "./offline-activity";

export type OfflineIssue = "manifest" | "missing" | "mime" | "integrity" | "versions" | "busy" |
  "storage" | "quota" | "cancelled" | "connection" | "unsupported";
export interface SavedRelease { version: string; bytes: number }
export interface OfflineIndex {
  active: SavedRelease | null;
  previous: SavedRelease | null;
  staged: SavedRelease | null;
  healthy?: boolean;
}
export type OfflineCommand = "attach" | "status" | "prepare" | "cancel" | "activate" | "rollback" | "clean";

const release = () => document.querySelector<HTMLMetaElement>('meta[name="rl-release"]')?.content;
const workerContainer = () => "serviceWorker" in navigator ? navigator.serviceWorker : null;
const workerPath = import.meta.env.BASE_URL + "rl-sw.js";
const workerAddress = () => new URL(workerPath, location.origin).href;
let registration: Promise<ServiceWorkerRegistration> | null = null;

export function setupOfflineClient() {
  const container = workerContainer();
  container?.addEventListener("message", (event: MessageEvent) => {
    if (event.data?.kind === "offline-safety" && event.source === currentOfflineController() && event.ports[0]) {
      event.ports[0].postMessage(canSwitchOfflineVersion());
      event.ports[0].close();
    }
  });
  if (currentOfflineController()) void offlineRequest("attach").catch(() => {});
}

export const offlineSupported = () => Boolean(release() && workerContainer() && window.isSecureContext && "caches" in window);
export function currentOfflineController() {
  const controller = offlineSupported() ? workerContainer()?.controller : null;
  return controller?.scriptURL === workerAddress() ? controller : null;
}

async function controller() {
  const container = workerContainer();
  if (!offlineSupported() || !container) throw new Error("unsupported");
  const current = currentOfflineController();
  if (current) return current;
  try {
    registration ??= container.register(workerPath, { scope: import.meta.env.BASE_URL, updateViaCache: "none" });
    const serviceWorker = await registration;
    const matched = currentOfflineController();
    if (matched) return matched;
    if (serviceWorker.active?.scriptURL === workerAddress()) return serviceWorker.active;
    return await new Promise<ServiceWorker>((resolve, reject) => {
      const timer = window.setTimeout(() => finish(), 7000);
      const change = () => {
        const next = currentOfflineController();
        if (next) finish(next);
      };
      function finish(worker?: ServiceWorker) {
        window.clearTimeout(timer);
        container!.removeEventListener("controllerchange", change);
        if (worker) resolve(worker);
        else reject(new Error("unsupported"));
      }
      container.addEventListener("controllerchange", change);
      change();
    });
  } catch (error) {
    registration = null;
    throw new Error(error instanceof DOMException && error.name === "SecurityError" ? "storage" : "unsupported", { cause: error });
  }
}

export async function offlineRequest(kind: OfflineCommand, progress?: (done: number, total: number) => void) {
  const target = await controller();
  return new Promise<OfflineIndex>((resolve, reject) => {
    const channel = new MessageChannel();
    const timer = window.setTimeout(() => finish(() => reject(new Error("connection"))), 49_000);
    function finish(callback: () => void) {
      clearTimeout(timer);
      channel.port1.close();
      callback();
    }
    channel.port1.onmessage = event => {
      const response = event.data;
      if (typeof response?.done === "number" && typeof response?.total === "number") {
        progress?.(response.done, response.total);
        return;
      }
      finish(() => response?.ok ? resolve(response.value) : reject(new Error(response?.issue ?? "connection")));
    };
    try { target.postMessage({ kind, version: release() }, [channel.port2]); }
    catch (error) { finish(() => reject(error)); }
  });
}
