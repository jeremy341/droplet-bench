import { Page } from "../ui";
import { FramePanel } from "./analytics/FramePanel";
import { useAnalyticsSettings } from "./analytics/model";
import { RecordingBar } from "./analytics/RecordingBar";
import { ResultsPanel } from "./analytics/ResultsPanel";
import { SetupPanel } from "./analytics/SetupPanel";
import { useAnalytics } from "./analytics/useAnalytics";

export function AnalyticsPage() {
  const [settings, update] = useAnalyticsSettings();
  const analytics = useAnalytics();

  return (
    <Page title="Analytics" actions={<RecordingBar analytics={analytics} />} fill>
      {/* Frame and setup on top, results across the full width so the graph gets the room. */}
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 @min-[760px]:grid-cols-[minmax(0,1fr)_19rem] @min-[760px]:grid-rows-[minmax(20rem,1.4fr)_minmax(12rem,1fr)]">
        <FramePanel analytics={analytics} knownLengthUm={settings.knownLengthUm} />
        <SetupPanel settings={settings} update={update} analytics={analytics} />
        <ResultsPanel settings={settings} update={update} analytics={analytics} />
      </div>
    </Page>
  );
}
