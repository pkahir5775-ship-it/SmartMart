export const MAX_NOTIFICATIONS = 20;

export const mergeNotificationList = (current, incoming) => {
  if (!incoming?._id || current.some((item) => item._id === incoming._id)) {
    return current;
  }
  return [incoming, ...current].slice(0, MAX_NOTIFICATIONS);
};
