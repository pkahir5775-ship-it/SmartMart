import { USER_STATUSES } from "../constants/roles.js";

export const getEffectiveUserStatus = (user) => {
  const status = user.status;

  if (
    user.isActive === false &&
    (!status || status === USER_STATUSES.ACTIVE)
  ) {
    return USER_STATUSES.DISABLED;
  }

  return status || (user.isActive ? USER_STATUSES.ACTIVE : USER_STATUSES.DISABLED);
};
