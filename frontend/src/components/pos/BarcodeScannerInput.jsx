import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Barcode, Keyboard, ScanLine, Volume2, VolumeX } from "lucide-react";
import { Input } from "../common/Input";
import { Button } from "../common/Button";
import {
  BARCODE_SCAN_IDLE_TIMEOUT_MS,
  createBarcodeScanDetector,
  restoreScannedInput
} from "../../utils/barcodeScanner";
import { playSuccessBeep } from "../../utils/posBeep";
import { useUiStore } from "../../store/useUiStore";

export const BarcodeScannerInput = ({
  onScan,
  disabled = false,
  compact = false,
}) => {
  const reducedMotion = useReducedMotion();
  const [barcode, setBarcode] = useState("");
  const [scanStatus, setScanStatus] = useState(null);
  const [pendingScans, setPendingScans] = useState(0);
  const inputRef = useRef(null);
  const pendingRef = useRef(0);
  const onScanRef = useRef(onScan);
  const mountedRef = useRef(false);
  const statusSequenceRef = useRef(0);
  const scanTimerRef = useRef(null);
  const [detector] = useState(() => createBarcodeScanDetector());
  const posSoundEnabled = useUiStore((state) => state.posSoundEnabled);

  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  const enqueueScan = useCallback((code) => {
    const scanSequence = ++statusSequenceRef.current;
    pendingRef.current += 1;
    if (mountedRef.current) setPendingScans(pendingRef.current);
    if (mountedRef.current) setScanStatus(null);

    Promise.resolve()
      .then(() => onScanRef.current(code))
      .then(() => {
        // Play beep ONLY on successful scan
        if (posSoundEnabled) {
          playSuccessBeep();
        }
        if (mountedRef.current && scanSequence === statusSequenceRef.current) {
          setScanStatus({
            tone: "success",
            message: `Barcode ${code} added to the cart.`
          });
        }
      })
      .catch((error) => {
        if (mountedRef.current && scanSequence === statusSequenceRef.current) {
          setScanStatus({
            tone: "error",
            message:
              error.message ||
              `No active product found for barcode ${code}.`
          });
        }
      })
      .finally(() => {
        pendingRef.current -= 1;
        if (mountedRef.current) setPendingScans(pendingRef.current);
      });
  }, [posSoundEnabled]);

  useEffect(() => {
    mountedRef.current = true;
    const completeScan = (scan) => {
      if (!scan) return;
      restoreScannedInput(scan.inputSnapshot);
      if (scan.inputSnapshot?.target === inputRef.current) {
        setBarcode(scan.inputSnapshot.value);
      }
      enqueueScan(scan.barcode);
    };
    const clearScanTimer = () => {
      if (scanTimerRef.current !== null) {
        window.clearTimeout(scanTimerRef.current);
        scanTimerRef.current = null;
      }
    };
    const handleGlobalKeyDown = (event) => {
      if (disabled) {
        detector.reset();
        clearScanTimer();
        return;
      }

      const scan = detector.handleKeyDown(event);
      clearScanTimer();
      if (scan) {
        event.preventDefault();
        event.stopPropagation();
        completeScan(scan);
        return;
      }

      const isBarcodeCharacter =
        event.key.length === 1 &&
        !/\s/.test(event.key) &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey;
      if (isBarcodeCharacter) {
        scanTimerRef.current = window.setTimeout(() => {
          scanTimerRef.current = null;
          completeScan(detector.flush());
        }, BARCODE_SCAN_IDLE_TIMEOUT_MS);
      }
    };

    document.addEventListener("keydown", handleGlobalKeyDown, true);
    return () => {
      mountedRef.current = false;
      clearScanTimer();
      detector.reset();
      document.removeEventListener("keydown", handleGlobalKeyDown, true);
    };
  }, [disabled, detector, enqueueScan]);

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
            <span className="flex h-8 w-8 items-center justify-center rounded-control bg-primary-50 text-primary-700 ring-1 ring-inset ring-primary-100">
              <ScanLine className="h-4 w-4" />
            </span>
            Scan or enter a barcode
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-outline bg-neutral-50 px-2.5 py-1 text-[11px] font-medium text-neutral-600">
              <Keyboard className="h-3.5 w-3.5 text-primary-700" />
              Keyboard scanner ready
            </span>
            {/* Sound Toggle Button */}
            <Button
              variant="ghost"
              size="sm"
              className="h-10 px-2"
              onClick={() => useUiStore.getState().togglePosSound()}
              aria-label={posSoundEnabled ? "Disable scan sound" : "Enable scan sound"}
              title={posSoundEnabled ? "Sound ON (click to disable)" : "Sound OFF (click to enable)"}
            >
              {posSoundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            </Button>
          </div>
        </div>
      )}

      <div className="relative">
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
              ? "Scan barcode or type & press Enter…"
              : "Scan here, or type a barcode and press Enter"
          }
          autoComplete="off"
          spellCheck="false"
          aria-describedby="pos-scanner-help"
          rightElement={
            compact ? (
              pendingScans > 0 ? (
                <span
                  role="status"
                  className="inline-flex items-center gap-1 rounded-full bg-primary-50 px-2 py-0.5 text-[10px] font-semibold text-primary-700 ring-1 ring-inset ring-primary-100 tabular-nums"
                >
                  {pendingScans}…
                </span>
              ) : (
                <span
                  aria-hidden="true"
                  className="hidden items-center gap-1 rounded-md border border-outline bg-neutral-50 px-1.5 py-0.5 text-[10px] font-medium text-content-muted sm:inline-flex"
                >
                  <ScanLine className="h-3 w-3 text-primary-600" />
                  Ready
                </span>
              )
            ) : undefined
          }
          className={
            compact
              ? "h-10 border-primary-200/80 bg-surface-muted/40 text-sm focus:bg-surface sm:pr-20"
              : "h-12 border-primary-200 bg-surface text-sm sm:text-base"
          }
        />
      </div>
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
      <AnimatePresence initial={false}>
        {scanStatus && (
          <motion.p
            key={`${scanStatus.tone}-${scanStatus.message}`}
            initial={reducedMotion ? false : { opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reducedMotion ? undefined : { opacity: 0, y: -4 }}
            transition={{ duration: reducedMotion ? 0 : 0.16, ease: "easeOut" }}
            role={scanStatus.tone === "error" ? "alert" : "status"}
            className={`${compact ? "mt-1.5 flex items-center gap-1.5 rounded-control border px-2.5 py-1 text-[11px] font-medium" : "mt-3 rounded-control border px-3 py-2 text-sm"} ${
              scanStatus.tone === "error"
                ? "border-danger-200 bg-danger-50 text-danger-700"
                : "border-success-200 bg-success-50 text-success-700"
            }`}
          >
            <span
              aria-hidden="true"
              className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                scanStatus.tone === "error" ? "bg-danger-600" : "bg-success-600"
              }`}
            />
            <span className="truncate">{scanStatus.message}</span>
          </motion.p>
        )}
      </AnimatePresence>
    </section>
  );
};