import { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, Camera, CheckCircle2, Loader2, X } from "lucide-react";
import { Button } from "../common/Button";
import { Modal } from "../common/Modal";
import { formatCurrency } from "../../utils/formatCurrency";
import {
  createBarcodeScanDeduplicator,
  getBarcodeDecodeErrorKind,
  getRetailBarcodeFormats,
  isRetryableBarcodeDecodeError,
  stopCameraStream
} from "../../utils/barcodeScanner";

const SUPPORTED_FORMAT_MESSAGE =
  "This scanner supports EAN-13/8, UPC-A/E, Code 128/39/93, Codabar, ITF, GS1-128, GS1 DataBar-14, QR Code, Data Matrix, PDF417, and Aztec. Other formats can be entered manually.";
const BARCODE_REARM_MISSES = 3;

const INITIAL_DIAGNOSTICS = {
  decodeAttempts: 0,
  videoWidth: 0,
  videoHeight: 0,
  videoReadyState: 0,
  videoPlaying: false,
  trackReadyState: "unavailable",
  trackSettings: null,
  lastDecodeAttempt: "Waiting for camera.",
  lastDecodedText: "—",
  lastDecodedFormat: "—",
  latestScannerError: "None"
};

const getCameraErrorMessage = (error) => {
  if (error?.name === "NotAllowedError" || error?.name === "PermissionDeniedError") {
    return "Camera permission was denied. Allow camera access in your browser settings and try again.";
  }
  if (error?.name === "NotFoundError" || error?.name === "DevicesNotFoundError") {
    return "No camera was found on this device.";
  }
  if (error?.name === "NotReadableError" || error?.name === "TrackStartError") {
    return "The camera is already in use by another application.";
  }
  if (error?.name === "OverconstrainedError") {
    return "The requested camera is unavailable. Try another camera on your device.";
  }
  return error?.message || "Unable to start the camera scanner.";
};

