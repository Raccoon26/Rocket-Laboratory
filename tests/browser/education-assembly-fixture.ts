import type { VehicleDesign, VehiclePart, VisualSlot } from "@rocket-laboratory/contracts/vehicle";
import { vehicleFixture } from "@rocket-laboratory/contracts/vehicle-fixtures";

export function educationAssemblyFixture(count: number): VehicleDesign {
  const fixture = vehicleFixture("catalog");
  const engine = fixture.visual.parts.find(part => part.kind === "engine")!;
  const root = fixture.visual.parts[0]!;
  const parts: VehiclePart[] = [root];
  const slots: VisualSlot[] = [];
  for (let i = 1; i < count; i++) {
    const slotId = "s" + i;
    const partId = "e" + i;
    const appearance = { ...engine.appearance!, size: [0.7, 0.3, 0.8],
      profile: { preset: "custom", roundness: 0.7, spread: 0.25, mirrored: true, widths: [0.61, 0.47, 0.88, 1, 0.55, 0.78] } } as const;
    parts.push({ ...engine, id: partId, name: partId, slotId, order: i, ...(count > 5 ? { appearance } : {}) });
    slots.push({ id: slotId, ownerId: "root", accepts: ["engine"],
      pose: { offset: [(i % 12 - 5) * 0.76, 0, (Math.floor(i / 12) - 5) * 1.02], orientation: [1, 0, 0, 0] } });
  }
  return { ...fixture, designId: "demo-" + count, visual: { parts, slots, assets: [] } };
}
