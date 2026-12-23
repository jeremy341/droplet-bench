import { Icon } from "../../app/Icons";
import { useInstrument } from "../../app/instrument";
import { Button, IconButton, Select, TextField, Toolbar, ToolbarDivider } from "../../ui";
import { SAMPLE_RATES, type SensorSettings } from "./model";

export function LoggingBar({ settings, update }: { settings: SensorSettings; update: (patch: Partial<SensorSettings>) => void }) {
  const { board, data, run } = useInstrument();
  const logging = data?.logging ?? null;
  const path = logging?.path ?? (settings.logPath || data?.defaultLogPath || "");

  return (
    <Toolbar label="CSV logging">
      <span aria-hidden="true" className="pl-2 text-small font-semibold">CSV log</span>
      <TextField
        label="CSV file path"
        hideLabel
        className="min-w-40 flex-1"
        value={path}
        spellCheck={false}
        autoComplete="off"
        disabled={logging !== null}
        onChange={(e) => update({ logPath: e.target.value })}
      />
      <IconButton label="Open log folder" variant="default" icon={<Icon name="folder" />} disabled={!data} onClick={() => void run("/api/folder", { which: "logs" })} />
      <span aria-hidden="true" className="pl-1 text-small text-(--text-muted)">Every</span>
      <Select label="Sample rate" hideLabel className="w-20" value={settings.sampleRate} options={SAMPLE_RATES} disabled={logging !== null} onChange={(sampleRate) => update({ sampleRate })} />
      <ToolbarDivider />
      <Button
        variant="primary"
        icon={<Icon name="record" />}
        title={board ? "Also writes every raw sample to *_raw.csv" : "Needs a connected board"}
        disabled={!board || logging !== null || !path}
        onClick={() => void run("/api/sensors/logging/start", { path, interval: Number(settings.sampleRate) })}
      >
        Start logging
      </Button>
      <Button variant="danger" icon={<Icon name="stop" />} disabled={!logging} onClick={() => void run("/api/sensors/logging/stop")}>Stop</Button>
      {logging && (
        <span role="status" className="px-2 text-caption text-(--text-muted)">
          {logging.error ?? logging.status}
          {logging.dropped > 0 && ` · ${logging.dropped} samples dropped`}
        </span>
      )}
    </Toolbar>
  );
}
