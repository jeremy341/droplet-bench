import type { ReactNode } from "react";

/**
 * Body of one compact panel. With `notConnected` it ends in a centred line saying so and one link;
 * the controls above stay visible and disabled.
 */
export function PanelBody({ notConnected = false, children }: { notConnected?: boolean; children: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col gap-3 px-4 pt-1 pb-4">
      {children}
      {notConnected && (
        <p className="m-0 mt-auto flex flex-wrap items-center justify-center gap-x-2 text-small">
          <span className="font-semibold">No board connected</span>
          <a href="#home" className="corner inline-flex h-8 items-center rounded-control px-2 font-semibold text-(--accent-strong) transition-colors duration-100 hover:bg-(--bg-hover)">
            Go to Home
          </a>
        </p>
      )}
    </div>
  );
}
