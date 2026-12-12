import { useRef, useState } from "react";
import { emptyVehicleHistory, recordMission, recordService, refreshVehicleHistory } from "@rocket-laboratory/contracts/vehicle-history";
import type { ServiceRequest, VehicleHistory } from "@rocket-laboratory/contracts/vehicle-history";
import type { AssemblyHistory } from "@rocket-laboratory/contracts/assembly-editor";
import type { LaunchSession } from "@rocket-laboratory/contracts/launch";
import type { LinkedRun } from "@rocket-laboratory/contracts/science-link";
import type { VehicleDesign, VehicleIssue } from "@rocket-laboratory/contracts/vehicle";

export function useVehicleHistory() {
  const [value, setValue] = useState(emptyVehicleHistory);
  const current = useRef(value);
  function publish(next: VehicleHistory) {
    if (next === current.current) return;
    current.current = next;
    setValue(next);
  }

  return {
    value,
    refresh(design: VehicleDesign) {
      publish(refreshVehicleHistory(current.current, design));
    },
    mission(session: LaunchSession, experiment: LinkedRun | null, latest: VehicleDesign): VehicleIssue | null {
      const result = recordMission(current.current, session, experiment);
      if (!result.ok) return result.issue;
      publish(refreshVehicleHistory(result.value, latest));
      return null;
    },
    service(assembly: AssemblyHistory, entry: ServiceRequest) {
      const result = recordService(current.current, assembly, entry);
      if (result.ok) publish(result.value.history);
      return result;
    },
  };
}

export type VehicleHistoryStore = ReturnType<typeof useVehicleHistory>;
