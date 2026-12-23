// The status line. Same place on every page: board, port, link, output, adapter, stop.
import type { ReactNode } from "react";
import { useInstrument } from "./instrument";
import { navigate } from "./router";
import { Button, Select, Status } from "../ui";
import { Icon } from "./Icons";

function Readout({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 items-baseline gap-2">
      <dt className="text-small text-(--text-faint)">{label}</dt>
      <dd className="m-0 truncate text-body font-semibold whitespace-nowrap">{children}</dd>
    </div>
  );
}

export function InstrumentBar() {
  const { adapter, board, data, output, stopAll, error, dismissError, run } = useInstrument();
  const outputText = { unknown: "Unknown", off: "Off", on: "On" }[output];

  return (
    <>
    <header aria-label="Instrument status" className="flex h-14 shrink-0 items-center gap-4 border-b border-(--border-default) px-6 min-[1280px]:px-8">
      {board ? (
      <dl className="m-0 flex min-w-0 items-baseline gap-5 min-[1280px]:gap-8">
        {data && data.boards.length > 1 ? (
          <Select
            label="Active board"
            hideLabel
            className="w-40"
            value={board.port}
            options={data.boards.map((b) => ({ value: b.port, label: b.name }))}
            onChange={(port) => void run("/api/board/select", { port })}
          />
        ) : (
          <Readout label="Board">{board.name}</Readout>
        )}
        <Readout label="Port"><span className="tabular">{board.port}</span></Readout>
        <Readout label="Link">Connected</Readout>
        <Readout label="Output">{outputText}</Readout>
      </dl>
      ) : (
        <div className="flex min-w-0 items-center gap-3">
          <span className="text-body text-(--text-muted)">No board connected</span>
          <Button size="sm" onClick={() => navigate("home")}>Connect</Button>
        </div>
      )}

      <div className="ml-auto flex shrink-0 items-center gap-4">
        <span role="status" title={adapter.state === "offline" ? adapter.error : "Local Python adapter"}>
          {adapter.state === "online" && <span className="text-caption text-(--text-faint)">Adapter {adapter.version}</span>}
          {adapter.state === "offline" && <Status tone="fault">Adapter offline</Status>}
          {adapter.state === "connecting" && <span className="text-caption text-(--text-faint)">Adapter starting</span>}
        </span>
        {!stopAll && <span id="stop-reason" className="sr-only">Unavailable: no board linked</span>}
        <Button
          variant="stop"
          disabled={!stopAll}
          onClick={stopAll ?? undefined}
          aria-describedby={stopAll ? undefined : "stop-reason"}
          title={stopAll ? "Stop all outputs" : "Unavailable: no board linked"}
          icon={<Icon name="stop" className="size-3.5" />}
        >
          Stop all
        </Button>
      </div>
    </header>
    {error && (
      <div role="alert" className="flex shrink-0 items-center gap-3 border-b border-(--border-default) bg-(--bg-raised) px-6 py-2 min-[1280px]:px-8">
        <span className="min-w-0 text-small font-semibold text-(--status-fault)">{error}</span>
        <Button size="sm" variant="ghost" className="ml-auto" onClick={dismissError}>Dismiss</Button>
      </div>
    )}
    </>
  );
}
