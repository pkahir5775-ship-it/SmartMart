import { useCallback, useEffect, useRef, useState } from "react";
import { Phone, Search, UserRound, X } from "lucide-react";
import { searchCustomers } from "../../api/customers.api";
import { Input } from "../common/Input";
import { useDebounce } from "../../hooks/useDebounce";
import { DASHBOARD_EVENTS } from "../../constants/dashboardEvents";
import { useDashboardSync } from "../../providers/RealtimeContext";

export const CustomerPicker = ({
  selectedCustomer,
  onSelect,
  onClear,
  disabled = false
}) => {
  const [search, setSearch] = useState("");
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const debouncedSearch = useDebounce(search.trim(), 250);
  const currentSearch = useRef("");
  const selectedCustomerRef = useRef(selectedCustomer);
  const onSelectRef = useRef(onSelect);
  const [refreshKey, setRefreshKey] = useState(0);
  useEffect(() => {
    selectedCustomerRef.current = selectedCustomer;
    onSelectRef.current = onSelect;
  }, [selectedCustomer, onSelect]);
  const refreshCustomers = useCallback(
    () => setRefreshKey((current) => current + 1),
    [],
  );
  useDashboardSync(
    [
      DASHBOARD_EVENTS.CUSTOMERS_CHANGED,
      DASHBOARD_EVENTS.LOYALTY_CHANGED,
      DASHBOARD_EVENTS.SALES_CHANGED,
      DASHBOARD_EVENTS.SALES_RETURNS_CHANGED,
    ],
    refreshCustomers,
  );

  useEffect(() => {
    if (selectedCustomer || debouncedSearch.length < 2) return undefined;

    let active = true;
    searchCustomers({ search: debouncedSearch, limit: 8 })
      .then((response) => {
        if (active && currentSearch.current === debouncedSearch) {
          setCustomers(response.data?.customers || []);
        }
      })
      .catch((requestError) => {
        if (active && currentSearch.current === debouncedSearch) {
          setCustomers([]);
          setError(requestError.message || "Unable to search customers.");
        }
      })
      .finally(() => {
        if (active && currentSearch.current === debouncedSearch) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [debouncedSearch, refreshKey, selectedCustomer]);

  useEffect(() => {
    if (!selectedCustomer?._id || refreshKey === 0) return undefined;
    const customer = selectedCustomerRef.current;
    if (!customer?.mobile) return undefined;
    let active = true;
    searchCustomers({ search: customer.mobile, limit: 8 })
      .then((response) => {
        if (!active) return;
        const updatedCustomer = response.data?.customers?.find(
          (item) => item._id === customer._id,
        );
        if (updatedCustomer) {
          setError("");
          onSelectRef.current(updatedCustomer);
        }
      })
      .catch((requestError) => {
        if (active) {
          setError(requestError.message || "Unable to refresh customer details.");
        }
      });
    return () => {
      active = false;
    };
  }, [refreshKey, selectedCustomer?._id]);

  if (selectedCustomer) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-primary-200 bg-primary-50/60 p-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-surface text-primary-700">
            <UserRound className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-content">
              {selectedCustomer.name}
            </p>
            <p className="text-xs text-neutral-600">{selectedCustomer.mobile}</p>
            <p className="mt-1 text-xs font-medium text-warning-700">
              {Number(selectedCustomer.loyaltyPointsBalance) || 0} loyalty points
            </p>
          </div>
        </div>
        {!disabled && (
          <button
            type="button"
            onClick={onClear}
            className="inline-flex min-h-9 items-center gap-1 rounded-control px-2.5 py-1.5 text-xs font-semibold text-primary-700 hover:bg-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
            aria-label="Clear selected customer"
          >
            <X className="h-3.5 w-3.5" />
            Clear
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="relative">
      <Input
        id="checkoutCustomerSearch"
        label="Find saved customer (optional)"
        icon={Search}
        type="search"
        autoComplete="off"
        maxLength={80}
        value={search}
        onChange={(event) => {
          const value = event.target.value;
          currentSearch.current = value.trim();
          setSearch(value);
          setLoading(value.trim().length >= 2);
          setCustomers([]);
          setError("");
        }}
        placeholder="Search by name or mobile number"
        disabled={disabled}
      />
      {search.trim().length >= 2 && (
        <div className="no-scrollbar absolute z-20 mt-1 max-h-64 w-full overflow-y-auto rounded-card border border-outline bg-surface p-1.5 shadow-overlay">
          {loading ? (
            <p className="px-3 py-2 text-sm text-content-muted" role="status">
              Searching customers...
            </p>
          ) : error ? (
            <p className="px-3 py-2 text-sm text-danger-700" role="alert">
              {error}
            </p>
          ) : customers.length === 0 ? (
            <p className="px-3 py-2 text-sm text-content-muted">
              No saved customer found. You can continue as a walk-in customer.
            </p>
          ) : (
            customers.map((customer) => (
              <button
                key={customer._id}
                type="button"
                onClick={() => {
                  onSelect(customer);
                  currentSearch.current = "";
                  setSearch("");
                  setCustomers([]);
                  setLoading(false);
                }}
                className="flex w-full items-start gap-3 rounded-control px-3 py-2.5 text-left hover:bg-primary-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
                aria-label={`Select customer ${customer.name}`}
              >
                <UserRound className="mt-0.5 h-4 w-4 shrink-0 text-primary-700" />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold text-content">
                    {customer.name}
                  </span>
                  <span className="mt-0.5 flex items-center gap-1 text-xs text-content-muted">
                    <Phone className="h-3 w-3" />
                    {customer.mobile}
                    {customer.email ? ` · ${customer.email}` : ""}
                  </span>
                  <span className="mt-1 block text-xs font-medium text-warning-700">
                    {Number(customer.loyaltyPointsBalance) || 0} loyalty points
                  </span>
                </span>
              </button>
            ))
          )}
        </div>
      )}
      {search.trim().length === 1 && (
        <p className="mt-1 text-xs text-content-muted">
          Enter at least 2 characters to search.
        </p>
      )}
    </div>
  );
};
