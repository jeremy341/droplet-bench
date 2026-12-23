import { useCallback, useEffect, useState } from "react";
import { api, type SerialPortInfo } from "../app/api";
import { Icon } from "../app/Icons";
import { useInstrument } from "../app/instrument";
import { Button, Columns, EmptyState, KeyValue, Notice, Page, Panel, Table, TextField } from "../ui";
import { SessionPanel } from "./home/SessionPanel";

// Kept outside the component so switching pages does not lose the scan result.
let cachedPorts: SerialPortInfo[] | null = null;

/**
 * Fixed Multiboard layout and limits of this project (backend/driver_config.py and
 * driver_capabilities.py). Reference facts, not values read from a board.
 */
const CHANNELS = [
  ...["CH1", "CH2", "CH3", "CH4"].map((channel) => ({ channel, driver: "mp-Highdriver4", frequency: "50–800 Hz", amplitude: "10–250 Vpp" })),
  { channel: "CH5", driver: "Low- / Highdriver", frequency: "8 / 50–800 Hz", amplitude: "0–150 / 10–250 Vpp" },
  { channel: "CH6", driver: "mp-Driver", frequency: "25–226 Hz", amplitude: "85–250 Vpp" },
];

export function HomePage() {
  const { adapter, board, data, run } = useInstrument();
  const [ports, setPorts] = useState(cachedPorts);
  const [busy, setBusy] = useState<string | null>(null);
  const events = data?.activity ?? [];
  const connected = (device: string) => data?.boards.some((b) => b.port === device) ?? false;
  const link = async (path: string, port: string) => {
    setBusy(port);
    await run(path, { port });
    setBusy(null);
  };
  const [error, setError] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [showMap, setShowMap] = useState(false);

  const scan = useCallback(() => {
    setScanning(true);
    api.ports()
      .then((r) => {
        cachedPorts = r.ports;
        setPorts(r.ports);
        setError(null);
      })
      .catch((e: Error) => {
        cachedPorts = null;
        setPorts(null);
        setError(e.message);
      })
      .finally(() => setScanning(false));
  }, []);

  // Scan on first view, and again when the adapter comes back.
  useEffect(() => {
    if (adapter.state === "online" && cachedPorts === null) scan();
  }, [adapter.state, scan]);

  return (
    <Page title="Home">
      {adapter.state === "offline" && (
        <Notice tone="fault" title="The adapter is not running">
          Start it with <code className="font-sans font-semibold text-(--text-default)">python -m adapter.server</code> to read ports.
        </Notice>
      )}
      {error && adapter.state === "online" && <Notice tone="fault" title="Could not read ports">{error}</Notice>}

      <Columns
        aside={
          <>
            {board && (
            <Panel title="Board">
              <TextField
                key={board.port}
                label="Name"
                defaultValue={board.name}
                maxLength={40}
                onBlur={(e) => { if (e.target.value !== board.name) void run("/api/board/rename", { port: board.port, name: e.target.value }); }}
                onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
              />
              <KeyValue
                items={[
                  { label: "COM port", value: board.port, mono: true },
                  { label: "Firmware", value: board.firmware, mono: true },
                  { label: "Flow sensor", value: board.sensors.status || null },
                ]}
              />
            </Panel>
            )}
            <SessionPanel />
            <Panel title="Activity">
              {events.length === 0 ? (
                <p className="m-0 text-small text-(--text-faint)">No board actions yet.</p>
              ) : (
                <ol aria-live="polite" className="m-0 flex list-none flex-col gap-2 p-0 text-small">
                  {events.map((e, i) => (
                    <li key={`${e.at}-${i}`} className="flex gap-3">
                      <span className="tabular shrink-0 text-(--text-faint)">{e.at}</span>
                      <span className="min-w-0 break-words">{e.text}</span>
                    </li>
                  ))}
                </ol>
              )}
            </Panel>
          </>
        }
      >
        <Panel
          title="Serial ports"
          description={ports ? `${ports.length} on this computer` : undefined}
          actions={
            <Button variant="primary" size="sm" icon={<Icon name="refresh" />} onClick={scan} disabled={scanning}>
              {scanning ? "Scanning…" : "Scan ports"}
            </Button>
          }
          footer="Connecting never switches an output on."
          flush
        >
          <Table
            label="Serial ports"
            rows={ports ?? []}
            rowKey={(p) => p.device}
            columns={[
              { key: "port", header: "Port", width: "6rem", cell: (p) => <span className="tabular text-body font-semibold">{p.device}</span> },
              { key: "desc", header: "Description", cell: (p) => <span className="text-(--text-muted)">{p.description || "No description"}</span> },
              {
                key: "act", header: "Board link", align: "right", width: "8rem",
                cell: (p) => connected(p.device) ? (
                  <Button size="sm" disabled={busy !== null} aria-label={`Disconnect ${p.device}`} onClick={() => link("/api/board/disconnect", p.device)}>Disconnect</Button>
                ) : (
                  <Button size="sm" variant="primary" disabled={busy !== null} aria-label={`Connect ${p.device}`} onClick={() => link("/api/board/connect", p.device)}>
                    {busy === p.device ? "Connecting…" : "Connect"}
                  </Button>
                ),
              },
            ]}
            empty={
              <EmptyState title={ports ? "No serial ports found" : scanning ? "Scanning…" : "No port list yet"} compact>
                {ports ? "Plug the board into USB, then scan again." : "Scan to list the ports on this computer."}
              </EmptyState>
            }
          />
        </Panel>

        <Panel
          title="Channel map"
          description="Driver and limit per channel"
          actions={<Button size="sm" variant="ghost" aria-expanded={showMap} onClick={() => setShowMap((v) => !v)}>{showMap ? "Hide" : "Show"}</Button>}
          flush
        >
          <div className="pb-2" hidden={!showMap}>
            <Table
              label="Channel map"
              dense
              rows={CHANNELS}
              rowKey={(c) => c.channel}
              columns={[
                { key: "channel", header: "Channel", width: "5rem", cell: (c) => <span className="tabular text-body font-semibold">{c.channel}</span> },
                { key: "driver", header: "Driver", cell: (c) => <span className="whitespace-nowrap">{c.driver}</span> },
                { key: "frequency", header: "Frequency", mono: true, cell: (c) => <span className="whitespace-nowrap text-(--text-muted)">{c.frequency}</span> },
                { key: "amplitude", header: "Amplitude", mono: true, cell: (c) => <span className="whitespace-nowrap text-(--text-muted)">{c.amplitude}</span> },
              ]}
              empty={null}
            />
          </div>
        </Panel>
      </Columns>
    </Page>
  );
}
