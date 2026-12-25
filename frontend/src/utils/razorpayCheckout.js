const RAZORPAY_CHECKOUT_URL = "https://checkout.razorpay.com/v1/checkout.js";

let checkoutScriptPromise;

export const loadRazorpayCheckout = () => {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Razorpay Checkout requires a browser."));
  }
  if (window.Razorpay) return Promise.resolve(window.Razorpay);
  if (checkoutScriptPromise) return checkoutScriptPromise;

  checkoutScriptPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = RAZORPAY_CHECKOUT_URL;
    script.async = true;
    script.onload = () => {
      if (window.Razorpay) resolve(window.Razorpay);
      else {
        checkoutScriptPromise = null;
        script.remove();
        reject(new Error("Razorpay Checkout did not initialize."));
      }
    };
    script.onerror = () => {
      checkoutScriptPromise = null;
      script.remove();
      reject(new Error("Unable to load Razorpay Checkout."));
    };
    document.body.appendChild(script);
  });

  return checkoutScriptPromise;
};

export const openRazorpayCheckout = (Razorpay, options) =>
  new Promise((resolve) => {
    let completed = false;
    const finish = (result) => {
      if (completed) return;
      completed = true;
      resolve(result);
    };
    const checkout = new Razorpay({
      ...options,
      handler: (response) => finish({ payment: response }),
      modal: {
        ondismiss: () => finish({ dismissed: true }),
      },
    });
    checkout.on("payment.failed", (response) => {
      finish({
        failed: true,
        message:
          response.error?.description ||
          "Razorpay could not complete the payment.",
      });
    });
    checkout.open();
  });
