import { useState, useCallback, useEffect } from "react";

export type AppView = "home" | "detail" | "download";

export interface ParsedRoute {
  view: AppView;
  serverId?: string;
}

/**
 * Parses pathname into a structured route containing the view and optional serverId.
 * / -> { view: "home" }
 * /servers/cobblemon-1-21-1 -> { view: "detail", serverId: "cobblemon-1-21-1" }
 * /studio -> { view: "home" } (creator studio entry is deferred)
 */
export function parsePathnameToRoute(pathname: string): ParsedRoute {
  if (pathname.startsWith("/download")) {
    return { view: "download" };
  }
  if (pathname.startsWith("/studio")) {
    return { view: "home" };
  }
  if (pathname.startsWith("/servers/")) {
    const rawId = pathname.slice("/servers/".length).split("/")[0].trim();
    if (rawId) {
      let decodedId = rawId;
      try {
        decodedId = decodeURIComponent(rawId);
      } catch {
        // Fall back to raw string on malformed URI sequence
      }
      return { view: "detail", serverId: decodedId };
    }
  }
  return { view: "home" };
}

/**
 * Backward-compatible helper returning solely the AppView.
 */
export function parsePathnameToView(pathname: string): AppView {
  return parsePathnameToRoute(pathname).view;
}

/**
 * Formats view and optional serverId into a clean browser URL pathname.
 */
export function viewToPathname(view: AppView, serverId?: string): string {
  if (view === "download") return "/download";
  if (view === "detail" && serverId) {
    return `/servers/${encodeURIComponent(serverId)}`;
  }
  return "/";
}

export interface UseAppRouterReturn {
  view: AppView;
  serverId?: string;
  navigate: (view: AppView, serverId?: string) => void;
  navigateToServer: (serverId: string) => void;
}

/**
 * Lightweight client-side route manager built on HTML5 History API.
 */
export function useAppRouter(
  initialView?: AppView,
  initialServerId?: string
): UseAppRouterReturn {
  const [route, setRoute] = useState<ParsedRoute>(() => {
    if (initialView) {
      return { view: initialView, serverId: initialServerId };
    }
    if (typeof window !== "undefined" && window.location) {
      return parsePathnameToRoute(window.location.pathname);
    }
    return { view: "home" };
  });

  const navigate = useCallback((targetView: AppView, targetServerId?: string) => {
    const normalizedServerId = targetView === "detail" ? targetServerId : undefined;
    setRoute((prev) => {
      if (prev.view === targetView && prev.serverId === normalizedServerId) {
        return prev;
      }
      if (typeof window !== "undefined" && window.history) {
        const path = viewToPathname(targetView, normalizedServerId);
        window.history.pushState(
          { view: targetView, serverId: normalizedServerId },
          "",
          path
        );
      }
      return { view: targetView, serverId: normalizedServerId };
    });
  }, []);

  const navigateToServer = useCallback(
    (targetServerId: string) => {
      navigate("detail", targetServerId);
    },
    [navigate]
  );

  useEffect(() => {
    if (typeof window === "undefined") return;

    const handlePopState = (event: PopStateEvent) => {
      const state = event.state as ParsedRoute | undefined;
      if (
        state &&
        (state.view === "home" || state.view === "detail" || state.view === "download")
      ) {
        setRoute({
          view: state.view,
          serverId: state.view === "detail" ? state.serverId : undefined,
        });
      } else if (window.location) {
        setRoute(parsePathnameToRoute(window.location.pathname));
      }
    };

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  return {
    view: route.view,
    serverId: route.serverId,
    navigate,
    navigateToServer,
  };
}
