import type { ProjectedAssembly } from "./assembly-drawing";

/** One browser request for all dirty renderers in the same view. */
export class FrameBatch {
  #jobs = new Map<number, FrameRequestCallback>();
  #pending: number | null = null;
  #next = 0;
  #requests = 0;

  get requestCount() { return this.#requests; }

  request(job: FrameRequestCallback) {
    const token = ++this.#next;
    this.#jobs.set(token, job);
    if (this.#pending === null) {
      this.#requests++;
      this.#pending = requestAnimationFrame(this.#flush);
    }
    return token;
  }

  cancel(token: number) {
    this.#jobs.delete(token);
    if (this.#jobs.size || this.#pending === null) return;
    cancelAnimationFrame(this.#pending);
    this.#pending = null;
  }

  #flush = (now: number) => {
    this.#pending = null;
    for (const token of [...this.#jobs.keys()]) {
      const job = this.#jobs.get(token);
      this.#jobs.delete(token);
      job?.(now);
    }
  };
}

/** Equivalent layouts can share paths. An unmounted workspace can release all references at once. */
export class CameraProjectionCache {
  #entries: { owner: object; key: string; drawing: ProjectedAssembly }[] = [];

  get(owner: object, key: string, create: () => ProjectedAssembly) {
    const previous = this.#entries.find(entry => entry.owner === owner && entry.key === key);
    if (previous) return previous.drawing;
    const drawing = create();
    if (this.#entries.length === 8) this.#entries.shift();
    this.#entries.push({ owner, key, drawing });
    return drawing;
  }

  clear() { this.#entries = []; }
}
