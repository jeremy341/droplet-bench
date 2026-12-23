import { EmptyState, Page } from "../ui";

export function ValvesPage() {
  return (
    <Page title="Valves" fill>
      <EmptyState title="No valve controls yet" icon="valves">
        Valves are not part of the current release.
      </EmptyState>
    </Page>
  );
}
