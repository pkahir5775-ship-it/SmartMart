import mongoose from "mongoose";
import { SALE_STATUS } from "../constants/sales.js";
import { Expense } from "../models/Expense.js";
import { Sale } from "../models/Sale.js";
import { SalesReturn } from "../models/SalesReturn.js";
import { ApiError } from "../utils/ApiError.js";

const assertDbConnected = () => {
  if (mongoose.connection.readyState !== 1) {
    throw new ApiError(503, "Database is not connected.");
  }
};

const INDIA_OFFSET_MINUTES = 330;

const dateMatch = (field, dateFrom, dateTo, timezoneOffset = "+05:30") => {
  const match = {};
  if (dateFrom || dateTo) match[field] = {};
  if (dateFrom) {
    match[field].$gte = new Date(`${dateFrom}T00:00:00${timezoneOffset}`);
  }
  if (dateTo) {
    const exclusiveEnd = new Date(`${dateTo}T00:00:00${timezoneOffset}`);
    exclusiveEnd.setUTCDate(exclusiveEnd.getUTCDate() + 1);
    match[field].$lt = exclusiveEnd;
  }
  return match;
};

const amount = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const knownCost = (value) =>
  value !== null && value !== undefined && Number.isFinite(Number(value)) &&
  Number(value) >= 0;

const round2 = (value) => Math.round((value + Number.EPSILON) * 100) / 100;

