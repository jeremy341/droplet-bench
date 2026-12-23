import { useInstrument } from "../app/instrument";
import { Page, Reason } from "../ui";
import { DriverCard } from "./pumps/DriverCard";
import { useOutputs } from "./pumps/useOutputs";

export function PumpsPage() {
  const { board } = useInstrument();
  const [four, five, six] = useOutputs();
  return (
    <Page title="Pumps">
      {/* As on the board: the four-channel driver on the left, the two single ones stacked beside it. */}
      <div className="grid grid-cols-1 gap-4 @min-[720px]:grid-cols-2">
        <DriverCard controls={four} />
        <div className="flex min-w-0 flex-col gap-4">
          <DriverCard controls={five} />
          <DriverCard controls={six} />
        </div>
      </div>
      {!board && (
        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
          <Reason>No board connected. Outputs are not sent.</Reason>
          <a href="#home" className="rounded-tile text-caption font-semibold text-(--accent-strong) underline-offset-4 hover:underline">
            Go to Home
          </a>
        </div>
      )}
    </Page>
  );
}
