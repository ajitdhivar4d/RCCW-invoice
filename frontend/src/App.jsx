import { useMemo, useRef, useState } from "react";
import { supabase } from "./lib/supabase";
import html2pdf from "html2pdf.js";
import { PDFDocument } from "pdf-lib";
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
  bankAccount: "50200100695176",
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
  // INVOICE STATE
  const [invoice, setInvoice] = useState(initialInvoice);
  const [items, setItems] = useState([newItem()]);
  const [generatingPdf, setGeneratingPdf] = useState(false);
  const [pdfError, setPdfError] = useState("");

  // INVOICE HISTORY STATE
  const [activeView, setActiveView] = useState("create");
  const [invoiceHistory, setInvoiceHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [historySearch, setHistorySearch] = useState("");

  // PDF SELECTION AND MERGE STATE
  const [selectedInvoiceIds, setSelectedInvoiceIds] = useState([]);
  const [mergingPdf, setMergingPdf] = useState(false);

  // PDF VIEW STATE
  const [viewingInvoiceId, setViewingInvoiceId] = useState(null);

  // WHATSAPP STATE
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [sharePhone, setSharePhone] = useState("");
  const [savedWhatsappNumbers, setSavedWhatsappNumbers] = useState([]);
  const [shareTarget, setShareTarget] = useState(null);
  const [sharingInvoice, setSharingInvoice] = useState(false);
  const [shareError, setShareError] = useState("");

  const invoiceRef = useRef(null);

  // UPDATE INVOICE FIELD
  const update = (key, value) => {
    setInvoice((prev) => ({
      ...prev,
      [key]: value,
    }));
  };

  // UPDATE PRODUCT
  const updateItem = (index, key, value) => {
    setItems((prev) =>
      prev.map((item, i) => (i === index ? { ...item, [key]: value } : item)),
    );
  };

  // ADD PRODUCT
  const addItem = () => {
    setItems((prev) => [...prev, newItem()]);
  };

  // REMOVE PRODUCT
  const removeItem = (index) => {
    setItems((prev) => prev.filter((_, i) => i !== index));
  };

  // CALCULATE GST AND TOTALS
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

  // CREATE PDF BLOB WITHOUT DOWNLOADING
  const createInvoicePdfBlob = async () => {
    if (!invoiceRef.current) {
      throw new Error("Invoice preview not found.");
    }

    const options = {
      margin: 0,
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

    return html2pdf()
      .set(options)
      .from(invoiceRef.current)
      .toPdf()
      .get("pdf")
      .then((pdf) => pdf.output("blob"));
  };

  // UPLOAD NEW INVOICE PDF AND SAVE DATABASE RECORD
  const saveNewInvoicePdf = async (pdfBlob) => {
    const safeInvoiceNumber = (invoice.invoiceNumber || "draft").replace(
      /[^a-zA-Z0-9-_]/g,
      "_",
    );

    const filename = `Invoice-${safeInvoiceNumber}-${Date.now()}.pdf`;

    const { error: uploadError } = await supabase.storage
      .from("invoice-pdfs")
      .upload(filename, pdfBlob, {
        contentType: "application/pdf",
        upsert: false,
      });

    if (uploadError) {
      throw new Error(`PDF upload failed: ${uploadError.message}`);
    }

    const { data: savedInvoice, error: databaseError } = await supabase
      .from("invoices")
      .insert({
        invoice_number: invoice.invoiceNumber || "Draft",
        invoice_date: invoice.invoiceDate || null,
        customer_name: invoice.buyerName || "",
        total_amount: Number(totals.grandTotal) || 0,
        storage_path: filename,
      })
      .select()
      .single();

    if (databaseError) {
      throw new Error(
        `PDF uploaded, but invoice history could not be saved: ${databaseError.message}`,
      );
    }

    return savedInvoice;
  };

  // GENERATE PDF + DOWNLOAD + SUPABASE CLOUD UPLOAD
  const generatePdf = async () => {
    try {
      setGeneratingPdf(true);
      setPdfError("");

      const pdfBlob = await createInvoicePdfBlob();

      const safeInvoiceNumber = (invoice.invoiceNumber || "draft").replace(
        /[^a-zA-Z0-9-_]/g,
        "_",
      );

      const filename = `Invoice-${safeInvoiceNumber}-${Date.now()}.pdf`;

      // DOWNLOAD PDF LOCALLY
      const downloadUrl = URL.createObjectURL(pdfBlob);
      const link = document.createElement("a");

      link.href = downloadUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();

      setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);

      // UPLOAD PDF TO SUPABASE STORAGE
      const { error: uploadError } = await supabase.storage
        .from("invoice-pdfs")
        .upload(filename, pdfBlob, {
          contentType: "application/pdf",
          upsert: false,
        });

      if (uploadError) {
        throw new Error(
          `PDF downloaded, but cloud upload failed: ${uploadError.message}`,
        );
      }

      // SAVE INVOICE INFORMATION IN SUPABASE DATABASE
      const { error: databaseError } = await supabase.from("invoices").insert({
        invoice_number: invoice.invoiceNumber || "Draft",
        invoice_date: invoice.invoiceDate || null,
        customer_name: invoice.buyerName || "",
        total_amount: Number(totals.grandTotal) || 0,
        storage_path: filename,
      });

      if (databaseError) {
        throw new Error(
          `PDF uploaded, but invoice history could not be saved: ${databaseError.message}`,
        );
      }

      console.log("Invoice downloaded and saved successfully.");
    } catch (error) {
      console.error("PDF error:", error);
      setPdfError(error.message || "PDF generation failed.");
    } finally {
      setGeneratingPdf(false);
    }
  };

  // LOAD INVOICE HISTORY FROM SUPABASE
  const loadInvoiceHistory = async () => {
    try {
      setHistoryLoading(true);
      setHistoryError("");

      const { data, error } = await supabase
        .from("invoices")
        .select("*")
        .order("created_at", { ascending: false });

      if (error) throw error;

      const { data: files, error: storageError } = await supabase.storage
        .from("invoice-pdfs")
        .list("", { limit: 1000 });

      if (storageError) throw storageError;

      const existingFiles = new Set((files || []).map((file) => file.name));

      const updatedHistory = (data || []).map((record) => ({
        ...record,
        pdfExists: existingFiles.has(record.storage_path),
      }));

      setInvoiceHistory(updatedHistory);

      const availableIds = updatedHistory
        .filter((record) => record.pdfExists)
        .map((record) => record.id);

      setSelectedInvoiceIds((previous) =>
        previous.filter((id) => availableIds.includes(id)),
      );
    } catch (error) {
      console.error("Invoice history error:", error);
      setHistoryError(error.message || "Could not load invoice history.");
    } finally {
      setHistoryLoading(false);
    }
  };

  // VIEW A SAVED PDF IN A NEW BROWSER TAB
  const viewSavedInvoice = async (record) => {
    // Open a blank tab immediately so the browser does not block the popup.
    const pdfWindow = window.open("about:blank", "_blank");

    if (!pdfWindow) {
      setHistoryError(
        "Your browser blocked the PDF tab. Please allow pop-ups for this website and try again.",
      );
      return;
    }

    try {
      setViewingInvoiceId(record.id);
      setHistoryError("");

      pdfWindow.document.title = "Loading invoice PDF...";
      pdfWindow.document.body.innerHTML =
        '<p style="font-family:Arial,sans-serif;padding:24px">Loading invoice PDF...</p>';

      // DOWNLOAD PDF DATA FROM SUPABASE STORAGE
      const { data, error } = await supabase.storage
        .from("invoice-pdfs")
        .download(record.storage_path);

      if (error) throw error;

      if (!data) {
        throw new Error("PDF file is missing from Supabase Storage.");
      }

      // CREATE TEMPORARY URL FOR PDF VIEWING
      const pdfUrl = URL.createObjectURL(data);

      // OPEN PDF IN THE NEW TAB
      pdfWindow.location.href = pdfUrl;

      // Keep the URL available while the PDF viewer is open.
      // It is automatically released when the page is closed.
      const releaseUrl = () => URL.revokeObjectURL(pdfUrl);
      pdfWindow.addEventListener("beforeunload", releaseUrl, { once: true });
    } catch (error) {
      console.error("Invoice view error:", error);

      pdfWindow.close();

      setHistoryError(error.message || "Could not open this invoice PDF.");

      loadInvoiceHistory();
    } finally {
      setViewingInvoiceId(null);
    }
  };

  // DOWNLOAD A PREVIOUSLY SAVED PDF
  const downloadSavedInvoice = async (record) => {
    try {
      setHistoryError("");

      const { data, error } = await supabase.storage
        .from("invoice-pdfs")
        .download(record.storage_path);

      if (error) throw error;

      if (!data) {
        throw new Error("PDF file is missing from Supabase Storage.");
      }

      const url = URL.createObjectURL(data);
      const link = document.createElement("a");

      link.href = url;
      link.download = `Invoice-${String(
        record.invoice_number || "saved",
      ).replace(/[^a-zA-Z0-9-_]/g, "_")}.pdf`;

      document.body.appendChild(link);
      link.click();
      link.remove();

      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      console.error("Invoice download error:", error);
      setHistoryError(
        "PDF is missing or unavailable. You can delete this invoice record.",
      );

      loadInvoiceHistory();
    }
  };

  // MERGE SELECTED INVOICES INTO ONE PDF
  const mergeSelectedInvoices = async () => {
    try {
      setMergingPdf(true);
      setHistoryError("");

      const selectedRecords = invoiceHistory.filter(
        (record) =>
          selectedInvoiceIds.includes(record.id) && record.pdfExists === true,
      );

      if (selectedRecords.length === 0) {
        throw new Error("Please select at least one available PDF.");
      }

      const mergedPdf = await PDFDocument.create();

      for (const record of selectedRecords) {
        const { data, error } = await supabase.storage
          .from("invoice-pdfs")
          .download(record.storage_path);

        if (error || !data) {
          throw new Error(
            `Could not download invoice ${record.invoice_number || ""}. ${
              error?.message || ""
            }`,
          );
        }

        const pdfBytes = await data.arrayBuffer();
        const sourcePdf = await PDFDocument.load(pdfBytes);

        const copiedPages = await mergedPdf.copyPages(
          sourcePdf,
          sourcePdf.getPageIndices(),
        );

        copiedPages.forEach((page) => mergedPdf.addPage(page));
      }

      if (mergedPdf.getPageCount() === 0) {
        throw new Error("The selected PDFs do not contain any pages.");
      }

      const mergedBytes = await mergedPdf.save();

      const blob = new Blob([mergedBytes], {
        type: "application/pdf",
      });

      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");

      link.href = url;
      link.download = `RCCW-Combined-Invoices-${Date.now()}.pdf`;

      document.body.appendChild(link);
      link.click();
      link.remove();

      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      console.error("Merge PDF error:", error);
      setHistoryError(error.message || "Could not merge selected PDFs.");
    } finally {
      setMergingPdf(false);
    }
  };

  // SELECT ALL AVAILABLE INVOICES
  const selectAllInvoices = () => {
    const ids = invoiceHistory
      .filter((record) => record.pdfExists === true)
      .map((record) => record.id);

    setSelectedInvoiceIds(ids);
  };

  // CLEAR SELECTION
  const clearSelection = () => {
    setSelectedInvoiceIds([]);
  };

  // SELECT OR DESELECT ONE INVOICE
  const toggleInvoiceSelection = (recordId, checked) => {
    setSelectedInvoiceIds((previous) =>
      checked
        ? previous.includes(recordId)
          ? previous
          : [...previous, recordId]
        : previous.filter((id) => id !== recordId),
    );
  };

  // DELETE INVOICE RECORD AND ITS PDF
  const deleteSavedInvoice = async (record) => {
    const confirmed = window.confirm(
      `Delete invoice ${record.invoice_number || ""}? This will permanently delete its PDF too.`,
    );

    if (!confirmed) return;

    try {
      setHistoryError("");

      const { error: storageError } = await supabase.storage
        .from("invoice-pdfs")
        .remove([record.storage_path]);

      if (storageError) throw storageError;

      const { error: databaseError } = await supabase
        .from("invoices")
        .delete()
        .eq("id", record.id);

      if (databaseError) throw databaseError;

      setInvoiceHistory((previous) =>
        previous.filter((item) => item.id !== record.id),
      );

      setSelectedInvoiceIds((previous) =>
        previous.filter((id) => id !== record.id),
      );
    } catch (error) {
      console.error("Invoice delete error:", error);
      setHistoryError(error.message || "Could not delete this invoice.");
    }
  };

  // LOAD REMEMBERED WHATSAPP NUMBERS
  const loadWhatsappNumbers = async () => {
    const { data, error } = await supabase
      .from("whatsapp_contacts")
      .select("phone")
      .order("last_used_at", { ascending: false });

    if (error) {
      console.error("WhatsApp contacts error:", error);
      setShareError("Could not load saved WhatsApp numbers.");
      return;
    }

    setSavedWhatsappNumbers(data || []);
  };

  // OPEN SHARE POPUP FOR NEW INVOICE
  const openNewInvoiceShare = () => {
    setShareTarget(null);
    setSharePhone("");
    setShareError("");
    setShareModalOpen(true);
    loadWhatsappNumbers();
  };

  // OPEN SHARE POPUP FOR OLD INVOICE
  const openHistoryInvoiceShare = (record) => {
    setShareTarget(record);
    setSharePhone("");
    setShareError("");
    setShareModalOpen(true);
    loadWhatsappNumbers();
  };

  // REMEMBER WHATSAPP NUMBER
  const rememberWhatsappNumber = async (phone) => {
    const { error } = await supabase.from("whatsapp_contacts").upsert(
      {
        phone,
        last_used_at: new Date().toISOString(),
      },
      {
        onConflict: "phone",
      },
    );

    if (error) throw error;
  };

  // SHARE INVOICE THROUGH WHATSAPP
  const handleWhatsAppShare = async () => {
    try {
      setSharingInvoice(true);
      setShareError("");

      const phone = sharePhone.replace(/\D/g, "");

      if (!/^\d{10,15}$/.test(phone)) {
        throw new Error(
          "Enter a valid WhatsApp number with country code, e.g. 919876543210.",
        );
      }

      let pdfBlob;
      let invoiceRecord;

      if (shareTarget) {
        // GET EXISTING INVOICE PDF
        const { data, error } = await supabase.storage
          .from("invoice-pdfs")
          .download(shareTarget.storage_path);

        if (error || !data) {
          throw new Error("Could not retrieve the saved invoice PDF.");
        }

        pdfBlob = data;
        invoiceRecord = shareTarget;
      } else {
        // GENERATE NEW PDF WITHOUT CLICKING DOWNLOAD
        pdfBlob = await createInvoicePdfBlob();

        // SAVE NEW PDF AND INVOICE RECORD
        invoiceRecord = await saveNewInvoicePdf(pdfBlob);
      }

      // REMEMBER NUMBER
      await rememberWhatsappNumber(phone);

      // SAVE SHARE ATTEMPT
      const { error: shareError } = await supabase
        .from("invoice_shares")
        .insert({
          invoice_id: invoiceRecord.id,
          whatsapp_number: phone,
          share_status: "initiated",
        });

      if (shareError) throw shareError;

      const message = `Hello, please find your invoice from RIGHT CUT CNC WORKS.

Invoice No: ${invoiceRecord.invoice_number || ""}
Amount: ₹${money(invoiceRecord.total_amount)}

Thank you for your business!`;

      const safeNumber = String(
        invoiceRecord.invoice_number || "saved",
      ).replace(/[^a-zA-Z0-9-_]/g, "_");

      const file = new File([pdfBlob], `Invoice-${safeNumber}.pdf`, {
        type: "application/pdf",
      });

      // SHARE PDF THROUGH NATIVE DEVICE SHARE SHEET WHEN SUPPORTED
      if (
        navigator.share &&
        navigator.canShare &&
        navigator.canShare({ files: [file] })
      ) {
        await navigator.share({
          title: "Right Cut CNC Works Invoice",
          text: message,
          files: [file],
        });
      } else {
        // FALLBACK FOR BROWSERS WITHOUT FILE SHARING
        // DOWNLOAD PDF AND OPEN WHATSAPP WITH MESSAGE
        const url = URL.createObjectURL(pdfBlob);
        const link = document.createElement("a");

        link.href = url;
        link.download = file.name;

        document.body.appendChild(link);
        link.click();
        link.remove();

        setTimeout(() => URL.revokeObjectURL(url), 3000);

        const whatsappUrl = `https://wa.me/${phone}?text=${encodeURIComponent(
          message,
        )}`;

        window.location.href = whatsappUrl;
      }

      setShareModalOpen(false);
      setSharePhone("");

      await loadWhatsappNumbers();

      if (!shareTarget) {
        setPdfError("");
      }

      if (activeView === "history") {
        await loadInvoiceHistory();
      }
    } catch (error) {
      if (error.name === "AbortError") {
        return;
      }

      console.error("WhatsApp share error:", error);
      setShareError(error.message || "Could not prepare WhatsApp sharing.");
    } finally {
      setSharingInvoice(false);
    }
  };

  // SEARCH FILTER
  const filteredInvoiceHistory = invoiceHistory.filter((record) => {
    const search = historySearch.trim().toLowerCase();

    if (!search) return true;

    return (
      String(record.invoice_number || "")
        .toLowerCase()
        .includes(search) ||
      String(record.customer_name || "")
        .toLowerCase()
        .includes(search)
    );
  });

  // AVAILABLE RECORDS IN CURRENT SEARCH RESULTS
  const visibleAvailableRecords = filteredInvoiceHistory.filter(
    (record) => record.pdfExists === true,
  );

  const allVisibleSelected =
    visibleAvailableRecords.length > 0 &&
    visibleAvailableRecords.every((record) =>
      selectedInvoiceIds.includes(record.id),
    );

  // SELECT / DESELECT ALL VISIBLE SEARCH RESULTS
  const toggleVisibleSelection = (checked) => {
    const visibleIds = visibleAvailableRecords.map((record) => record.id);

    setSelectedInvoiceIds((previous) => {
      if (checked) {
        return [...new Set([...previous, ...visibleIds])];
      }

      return previous.filter((id) => !visibleIds.includes(id));
    });
  };

  return (
    <main className="app">
      <style>{`
        .topbar > div:last-child {
          flex-wrap: wrap;
        }

        .topbar button.active {
          background: #222;
          color: #fff;
        }

        .history-page {
          max-width: 1400px;
          margin: 28px auto;
          padding: 24px;
          background: #fff;
          border: 1px solid #e5e7eb;
          border-radius: 12px;
        }

        .history-heading {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 16px;
          margin-bottom: 20px;
        }

        .history-heading h2 {
          margin: 0 0 6px;
          color: #222;
        }

        .history-heading p {
          margin: 0;
          color: #6b7280;
        }

        .history-toolbar {
          display: flex;
          gap: 8px;
          flex-wrap: wrap;
        }

        .history-search {
          width: 100%;
          max-width: 420px;
          box-sizing: border-box;
          padding: 12px 14px;
          margin: 0 0 20px;
          border: 1px solid #d1d5db;
          border-radius: 8px;
          font: inherit;
        }

        .history-table-wrap {
          width: 100%;
          overflow-x: auto;
        }

        .history-table {
          width: 100%;
          border-collapse: collapse;
          min-width: 900px;
        }

        .history-table th,
        .history-table td {
          padding: 13px 12px;
          border-bottom: 1px solid #e5e7eb;
          text-align: left;
          white-space: nowrap;
        }

        .history-table th {
          background: #f8fafc;
          color: #374151;
          font-size: 13px;
        }

        .history-table td {
          color: #374151;
          font-size: 14px;
        }

        .history-table input[type="checkbox"] {
          width: 17px;
          height: 17px;
          cursor: pointer;
          accent-color: #222;
        }

        .history-actions {
          display: flex;
          gap: 8px;
        }

        .history-actions button,
        .history-toolbar button {
          padding: 9px 13px;
          border: 1px solid #d1d5db;
          border-radius: 6px;
          background: #fff;
          cursor: pointer;
        }

        .history-toolbar button:disabled,
        .history-actions button:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }

        .history-toolbar .merge-button {
          background: #222;
          color: #fff;
          border-color: #222;
        }

        .history-actions .history-delete {
          color: #b91c1c;
          border-color: #fecaca;
        }

        .history-empty {
          padding: 50px 20px;
          text-align: center;
          color: #6b7280;
          background: #f9fafb;
          border-radius: 8px;
        }

        .history-empty h3 {
          margin: 0 0 8px;
          color: #374151;
        }

        .whatsapp-share-button {
          background: #168a45 !important;
          color: #fff !important;
          border: 1px solid #168a45 !important;
        }

        .view-pdf-button {
          background: #2563eb !important;
          color: #fff !important;
          border: 1px solid #2563eb !important;
        }

        .share-modal-overlay {
          position: fixed;
          inset: 0;
          background: rgba(0,0,0,0.55);
          display: flex;
          align-items: center;
          justify-content: center;
          z-index: 9999;
          padding: 16px;
        }

        .share-modal {
          background: #fff;
          padding: 24px;
          border-radius: 12px;
          width: 100%;
          max-width: 400px;
          box-shadow: 0 10px 35px rgba(0,0,0,0.2);
        }

        .share-modal h2 {
          margin-top: 0;
          color: #222;
        }

        .share-modal .field {
          display: flex;
          flex-direction: column;
          gap: 7px;
        }

        .share-modal .field input {
          box-sizing: border-box;
          width: 100%;
          padding: 12px;
          border: 1px solid #d1d5db;
          border-radius: 7px;
          font: inherit;
        }

        .saved-number-list {
          display: flex;
          flex-direction: column;
          gap: 8px;
          margin-top: 10px;
          max-height: 150px;
          overflow-y: auto;
        }

        .saved-number-list button {
          padding: 10px;
          text-align: left;
          border: 1px solid #ddd;
          border-radius: 6px;
          background: #fff;
          cursor: pointer;
        }

        .saved-number-list button.selected {
          background: #e8f5e9;
          border-color: #168a45;
        }

        .share-modal-actions {
          display: flex;
          gap: 10px;
          margin-top: 22px;
        }

        .share-modal-actions button {
          flex: 1;
          padding: 11px;
          border-radius: 6px;
          cursor: pointer;
        }

        .share-cancel-button {
          border: 1px solid #ddd;
          background: #fff;
        }

        .share-submit-button {
          border: none;
          background: #168a45;
          color: #fff;
        }

        .share-modal-actions button:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }

        @media (max-width: 700px) {
          .history-page {
            margin: 14px;
            padding: 16px;
          }

          .history-heading {
            align-items: flex-start;
            flex-direction: column;
          }

          .history-toolbar {
            width: 100%;
          }

          .topbar {
            gap: 14px;
            align-items: flex-start;
            flex-direction: column;
          }
        }
      `}</style>

      <header className="topbar">
        <div>
          <h1>RIGHT CUT CNC WORKS</h1>
          <p>GST Invoice Generator</p>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
          }}
        >
          <button
            type="button"
            className={activeView === "create" ? "active" : ""}
            onClick={() => setActiveView("create")}
          >
            Create Invoice
          </button>

          <button
            type="button"
            className={activeView === "history" ? "active" : ""}
            onClick={() => {
              setActiveView("history");
              loadInvoiceHistory();
            }}
          >
            Invoice History
          </button>
        </div>
      </header>

      {/* INVOICE HISTORY PAGE */}
      {activeView === "history" ? (
        <section className="history-page">
          <div className="history-heading">
            <div>
              <h2>Invoice History</h2>
              <p>All PDFs saved in your Supabase account</p>
            </div>

            <div className="history-toolbar">
              <button
                type="button"
                onClick={selectAllInvoices}
                disabled={
                  historyLoading ||
                  invoiceHistory.every((record) => record.pdfExists !== true)
                }
              >
                Select All
              </button>

              <button
                type="button"
                className="merge-button"
                onClick={mergeSelectedInvoices}
                disabled={
                  selectedInvoiceIds.length === 0 ||
                  historyLoading ||
                  mergingPdf
                }
              >
                {mergingPdf
                  ? "Merging PDFs..."
                  : `Merge & Download (${selectedInvoiceIds.length})`}
              </button>

              <button
                type="button"
                onClick={clearSelection}
                disabled={selectedInvoiceIds.length === 0}
              >
                Clear Selection
              </button>

              <button
                type="button"
                onClick={loadInvoiceHistory}
                disabled={historyLoading || mergingPdf}
              >
                {historyLoading ? "Refreshing..." : "Refresh"}
              </button>
            </div>
          </div>

          <input
            type="search"
            className="history-search"
            placeholder="Search invoice number or customer..."
            value={historySearch}
            onChange={(event) => setHistorySearch(event.target.value)}
          />

          {historyError && <p className="pdf-error">{historyError}</p>}

          {historyLoading ? (
            <p>Loading invoices...</p>
          ) : filteredInvoiceHistory.length === 0 ? (
            <div className="history-empty">
              <h3>No invoices found</h3>
              <p>
                {invoiceHistory.length === 0
                  ? "Generate an invoice and it will appear here after it is saved to the cloud."
                  : "Try another invoice number or customer name."}
              </p>
            </div>
          ) : (
            <div className="history-table-wrap">
              <table className="history-table">
                <thead>
                  <tr>
                    <th>
                      <input
                        type="checkbox"
                        checked={allVisibleSelected}
                        onChange={(event) =>
                          toggleVisibleSelection(event.target.checked)
                        }
                        disabled={visibleAvailableRecords.length === 0}
                        title="Select or deselect visible available PDFs"
                      />
                    </th>
                    <th>Invoice No.</th>
                    <th>Date</th>
                    <th>Customer</th>
                    <th>Total Amount</th>
                    <th>Saved On</th>
                    <th>Actions</th>
                  </tr>
                </thead>

                <tbody>
                  {filteredInvoiceHistory.map((record) => (
                    <tr key={record.id}>
                      <td>
                        <input
                          type="checkbox"
                          checked={selectedInvoiceIds.includes(record.id)}
                          disabled={record.pdfExists !== true || mergingPdf}
                          onChange={(event) =>
                            toggleInvoiceSelection(
                              record.id,
                              event.target.checked,
                            )
                          }
                          title={
                            record.pdfExists !== true
                              ? "PDF file is missing"
                              : "Select invoice for merging"
                          }
                        />
                      </td>

                      <td>{record.invoice_number || "—"}</td>
                      <td>{record.invoice_date || "—"}</td>
                      <td>{record.customer_name || "—"}</td>
                      <td>₹{money(record.total_amount)}</td>
                      <td>
                        {record.created_at
                          ? new Date(record.created_at).toLocaleDateString(
                              "en-IN",
                            )
                          : "—"}
                      </td>

                      <td className="history-actions">
                        {/* NEW VIEW PDF BUTTON */}
                        <button
                          type="button"
                          className="view-pdf-button"
                          onClick={() => viewSavedInvoice(record)}
                          disabled={
                            record.pdfExists !== true ||
                            mergingPdf ||
                            viewingInvoiceId !== null
                          }
                          title="Open invoice PDF in a new tab"
                        >
                          {viewingInvoiceId === record.id
                            ? "Opening..."
                            : "View PDF"}
                        </button>

                        <button
                          type="button"
                          className="whatsapp-share-button"
                          onClick={() => openHistoryInvoiceShare(record)}
                          disabled={record.pdfExists !== true || mergingPdf}
                        >
                          WhatsApp
                        </button>

                        <button
                          type="button"
                          onClick={() => downloadSavedInvoice(record)}
                          disabled={record.pdfExists !== true || mergingPdf}
                          title={
                            record.pdfExists !== true
                              ? "PDF file is missing"
                              : "Download invoice PDF"
                          }
                        >
                          {record.pdfExists !== true
                            ? "PDF Missing"
                            : "Download"}
                        </button>

                        <button
                          type="button"
                          className="history-delete"
                          onClick={() => deleteSavedInvoice(record)}
                          disabled={mergingPdf}
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : (
        /* CREATE INVOICE PAGE */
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
                      {money(
                        Number(item.quantity || 0) * Number(item.rate || 0),
                      )}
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

              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="whatsapp-share-button"
                  onClick={openNewInvoiceShare}
                  disabled={generatingPdf || sharingInvoice}
                >
                  Share WhatsApp
                </button>

                <button
                  type="button"
                  className="pdf-btn"
                  onClick={generatePdf}
                  disabled={generatingPdf || sharingInvoice}
                >
                  {generatingPdf ? "Generating PDF..." : "Download PDF"}
                </button>
              </div>
            </div>

            {pdfError && <p className="pdf-error">{pdfError}</p>}

            {/* THIS ELEMENT IS CONVERTED INTO THE PDF */}
            <div className="invoice-paper" ref={invoiceRef}>
              <h2 className="invoice-title">INVOICE</h2>

              <div className="invoice-company">
                <h2>{invoice.companyName || "Company Name"}</h2>
                <p>{invoice.companyAddress}</p>
                <p>GSTIN: {invoice.companyGstin}</p>
                <p>
                  State: {invoice.companyState} | Code:{" "}
                  {invoice.companyStateCode}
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
                    State: {invoice.consigneeState} (
                    {invoice.consigneeStateCode})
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
      )}

      {/* WHATSAPP SHARE POPUP */}
      {shareModalOpen && (
        <div
          className="share-modal-overlay"
          onClick={(event) => {
            if (event.target === event.currentTarget && !sharingInvoice) {
              setShareModalOpen(false);
            }
          }}
        >
          <div className="share-modal">
            <h2>Share on WhatsApp</h2>

            <label className="field">
              <span>WhatsApp Number (with country code)</span>
              <input
                type="tel"
                placeholder="Example: 919876543210"
                value={sharePhone}
                onChange={(event) => setSharePhone(event.target.value)}
                autoFocus
              />
            </label>

            {savedWhatsappNumbers.length > 0 && (
              <div style={{ marginTop: 16 }}>
                <strong>Previously Used Numbers</strong>

                <div className="saved-number-list">
                  {savedWhatsappNumbers.map((contact) => (
                    <button
                      key={contact.phone}
                      type="button"
                      className={sharePhone === contact.phone ? "selected" : ""}
                      onClick={() => setSharePhone(contact.phone)}
                    >
                      {contact.phone}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {shareError && (
              <p className="pdf-error" style={{ marginTop: 12 }}>
                {shareError}
              </p>
            )}

            <div className="share-modal-actions">
              <button
                type="button"
                className="share-cancel-button"
                onClick={() => setShareModalOpen(false)}
                disabled={sharingInvoice}
              >
                Cancel
              </button>

              <button
                type="button"
                className="share-submit-button"
                onClick={handleWhatsAppShare}
                disabled={sharingInvoice || !sharePhone.trim()}
              >
                {sharingInvoice ? "Preparing..." : "Share WhatsApp"}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

export default App;
