import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import {
  ArrowLeft,
  Download,
  LoaderCircle,
  Printer,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";
import { getSaleById, getSaleInvoicePdf } from "../../api/sales.api";
import { Button } from "../../components/common/Button";
import { ErrorState } from "../../components/common/ErrorState";
import { LoadingState } from "../../components/common/LoadingState";
import { NoticeBanner } from "../../components/common/NoticeBanner";
import { PageBanner } from "../../components/common/PageHeader";
import { PageTransition } from "../../components/motion/PageTransition";
import { SaleReceipt } from "../../components/sales/SaleReceipt";
import { saveSaleInvoicePdf } from "../../utils/saleInvoiceDownload";
import { DASHBOARD_EVENTS } from "../../constants/dashboardEvents";
import { useDashboardSync } from "../../providers/RealtimeContext";

// UI-only animation settings
const stateMotion = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -6 },
  transition: { duration: 0.25, ease: [0.22, 1, 0.36, 1] },
};

export const SaleDetailsPage = () => {
  const { saleId } = useParams();
  const [result, setResult] = useState({ key: "", sale: null, error: "" });
  const [refreshKey, setRefreshKey] = useState(0);
  const [downloadingInvoice, setDownloadingInvoice] = useState(false);
  const [invoiceDownloadError, setInvoiceDownloadError] = useState("");
  const requestKey = `${saleId}:${refreshKey}`;
  const refreshSale = useCallback(
    () => setRefreshKey((current) => current + 1),
    [],
  );
  useDashboardSync(
    [DASHBOARD_EVENTS.SALES_CHANGED, DASHBOARD_EVENTS.SALES_RETURNS_CHANGED],
    refreshSale,
  );

  useEffect(() => {
    let active = true;
    getSaleById(saleId)
      .then((response) => {
        if (active) {
          setResult({
            key: requestKey,
            sale: response.data.sale || null,
            error: "",
          });
        }
      })
      .catch((requestError) => {
        if (active) {
          setResult({
            key: requestKey,
            sale: null,
            error: requestError.message || "Unable to load sale details.",
          });
        }
      });

    return () => {
      active = false;
    };
  }, [saleId, refreshKey, requestKey]);

  const requestIsCurrent = result.key === requestKey;
  const sale = requestIsCurrent ? result.sale : null;
  const loading = !requestIsCurrent;
  const error = requestIsCurrent ? result.error : "";

  const handleDownloadInvoice = async () => {
    if (!sale || sale.status !== "completed" || downloadingInvoice) return;

    setDownloadingInvoice(true);
    setInvoiceDownloadError("");
    try {
      await saveSaleInvoicePdf(sale, { fetchPdf: getSaleInvoicePdf });
    } catch (downloadError) {
      setInvoiceDownloadError(
        downloadError.message || `Unable to download invoice ${sale.saleNumber}.`,
      );
    } finally {
      setDownloadingInvoice(false);
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <PageTransition>
        <div className="mx-auto w-full max-w-7xl space-y-5 sm:space-y-6">
          <PageBanner
            title={sale ? `Receipt ${sale.saleNumber}` : "Sale receipt"}
            subtitle="Saved sale details and backend-confirmed totals."
            className="print:rounded-none print:border-0 print:bg-transparent print:p-0 print:shadow-none"
            actions={
              <>
                <motion.div whileTap={{ scale: 0.97 }} className="no-print">
                  <Link
                    to="/sales"
                    className="group inline-flex min-h-10 items-center gap-2 rounded-control border border-outline bg-surface px-4 text-sm font-medium text-neutral-700 shadow-xs transition-colors hover:border-neutral-300 hover:bg-neutral-50 hover:text-neutral-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
                  >
                    <ArrowLeft className="h-4 w-4 transition-transform duration-200 group-hover:-translate-x-0.5" />
                    Sales history
                  </Link>
                </motion.div>
                {sale?.status === "completed" && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    whileTap={{ scale: 0.97 }}
                    transition={{ duration: 0.2, ease: "easeOut" }}
                    className="no-print"
                  >
                    <Link
                      to={`/returns/new?saleId=${sale._id}`}
                      className="inline-flex min-h-10 items-center gap-2 rounded-control border border-outline bg-surface px-4 text-sm font-medium text-neutral-700 shadow-xs transition-colors hover:bg-neutral-50"
                    >
                      <RotateCcw className="h-4 w-4" />
                      Start return
                    </Link>
                  </motion.div>
                )}
                {sale?.status === "completed" && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    whileTap={{ scale: 0.97 }}
                    transition={{ duration: 0.2, ease: "easeOut" }}
                    className="no-print"
                  >
                    <Button
                      variant="outline"
                      onClick={handleDownloadInvoice}
                      disabled={downloadingInvoice}
                      aria-label="Download invoice PDF"
                    >
                      {downloadingInvoice ? (
                        <LoaderCircle className="h-4 w-4 animate-spin" />
                      ) : (
                        <Download className="h-4 w-4" />
                      )}
                      {downloadingInvoice ? "Downloading..." : "Download Invoice PDF"}
                    </Button>
                  </motion.div>
                )}
                {sale && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    whileTap={{ scale: 0.97 }}
                    transition={{ duration: 0.2, ease: "easeOut" }}
                    className="no-print"
                  >
                    <Button
                      className="no-print"
                      onClick={() => window.print()}
                      aria-label="Print receipt"
                    >
                      <Printer className="h-4 w-4" />
                      Print receipt
                    </Button>
                  </motion.div>
                )}
              </>
            }
          />

          {invoiceDownloadError && (
            <div className="no-print">
              <NoticeBanner
                tone="error"
                message={invoiceDownloadError}
                onDismiss={() => setInvoiceDownloadError("")}
              />
            </div>
          )}

          <AnimatePresence mode="wait">
            {error ? (
              <motion.div
                key="sale-error"
                {...stateMotion}
                className="mx-auto w-full max-w-2xl rounded-card border border-danger-200 bg-surface p-3 shadow-card sm:p-4"
              >
                <ErrorState
                  message={error}
                  onRetry={() => setRefreshKey((current) => current + 1)}
                />
              </motion.div>
            ) : loading ? (
              <motion.div
                key="sale-loading"
                {...stateMotion}
                className="mx-auto w-full max-w-2xl rounded-card border border-outline bg-surface p-3 shadow-card sm:p-4"
              >
                <LoadingState label="Loading sale receipt..." />
              </motion.div>
            ) : sale ? (
              <motion.div
                key="sale-receipt"
                {...stateMotion}
                className="mx-auto w-full max-w-4xl print:max-w-none"
              >
                {/* Verified badge (screen only) */}
                <div className="no-print mb-3 flex justify-center print:hidden">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-success-200 bg-success-50 px-3 py-1 text-xs font-semibold text-success-700">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Saved &amp; confirmed sale
                  </span>
                </div>

                {/* Receipt frame */}
                <div className="min-w-0 overflow-x-auto rounded-card border border-outline bg-surface p-3 shadow-card sm:p-5 print:overflow-visible print:rounded-none print:border-0 print:p-0 print:shadow-none">
                  <SaleReceipt sale={sale} />
                </div>
              </motion.div>
            ) : (
              <motion.div
                key="sale-missing"
                {...stateMotion}
                className="mx-auto w-full max-w-2xl rounded-card border border-warning-200 bg-surface p-3 shadow-card sm:p-4"
              >
                <ErrorState message="Sale details were not returned." />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </PageTransition>
    </MotionConfig>
  );
};
