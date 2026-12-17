import mongoose from "mongoose";
import { SALE_STATUS } from "../constants/sales.js";
import { Customer } from "../models/Customer.js";
import { Sale } from "../models/Sale.js";
import { DASHBOARD_EVENTS } from "../constants/dashboardEvents.js";
import { emitDashboardEvent } from "./dashboardEvent.service.js";
import { ApiError } from "../utils/ApiError.js";

const assertDbConnected = () => {
  if (mongoose.connection.readyState !== 1) {
    throw new ApiError(503, "Database is not connected.");
  }
};

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const duplicateMobileError = () =>
  new ApiError(409, "A customer with this mobile number already exists.");
const isDuplicateKeyError = (error) => error?.code === 11000;

export const createCustomer = async (
  payload,
  createdBy,
  { session = null, emitEvent = true } = {}
) => {
  assertDbConnected();
  const duplicate = await Customer.findOne(
    { mobile: payload.mobile },
    null,
    session ? { session } : undefined
  ).lean();
  if (duplicate) throw duplicateMobileError();

  try {
    const customer = session
      ? (
          await Customer.create([{ ...payload, createdBy }], { session })
        )[0]
      : await Customer.create({ ...payload, createdBy });
    if (emitEvent) {
      emitDashboardEvent(DASHBOARD_EVENTS.CUSTOMERS_CHANGED, customer._id);
    }
    return customer;
  } catch (error) {
    if (isDuplicateKeyError(error)) throw duplicateMobileError();
    throw error;
  }
};

export const getCustomers = async ({
  search = "",
  status = "active",
  page = 1,
  limit = 15
} = {}) => {
  assertDbConnected();
  const filter = {};
  if (status === "active") filter.isActive = true;
  if (status === "inactive") filter.isActive = false;
  if (search) {
    const regex = new RegExp(escapeRegex(search), "i");
    filter.$or = [{ name: regex }, { mobile: regex }];
  }
  const skip = (page - 1) * limit;
  const [customers, total] = await Promise.all([
    Customer.find(filter).sort({ name: 1 }).skip(skip).limit(limit).lean(),
    Customer.countDocuments(filter)
  ]);
  return {
    customers,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit))
    }
  };
};

export const searchActiveCustomers = async ({ search, limit = 8 }) => {
  assertDbConnected();
  const regex = new RegExp(escapeRegex(search), "i");
  return Customer.find({
    isActive: true,
    $or: [{ name: regex }, { mobile: regex }]
  })
    .select("name mobile email loyaltyPointsBalance")
    .sort({ name: 1 })
    .limit(limit)
    .lean();
};

export const getCustomerById = async (customerId) => {
  assertDbConnected();
  if (!mongoose.isValidObjectId(customerId)) {
    throw new ApiError(400, "Invalid customer ID.");
  }
  const customer = await Customer.findById(customerId).lean();
  if (!customer) throw new ApiError(404, "Customer not found.");
  return customer;
};

export const getCustomerPurchaseHistory = async (
  customerId,
  { page = 1, limit = 15 } = {}
) => {
  const customer = await getCustomerById(customerId);
  const filter = {
    status: SALE_STATUS.COMPLETED,
    $or: [
      { customerId: customer._id },
      { customerMobile: customer.mobile }
    ]
  };
  const skip = (page - 1) * limit;
  const [sales, totalPurchases, summary] = await Promise.all([
    Sale.find(filter)
      .select("saleNumber saleDate items.productName items.sku items.quantity items.lineTotal totalAmount status")
      .sort({ saleDate: -1, _id: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Sale.countDocuments(filter),
    Sale.aggregate([
      { $match: filter },
      {
        $group: {
          _id: null,
          totalAmount: { $sum: "$totalAmount" }
        }
      }
    ])
  ]);
  return {
    customer,
    summary: {
      totalPurchases,
      totalAmount: summary[0]?.totalAmount || 0
    },
    sales,
    pagination: {
      page,
      limit,
      total: totalPurchases,
      totalPages: Math.max(1, Math.ceil(totalPurchases / limit))
    }
  };
};

export const updateCustomer = async (customerId, payload) => {
  assertDbConnected();
  if (!mongoose.isValidObjectId(customerId)) {
    throw new ApiError(400, "Invalid customer ID.");
  }
  const customer = await Customer.findById(customerId);
  if (!customer) throw new ApiError(404, "Customer not found.");

  if (payload.mobile && payload.mobile !== customer.mobile) {
    const duplicate = await Customer.findOne({
      mobile: payload.mobile,
      _id: { $ne: customerId }
    }).lean();
    if (duplicate) throw duplicateMobileError();
  }

  Object.assign(customer, payload);
  try {
    await customer.save();
    emitDashboardEvent(DASHBOARD_EVENTS.CUSTOMERS_CHANGED, customer._id);
    return customer;
  } catch (error) {
    if (isDuplicateKeyError(error)) throw duplicateMobileError();
    throw error;
  }
};

export const setCustomerStatus = async (customerId, isActive) => {
  assertDbConnected();
  if (!mongoose.isValidObjectId(customerId)) {
    throw new ApiError(400, "Invalid customer ID.");
  }
  const customer = await Customer.findByIdAndUpdate(
    customerId,
    { isActive },
    { new: true, runValidators: true }
  );
  if (!customer) throw new ApiError(404, "Customer not found.");
  emitDashboardEvent(DASHBOARD_EVENTS.CUSTOMERS_CHANGED, customer._id);
  return customer;
};
