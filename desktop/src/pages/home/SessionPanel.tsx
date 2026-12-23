import { useState } from "react";
import { Icon } from "../../app/Icons";
import { useInstrument } from "../../app/instrument";
import { Button, Notice, Panel, Select, TextField } from "../../ui";
import { applyUiState, collectUiState } from "./uiState";

/** Save and load experiment sessions. The adapter refuses while anything is running. */
export function SessionPanel() {
  const { data, run } = useInstrument();
  const [name, setName] = useState("");
  const [warnings, setWarnings] = useState<string[]>([]);
  const sessions = data?.sessions ?? [];
  const current = name || data?.session || "";

  const save = async () => {
    setWarnings([]);
    const reply = await run<{ name: string }>("/api/session/save", {
      name: current,
      uiState: collectUiState(data?.boards.map((b) => b.port) ?? []),
    });
    if (reply) setName(reply.name);
  };
  const load = async (session: string) => {
    setName(session);
    const reply = await run<{ uiState: Record<string, unknown>; warnings: string[] }>("/api/session/load", { name: session });
    if (!reply) return;
    applyUiState(reply.uiState);
    setWarnings(reply.warnings);
  };

  return (
    <Panel title="Session">
      <div className="flex flex-col gap-2">
        <TextField label="Session name" value={current} maxLength={80} onChange={(e) => setName(e.target.value)} />
        <Button icon={<Icon name="download" />} disabled={!data || !current.trim()} onClick={save}>Save</Button>
        <Select
          label="Load a saved session"
          value=""
          options={sessions.map((s) => ({ value: s, label: s }))}
          onChange={load}
          placeholder={sessions.length ? "Choose…" : "None saved"}
          disabled={!sessions.length}
        />
        {sessions.length > 0 && (
          <Button variant="ghost" icon={<Icon name="folder" />} onClick={() => run("/api/folder", { which: "sessions" })}>Open sessions folder</Button>
        )}
        {warnings.length > 0 && <Notice tone="warn" title="Loaded with notes">{warnings.join(" ")}</Notice>}
      </div>
    </Panel>
  );
}
