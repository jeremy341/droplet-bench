import type { AnalyticsResults } from "../../app/api";
import { Stat } from "../../ui";

/** The four numbers of one analysis run, set straight on the results block. */
export function Summary({ summary, calibrated }: { summary: AnalyticsResults["summary"]; calibrated: boolean }) {
  const length = calibrated ? summary?.mean_length_um : summary?.mean_length_px;
  return (
    <div role="group" aria-label="Analysis summary" className="flex items-start gap-5 @min-[52rem]:gap-10">
      <Stat label="Droplets" value={summary?.total_droplets ?? null} />
      <Stat label="Valid" value={summary?.valid_droplets ?? null} />
      <Stat label="Mean length" value={length?.toFixed(1) ?? null} unit={calibrated ? "µm" : "px"} />
      <Stat label="Generation rate" value={summary?.generation_rate_s?.toFixed(2) ?? null} unit="/s" />
    </div>
  );
}
