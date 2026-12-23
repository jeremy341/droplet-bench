import { Icon } from "../../app/Icons";
import { IconButton, Select } from "../../ui";
import { CameraSettings } from "../camera/CameraSettings";
import { CameraTransport, CameraViewport } from "../camera/CameraStage";
import { useCamera } from "../camera/useCamera";
import { PanelBody } from "./common";

export function CameraCompact() {
  const camera = useCamera();
  const state = camera.state;
  return (
    <PanelBody>
      <div className="flex items-center gap-2">
        <Select
          label="Camera device"
          hideLabel
          className="flex-1"
          value={camera.selected === null ? "" : String(camera.selected)}
          options={(state?.devices ?? []).map((d) => ({ value: String(d.index), label: d.label }))}
          onChange={(v) => camera.select(Number(v))}
          placeholder="No camera list"
          disabled={!state?.devices.length || state.running}
        />
        <IconButton label="Search for cameras" icon={<Icon name="search" />} disabled={!state || state.running} onClick={camera.refreshDevices} />
        <IconButton label="Open capture folder" icon={<Icon name="folder" />} disabled={!state} onClick={camera.openFolder} />
      </div>
      <div className="flex min-h-36 flex-1 flex-col">
        <CameraViewport camera={camera} compact />
      </div>
      <CameraTransport camera={camera} />
      <CameraSettings camera={camera} compact />
    </PanelBody>
  );
}
