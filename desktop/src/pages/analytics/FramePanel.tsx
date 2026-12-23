import { useRef, useState, type PointerEvent } from "react";
import { Icon } from "../../app/Icons";
import { Button, EmptyState, IconButton, Slider, Viewport } from "../../ui";
import type { Analytics } from "./useAnalytics";

type Point = [number, number];

const TOOL_HINT = {
  region: "Drag a rectangle around the channel.",
  flow: "Drag from upstream to downstream.",
  reference: "Drag along the known length.",
};

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

/** The processed frame (detections drawn over the video) and its transport. */
export function FramePanel({ analytics, knownLengthUm }: { analytics: Analytics; knownLengthUm: number }) {
  const video = analytics.state?.video ?? null;
  const overlay = useRef<SVGSVGElement>(null);
  const [drag, setDrag] = useState<{ from: Point; to: Point } | null>(null);

  // Image coordinates 0..1. The svg has the video's aspect ratio, so the letterbox is outside it.
  const at = (e: PointerEvent): Point => {
    const box = overlay.current!.getScreenCTM()!.inverse();
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(box);
    const clamp = (v: number) => Math.min(1, Math.max(0, v));
    return [clamp(p.x / video!.width), clamp(p.y / video!.height)];
  };

  const last = Math.max(0, (video?.frames ?? 1) - 1);
  return (
    <section aria-label="Processed frame" className="flex min-h-0 min-w-0 flex-col gap-2">
      <Viewport label="Processed frame" emptyTitle="No recording loaded" fill>
        {video && analytics.frameUrl ? (
          <>
            <img src={analytics.frameUrl} alt={`Frame ${analytics.frame + 1} of ${video.name}`} className="absolute inset-0 size-full object-contain" />
            {analytics.tool && (
              <svg
                ref={overlay}
                className="absolute inset-0 size-full cursor-crosshair touch-none"
                viewBox={`0 0 ${video.width} ${video.height}`}
                onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); const p = at(e); setDrag({ from: p, to: p }); }}
                onPointerMove={(e) => drag && setDrag({ from: drag.from, to: at(e) })}
                onPointerUp={(e) => { if (drag) analytics.draw(drag.from, at(e), knownLengthUm); setDrag(null); }}
              >
                {drag && analytics.tool === "region" && (
                  <rect
                    x={Math.min(drag.from[0], drag.to[0]) * video.width}
                    y={Math.min(drag.from[1], drag.to[1]) * video.height}
                    width={Math.abs(drag.to[0] - drag.from[0]) * video.width}
                    height={Math.abs(drag.to[1] - drag.from[1]) * video.height}
                    fill="none" stroke="var(--accent)" strokeWidth={2} vectorEffect="non-scaling-stroke"
                  />
                )}
                {drag && analytics.tool !== "region" && (
                  <line
                    x1={drag.from[0] * video.width} y1={drag.from[1] * video.height}
                    x2={drag.to[0] * video.width} y2={drag.to[1] * video.height}
                    stroke="var(--accent)" strokeWidth={2} vectorEffect="non-scaling-stroke"
                  />
                )}
              </svg>
            )}
          </>
        ) : (
          <EmptyState title="No recording loaded" action={<Button icon={<Icon name="folder" />} disabled={!analytics.state} onClick={analytics.openFolder}>Open capture folder</Button>}>
            Choose a recording above, or paste a file path. Accepts .mp4, .avi, .mov, .mkv and .m4v.
          </EmptyState>
        )}
      </Viewport>
      {analytics.tool && (
        <p role="status" className="m-0 flex items-center justify-center gap-3 text-caption font-semibold">
          {TOOL_HINT[analytics.tool]}
          <Button size="sm" variant="ghost" onClick={() => analytics.setTool(null)}>Cancel</Button>
        </p>
      )}
      <div className="flex items-center gap-1">
        <IconButton label="Previous frame" icon={<Icon name="chevronDown" className="size-4 rotate-90" />} disabled={!video} onClick={() => analytics.setFrame(Math.max(0, analytics.frame - 1))} />
        <IconButton label={analytics.playing ? "Pause" : "Play"} icon={<Icon name={analytics.playing ? "pause" : "play"} />} disabled={!video} onClick={() => analytics.setPlaying(!analytics.playing)} />
        <IconButton label="Next frame" icon={<Icon name="chevronDown" className="size-4 -rotate-90" />} disabled={!video} onClick={() => analytics.setFrame(Math.min(last, analytics.frame + 1))} />
        <div className="mx-2 min-w-0 flex-1">
          <Slider label="Seek frame" value={video ? analytics.frame : null} min={0} max={last || 1} disabled={!video} onChange={analytics.setFrame} />
        </div>
        <span className="tabular shrink-0 text-caption whitespace-nowrap text-(--text-faint)">
          {video
            ? `${clock(analytics.frame / (video.fps || 1))} / ${clock(video.frames / (video.fps || 1))} · Frame ${analytics.frame + 1} / ${video.frames}`
            : "—:— / —:— · Frame — / —"}
        </span>
      </div>
    </section>
  );
}
