import test from "node:test";
import assert from "node:assert/strict";
import { saveSaleInvoicePdf } from "../src/utils/saleInvoiceDownload.js";

test("downloads the sale invoice as a sanitized PDF filename and revokes its object URL", async () => {
  const events = [];
  const link = {
    style: {},
    click: () => events.push("clicked"),
    remove: () => events.push("removed")
  };
  const blob = new Blob(["pdf"], { type: "application/pdf" });
  const filename = await saveSaleInvoicePdf(
    { _id: "sale-id", saleNumber: "SALE/2026 001" },
    {
      fetchPdf: async (saleId) => {
        assert.equal(saleId, "sale-id");
        return blob;
      },
      documentRef: {
        createElement: (tag) => {
          assert.equal(tag, "a");
          return link;
        },
        body: { appendChild: (element) => events.push(element.download) }
      },
      urlApi: {
        createObjectURL: (value) => {
          assert.equal(value, blob);
          events.push("blob-url");
          return "blob:test-url";
        },
        revokeObjectURL: (value) => events.push(`revoked:${value}`)
      }
    }
  );

  assert.equal(filename, "Invoice-SALE_2026_001.pdf");
  assert.equal(link.href, "blob:test-url");
  assert.equal(link.download, filename);
  assert.deepEqual(events, [
    "blob-url",
    filename,
    "clicked",
    "removed",
    "revoked:blob:test-url"
  ]);
});

test("rejects a non-PDF response without creating a download link", async () => {
  await assert.rejects(
    saveSaleInvoicePdf(
      { _id: "sale-id", saleNumber: "SALE-1" },
      {
        fetchPdf: async () => new Blob(["not pdf"], { type: "text/plain" }),
        documentRef: {
          createElement: () => {
            throw new Error("link should not be created");
          }
        },
        urlApi: { createObjectURL: () => "unused" }
      }
    ),
    /invalid invoice PDF/
  );
});