const recordMonth = (value, useIndiaTimezone = false) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  if (useIndiaTimezone) {
    date.setUTCMinutes(date.getUTCMinutes() + INDIA_OFFSET_MINUTES);
  }
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-01`;
};

const monthStartDate = (value, useIndiaTimezone = false) => {
  const month = recordMonth(value, useIndiaTimezone);
  return month ? new Date(`${month}T00:00:00.000Z`) : null;
};

const collectMonthKeys = ({ dateFrom, dateTo, sales, returns, expenses }) => {
  const dates = [
    ...sales.map((sale) => monthStartDate(sale.saleDate, true)),
    ...returns.map((salesReturn) =>
      monthStartDate(salesReturn.returnDate, true)
    ),
    ...expenses.map((expense) => monthStartDate(expense.expenseDate))
  ].filter(Boolean);
  const start = dateFrom
    ? new Date(`${dateFrom}T00:00:00.000Z`)
    : dates.length
      ? new Date(Math.min(...dates))
      : null;
  const end = dateTo
    ? new Date(`${dateTo}T00:00:00.000Z`)
    : dates.length
      ? new Date(Math.max(...dates))
      : null;
  if (!start || !end) return [];

  const cursor = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), 1));
  const last = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), 1));
  const months = [];
  while (cursor <= last) {
    months.push(recordMonth(cursor));
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }
  return months;
};

const makeMonthlyRecord = (month) => ({
  month,
  totalRevenue: 0,
  salesReturns: 0,
  totalDiscounts: 0,
  netRevenue: 0,
  salesCogs: 0,
  returnsCogs: 0,
  operatingExpenses: 0,
  unknownCostLines: 0
});

export const calculateProfitLossReport = ({
  dateFrom = "",
  dateTo = "",
  sales = [],
  returns = [],
  linkedSales = [],
  expenses = []
}) => {
  const monthKeys = collectMonthKeys({ dateFrom, dateTo, sales, returns, expenses });
  const monthlyMap = new Map(
    monthKeys.map((month) => [month, makeMonthlyRecord(month)])
  );
  const getMonth = (date, useIndiaTimezone = false) => {
    const key = recordMonth(date, useIndiaTimezone);
    if (!key) return null;
    if (!monthlyMap.has(key)) monthlyMap.set(key, makeMonthlyRecord(key));
    return monthlyMap.get(key);
  };
  const allSales = new Map(
    [...sales, ...linkedSales].map((sale) => [String(sale._id), sale])
  );

  let totalRevenue = 0;
  let totalDiscounts = 0;
  let salesReturns = 0;
  let salesCogs = 0;
  let returnsCogs = 0;
  let knownCostLines = 0;
  let unknownCostLines = 0;
  let operatingExpenses = 0;
  const expensesByCategory = new Map();

  for (const sale of sales) {
    const month = getMonth(sale.saleDate, true);
    const revenue = amount(sale.subtotal);
    const discount = amount(sale.totalDiscount);
    totalRevenue += revenue;
    totalDiscounts += discount;
    if (month) {
      month.totalRevenue += revenue;
      month.totalDiscounts += discount;
    }

    const items = Array.isArray(sale.items) ? sale.items : [];
    if (items.length === 0) {
      unknownCostLines += 1;
      if (month) month.unknownCostLines += 1;
    }
    for (const item of items) {
      if (
        knownCost(item.costOfGoodsSold) &&
        Number.isSafeInteger(Number(item.quantity)) &&
        Number(item.quantity) > 0
      ) {
        const cost = Number(item.costOfGoodsSold);
        salesCogs += cost;
        knownCostLines += 1;
        if (month) month.salesCogs += cost;
      } else {
        unknownCostLines += 1;
        if (month) month.unknownCostLines += 1;
      }
    }
  }

  for (const salesReturn of returns) {
    const month = getMonth(salesReturn.returnDate, true);
    const returnRevenue =
      amount(salesReturn.subtotalAmount) - amount(salesReturn.discountAmount);
    salesReturns += returnRevenue;
    if (month) month.salesReturns += returnRevenue;

    const items = Array.isArray(salesReturn.items) ? salesReturn.items : [];
    if (items.length === 0) {
      unknownCostLines += 1;
      if (month) month.unknownCostLines += 1;
    }
    for (const item of items) {
      const sourceSale = allSales.get(String(salesReturn.saleId));
      const sourceItem = sourceSale?.items?.[Number(item.saleItemIndex)];
      const returnedQuantity = Number(item.quantity);
      if (
        sourceItem &&
        knownCost(sourceItem.costOfGoodsSold) &&
        Number.isSafeInteger(Number(sourceItem.quantity)) &&
        Number(sourceItem.quantity) > 0 &&
        Number.isSafeInteger(returnedQuantity) &&
        returnedQuantity > 0 &&
        returnedQuantity <= Number(sourceItem.quantity)
      ) {
        const cost =
          (Number(sourceItem.costOfGoodsSold) * returnedQuantity) /
          Number(sourceItem.quantity);
        returnsCogs += cost;
        knownCostLines += 1;
        if (month) month.returnsCogs += cost;
      } else {
        unknownCostLines += 1;
        if (month) month.unknownCostLines += 1;
      }
    }
  }

  for (const expense of expenses) {
    const expenseAmount = amount(expense.amount);
    operatingExpenses += expenseAmount;
    const category = String(expense.category || "Other Expenses");
    expensesByCategory.set(
      category,
      (expensesByCategory.get(category) || 0) + expenseAmount
    );
    const month = getMonth(expense.expenseDate);
    if (month) month.operatingExpenses += expenseAmount;
  }

  const netRevenue = round2(totalRevenue - salesReturns - totalDiscounts);
  const costComplete = unknownCostLines === 0;
  const costOfGoodsSold = costComplete ? round2(salesCogs - returnsCogs) : null;
  const grossProfit =
    costComplete ? round2(netRevenue - costOfGoodsSold) : null;
  const netProfit =
    costComplete ? round2(grossProfit - operatingExpenses) : null;

  const monthly = [...monthlyMap.values()]
    .sort((left, right) => left.month.localeCompare(right.month))
    .map((item) => {
      const monthRevenue = round2(
        item.totalRevenue - item.salesReturns - item.totalDiscounts
      );
      const complete = item.unknownCostLines === 0;
      const cogs = complete ? round2(item.salesCogs - item.returnsCogs) : null;
      return {
        month: item.month,
        revenue: monthRevenue,
        cogs,
        operatingExpenses: round2(item.operatingExpenses),
        netProfit: complete
          ? round2(monthRevenue - cogs - item.operatingExpenses)
          : null,
        costComplete: complete
      };
    });

  return {
    period: { dateFrom, dateTo },
    summary: {
      totalRevenue: round2(totalRevenue),
      salesReturns: round2(salesReturns),
      totalDiscounts: round2(totalDiscounts),
      netRevenue,
      costOfGoodsSold,
      grossProfit,
      operatingExpenses: round2(operatingExpenses),
      netProfit,
      costCoverage: {
        complete: costComplete,
        knownLines: knownCostLines,
        unknownLines: unknownCostLines
      }
    },
    monthly,
    breakdown: [
      { label: "Net Revenue", value: netRevenue },
      { label: "COGS", value: costOfGoodsSold },
      { label: "Gross Profit", value: grossProfit },
      { label: "Operating Expenses", value: round2(operatingExpenses) },
      { label: "Net Profit / Loss", value: netProfit }
    ],
    expensesByCategory: [...expensesByCategory.entries()]
      .map(([category, value]) => ({ category, value: round2(value) }))
      .sort((left, right) => right.value - left.value)
  };
};

const saleProjection = "saleDate subtotal totalDiscount items.quantity +items.costOfGoodsSold";

const loadSales = (filter) =>
  Sale.find(filter).select(saleProjection).lean();

export const getProfitLossReport = async ({ dateFrom = "", dateTo = "" } = {}) => {
  assertDbConnected();
  const saleFilter = {
    status: SALE_STATUS.COMPLETED,
    ...dateMatch("saleDate", dateFrom, dateTo)
  };
  const returnFilter = dateMatch("returnDate", dateFrom, dateTo);
  const expenseFilter = dateMatch("expenseDate", dateFrom, dateTo, "Z");
  const [sales, returns, expenses] = await Promise.all([
    loadSales(saleFilter),
    SalesReturn.find(returnFilter)
      .select("returnDate subtotalAmount discountAmount saleId items.saleItemIndex items.quantity")
      .lean(),
    Expense.find(expenseFilter)
      .select("expenseDate amount category")
      .lean()
  ]);
  const linkedSaleIds = [
    ...new Set(
      returns
        .map((salesReturn) => String(salesReturn.saleId))
        .filter((id) => !sales.some((sale) => String(sale._id) === id))
    )
  ];
  const linkedSales = linkedSaleIds.length
    ? await loadSales({ _id: { $in: linkedSaleIds } })
    : [];
  return calculateProfitLossReport({
    dateFrom,
    dateTo,
    sales,
    returns,
    linkedSales,
    expenses
  });
};
