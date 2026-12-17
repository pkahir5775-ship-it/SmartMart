import { useCallback, useEffect, useRef, useState } from "react";
import { Barcode, Keyboard, ScanLine } from "lucide-react";
import { Input } from "../common/Input";
import {
  createBarcodeScanDetector,
  restoreScannedInput
} from "../../utils/barcodeScanner";

export const BarcodeScannerInput = ({
  onScan,
  disabled = false,
  compact = false,
}) => {
  const [barcode, setBarcode] = useState("");
  const [scanStatus, setScanStatus] = useState(null);
  const [pendingScans, setPendingScans] = useState(0);
  const inputRef = useRef(null);
  const queueRef = useRef(Promise.resolve());
  const pendingRef = useRef(0);

  const enqueueScan = useCallback(
    (code) => {
      pendingRef.current += 1;
      setPendingScans(pendingRef.current);

      queueRef.current = queueRef.current.then(async () => {
        setScanStatus(null);
        try {
          await onScan(code);
          setScanStatus({
            tone: "success",
            message: `Barcode ${code} added to the cart.`
          });
        } catch (error) {
          setScanStatus({
            tone: "error",
            message: error.message || `No active product found for barcode ${code}.`
          });
        } finally {
          pendingRef.current -= 1;
          setPendingScans(pendingRef.current);
        }
      });
    },
    [onScan]
  );

  useEffect(() => {
    const detector = createBarcodeScanDetector();
    const handleGlobalKeyDown = (event) => {
      if (disabled || event.target === inputRef.current) {
        detector.reset();
        return;
      }

      const scan = detector.handleKeyDown(event);
      if (!scan) return;

      event.preventDefault();
      event.stopPropagation();
      restoreScannedInput(scan.inputSnapshot);
      enqueueScan(scan.barcode);
    };

    document.addEventListener("keydown", handleGlobalKeyDown, true);
    return () => document.removeEventListener("keydown", handleGlobalKeyDown, true);
  }, [disabled, enqueueScan]);

  const handleManualKeyDown = (event) => {
    if (event.key !== "Enter") return;
    const code = event.currentTarget.value.trim();
    if (!code) return;

    event.preventDefault();
    setBarcode("");
    enqueueScan(code);
  };

  return (
    <section
      className={
        compact
          ? "min-w-0"
          : "rounded-card border border-outline bg-surface p-3.5 shadow-card sm:p-4"
      }
    >
      {!compact && (
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-content">
            <span className="flex h-8 w-8 items-center justify-center rounded-control bg-primary-50 text-primary-700">
              <ScanLine className="h-4 w-4" />
            </span>
            Scan or enter a barcode
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-outline bg-neutral-50 px-2.5 py-1 text-[11px] font-medium text-neutral-600">
            <Keyboard className="h-3.5 w-3.5 text-primary-700" />
            Keyboard scanner ready
          </span>
        </div>
      )}

      <Input
        ref={inputRef}
        id="posBarcodeScanner"
        label={compact ? undefined : "Barcode scanner / manual barcode entry"}
        aria-label="Barcode scanner / manual barcode entry"
        icon={Barcode}
        value={barcode}
        onChange={(event) => setBarcode(event.target.value)}
        onKeyDown={handleManualKeyDown}
        disabled={disabled}
        placeholder={
          compact
            ? "Scan or enter barcode"
            : "Scan here, or type a barcode and press Enter"
        }
        autoComplete="off"
        spellCheck="false"
        aria-describedby="pos-scanner-help"
        className={
          compact
            ? "h-10 border-primary-200 bg-surface text-sm"
            : "h-12 border-primary-200 bg-surface text-sm sm:text-base"
        }
      />
      <div
        className={
          compact
            ? "sr-only"
            : "mt-2 flex flex-wrap items-center justify-between gap-2"
        }
      >
        <p id="pos-scanner-help" className="text-xs leading-5 text-content-muted">
          A keyboard-wedge scanner works anywhere on this page. You can also type a barcode here and press Enter.
        </p>
        {pendingScans > 0 && (
          <span role="status" className="text-xs font-medium text-primary-700">
            Processing {pendingScans} scan{pendingScans === 1 ? "" : "s"}…
          </span>
        )}
      </div>
      {scanStatus && (
        <p
          role={scanStatus.tone === "error" ? "alert" : "status"}
          className={`${compact ? "mt-1 px-1 text-[11px]" : "mt-3 rounded-control border px-3 py-2 text-sm"} ${
            scanStatus.tone === "error"
              ? "border-danger-200 bg-danger-50 text-danger-700"
              : "border-success-200 bg-success-50 text-success-700"
          }`}
        >
          {scanStatus.message}
        </p>
      )}
    </section>
  );
};
