const invoiceFilename = (saleNumber) => {
  const safeNumber = String(saleNumber || "sale").replace(
    /[^A-Za-z0-9._-]/g,
    "_"
  );
  return `Invoice-${safeNumber}.pdf`;
};

export const saveSaleInvoicePdf = async (
  sale,
  {
    fetchPdf,
    documentRef = globalThis.document,
    urlApi = globalThis.URL
  } = {}
) => {
    if (typeof fetchPdf !== "function") {
      throw new Error("Invoice PDF request is unavailable.");
    }
    const blob = await fetchPdf(sale._id);
  if (!blob || typeof blob.size !== "number" || blob.type !== "application/pdf") {
    throw new Error("The server returned an invalid invoice PDF.");
  }

  const filename = invoiceFilename(sale.saleNumber);
  let objectUrl;
  let link;
  try {
    objectUrl = urlApi.createObjectURL(blob);
    link = documentRef.createElement("a");
    link.href = objectUrl;
    link.download = filename;
    link.style.display = "none";
    documentRef.body.appendChild(link);
    link.click();
    return filename;
  } finally {
    link?.remove();
    if (objectUrl) urlApi.revokeObjectURL(objectUrl);
  }
};
