// TEMPORARY MOCK DATA FOR PHASE 4 DASHBOARD UI VISUALIZATION ONLY.
// These values do NOT represent live store database records.
// Real data will replace these in the Reporting & Sales API phases.

export const MOCK_SALES_TREND_7D = [
  { label: "Mon", sales: 42800, orders: 64 },
  { label: "Tue", sales: 38900, orders: 58 },
  { label: "Wed", sales: 51400, orders: 76 },
  { label: "Thu", sales: 47200, orders: 71 },
  { label: "Fri", sales: 63500, orders: 92 },
  { label: "Sat", sales: 78400, orders: 118 },
  { label: "Sun", sales: 69100, orders: 103 }
];

export const MOCK_SALES_TREND_30D = [
  { label: "Wk 1", sales: 248000, orders: 365 },
  { label: "Wk 2", sales: 279500, orders: 412 },
  { label: "Wk 3", sales: 312000, orders: 458 },
  { label: "Wk 4", sales: 346800, orders: 504 }
];

export const MOCK_REVENUE_BY_MONTH = [
  { month: "Jul", revenue: 685000, profit: 142000 },
  { month: "Aug", revenue: 742000, profit: 158000 },
  { month: "Sep", revenue: 718000, profit: 149500 },
  { month: "Oct", revenue: 864000, profit: 186000 },
  { month: "Nov", revenue: 912000, profit: 198400 },
  { month: "Dec", revenue: 984500, profit: 214000 }
];

export const MOCK_RECENT_ORDERS = [
  {
    orderId: "INV-20261201-0108",
    customer: "Aarav Sharma",
    date: "01 Dec 2026, 10:42 AM",
    amount: 2480,
    status: "Completed"
  },
  {
    orderId: "INV-20261201-0107",
    customer: "Priya Nair",
    date: "01 Dec 2026, 10:25 AM",
    amount: 1125,
    status: "Completed"
  },
  {
    orderId: "INV-20261201-0106",
    customer: "Walk-in Customer",
    date: "01 Dec 2026, 09:58 AM",
    amount: 640,
    status: "Split Paid"
  },
  {
    orderId: "INV-20261201-0105",
    customer: "Rohan Verma",
    date: "01 Dec 2026, 09:34 AM",
    amount: 3890,
    status: "Completed"
  },
  {
    orderId: "INV-20261201-0104",
    customer: "Sneha Patel",
    date: "01 Dec 2026, 09:12 AM",
    amount: 850,
    status: "Returned"
  }
];
