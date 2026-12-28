import { useLayoutEffect } from "react";
import { useLocation } from "react-router-dom";

export const RouteScrollReset = () => {
  const location = useLocation();
  const contentLocation = location.state?.backgroundLocation || location;

  useLayoutEffect(() => {
    if (!("scrollRestoration" in window.history)) return undefined;

    const previousRestoration = window.history.scrollRestoration;
    window.history.scrollRestoration = "manual";

    return () => {
      window.history.scrollRestoration = previousRestoration;
    };
  }, []);

  useLayoutEffect(() => {
    const pageScroller =
      document.scrollingElement || document.documentElement || document.body;
    if (pageScroller) {
      pageScroller.scrollTop = 0;
      pageScroller.scrollLeft = 0;
    }

    document
      .querySelectorAll("[data-route-scroll-container]")
      .forEach((container) => {
        container.scrollTop = 0;
        container.scrollLeft = 0;
      });
  }, [contentLocation.pathname]);

  return null;
};
