import { frameContract, scienceStateContract } from "@rocket-laboratory/contracts/science";
import type { FrameDefinition, ScienceState, SimulationTime } from "@rocket-laboratory/contracts/science";
import type { RenderSnapshot, Vector3 } from "@rocket-laboratory/contracts/render";

export const maxObjects = 128;

interface Body {
  readonly id: string;
  readonly position: Vector3;
  readonly orientation?: NonNullable<ScienceState["rotation"]>["orientation"];
}

interface Scene {
  readonly bodies: readonly Body[];
  readonly seq: number;
  readonly time: Pick<SimulationTime, "seconds" | "epochId" | "scale" | "outputSeq" | "eventSeq">;
  readonly eventId: number | null;
}

export class SnapshotConsumer {
  #runId: string | null = null;
  #subscribers = new Set<() => void>();
  frame: FrameDefinition | null = null;
  latest: Scene | null = null;
  previous: Scene | null = null;

  begin(runId: string, frame: FrameDefinition): boolean {
    const parsed = frameContract.parse(frame);
    if (!parsed.ok || !runId) return false;
    this.reset();
    this.#runId = runId;
    this.frame = { ...parsed.value, axes: [...parsed.value.axes] };
    this.#changed();
    return true;
  }

  receive(snapshot: RenderSnapshot): boolean {
    if (!this.#runId || !snapshot || !Array.isArray(snapshot.states) || !snapshot.states.length
      || snapshot.states.length > maxObjects
      || (snapshot.eventId !== null && (!Number.isSafeInteger(snapshot.eventId) || snapshot.eventId < 0))) return false;
    const bodies: Body[] = [];
    const ids = new Set<string>();
    let reference: ScienceState | undefined;
    for (const candidate of snapshot.states as readonly unknown[]) {
      const parsed = scienceStateContract.parse(candidate);
      if (!parsed.ok) return false;
      const state = parsed.value;
      if (state.runId !== this.#runId || state.frameId !== this.frame?.frameId) return false;
      reference ??= state;
      const time = state.time;
      if (state.seq !== reference.seq || time.epochId !== reference.time.epochId || time.scale !== reference.time.scale
        || time.outputSeq !== reference.time.outputSeq || time.eventSeq !== reference.time.eventSeq
        || time.seconds !== reference.time.seconds) return false;
      const id = state.bodyId ?? state.stateId;
      if (ids.has(id)) return false;
      ids.add(id);
      bodies.push({ id, position: [...state.position],
        ...(state.rotation ? { orientation: [...state.rotation.orientation] } : {}) });
    }
    if (!reference) return false;
    const { seconds, epochId, scale, outputSeq, eventSeq } = reference.time;
    const last = this.latest;
    if (last && (outputSeq <= last.time.outputSeq || reference.seq < last.seq || seconds < last.time.seconds
      || eventSeq < last.time.eventSeq || epochId !== last.time.epochId || scale !== last.time.scale)) return false;
    this.previous = this.latest;
    this.latest = { bodies, seq: reference.seq, time: { seconds, epochId, scale, outputSeq, eventSeq }, eventId: snapshot.eventId };
    this.#changed();
    return true;
  }

  finish() { this.#runId = null; }

  reset() {
    this.finish();
    this.frame = this.latest = this.previous = null;
    this.#changed();
  }

  subscribe(listener: () => void) {
    this.#subscribers.add(listener);
    return () => { this.#subscribers.delete(listener); };
  }

  #changed() { for (const listener of this.#subscribers) listener(); }
}
