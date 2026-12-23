import { Page } from "../ui";
import { LoggingBar } from "./sensors/LoggingBar";
import { MeasurementPanel } from "./sensors/MeasurementPanel";
import { useSensorSettings } from "./sensors/model";
import { PlotPanel } from "./sensors/PlotPanel";

export function SensorsPage() {
  const [settings, update] = useSensorSettings();
  return (
    <Page title="Sensors" toolbar={<LoggingBar settings={settings} update={update} />} fill>
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 @min-[760px]:grid-cols-[minmax(0,1fr)_18rem] @min-[760px]:grid-rows-[minmax(0,1fr)]">
        <PlotPanel settings={settings} update={update} />
        <MeasurementPanel settings={settings} update={update} />
      </div>
    </Page>
  );
}
