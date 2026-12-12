import type { CameraContext, CameraTarget } from "@rocket-laboratory/contracts/camera";
import type { LaunchDisplay, LaunchPhase } from "@rocket-laboratory/contracts/launch";
import type { AssemblyScene } from "@rocket-laboratory/contracts/vehicle-scene";
import type { Vector3 } from "@rocket-laboratory/contracts/render";

export const sceneFrame = "fictional-display";

export function launchCameraContext(scene: AssemblyScene, display: LaunchDisplay, phase?: LaunchPhase): CameraContext {
  const { flight, recovery, concealPayload } = display.moment;
  const parts: CameraTarget[] = [];
  let min: Vector3 = [Infinity, Infinity, Infinity];
  let max: Vector3 = [-Infinity, -Infinity, -Infinity];
  for (const part of scene.parts) {
    if (!part.visible || (part.appearance ? false : part.kind !== "group" || part.parentId === null ||
      !scene.parts.some(child => child.visible && child.appearance && child.ancestors.includes(part.id)))) continue;
    if (["payload", "satellite", "probe"].includes(part.kind) && (concealPayload || flight?.payload === false)) continue;
    if (part.kind === "solar-panel" && (concealPayload || flight?.panels === null)) continue;
    if (recovery && recovery.gear === 0 && ["parachute", "landing-leg", "landing-gear", "float"].includes(part.kind)) continue;
    const detached = Boolean(flight && ((part.kind === "booster" && flight.booster !== null) ||
      (part.kind === "stage-coupler" && flight.stage !== null) || (part.kind === "fairing" && flight.fairing !== null)));
    parts.push({ kind: "part", id: part.id, partKind: part.kind, position: part.position, detached, name: part.name });
    if (part.appearance && !detached) {
      for (const [x, y, z] of part.appearance.vertices) {
        min = [Math.min(min[0], x), Math.min(min[1], y), Math.min(min[2], z)];
        max = [Math.max(max[0], x), Math.max(max[1], y), Math.max(max[2], z)];
      }
    }
  }
  // The camera aims at the center of the drawn exterior, in display units.
  if (Number.isFinite(min[0])) parts.unshift({ kind: "vehicle", id: scene.designId,
    position: [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2] });
  const site = display.spaceport?.design;
  const bound = recovery?.capture?.facility?.id;
  if (site && !flight && (!recovery || (bound && !recovery.reentry))) {
    const items = site.facilities.filter(item => item.visible &&
      (recovery?.scenario === "transport" ? item.id === bound : display.facilities || item.kind === "pad" || item.id === bound));
    if (site.cameraId) items.sort((a, b) => Number(b.id === site.cameraId) - Number(a.id === site.cameraId));
    for (const item of items) {
      parts.push({ kind: "facility", id: item.id, facilityKind: item.kind, position: item.position });
    }
  }
  return { frame: sceneFrame, targets: parts, ...(phase && { phase }), ...(bound && { focusedFacility: bound }) };
}
