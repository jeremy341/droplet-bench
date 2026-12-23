import { DEFAULT_AMPLITUDE_VPP, DEFAULT_FREQUENCY_HZ, DRIVERS, type CarrierShape } from "./drivers";
import { stored } from "./useStored";

export interface DriverSetpoints {
  frequency: number;
  shape: CarrierShape;
  amplitude: Record<number, number>;
}

/** Local setpoints used while no board is connected, one entry per driver. */
export const useSetpoints = stored<DriverSetpoints[]>(
  DRIVERS.map((d) => ({
    frequency: DEFAULT_FREQUENCY_HZ,
    shape: "Sinus",
    amplitude: Object.fromEntries(d.channels.map((c) => [c, DEFAULT_AMPLITUDE_VPP])),
  })),
);
