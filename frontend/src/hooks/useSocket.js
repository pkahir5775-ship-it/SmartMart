import { useEffect } from "react";
import { useRealtime } from "../providers/RealtimeContext";

export const useSocket = (enabled = false, onNotification = null) => {
  const { connected, reconnectCount, subscribeSocketEvent } = useRealtime();

  useEffect(() => {
    if (!enabled || !onNotification) return undefined;
    return subscribeSocketEvent("notifications:new", onNotification);
  }, [enabled, onNotification, subscribeSocketEvent]);

  return {
    connected: enabled && connected,
    reconnectCount
  };
};
