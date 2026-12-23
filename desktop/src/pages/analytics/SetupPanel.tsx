import { Button, KeyValue, NumberField, Panel, Select, Tabs } from "../../ui";
import { DETECTION_DEFAULTS, type AnalyticsSettings, type ScaleMode, type SetupTab, type Update } from "./model";
import type { Analytics } from "./useAnalytics";

const SCALES: { value: ScaleMode; label: string }[] = [
  { value: "pixels", label: "Pixels only" },
  { value: "manual", label: "Enter manually" },
  { value: "reference", label: "Known reference" },
];

const TABS: { value: SetupTab; label: string }[] = [
  { value: "scale", label: "Scale" },
  { value: "region", label: "Region" },
  { value: "detection", label: "Detection" },
];

/** Calibration and analysis setup, inline instead of the legacy dialogs. */
export function SetupPanel({ settings, update, analytics }: { settings: AnalyticsSettings; update: Update; analytics: Analytics }) {
  const config = analytics.state?.config ?? null;
  const video = analytics.state?.video ?? null;
  const locked = !video || analytics.state!.running;
  const region = !config || (config.roi[2] >= 1 && config.roi[3] >= 1) ? "Full frame" : `${Math.round(config.roi[2] * 100)} × ${Math.round(config.roi[3] * 100)} %`;

  const scaleMode = (mode: ScaleMode) => {
    update({ scaleMode: mode });
    if (locked) return;
    if (mode === "pixels") analytics.configure({ calibration: { mode: "pixels" } });
    if (mode === "manual") analytics.configure({ calibration: { mode: "manual", umPerPx: settings.umPerPx } });
  };

  return (
    <Panel title="Setup" fill actions={<span className="text-caption text-(--text-faint)">Mode: Auto</span>}>
      <Tabs label="Setup section" value={settings.setupTab} options={TABS} onChange={(setupTab) => update({ setupTab })}>
        {settings.setupTab === "scale" && (
          <>
            <Select label="Scale calibration" hideLabel value={settings.scaleMode} options={SCALES} onChange={scaleMode} />
            <KeyValue items={[{ label: "Applied scale", value: config?.umPerPx ? `${config.umPerPx.toFixed(3)} µm/px` : "Pixels" }]} />
            {settings.scaleMode === "manual" && (
              <>
                <NumberField
                  label="Scale" unit="µm/px" value={settings.umPerPx} min={0.000001} max={100000} step={0.1}
                  onChange={(umPerPx) => { update({ umPerPx }); if (!locked) analytics.configure({ calibration: { mode: "manual", umPerPx } }); }}
                />
                <Button size="sm" disabled={locked} onClick={() => analytics.configure({ calibration: { mode: "manual", umPerPx: settings.umPerPx } })}>Apply scale</Button>
              </>
            )}
            {settings.scaleMode === "reference" && (
              <>
                <NumberField label="Known length" unit="µm" value={settings.knownLengthUm} min={0.001} max={1000000} step={10} onChange={(knownLengthUm) => update({ knownLengthUm })} />
                <Button size="sm" disabled={locked} onClick={() => analytics.setTool("reference")}>Draw reference line</Button>
              </>
            )}
          </>
        )}
        {settings.setupTab === "region" && (
          <>
            <KeyValue items={[{ label: "Region", value: region }, { label: "Flow direction", value: config?.flow ? "Set by you" : "Automatic" }]} />
            <div className="grid grid-cols-2 gap-2">
              <Button size="sm" disabled={locked} onClick={() => analytics.setTool("region")}>Select region</Button>
              <Button size="sm" disabled={locked} onClick={() => analytics.configure({ roi: [0, 0, 1, 1] })}>Full frame</Button>
              <Button size="sm" disabled={locked} onClick={() => analytics.setTool("flow")}>Set flow</Button>
              <Button size="sm" disabled={locked} onClick={() => analytics.configure({ flow: null })}>Auto flow</Button>
            </div>
          </>
        )}
        {settings.setupTab === "detection" && (
          <>
            <div className="grid grid-cols-2 gap-2">
              <NumberField label="Min area" unit="px²" placeholder="Auto" disabled={locked} value={config?.minAreaPx ?? null} min={1} step={10} onChange={(minAreaPx) => analytics.configure({ minAreaPx })} />
              <NumberField label="Max area" unit="px²" placeholder="Auto" disabled={locked} value={config?.maxAreaPx ?? null} min={1} step={100} onChange={(maxAreaPx) => analytics.configure({ maxAreaPx })} />
            </div>
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2">
              <NumberField
                label="Background samples" unit="frames" disabled={locked} min={1} step={1}
                value={config?.backgroundSamples ?? DETECTION_DEFAULTS.backgroundSamples}
                onChange={(n) => analytics.configure({ backgroundSamples: Math.round(n) })}
              />
              <Button variant="ghost" title="Reset detection to defaults" disabled={locked} onClick={() => analytics.configure(DETECTION_DEFAULTS)}>Reset</Button>
            </div>
          </>
        )}
      </Tabs>
    </Panel>
  );
}