export const CameraBarcodeScanner = ({ onScan, compact = false }) => {
  const [open, setOpen] = useState(false);
  const [starting, setStarting] = useState(false);
  const [running, setRunning] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [feedback, setFeedback] = useState(null);
  const [lastProduct, setLastProduct] = useState(null);
  const [cameraDevices, setCameraDevices] = useState([]);
  const [selectedCameraId, setSelectedCameraId] = useState("");
  const [diagnostics, setDiagnostics] = useState(INITIAL_DIAGNOSTICS);
  const videoRef = useRef(null);
  const onScanRef = useRef(onScan);
  const audioContextRef = useRef(null);
  const pendingScansRef = useRef(0);
  const scanSequenceRef = useRef(0);
  const deduplicateRef = useRef(createBarcodeScanDeduplicator());
  const consecutiveNoBarcodeRef = useRef(0);
  const fatalScannerErrorRef = useRef(false);
  const decodeAttemptsRef = useRef(0);

  const activateScanAudio = useCallback(() => {
    const AudioContextConstructor =
      window.AudioContext || window.webkitAudioContext;
    if (!AudioContextConstructor) return;
    try {
      audioContextRef.current ??= new AudioContextConstructor();
      if (audioContextRef.current.state === "suspended") {
        void audioContextRef.current.resume().catch((audioError) => {
          console.warn(
            "[SmartMart POS scanner] Scan sound is unavailable",
            audioError.name || "Error"
          );
        });
      }
    } catch (audioError) {
      console.warn(
        "[SmartMart POS scanner] Scan sound is unavailable",
        audioError.name || "Error"
      );
    }
  }, []);

  const playSuccessBeep = useCallback(() => {
    const audioContext = audioContextRef.current;
    if (!audioContext || audioContext.state !== "running") return;
    try {
      const now = audioContext.currentTime;
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      oscillator.frequency.setValueAtTime(880, now);
      gain.gain.setValueAtTime(0.035, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      oscillator.connect(gain);
      gain.connect(audioContext.destination);
      oscillator.start(now);
      oscillator.stop(now + 0.09);
    } catch (audioError) {
      console.warn(
        "[SmartMart POS scanner] Scan sound is unavailable",
        audioError.name || "Error"
      );
    }
  }, []);

  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  useEffect(
    () => () => {
      if (audioContextRef.current) {
        void audioContextRef.current.close();
        audioContextRef.current = null;
      }
    },
    []
  );

  useEffect(() => {
    if (!open) return undefined;

    let cancelled = false;
    let controls = null;
    const videoElement = videoRef.current;

    const refreshCameraDevices = async () => {
      try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        if (cancelled) return;
        const cameras = devices
          .filter((device) => device.kind === "videoinput")
          .map((device, index) => ({
            deviceId: device.deviceId,
            label: device.label || `Camera ${index + 1}`
          }));
        setCameraDevices(cameras);
        if (
          selectedCameraId &&
          !cameras.some((camera) => camera.deviceId === selectedCameraId)
        ) {
          setSelectedCameraId("");
        }
      } catch (cameraListError) {
        if (!cancelled) {
          console.warn(
            "[SmartMart POS scanner] Could not enumerate cameras",
            cameraListError.name || "Error"
          );
        }
      }
    };

    const updateCameraDiagnostics = () => {
      if (cancelled || !videoElement) return;

      const track = videoElement.srcObject?.getVideoTracks?.()[0];
      const settings = track?.getSettings?.();
      const trackSettings = track
        ? {
            width: settings?.width ?? null,
            height: settings?.height ?? null,
            facingMode: settings?.facingMode ?? null
          }
        : null;
      const next = {
        decodeAttempts: decodeAttemptsRef.current,
        videoWidth: videoElement.videoWidth || 0,
        videoHeight: videoElement.videoHeight || 0,
        videoReadyState: videoElement.readyState,
        videoPlaying:
          !videoElement.paused &&
          !videoElement.ended &&
          videoElement.readyState >= 2,
        trackReadyState: track?.readyState || "unavailable",
        trackSettings
      };

      setDiagnostics((current) => {
        const settingsMatch =
          current.trackSettings?.width === trackSettings?.width &&
          current.trackSettings?.height === trackSettings?.height &&
          current.trackSettings?.facingMode === trackSettings?.facingMode;
        if (
          current.decodeAttempts === next.decodeAttempts &&
          current.videoWidth === next.videoWidth &&
          current.videoHeight === next.videoHeight &&
          current.videoReadyState === next.videoReadyState &&
          current.videoPlaying === next.videoPlaying &&
          current.trackReadyState === next.trackReadyState &&
          settingsMatch
        ) {
          return current;
        }
        return { ...current, ...next };
      });
    };

    const reportFatalScannerError = (error, message = error?.message) => {
      if (cancelled) return;

      fatalScannerErrorRef.current = true;
      setRunning(false);
      setErrorMessage(message || "The camera scanner stopped unexpectedly.");
      const name = getBarcodeDecodeErrorKind(error);
      const errorText = message || "No error details were provided.";
      setDiagnostics((current) => ({
        ...current,
        lastDecodeAttempt: "Fatal scanner error; scanning stopped.",
        latestScannerError: `${name}: ${errorText}`
      }));
      console.error("[SmartMart POS scanner] Fatal scanner error", {
        name,
        message: errorText
      });
    };

    const startCamera = async () => {
      const isLocalhost = ["localhost", "127.0.0.1", "::1"].includes(
        window.location.hostname
      );
      if (!window.isSecureContext && !isLocalhost) {
        reportFatalScannerError(
          { name: "InsecureContextError" },
          "Camera access requires HTTPS, or localhost during development."
        );
        return;
      }
      if (!navigator.mediaDevices?.getUserMedia) {
        reportFatalScannerError(
          { name: "CameraUnavailableError" },
          "This browser does not support camera access."
        );
        return;
      }
      if (!videoElement) return;

      fatalScannerErrorRef.current = false;
      setStarting(true);
      setRunning(false);
      setErrorMessage("");
      setDiagnostics({
        ...INITIAL_DIAGNOSTICS,
        lastDecodeAttempt: "Camera requested; waiting for frames."
      });
      decodeAttemptsRef.current = 0;
      deduplicateRef.current.reset();
      consecutiveNoBarcodeRef.current = 0;

      const enqueueBarcodeScan = (barcode) => {
        const scanSequence = ++scanSequenceRef.current;
        pendingScansRef.current += 1;
        const queuedCount = pendingScansRef.current;
        setFeedback({
          tone: "processing",
          message: `Barcode ${barcode} detected; ${queuedCount} scan${
            queuedCount === 1 ? "" : "s"
          } in progress.`
        });

        const processScan = async () => {
          try {
            const product = await onScanRef.current(barcode);
            if (cancelled) return;
            playSuccessBeep();
            if (scanSequence !== scanSequenceRef.current) return;
            setLastProduct(product);
            setFeedback({
              tone: "success",
              message: `${product?.name || "Product"} added to the cart.`
            });
          } catch (scanError) {
            if (cancelled || scanSequence !== scanSequenceRef.current) return;
            setFeedback({
              tone: "error",
              message:
                scanError?.message ||
                `Product not found for barcode ${barcode}.`
            });
          } finally {
            pendingScansRef.current -= 1;
          }
        };
        void processScan();
      };

      try {
        const [{ BarcodeFormat, DecodeHintType }, { BrowserMultiFormatReader }] =
          await Promise.all([
            import("@zxing/library"),
            import("@zxing/browser")
          ]);
        if (cancelled) return;

        const supportedFormats = getRetailBarcodeFormats(BarcodeFormat);
        const hints = new Map([
          [DecodeHintType.POSSIBLE_FORMATS, supportedFormats],
          [DecodeHintType.ASSUME_GS1, true]
        ]);
        const reader = new BrowserMultiFormatReader(hints, {
          delayBetweenScanAttempts: 90,
          delayBetweenScanSuccess: 100
        });
        controls = await reader.decodeFromConstraints(
          {
            audio: false,
            video: {
              ...(selectedCameraId
                ? { deviceId: { exact: selectedCameraId } }
                : { facingMode: { ideal: "environment" } }),
              width: { ideal: 1280 },
              height: { ideal: 720 },
              frameRate: { ideal: 24, max: 30 },
              focusMode: { ideal: "continuous" }
            }
          },
          videoElement,
          (result, decodeError) => {
            if (cancelled) return;
            decodeAttemptsRef.current += 1;

            if (decodeError) {
              const errorKind = getBarcodeDecodeErrorKind(decodeError);
              if (isRetryableBarcodeDecodeError(decodeError)) {
                if (errorKind === "NotFoundException") {
                  consecutiveNoBarcodeRef.current += 1;
                  if (consecutiveNoBarcodeRef.current >= BARCODE_REARM_MISSES) {
                    deduplicateRef.current.reset();
                    consecutiveNoBarcodeRef.current = 0;
                  }
                } else {
                  consecutiveNoBarcodeRef.current = 0;
                }
                const normalFrameMessages = {
                  NotFoundException:
                    "No barcode in this frame (NotFoundException); scanning continues.",
                  ChecksumException:
                    "Barcode checksum failed (ChecksumException); scanning continues.",
                  FormatException:
                    "Barcode was incomplete (FormatException); scanning continues."
                };
                const message =
                  normalFrameMessages[errorKind] ||
                  `Decode attempt failed (${errorKind}); scanning continues.`;
                setDiagnostics((current) =>
                  current.lastDecodeAttempt === message
                    ? current
                    : { ...current, lastDecodeAttempt: message }
                );
                return;
              }

              reportFatalScannerError(decodeError);
              return;
            }

            const barcode = result?.getText();
            if (result && typeof barcode === "string") {
              consecutiveNoBarcodeRef.current = 0;
              const barcodeFormat = result.getBarcodeFormat();
              const formatName =
                BarcodeFormat[barcodeFormat] || String(barcodeFormat);
              setDiagnostics((current) => {
                if (
                  current.lastDecodeAttempt === "Barcode decoded successfully." &&
                  current.lastDecodedText === barcode &&
                  current.lastDecodedFormat === formatName
                ) {
                  return current;
                }
                return {
                  ...current,
                  lastDecodeAttempt: "Barcode decoded successfully.",
                  lastDecodedText: barcode,
                  lastDecodedFormat: formatName
                };
              });
            }
            if (
              result &&
              barcode !== undefined &&
              !supportedFormats.includes(result.getBarcodeFormat())
            ) {
              setFeedback({ tone: "error", message: SUPPORTED_FORMAT_MESSAGE });
              return;
            }
            if (
              typeof barcode !== "string" ||
              barcode.length === 0 ||
              !deduplicateRef.current(barcode)
            ) {
              return;
            }

            setLastProduct(null);
            enqueueBarcodeScan(barcode);
          }
        );

        if (cancelled) {
          stopCameraStream(controls, videoElement);
          return;
        }
        await refreshCameraDevices();
        updateCameraDiagnostics();
        if (!fatalScannerErrorRef.current) setRunning(true);
      } catch (cameraError) {
        reportFatalScannerError(
          cameraError,
          getCameraErrorMessage(cameraError)
        );
      } finally {
        if (!cancelled) {
          setStarting(false);
          updateCameraDiagnostics();
        }
      }
    };

    const diagnosticsInterval = window.setInterval(updateCameraDiagnostics, 1000);
    updateCameraDiagnostics();
    const handleDeviceChange = () => {
      void refreshCameraDevices();
    };
    navigator.mediaDevices?.addEventListener?.(
      "devicechange",
      handleDeviceChange
    );
    startCamera();
    return () => {
      cancelled = true;
      window.clearInterval(diagnosticsInterval);
      navigator.mediaDevices?.removeEventListener?.(
        "devicechange",
        handleDeviceChange
      );
      stopCameraStream(controls, videoElement);
    };
  }, [open, playSuccessBeep, selectedCameraId]);

  const closeScanner = () => {
    setOpen(false);
    setRunning(false);
    setStarting(false);
    setErrorMessage("");
  };

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        className={`h-10 border-outline text-neutral-700 hover:border-primary-200 hover:bg-primary-50 hover:text-primary-700 ${
          compact ? "px-3 sm:px-4" : ""
        }`}
        aria-label="Scan with camera"
        onClick={() => {
          setFeedback(null);
          setLastProduct(null);
          setErrorMessage("");
          setSelectedCameraId("");
          activateScanAudio();
          setOpen(true);
        }}
      >
        <Camera className="h-4 w-4" />
        <span className={compact ? "hidden sm:inline" : ""}>
          Scan with Camera
        </span>
      </Button>

      <Modal
        isOpen={open}
        onClose={closeScanner}
        title="Scan a product barcode"
        maxWidth="max-w-xl"
      >
        <div className="space-y-4">
          <p className="text-sm leading-6 text-neutral-600">
            Hold a supported barcode inside the guide. It will add automatically while the camera remains ready for the next item.
          </p>

          <div className="relative overflow-hidden rounded-card bg-neutral-900">
            <video
              ref={videoRef}
              className="aspect-video w-full object-cover"
              autoPlay
              muted
              playsInline
              aria-label="Live barcode scanner camera preview"
            />
            {running && (
              <div
                className="pointer-events-none absolute inset-0 flex items-center justify-center"
                aria-hidden="true"
              >
                <div className="relative h-1/3 w-[78%] max-w-lg border border-white/50">
                  <span className="absolute -left-px -top-px h-5 w-5 border-l-2 border-t-2 border-primary-300" />
                  <span className="absolute -right-px -top-px h-5 w-5 border-r-2 border-t-2 border-primary-300" />
                  <span className="absolute -bottom-px -left-px h-5 w-5 border-b-2 border-l-2 border-primary-300" />
                  <span className="absolute -bottom-px -right-px h-5 w-5 border-b-2 border-r-2 border-primary-300" />
                </div>
              </div>
            )}
            {(starting || !running) && !errorMessage && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-neutral-900/80 text-white">
                <Loader2 className="h-6 w-6 animate-spin" />
                <span className="text-sm">
                  {starting ? "Starting camera..." : "Waiting for camera"}
                </span>
              </div>
            )}
          </div>

          {cameraDevices.length > 1 && (
            <label className="flex flex-col items-stretch justify-between gap-1.5 text-sm text-neutral-700 sm:flex-row sm:items-center sm:gap-3">
              <span className="font-medium">Camera</span>
              <select
                aria-label="Select camera"
                value={selectedCameraId}
                onChange={(event) => setSelectedCameraId(event.target.value)}
                className="min-w-0 w-full rounded-control border border-outline bg-surface px-3 py-2 text-sm text-content focus:border-primary-600 focus:outline-none focus:ring-4 focus:ring-primary-600/10 sm:max-w-[75%]"
              >
                <option value="">Rear camera (default)</option>
                {cameraDevices.map((device) => (
                  <option key={device.deviceId} value={device.deviceId}>
                    {device.label}
                  </option>
                ))}
              </select>
            </label>
          )}

          <details className="rounded-card border border-outline bg-neutral-50 p-3">
            <summary className="cursor-pointer text-sm font-semibold text-content">
              Scanner diagnostics
            </summary>
            <dl className="mt-3 grid gap-x-3 gap-y-2 text-xs sm:grid-cols-[max-content_1fr]">
              <dt className="font-medium text-neutral-600">Video</dt>
              <dd className="break-all text-content">
                {diagnostics.videoWidth} × {diagnostics.videoHeight}px; readyState{" "}
                {diagnostics.videoReadyState};{" "}
                {diagnostics.videoPlaying ? "playing" : "not playing"}
              </dd>
              <dt className="font-medium text-neutral-600">Decode attempts</dt>
              <dd className="break-all text-content">
                {diagnostics.decodeAttempts}
              </dd>
              <dt className="font-medium text-neutral-600">Camera track</dt>
              <dd className="break-all text-content">
                {diagnostics.trackReadyState}
                {diagnostics.trackSettings &&
                  `; ${diagnostics.trackSettings.width ?? "?"} × ${diagnostics.trackSettings.height ?? "?"}px; facing ${
                    diagnostics.trackSettings.facingMode || "unavailable"
                  }`}
              </dd>
              <dt className="font-medium text-neutral-600">Last decode</dt>
              <dd className="break-all text-content">
                {diagnostics.lastDecodeAttempt}
              </dd>
              <dt className="font-medium text-neutral-600">Last barcode</dt>
              <dd className="break-all text-content">
                {diagnostics.lastDecodedText} · {diagnostics.lastDecodedFormat}
              </dd>
              <dt className="font-medium text-neutral-600">Latest scanner error</dt>
              <dd className="break-all text-content">
                {diagnostics.latestScannerError}
              </dd>
            </dl>
          </details>

          {errorMessage && (
            <div
              className="flex items-start gap-2 rounded-control border border-danger-200 bg-danger-50 px-3 py-2.5 text-sm text-danger-700"
              role="alert"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {feedback && (
            <div
              className={`flex items-start gap-2 rounded-lg border px-3 py-2.5 text-sm ${
                feedback.tone === "success"
                  ? "border-success-200 bg-success-50 text-success-800"
                  : feedback.tone === "processing"
                    ? "border-primary-200 bg-primary-50 text-primary-800"
                    : "border-danger-200 bg-danger-50 text-danger-700"
              }`}
              role={feedback.tone === "error" ? "alert" : "status"}
            >
              {feedback.tone === "success" ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              ) : feedback.tone === "processing" ? (
                <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin" />
              ) : (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              )}
              <span>{feedback.message}</span>
            </div>
          )}

          {lastProduct && (
            <div className="rounded-card border border-outline bg-neutral-50 p-3">
              <p className="font-semibold text-content">{lastProduct.name}</p>
              <p className="mt-1 text-xs text-neutral-600">
                SKU: {lastProduct.sku || "—"}
                {lastProduct.availableStock !== undefined &&
                  ` · Available: ${lastProduct.availableStock}`}
              </p>
              <p className="mt-1 text-sm font-medium text-primary-700">
                {formatCurrency(lastProduct.sellingPrice)}
              </p>
            </div>
          )}

          <div className="flex justify-end">
            <Button variant="outline" onClick={closeScanner}>
              <X className="h-4 w-4" />
              Stop Camera
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
};
