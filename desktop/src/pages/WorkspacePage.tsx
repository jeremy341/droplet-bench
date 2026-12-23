import { ArrowsLeftRight } from "@phosphor-icons/react/dist/csr/ArrowsLeftRight";
import { CaretUpDown } from "@phosphor-icons/react/dist/csr/CaretUpDown";
import { PictureInPicture } from "@phosphor-icons/react/dist/csr/PictureInPicture";
import { SquareSplitHorizontal } from "@phosphor-icons/react/dist/csr/SquareSplitHorizontal";
import { X } from "@phosphor-icons/react/dist/csr/X";
import { useEffect, useRef, useState, type ComponentType } from "react";
import { Icon } from "../app/Icons";
import { Button, EmptyState, IconButton, Page, Segmented } from "../ui";
import { WorkspaceDock, type DockPane, type DockSide } from "../ui/WorkspaceDock";
import { CameraCompact } from "./workspace/CameraCompact";
import { PanelChooser } from "./workspace/PanelChooser";
import { PumpsCompact } from "./workspace/PumpsCompact";
import { SensorsCompact } from "./workspace/SensorsCompact";
import { WaveCompact } from "./workspace/WaveCompact";
import { applyPreset, clearPanels, movePanel, PANELS, PRESETS, setPanel, setRatio, swapPanels, useLayout, type PanelId, type Preset } from "./workspace/store";

const BODIES: Record<PanelId, ComponentType> = { pumps: PumpsCompact, sensors: SensorsCompact, wave: WaveCompact, camera: CameraCompact };

/** Two tools side by side. Arranging them never starts or stops hardware. */
export function WorkspacePage() {
  const { preset, slots, ratio, floating } = useLayout();
  const [choosing, setChoosing] = useState<DockSide | null>(null);
  useEffect(() => setChoosing(null), [preset, slots.left, slots.right]);

  // Choosing, closing and cancelling replace the focused element. Put focus back in the same slot.
  const refocus = useRef<string | null>(null);
  useEffect(() => {
    if (!refocus.current) return;
    document.querySelector<HTMLElement>(refocus.current)?.focus();
    refocus.current = null;
  });
  const focusIn = (side: DockSide, selector: string) => {
    refocus.current = `main section[data-side=${side}] ${selector}`;
  };

  function pane(side: DockSide): DockPane {
    const id = slots[side];
    const chooser = (
      <PanelChooser
        side={side}
        current={id}
        taken={slots[side === "left" ? "right" : "left"]}
        onChoose={(panel) => {
          focusIn(side, "h2 button");
          setPanel(side, panel);
          setChoosing(null);
        }}
        onCancel={() => {
          focusIn(side, id ? "[data-change]" : "[data-choose]");
          setChoosing(null);
        }}
      />
    );
    if (!id) {
      return {
        id: `empty-${side}`,
        title: `Empty ${side} slot`,
        movable: false,
        body: choosing === side ? chooser : (
          <EmptyState
            title={`No ${side} panel`}
            action={<Button data-choose icon={<Icon name="plus" />} onClick={() => setChoosing(side)}>Choose panel</Button>}
          >
            Pumps, sensors, wave or camera.
          </EmptyState>
        ),
      };
    }
    const Body = BODIES[id];
    const lifted = floating === side;
    const title = PANELS[id].title;
    const Float = lifted ? SquareSplitHorizontal : PictureInPicture;
    return {
      id,
      title,
      icon: <Icon name={PANELS[id].icon} />,
      movable: true,
      actions: (
        <>
          <IconButton data-change label={`Change ${side} panel`} icon={<CaretUpDown className="size-4" />} aria-expanded={choosing === side} onClick={() => setChoosing(choosing === side ? null : side)} />
          <IconButton label={lifted ? `Dock ${title}` : `Float ${title}`} icon={<Float className="size-4" />} onClick={() => movePanel(side, lifted ? side : "float")} />
          <IconButton
            label={`Close ${title}`}
            icon={<X className="size-4" />}
            onClick={() => {
              focusIn(side, "[data-choose]");
              setPanel(side, null);
            }}
          />
        </>
      ),
      body: choosing === side ? chooser : <Body />,
    };
  }

  const empty = !slots.left && !slots.right;
  return (
    <Page
      title={PRESETS[preset].title}
      fill
      actions={
        <>
          <Segmented<Preset> label="Preset" value={preset} options={(Object.keys(PRESETS) as Preset[]).map((p) => ({ value: p, label: PRESETS[p].label }))} onChange={applyPreset} />
          <Button variant="ghost" icon={<ArrowsLeftRight className="size-4" />} onClick={swapPanels} disabled={empty}>Swap</Button>
          <Button variant="ghost" onClick={clearPanels} disabled={empty}>Clear</Button>
        </>
      }
    >
      <WorkspaceDock panes={{ left: pane("left"), right: pane("right") }} floating={floating} ratio={ratio} onMove={movePanel} onRatioChange={setRatio} />
    </Page>
  );
}
