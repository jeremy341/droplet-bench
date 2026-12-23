// Hash routing: #pumps selects the Pumps page. No history library needed in a desktop WebView.
import { useSyncExternalStore } from "react";
import { ROUTES, type RouteId } from "./routes";

function read(): RouteId {
  const id = window.location.hash.replace(/^#\/?/, "");
  return ROUTES.some((r) => r.id === id) ? (id as RouteId) : "home";
}

function subscribe(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

export function navigate(id: RouteId) {
  window.location.hash = id;
}

export function useRoute(): RouteId {
  return useSyncExternalStore(subscribe, read);
}
