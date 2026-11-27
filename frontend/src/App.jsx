import { useMemo, useRef, useState } from "react";
import html2pdf from "html2pdf.js";
import "./style.css";

const initialInvoice = {
  companyName: "RIGHT CUT CNC WORKS",
  companyAddress: "Jagdamba Nagar, Rajasthan",
  companyGstin: "08DSWPM1871G1Z4",
  companyState: "Rajasthan",
  companyStateCode: "08",
  companyPhone: "9024942219",

  invoiceNumber: "RC/001",
  invoiceDate: new Date().toISOString().slice(0, 10),
  deliveryNote: "",

  buyerName: "",
  buyerAddress: "",
  buyerGstin: "",
  buyerState: "Rajasthan",
  buyerStateCode: "08",

  consigneeName: "",
  consigneeAddress: "",
  consigneeGstin: "",
  consigneeState: "Rajasthan",
  consigneeStateCode: "08",

  taxType: "CGST_SGST",
  cgstRate: 9,
  sgstRate: 9,
  igstRate: 18,
  roundOff: 0,

  bankName: "RIGHT CUT CNC WORKS",
  bankAccount: "",
  bankBranch: "JAGDAMBA NAGAR",
  bankIfsc: "HDFC0007731",

  declaration:
    "We declare that this invoice shows the actual price of the goods described and that all particulars are true and correct.",
};

const newItem = () => ({
  description: "",
  hsn: "",
  quantity: 1,
  rate: 0,
  unit: "Pcs",
});

function Field({ label, value, onChange, type = "text", ...props }) {
  return (
    <label className="field">
      <span>{label}</span>
      <input
        type={type}
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value)}
        {...props}
      />
    </label>
  );
}

function Section({ title, children }) {
  return (
    <section className="form-section">
      <h3>{title}</h3>
      <div className="form-grid">{children}</div>
    </section>
  );
}

