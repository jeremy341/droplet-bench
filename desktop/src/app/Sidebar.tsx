/*
 * Docs-style sidebar: brand, page search, grouped rows, fold button.
 * Ctrl+\ folds it to icons, Ctrl+K focuses the search, Enter opens the first match.
 */
import { useState, type RefObject } from "react";
import { Icon } from "./Icons";
import { navigate } from "./router";
import { ROUTES, type RouteId } from "./routes";
import { IconButton, Kbd, Tooltip } from "../ui";
import { cx } from "../ui/cx";

const GROUPS = ["Experiment", "Observe", "Tools"] as const;

export function Sidebar({ route, collapsed, onToggle, searchRef }: {
  route: RouteId;
  collapsed: boolean;
  onToggle: () => void;
  searchRef: RefObject<HTMLInputElement>;
}) {
  const [query, setQuery] = useState("");
  const needle = collapsed ? "" : query.trim().toLowerCase();
  const visible = ROUTES.filter((r) => r.label.toLowerCase().includes(needle));

  return (
    <nav
      aria-label="Main"
      className={cx("flex shrink-0 flex-col gap-3 overflow-hidden border-r border-(--border-default) bg-(--bg-side) px-3 pt-3 pb-3", collapsed ? "w-16" : "w-56")}
    >
      <div className={cx("flex h-8 items-center gap-2.5", collapsed ? "justify-center" : "px-2")}>
        <img src="/logo.svg" alt="" className="size-7 shrink-0" />
        {!collapsed && <span className="truncate text-section font-semibold tracking-[-0.01em]">Droplet Bench</span>}
      </div>

      {!collapsed && (
        <div className="relative">
          <Icon name="search" className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-(--text-faint)" />
          <input
            ref={searchRef}
            type="search"
            aria-label="Search pages"
            placeholder="Search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && visible[0]) {
                navigate(visible[0].id);
                setQuery("");
              }
              if (e.key === "Escape") setQuery("");
            }}
            className="corner h-9 w-full rounded-control bg-(--bg-raised) pr-13 pl-8 text-small shadow-[inset_0_0_0_1px_var(--border-default)] placeholder:text-(--text-faint) [&::-webkit-search-cancel-button]:hidden"
          />
          <span className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center"><Kbd>Ctrl K</Kbd></span>
        </div>
      )}

      <div className="-m-1 flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-1 [scrollbar-width:none]">
        {GROUPS.map((group) => {
          const items = visible.filter((r) => r.group === group);
          if (items.length === 0) return null;
          return (
            <div key={group} role="group" aria-label={group} className="flex flex-col gap-0.5">
              {!collapsed && <p aria-hidden="true" className="m-0 px-2.5 pb-1 text-caption font-medium text-(--text-faint)">{group}</p>}
              {items.map((r) => {
                const selected = r.id === route;
                const hint = r.wired ? r.label : `${r.label} (not wired to hardware yet)`;
                const link = (
                  <a
                    key={r.id}
                    href={`#${r.id}`}
                    aria-current={selected ? "page" : undefined}
                    aria-label={hint}
                    title={!collapsed && !r.wired ? "Not wired to hardware yet" : undefined}
                    className={cx(
                      "corner flex h-9 items-center gap-2.5 rounded-control text-body transition-colors duration-100",
                      collapsed ? "justify-center" : "px-2.5",
                      selected
                        ? "bg-(--bg-accent-soft) font-semibold text-(--accent-strong) [font-variation-settings:'ROND'_80]"
                        : "font-medium text-(--text-muted) hover:bg-(--bg-hover) hover:text-(--text-default)",
                    )}
                  >
                    <Icon name={r.id} className="size-[18px] shrink-0" />
                    {!collapsed && <span className="min-w-0 flex-1 truncate">{r.label}</span>}
                  </a>
                );
                return collapsed ? <Tooltip key={r.id} content={hint} side="right">{link}</Tooltip> : link;
              })}
            </div>
          );
        })}
        {visible.length === 0 && <p className="m-0 px-2.5 py-3 text-small text-(--text-faint)">No page matches.</p>}
      </div>

      <div className={cx("flex", collapsed ? "justify-center" : "justify-end")}>
        <IconButton
          label={collapsed ? "Expand sidebar (Ctrl+\\)" : "Collapse sidebar (Ctrl+\\)"}
          aria-expanded={!collapsed}
          onClick={onToggle}
          icon={<Icon name="panel" className="size-[18px]" />}
        />
      </div>
    </nav>
  );
}
