import { useCallback, useEffect, useRef, useState } from "react";
import { launchAdvancing, launchBounds, launchMoment, updateLaunch } from "@rocket-laboratory/contracts/launch";
import type { LaunchCommand, LaunchMoment, LaunchSession } from "@rocket-laboratory/contracts/launch";

export function useLaunchPlayback(active: boolean) {
  const latest = useRef<LaunchSession | null>(null);
  const draw = useRef<(moment: LaunchMoment) => void>(() => {});
  const [session, setSession] = useState<LaunchSession | null>(null);
  const [previous, setPrevious] = useState<readonly LaunchSession[]>([]);
  const playingId = session && launchAdvancing(session) ? session.id : null;

  const archive = useCallback((current: LaunchSession | null) => {
    if (current) setPrevious(records => [...records, current].slice(-launchBounds.archive));
  }, []);

  const replace = useCallback((next: LaunchSession) => {
    if (latest.current?.id !== next.id) archive(latest.current);
    latest.current = next;
    setSession(next);
    draw.current(launchMoment(next));
  }, [archive]);

  const command = useCallback((type: Exclude<LaunchCommand["type"], "tick">) => {
    const current = latest.current;
    if (!current) return;
    const next = updateLaunch(current, { type, sessionId: current.id });
    if (current !== next) replace(next);
  }, [replace]);

  const reset = useCallback(() => {
    archive(latest.current);
    latest.current = null;
    setSession(null);
    draw.current(launchMoment(null));
  }, [archive]);

  useEffect(() => {
    if (!active || !playingId) return;
    let frame: number | null = null;
    let start = 0;
    let base = 0;
    let shownMs = latest.current!.elapsedMs;

    function advance(now: number) {
      frame = null;
      const current = latest.current;
      if (document.hidden || !current || current.id !== playingId || !launchAdvancing(current)) return;
      const next = updateLaunch(current, { type: "tick", sessionId: playingId, elapsedMs: base + now - start });
      latest.current = next;
      draw.current(launchMoment(next));
      if (current.phase !== next.phase || next.elapsedMs - shownMs >= 100) {
        shownMs = next.elapsedMs;
        setSession(next);
      }
      if (launchAdvancing(next)) frame = requestAnimationFrame(advance);
    }

    function suspend() {
      if (frame !== null) cancelAnimationFrame(frame);
      frame = null;
    }

    function resume() {
      const current = latest.current;
      if (document.hidden || frame !== null || !current || current.id !== playingId || !launchAdvancing(current)) return;
      base = current.elapsedMs;
      start = performance.now();
      frame = requestAnimationFrame(advance);
    }

    function visibility() { if (document.hidden) suspend(); else resume(); }
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pagehide", suspend);
    window.addEventListener("pageshow", resume);
    resume();
    return () => {
      suspend();
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", suspend);
      window.removeEventListener("pageshow", resume);
    };
  }, [active, playingId]);

  return { session, previous, draw, replace, command, reset };
}
