export const withRealtimeTestProvider = (React, RealtimeContext, children) =>
  React.createElement(
    RealtimeContext.Provider,
    {
      value: {
        connected: false,
        reconnectCount: 0,
        subscribeSocketEvent: () => () => {},
        subscribeDashboardEvents: () => () => {}
      }
    },
    children
  );
