import * as employeeService from "../services/employee.service.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { recordAuditLog } from "../services/auditLog.service.js";

export const getEmployees = asyncHandler(async (req, res) => {
  const result = await employeeService.getEmployees(req.query);
  res.status(200).json(new ApiResponse(200, result, "Employees retrieved."));
});

const respondToEmployeeAction = (action, actionType, message) =>
  asyncHandler(async (req, res) => {
    const employee = await action({
      employeeId: req.params.id,
      adminId: req.user._id
    });
    const previousStatus = {
      approve: "Pending",
      reject: "Pending",
      deactivate: "Active",
      activate: "Disabled"
    }[actionType];
    await recordAuditLog({
      actor: req.user,
      action: actionType,
      module: "users",
      recordId: employee.id,
      recordReference: employee.role,
      summary: `Staff account ${
        {
          approve: "approved",
          reject: "rejected",
          deactivate: "disabled",
          activate: "enabled"
        }[actionType]
      }`,
      changes: [
        { field: "role", before: employee.role, after: employee.role },
        { field: "status", before: previousStatus, after: employee.status },
        {
          field: "isActive",
          before: previousStatus === "Active",
          after: employee.isActive
        }
      ]
    });
    res.status(200).json(new ApiResponse(200, { employee }, message));
  });

export const approveEmployee = respondToEmployeeAction(
  employeeService.approveEmployee,
  "approve",
  "Employee approved."
);
export const rejectEmployee = respondToEmployeeAction(
  employeeService.rejectEmployee,
  "reject",
  "Registration request rejected."
);
export const disableEmployee = respondToEmployeeAction(
  employeeService.disableEmployee,
  "deactivate",
  "Employee disabled."
);
export const enableEmployee = respondToEmployeeAction(
  employeeService.enableEmployee,
  "activate",
  "Employee enabled."
);
