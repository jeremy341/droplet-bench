import { useState } from "react";
import { Icon } from "../../app/Icons";
import { Button, Select, TextField } from "../../ui";
import type { Analytics } from "./useAnalytics";

/** Page actions: which recording, then what to do with it. */
export function RecordingBar({ analytics }: { analytics: Analytics }) {
  const [path, setPath] = useState("");
  const state = analytics.state;
  const running = state?.running ?? false;
  const video = state?.video ?? null;
  return (
    <>
      <Select
        label="Recording"
        hideLabel
        className="w-52"
        value={analytics.videos.find((v) => v.path === video?.path)?.path ?? ""}
        options={analytics.videos.map((v) => ({ value: v.path, label: v.name }))}
        onChange={(p) => void analytics.load(p)}
        placeholder={analytics.videos.length ? "Choose a capture" : "No captures"}
        disabled={running || !analytics.videos.length}
      />
      <form
        className="flex items-center gap-2"
        onSubmit={(e) => { e.preventDefault(); if (path.trim()) void analytics.load(path); }}
      >
        <TextField label="Video file path" hideLabel className="w-44" placeholder="Or paste a file path" value={path} onChange={(e) => setPath(e.target.value)} />
        <Button type="submit" icon={<Icon name="upload" />} disabled={!state || running || !path.trim()}>Load</Button>
      </form>
      {running ? (
        <Button variant="danger" icon={<Icon name="stop" />} onClick={analytics.stop}>
          Stop {state!.progress.total ? `${Math.round((100 * state!.progress.done) / state!.progress.total)} %` : ""}
        </Button>
      ) : (
        <Button variant="primary" icon={<Icon name="play" />} disabled={!video} onClick={analytics.analyze}>Analyze</Button>
      )}
      <Button icon={<Icon name="download" />} title={state?.lastExport || undefined} disabled={!analytics.results.measurements.length} onClick={analytics.exportCsv}>Export CSV</Button>
    </>
  );
}
