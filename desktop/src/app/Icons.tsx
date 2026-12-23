// One icon family (Phosphor, MIT), addressed by the names the app already uses.
// Per-icon paths: the barrel makes Vite pre-bundle about 9000 modules (40 s on a cold start).
import type { Icon as PhosphorIcon } from "@phosphor-icons/react";
import { ArrowClockwise } from "@phosphor-icons/react/dist/csr/ArrowClockwise";
import { CaretDown } from "@phosphor-icons/react/dist/csr/CaretDown";
import { CaretLeft } from "@phosphor-icons/react/dist/csr/CaretLeft";
import { CaretRight } from "@phosphor-icons/react/dist/csr/CaretRight";
import { Camera } from "@phosphor-icons/react/dist/csr/Camera";
import { ChartBar } from "@phosphor-icons/react/dist/csr/ChartBar";
import { ChartLine } from "@phosphor-icons/react/dist/csr/ChartLine";
import { Check } from "@phosphor-icons/react/dist/csr/Check";
import { Columns } from "@phosphor-icons/react/dist/csr/Columns";
import { DownloadSimple } from "@phosphor-icons/react/dist/csr/DownloadSimple";
import { Drop } from "@phosphor-icons/react/dist/csr/Drop";
import { Fan } from "@phosphor-icons/react/dist/csr/Fan";
import { FolderSimple } from "@phosphor-icons/react/dist/csr/FolderSimple";
import { House } from "@phosphor-icons/react/dist/csr/House";
import { Info } from "@phosphor-icons/react/dist/csr/Info";
import { LockSimple } from "@phosphor-icons/react/dist/csr/LockSimple";
import { MagnifyingGlass } from "@phosphor-icons/react/dist/csr/MagnifyingGlass";
import { Pause } from "@phosphor-icons/react/dist/csr/Pause";
import { Pipe } from "@phosphor-icons/react/dist/csr/Pipe";
import { Play } from "@phosphor-icons/react/dist/csr/Play";
import { Plus } from "@phosphor-icons/react/dist/csr/Plus";
import { Record } from "@phosphor-icons/react/dist/csr/Record";
import { SidebarSimple } from "@phosphor-icons/react/dist/csr/SidebarSimple";
import { Stop } from "@phosphor-icons/react/dist/csr/Stop";
import { Trash } from "@phosphor-icons/react/dist/csr/Trash";
import { UploadSimple } from "@phosphor-icons/react/dist/csr/UploadSimple";
import { Usb } from "@phosphor-icons/react/dist/csr/Usb";
import { Warning } from "@phosphor-icons/react/dist/csr/Warning";
import { WaveSine } from "@phosphor-icons/react/dist/csr/WaveSine";

const ICONS = {
  home: House,
  pumps: Fan,
  wave: WaveSine,
  valves: Pipe,
  sensors: ChartLine,
  camera: Camera,
  analytics: ChartBar,
  workspace: Columns,
  droplet: Drop,
  search: MagnifyingGlass,
  panel: SidebarSimple,
  stop: Stop,
  play: Play,
  pause: Pause,
  record: Record,
  refresh: ArrowClockwise,
  usb: Usb,
  download: DownloadSimple,
  upload: UploadSimple,
  folder: FolderSimple,
  plus: Plus,
  trash: Trash,
  info: Info,
  alert: Warning,
  lock: LockSimple,
  check: Check,
  chevronDown: CaretDown,
  chevronLeft: CaretLeft,
  chevronRight: CaretRight,
} satisfies Record<string, PhosphorIcon>;

export type IconName = keyof typeof ICONS;

const FILLED: IconName[] = ["stop", "record"];

export function Icon({ name, className = "size-4" }: { name: IconName; className?: string }) {
  const Glyph = ICONS[name];
  return <Glyph weight={FILLED.includes(name) ? "fill" : "regular"} className={className} aria-hidden="true" />;
}
