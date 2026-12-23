/* Picture and transport of the microscope, shared by the Camera page and the Workspace panel. */
import { Icon } from "../../app/Icons";
import { Button, EmptyState, Viewport } from "../../ui";
import type { Camera } from "./useCamera";

export function CameraViewport({ camera, compact = false }: { camera: Camera; compact?: boolean }) {
  const state = camera.state;
  const reason = !state ? "The adapter is not running." : state.error || (state.devices.length === 0 ? "Search for a camera first." : "Press start to see the picture.");
  return (
    <Viewport label="Live preview" emptyTitle="Camera is stopped" fill>
      {camera.stream ? (
        <img src={camera.stream} alt="Live microscope picture" className="absolute inset-0 size-full object-contain" />
      ) : (
        <EmptyState
          compact={compact}
          title="Camera is stopped"
          action={<Button variant="primary" icon={<Icon name="play" />} disabled={camera.selected === null} onClick={camera.start}>Start camera</Button>}
        >
          {reason}
        </EmptyState>
      )}
    </Viewport>
  );
}

export function CameraTransport({ camera }: { camera: Camera }) {
  const running = camera.state?.running ?? false;
  const recording = camera.state?.recording ?? null;
  return (
    <div role="group" aria-label="Capture" className="flex flex-wrap items-center gap-2">
      <Button disabled={!running} icon={<Icon name="camera" />} onClick={camera.photo}>Capture</Button>
      {recording ? (
        <Button variant="danger" icon={<Icon name="stop" />} onClick={camera.stopRecording}>Stop recording</Button>
      ) : (
        <Button disabled={!running} icon={<Icon name="record" />} onClick={camera.record}>Record</Button>
      )}
      <Button disabled={!running} icon={<Icon name="stop" />} onClick={camera.stop}>Stop camera</Button>
    </div>
  );
}