function money(value) {
  return Number(value || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function App() {
  const [invoice, setInvoice] = useState(initialInvoice);
  const [items, setItems] = useState([newItem()]);
  const [generatingPdf, setGeneratingPdf] = useState(false);
  const [pdfError, setPdfError] = useState("");

  const invoiceRef = useRef(null);

  const update = (key, value) => {
    setInvoice((prev) => ({
      ...prev,
      [key]: value,
    }));
  };

  const updateItem = (index, key, value) => {
    setItems((prev) =>
      prev.map((item, i) => (i === index ? { ...item, [key]: value } : item)),
    );
  };

  const addItem = () => {
    setItems((prev) => [...prev, newItem()]);
  };

  const removeItem = (index) => {
    setItems((prev) => prev.filter((_, i) => i !== index));
  };

  const totals = useMemo(() => {
    const subtotal = items.reduce(
      (sum, item) => sum + Number(item.quantity || 0) * Number(item.rate || 0),
      0,
    );

    const cgst =
      invoice.taxType === "CGST_SGST"
        ? (subtotal * Number(invoice.cgstRate || 0)) / 100
        : 0;

    const sgst =
      invoice.taxType === "CGST_SGST"
        ? (subtotal * Number(invoice.sgstRate || 0)) / 100
        : 0;

    const igst =
      invoice.taxType === "IGST"
        ? (subtotal * Number(invoice.igstRate || 0)) / 100
        : 0;

    const roundOff = Number(invoice.roundOff || 0);

    return {
      subtotal,
      cgst,
      sgst,
      igst,
      roundOff,
      grandTotal: subtotal + cgst + sgst + igst + roundOff,
    };
  }, [items, invoice]);

  // Generate PDF directly in the browser. No backend required.
  const generatePdf = async () => {
    try {
      setGeneratingPdf(true);
      setPdfError("");

      if (!invoiceRef.current) {
        throw new Error("Invoice preview not found.");
      }

      const options = {
        margin: 0,
        filename: `Invoice-${invoice.invoiceNumber || "draft"}.pdf`,

        image: {
          type: "jpeg",
          quality: 0.98,
        },

        html2canvas: {
          scale: 2,
          useCORS: true,
          backgroundColor: "#ffffff",
          logging: false,
        },

        jsPDF: {
          unit: "mm",
          format: "a4",
          orientation: "portrait",
        },

        pagebreak: {
          mode: ["avoid-all"],
        },
      };

      await html2pdf().set(options).from(invoiceRef.current).save();
    } catch (error) {
      console.error("PDF error:", error);
      setPdfError(error.message || "PDF generation failed.");
    } finally {
      setGeneratingPdf(false);
    }
  };

  return (
    <main className="app">
      <header className="topbar">
        <div>
          <h1>RIGHT CUT CNC WORKS</h1>
          <p>GST Invoice Generator</p>
        </div>

        <span className="status">Editable Invoice</span>
      </header>

      <div className="workspace">
        {/* INVOICE EDITOR */}
        <div className="editor">
          <Section title="Company Details">
            <Field
              label="Company Name"
              value={invoice.companyName}
              onChange={(v) => update("companyName", v)}
            />

            <Field
              label="GSTIN / UIN"
              value={invoice.companyGstin}
              onChange={(v) => update("companyGstin", v)}
            />

            <Field
              label="Address"
              value={invoice.companyAddress}
              onChange={(v) => update("companyAddress", v)}
            />

            <Field
              label="Phone"
              value={invoice.companyPhone}
              onChange={(v) => update("companyPhone", v)}
            />

            <Field
              label="State"
              value={invoice.companyState}
              onChange={(v) => update("companyState", v)}
            />

            <Field
              label="State Code"
              value={invoice.companyStateCode}
              onChange={(v) => update("companyStateCode", v)}
            />
          </Section>

          <Section title="Invoice Details">
            <Field
              label="Invoice Number"
              value={invoice.invoiceNumber}
              onChange={(v) => update("invoiceNumber", v)}
            />

            <Field
              label="Invoice Date"
              type="date"
              value={invoice.invoiceDate}
              onChange={(v) => update("invoiceDate", v)}
            />

            <Field
              label="Delivery Note"
              value={invoice.deliveryNote}
              onChange={(v) => update("deliveryNote", v)}
            />
          </Section>

          <Section title="Buyer (Bill To)">
            <Field
              label="Buyer Name"
              value={invoice.buyerName}
              onChange={(v) => update("buyerName", v)}
            />

            <Field
              label="Buyer GSTIN"
              value={invoice.buyerGstin}
              onChange={(v) => update("buyerGstin", v)}
            />

            <Field
              label="Buyer Address"
              value={invoice.buyerAddress}
              onChange={(v) => update("buyerAddress", v)}
            />

            <Field
              label="Buyer State"
              value={invoice.buyerState}
              onChange={(v) => update("buyerState", v)}
            />

            <Field
              label="Buyer State Code"
              value={invoice.buyerStateCode}
              onChange={(v) => update("buyerStateCode", v)}
            />
          </Section>

          <Section title="Consignee (Ship To)">
            <Field
              label="Consignee Name"
              value={invoice.consigneeName}
              onChange={(v) => update("consigneeName", v)}
            />

            <Field
              label="Consignee GSTIN"
              value={invoice.consigneeGstin}
              onChange={(v) => update("consigneeGstin", v)}
            />

            <Field
              label="Consignee Address"
              value={invoice.consigneeAddress}
              onChange={(v) => update("consigneeAddress", v)}
            />

            <Field
              label="Consignee State"
              value={invoice.consigneeState}
              onChange={(v) => update("consigneeState", v)}
            />

            <Field
              label="Consignee State Code"
              value={invoice.consigneeStateCode}
              onChange={(v) => update("consigneeStateCode", v)}
            />
          </Section>

          <Section title="Products / Services">
            <div className="full-width">
              {items.map((item, index) => (
                <div className="item-editor" key={index}>
                  <div className="item-heading">
                    <strong>Item {index + 1}</strong>

                    {items.length > 1 && (
                      <button
                        type="button"
                        className="remove-btn"
                        onClick={() => removeItem(index)}
                      >
                        Remove
                      </button>
                    )}
                  </div>

                  <div className="form-grid">
                    <Field
                      label="Description"
                      value={item.description}
                      onChange={(v) => updateItem(index, "description", v)}
                    />

                    <Field
                      label="HSN / SAC"
                      value={item.hsn}
                      onChange={(v) => updateItem(index, "hsn", v)}
                    />

                    <Field
                      label="Quantity"
                      type="number"
                      min="0"
                      value={item.quantity}
                      onChange={(v) => updateItem(index, "quantity", v)}
                    />

                    <Field
                      label="Rate (₹)"
                      type="number"
                      min="0"
                      step="0.01"
                      value={item.rate}
                      onChange={(v) => updateItem(index, "rate", v)}
                    />

                    <Field
                      label="Unit"
                      value={item.unit}
                      onChange={(v) => updateItem(index, "unit", v)}
                    />
                  </div>

                  <p className="item-total">
                    Amount: ₹
                    {money(Number(item.quantity || 0) * Number(item.rate || 0))}
                  </p>
                </div>
              ))}

              <button type="button" className="add-btn" onClick={addItem}>
                + Add Product / Service
              </button>
            </div>
          </Section>

          <Section title="GST & Amount">
            <label className="field">
              <span>Tax Type</span>

              <select
                value={invoice.taxType}
                onChange={(e) => update("taxType", e.target.value)}
              >
                <option value="CGST_SGST">CGST + SGST</option>
                <option value="IGST">IGST</option>
              </select>
            </label>

            {invoice.taxType === "CGST_SGST" ? (
              <>
                <Field
                  label="CGST Rate (%)"
                  type="number"
                  value={invoice.cgstRate}
                  onChange={(v) => update("cgstRate", v)}
                />

                <Field
                  label="SGST Rate (%)"
                  type="number"
                  value={invoice.sgstRate}
                  onChange={(v) => update("sgstRate", v)}
                />
              </>
            ) : (
              <Field
                label="IGST Rate (%)"
                type="number"
                value={invoice.igstRate}
                onChange={(v) => update("igstRate", v)}
              />
            )}

            <Field
              label="Round Off (₹)"
              type="number"
              step="0.01"
              value={invoice.roundOff}
              onChange={(v) => update("roundOff", v)}
            />
          </Section>

          <Section title="Bank Details">
            <Field
              label="Bank Name"
              value={invoice.bankName}
              onChange={(v) => update("bankName", v)}
            />

            <Field
              label="Account Number"
              value={invoice.bankAccount}
              onChange={(v) => update("bankAccount", v)}
            />

            <Field
              label="Branch"
              value={invoice.bankBranch}
              onChange={(v) => update("bankBranch", v)}
            />

            <Field
              label="IFSC Code"
              value={invoice.bankIfsc}
              onChange={(v) => update("bankIfsc", v)}
            />

            <Field
              label="Declaration"
              value={invoice.declaration}
              onChange={(v) => update("declaration", v)}
            />
          </Section>
        </div>

        {/* LIVE INVOICE PREVIEW */}
        <aside className="preview">
          <div className="preview-header">
            <h2>Live Invoice Preview</h2>

            <button
              type="button"
              className="pdf-btn"
              onClick={generatePdf}
              disabled={generatingPdf}
            >
              {generatingPdf ? "Generating PDF..." : "Download PDF"}
            </button>
          </div>

          {pdfError && <p className="pdf-error">{pdfError}</p>}

          {/* This element is converted into the PDF */}
          <div className="invoice-paper" ref={invoiceRef}>
            <h2 className="invoice-title">INVOICE</h2>

            <div className="invoice-company">
              <h2>{invoice.companyName || "Company Name"}</h2>
              <p>{invoice.companyAddress}</p>
              <p>GSTIN: {invoice.companyGstin}</p>
              <p>
                State: {invoice.companyState} | Code: {invoice.companyStateCode}
              </p>
              <p>Phone: {invoice.companyPhone}</p>
            </div>

            <div className="invoice-meta">
              <div>
                <b>Invoice No.</b>
                <br />
                {invoice.invoiceNumber}
              </div>

              <div>
                <b>Dated</b>
                <br />
                {invoice.invoiceDate}
              </div>

              <div>
                <b>Delivery Note</b>
                <br />
                {invoice.deliveryNote}
              </div>
            </div>

            <div className="party-grid">
              <div>
                <b>Consignee (Ship to)</b>
                <p>{invoice.consigneeName}</p>
                <p>{invoice.consigneeAddress}</p>
                <p>GSTIN: {invoice.consigneeGstin}</p>
                <p>
                  State: {invoice.consigneeState} ({invoice.consigneeStateCode})
                </p>
              </div>

              <div>
                <b>Buyer (Bill to)</b>
                <p>{invoice.buyerName}</p>
                <p>{invoice.buyerAddress}</p>
                <p>GSTIN: {invoice.buyerGstin}</p>
                <p>
                  State: {invoice.buyerState} ({invoice.buyerStateCode})
                </p>
              </div>
            </div>

            <table className="invoice-table">
              <thead>
                <tr>
                  <th>Sl.</th>
                  <th>Description of Goods</th>
                  <th>HSN</th>
                  <th>Qty</th>
                  <th>Rate</th>
                  <th>Per</th>
                  <th>Amount</th>
                </tr>
              </thead>

              <tbody>
                {items.map((item, index) => (
                  <tr key={index}>
                    <td>{index + 1}</td>
                    <td>{item.description}</td>
                    <td>{item.hsn}</td>
                    <td>{item.quantity}</td>
                    <td>{money(item.rate)}</td>
                    <td>{item.unit}</td>
                    <td>
                      {money(
                        Number(item.quantity || 0) * Number(item.rate || 0),
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="tax-summary">
              <div>
                <span>Subtotal</span>
                <b>₹{money(totals.subtotal)}</b>
              </div>

              {invoice.taxType === "CGST_SGST" ? (
                <>
                  <div>
                    <span>CGST ({invoice.cgstRate}%)</span>
                    <b>₹{money(totals.cgst)}</b>
                  </div>

                  <div>
                    <span>SGST ({invoice.sgstRate}%)</span>
                    <b>₹{money(totals.sgst)}</b>
                  </div>
                </>
              ) : (
                <div>
                  <span>IGST ({invoice.igstRate}%)</span>
                  <b>₹{money(totals.igst)}</b>
                </div>
              )}

              <div>
                <span>Round Off</span>
                <b>₹{money(totals.roundOff)}</b>
              </div>

              <div className="grand-total">
                <span>Grand Total</span>
                <b>₹{money(totals.grandTotal)}</b>
              </div>
            </div>

            <div className="bank-preview">
              <b>Bank Details</b>
              <p>Bank: {invoice.bankName}</p>
              <p>A/c No.: {invoice.bankAccount}</p>
              <p>Branch: {invoice.bankBranch}</p>
              <p>IFSC: {invoice.bankIfsc}</p>
            </div>

            <div className="declaration-preview">{invoice.declaration}</div>

            <div className="signature">
              <b>For {invoice.companyName}</b>
              <span>Authorised Signatory</span>
            </div>

            <p className="computer-generated">
              This is a Computer-Generated Invoice
            </p>
          </div>

          <p className="preview-note">
            Your invoice preview updates automatically. Download your PDF
            whenever ready.
          </p>
        </aside>
      </div>
    </main>
  );
}

export default App;
