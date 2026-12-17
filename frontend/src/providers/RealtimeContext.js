import { createContext, useContext, useEffect, useMemo } from "react";

export const RealtimeContext = createContext(null);

export const useRealtime = () => {
  const context = useContext(RealtimeContext);
  if (!context) {
    throw new Error("Realtime hooks must be used within RealtimeProvider.");
  }
  return context;
};

export const useDashboardSync = (eventNames, refresh) => {
  const { connected, subscribeDashboardEvents } = useRealtime();
  const eventKey = [...new Set(eventNames)].join("\u001f");
  const stableEventNames = useMemo(
    () => (eventKey ? eventKey.split("\u001f") : []),
    [eventKey]
  );

  useEffect(
    () => subscribeDashboardEvents(stableEventNames, refresh),
    [refresh, stableEventNames, subscribeDashboardEvents]
  );

  return { connected };
};
