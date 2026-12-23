import { Icon } from "../app/Icons";
import { Button, Columns, KeyValue, Page, Panel, Select } from "../ui";
import { CameraSettings } from "./camera/CameraSettings";
import { CameraTransport, CameraViewport } from "./camera/CameraStage";
import { RESOLUTIONS, VIDEO_MODES } from "./camera/modes";
import { useCamera } from "./camera/useCamera";

const DEVICE = [
  { label: "Focus", value: "Manual" },
  { label: "Magnification", value: "Manual" },
];
const MODES = RESOLUTIONS.map((r) => ({ label: r.label, value: `${VIDEO_MODES[r.value].join(", ")} FPS`, mono: true }));

export function CameraPage() {
  const camera = useCamera();
  const state = camera.state;
  return (
    <Page
      title="Camera"
      fill
      actions={
        <>
          <Select
            label="Camera device"
            hideLabel
            className="w-48"
            value={camera.selected === null ? "" : String(camera.selected)}
            options={(state?.devices ?? []).map((d) => ({ value: String(d.index), label: d.label }))}
            onChange={(v) => camera.select(Number(v))}
            placeholder="No camera list"
            disabled={!state?.devices.length || state.running}
          />
          <Button icon={<Icon name="search" />} disabled={!state || state.running} onClick={camera.refreshDevices}>Search</Button>
          <Button variant="ghost" icon={<Icon name="folder" />} disabled={!state} onClick={camera.openFolder}>Open capture folder</Button>
        </>
      }
    >
      <Columns
        fill
        aside={
          <Panel title="Camera controls" fill>
            <CameraSettings camera={camera} />
            <div className="mt-4 border-t border-(--border-default) pt-3">
              <KeyValue items={DEVICE} />
              <h3 className="mt-3 text-caption font-medium text-(--text-faint)">AM4113T modes</h3>
              <KeyValue items={MODES} />
            </div>
          </Panel>
        }
      >
        <div className="corner flex min-h-60 flex-1 flex-col overflow-hidden rounded-card">
          <CameraViewport camera={camera} />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <CameraTransport camera={camera} />
          <p role="status" className="m-0 text-small">
            <span className="text-(--text-muted)">{state?.recording ? "Recording" : "Last capture"}</span>
            <span className="ml-2 font-semibold">{state?.recording ?? state?.lastCapture ?? "None yet"}</span>
            {state?.running && <span className="tabular ml-3 text-(--text-faint)">{state.liveFps} FPS</span>}
          </p>
        </div>
      </Columns>
    </Page>
  );
}
