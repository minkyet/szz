import { useState, useCallback, useEffect } from "react";

export type AppView = "home" | "detail" | "download" | "studio";

export interface ParsedRoute {
  view: AppView;
  serverId?: string;
}

export interface RouteOptions {
  allowStudio?: boolean;
}

/**
 * Parses pathname into a structured route containing the view and optional serverId.
 * / -> { view: "home" }
 * /servers/cobblemon-1-21-1 -> { view: "detail", serverId: "cobblemon-1-21-1" }
 * /download -> { view: "download" }
 * /studio -> { view: "studio" } when allowStudio is enabled, otherwise { view: "home" }
 */
export function parsePathnameToRoute(
  pathname: string,
  options: RouteOptions = {}
): ParsedRoute {
  if (pathname.startsWith("/download")) {
    return { view: "download" };
  }
  if (pathname.startsWith("/studio")) {
    return options.allowStudio ? { view: "studio" } : { view: "home" };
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
export function parsePathnameToView(
  pathname: string,
  options: RouteOptions = {}
): AppView {
  return parsePathnameToRoute(pathname, options).view;
}

/**
 * Formats view and optional serverId into a clean browser URL pathname.
 */
export function viewToPathname(
  view: AppView,
  serverId?: string,
  options: RouteOptions = {}
): string {
  if (view === "download") return "/download";
  if (view === "studio") {
    return options.allowStudio === false ? "/" : "/studio";
  }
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
  initialServerId?: string,
  options: RouteOptions = {}
): UseAppRouterReturn {
  const allowStudio = Boolean(options.allowStudio);

  const [route, setRoute] = useState<ParsedRoute>(() => {
    if (initialView) {
      const normalizedView = initialView === "studio" && !allowStudio ? "home" : initialView;
      return {
        view: normalizedView,
        serverId: normalizedView === "detail" ? initialServerId : undefined,
      };
    }
    if (typeof window !== "undefined" && window.location) {
      return parsePathnameToRoute(window.location.pathname, { allowStudio });
    }
    return { view: "home" };
  });

  // Normalize disallowed /studio URLs on initial mount without leaving broken history entries.
  useEffect(() => {
    if (allowStudio || typeof window === "undefined") return;
    if (window.location?.pathname.startsWith("/studio")) {
      window.history?.replaceState({ view: "home", serverId: undefined }, "", "/");
    }
    setRoute((prev) => (prev.view === "studio" ? { view: "home" } : prev));
  }, [allowStudio]);

  const navigate = useCallback(
    (targetView: AppView, targetServerId?: string) => {
      const isDisallowedStudio = targetView === "studio" && !allowStudio;
      const effectiveView: AppView = isDisallowedStudio ? "home" : targetView;
      const normalizedServerId = effectiveView === "detail" ? targetServerId : undefined;
      setRoute((prev) => {
        if (prev.view === effectiveView && prev.serverId === normalizedServerId) {
          return prev;
        }
        if (typeof window !== "undefined" && window.history) {
          const path = viewToPathname(effectiveView, normalizedServerId, { allowStudio });
          const nextState = { view: effectiveView, serverId: normalizedServerId };
          if (isDisallowedStudio) {
            window.history.replaceState(nextState, "", path);
          } else {
            window.history.pushState(nextState, "", path);
          }
        }
        return { view: effectiveView, serverId: normalizedServerId };
      });
    },
    [allowStudio]
  );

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
        (state.view === "home" ||
          state.view === "detail" ||
          state.view === "download" ||
          state.view === "studio")
      ) {
        if (state.view === "studio" && !allowStudio) {
          window.history?.replaceState({ view: "home", serverId: undefined }, "", "/");
          setRoute({ view: "home" });
          return;
        }
        setRoute({
          view: state.view,
          serverId: state.view === "detail" ? state.serverId : undefined,
        });
      } else if (window.location) {
        const parsed = parsePathnameToRoute(window.location.pathname, { allowStudio });
        if (!allowStudio && window.location.pathname.startsWith("/studio")) {
          window.history?.replaceState({ view: "home", serverId: undefined }, "", "/");
        }
        setRoute(parsed);
      }
    };

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [allowStudio]);

  return {
    view: route.view,
    serverId: route.serverId,
    navigate,
    navigateToServer,
  };
}
