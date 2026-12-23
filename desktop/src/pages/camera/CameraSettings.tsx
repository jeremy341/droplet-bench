/*
 * Capture settings shared by the Camera page and the Workspace camera panel. Before the camera runs
 * they are preferences; while it runs they are written to the device. Unknown device values stay empty.
 * `compact` is the wide, short arrangement with one-line channel rows.
 */
import { useState } from "react";
import { ChannelRow, Select, SliderField, Toggle } from "../../ui";
import { fpsOptions, RESOLUTIONS, type Resolution } from "./modes";
import type { Camera } from "./useCamera";

export function CameraSettings({ camera, compact = false }: { camera: Camera; compact?: boolean }) {
  const settings = camera.state?.settings;
  const running = camera.state?.running ?? false;
  const [drag, setDrag] = useState<{ exposure?: number; brightness?: number }>({});
  const resolution = (settings ? settings.resolution.join("x") : "1280x1024") as Resolution;
  const off = !settings;
  const manual = settings?.autoExposure === false;

  const slider = (key: "exposure" | "brightness") => ({
    value: settings ? (drag[key] ?? settings[key]) : null,
    min: 0,
    max: 100,
    unit: "%",
    disabled: off || (key === "exposure" && !manual),
    onChange: (v: number) => setDrag((d) => ({ ...d, [key]: Math.round(v) })),
    onCommit: (v: number) => {
      camera.set({ [key]: Math.round(v) });
      setDrag(({ [key]: _, ...rest }) => rest);
    },
  });

  const formats = (
    <div className="grid grid-cols-2 gap-2">
      <Select label="Resolution" value={resolution} options={RESOLUTIONS} disabled={off}
        onChange={(r) => camera.set({ resolution: r.split("x").map(Number) as [number, number] })} />
      <Select label="Frame rate" value={String(settings?.fps ?? 10)} options={fpsOptions(resolution)} disabled={off}
        onChange={(fps) => camera.set({ fps: Number(fps) })} />
    </div>
  );
  const auto = <Toggle label="Auto exposure" checked={settings?.autoExposure ?? null} onChange={(autoExposure) => camera.set({ autoExposure })} disabled={off} />;
  const led = (
    <Toggle label="LED" checked={settings?.led ?? null} onChange={(next) => camera.set({ led: next })}
      disabled={off || (running && !camera.state!.ledSupported)} />
  );
  const problem = camera.state?.controlError && <p className="m-0 text-caption text-(--status-fault)">{camera.state.controlError}</p>;

  if (compact) {
    return (
      <div className="flex min-w-0 flex-col gap-2">
        {formats}
        {/* Channel rows are inset for their "on" tint; pull them back to the column edge. */}
        <div className="-mx-3 flex flex-col">
          <ChannelRow label="Exposure" name="Exposure" {...slider("exposure")} />
          <ChannelRow label="Brightness" name="Brightness" {...slider("brightness")} />
        </div>
        <div className="flex flex-wrap items-center gap-x-5">
          {auto}
          {led}
          <span className="ml-auto text-caption text-(--text-faint)">Focus and magnification: manual</span>
        </div>
        {problem}
      </div>
    );
  }

  return (
    <div className="flex min-w-0 flex-col gap-4">
      {formats}
      <div className="flex min-w-0 flex-col gap-1">
        <SliderField label="Exposure" {...slider("exposure")} />
        {auto}
      </div>
      <SliderField label="Brightness" {...slider("brightness")} />
      {led}
      {problem}
    </div>
  );
}
