import React, { useState, useEffect } from "react";
import { usePOS } from "../context/POSContext";
import { 
  FileText, 
  Search, 
  Clock, 
  CheckCircle, 
  AlertCircle, 
  Edit3, 
  Printer, 
  Trash2, 
  Store, 
  Phone, 
  Calendar, 
  CreditCard,
  X,
  Filter,
  ChevronLeft,
  ChevronRight,
  Truck,
  BarChart3,
  FileSpreadsheet,
  Building2
} from "lucide-react";
import { formatCurrency, formatDate } from "../utils/formatters";
import DateRangePicker from "./DateRangePicker";
import OrdersReportModal from "./OrdersReportModal";

const formatAddress = (addr) => {
  if (!addr) return "";
  if (typeof addr === "string") return addr.trim();
  const parts = [
    addr.address?.trim(),
    addr.city?.trim(),
    addr.state?.trim(),
    addr.pincode?.trim() ? (addr.pincode.trim().startsWith("-") ? addr.pincode.trim() : `- ${addr.pincode.trim()}`) : ""
  ].filter(Boolean);
  return parts.join(", ");
};

export default function DraftsAndOrders({ onResumeDraft, onViewInvoice }) {
  const { 
    orders, 
    customers = [],
    businesses = [],
    BUSINESS_INFO = {},
    deleteOrder, 
    markOrderPaymentStatus,
    recordOrderPayment,
    courierPartners = [],
    updateOrderShippingDetails,
    showConfirmModal
  } = usePOS();

  // Reports Generator Modal State
  const [showReportModal, setShowReportModal] = useState(false);

  // Dispatch & Courier Tracking Edit State
  const [shippingModalOrder, setShippingModalOrder] = useState(null);
  const [shippingForm, setShippingForm] = useState({
    courierCompany: "",
    isCustomCourier: false,
    customCourierName: "",
    trackingId: "",
    dispatchDate: "",
    shippingCharges: 0,
    shippingNotes: ""
  });
  const [shippingError, setShippingError] = useState("");
  const [shippingSaving, setShippingSaving] = useState(false);

  // Partial & Full Credit Payment Collection Modal State
  const [paymentModalOrder, setPaymentModalOrder] = useState(null);
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentError, setPaymentError] = useState("");
  const [paymentSaving, setPaymentSaving] = useState(false);

  const [filterTab, setFilterTab] = useState("completed");
  const [businessFilter, setBusinessFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");

  // Date Filtering State
  const [datePreset, setDatePreset] = useState("all");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  // Pagination State (12 bills per page)
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 12;

  // Reset to first page when any filter or search changes
  useEffect(() => {
    setCurrentPage(1);
  }, [filterTab, searchQuery, datePreset, startDate, endDate]);

  // Helper to extract YYYY-MM-DD from order timestamp or dates
  const getOrderDateStr = (order) => {
    if (order.date && /^\d{4}-\d{2}-\d{2}/.test(order.date)) {
      return order.date.substring(0, 10);
    }
    const ts = order.timestamp || (order.createdAt?.seconds ? order.createdAt.seconds * 1000 : null) || order.finalizedAt;
    if (ts) {
      const d = new Date(ts);
      if (!isNaN(d.getTime())) {
        const year = d.getFullYear();
        const month = String(d.getMonth() + 1).padStart(2, "0");
        const day = String(d.getDate()).padStart(2, "0");
        return `${year}-${month}-${day}`;
      }
    }
    return "";
  };

  const handlePresetClick = (presetId) => {
    setDatePreset(presetId);
    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

    if (presetId === "all") {
      setStartDate("");
      setEndDate("");
    } else if (presetId === "today") {
      setStartDate(todayStr);
      setEndDate(todayStr);
    } else if (presetId === "yesterday") {
      const y = new Date();
      y.setDate(y.getDate() - 1);
      const yStr = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, "0")}-${String(y.getDate()).padStart(2, "0")}`;
      setStartDate(yStr);
      setEndDate(yStr);
    } else if (presetId === "week") {
      const w = new Date();
      w.setDate(w.getDate() - 6);
      const wStr = `${w.getFullYear()}-${String(w.getMonth() + 1).padStart(2, "0")}-${String(w.getDate()).padStart(2, "0")}`;
      setStartDate(wStr);
      setEndDate(todayStr);
    } else if (presetId === "month") {
      const mStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
      setStartDate(mStr);
      setEndDate(todayStr);
    } else if (presetId === "custom") {
      if (!startDate) {
        const mStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
        setStartDate(mStr);
      }
      if (!endDate) {
        setEndDate(todayStr);
      }
    }
  };

  const handleOpenShippingModal = (order) => {
    const todayStr = new Date().toISOString().substring(0, 10);
    const existingCourier = order.courierCompany || order.shippingDetails?.courierCompany || "";
    const isKnown = courierPartners.some(c => c.name.toLowerCase() === existingCourier.toLowerCase());

    setShippingModalOrder(order);
    setShippingForm({
      courierCompany: isKnown || !existingCourier ? existingCourier : "OTHER",
      isCustomCourier: !isKnown && !!existingCourier,
      customCourierName: !isKnown ? existingCourier : "",
      trackingId: order.trackingId || order.shippingDetails?.trackingId || "",
      dispatchDate: order.dispatchDate || order.shippingDetails?.dispatchDate || todayStr,
      shippingCharges: order.shippingCharges ?? order.shippingCharge ?? order.shippingDetails?.shippingCharges ?? 0,
      shippingNotes: order.shippingNotes || order.shippingDetails?.shippingNotes || ""
    });
    setShippingError("");
  };

  const handleSaveShipping = async (e) => {
    e.preventDefault();
    if (!shippingModalOrder) return;

    let finalCourier = shippingForm.courierCompany;
    if (shippingForm.courierCompany === "OTHER" || shippingForm.isCustomCourier) {
      finalCourier = shippingForm.customCourierName.trim();
      if (!finalCourier) {
        setShippingError("Please enter the courier company name.");
        return;
      }
    }

    setShippingSaving(true);
    setShippingError("");
    try {
      if (updateOrderShippingDetails) {
        await updateOrderShippingDetails(shippingModalOrder.id, {
          courierCompany: finalCourier,
          trackingId: shippingForm.trackingId.trim(),
          dispatchDate: shippingForm.dispatchDate,
          shippingCharges: Number(shippingForm.shippingCharges) || 0,
          shippingNotes: shippingForm.shippingNotes.trim()
        });
      }
      setShippingModalOrder(null);
    } catch (err) {
      setShippingError(err.message || "Failed to update shipping details");
    } finally {
      setShippingSaving(false);
    }
  };

  const handleClearDateFilter = () => {
    setDatePreset("all");
    setStartDate("");
    setEndDate("");
  };

  const getOrderCreditBalance = (order) => {
    const shipping = Number(order.shippingCharges ?? order.shippingCharge ?? order.shippingDetails?.shippingCharges ?? 0) || 0;
    const baseSubtotal = Number(order.subtotal || 0);
    const baseDiscount = Number(order.discount || 0);
    const effectiveGrandTotal = baseSubtotal > 0
      ? Math.round(baseSubtotal - baseDiscount + shipping)
      : Math.round(Number(order.grandTotal) || 0);
    if (order.paidAmount !== undefined) {
      return Math.max(0, effectiveGrandTotal - (Number(order.paidAmount) || 0));
    }
    return Number(order.balanceAmount ?? order.creditAmount ?? ((order.paymentStatus === "pending" || order.paymentStatus === "credit") ? effectiveGrandTotal : 0)) || 0;
  };

  const handleOpenPaymentModal = (order) => {
    const bal = getOrderCreditBalance(order);
    setPaymentModalOrder(order);
    setPaymentAmount(bal > 0 ? bal.toString() : "");
    setPaymentError("");
  };

  const handleConfirmPayment = async (e) => {
    e.preventDefault();
    if (!paymentModalOrder) return;
    const orderBal = getOrderCreditBalance(paymentModalOrder);
    const payNum = Number(paymentAmount);
    if (!payNum || isNaN(payNum) || payNum <= 0) {
      setPaymentError("Please enter a valid payment amount greater than ₹0.");
      return;
    }
    if (payNum > orderBal) {
      setPaymentError(`Payment amount cannot exceed the remaining credit balance of ₹${orderBal.toFixed(2)}.`);
      return;
    }

    setPaymentSaving(true);
    setPaymentError("");
    try {
      await recordOrderPayment(paymentModalOrder.id, payNum);
      setPaymentModalOrder(null);
    } catch (err) {
      console.error("Error recording payment:", err);
      setPaymentError(err.message || "Failed to record payment. Please try again.");
    } finally {
      setPaymentSaving(false);
    }
  };

  const filteredOrders = orders.filter(order => {
    if (filterTab === "draft" && order.status !== "draft") return false;
    if (filterTab === "completed" && (order.status !== "completed" || getOrderCreditBalance(order) > 0)) return false;
    if (filterTab === "credit" && (order.status !== "completed" || getOrderCreditBalance(order) <= 0)) return false;

    // Business Name Filter
    if (businessFilter !== "all") {
      const bName = order.businessName || "B1 – Masalas";
      if (bName !== businessFilter) return false;
    }

    // Date range filtering
    if (startDate || endDate) {
      const orderDate = getOrderDateStr(order);
      if (startDate && orderDate && orderDate < startDate) return false;
      if (endDate && orderDate && orderDate > endDate) return false;
    }

    const q = searchQuery.toLowerCase().trim();
    if (!q) return true;

    const shop = order.customer?.shopName || "";
    const phone = order.customer?.phone || "";
    const inv = order.invoiceNumber || "";
    const contact = order.customer?.customerName || "";

    return shop.toLowerCase().includes(q) || 
           phone.includes(q) || 
           inv.toLowerCase().includes(q) ||
           contact.toLowerCase().includes(q);
  });

  const draftCount = orders.filter(o => o.status === "draft").length;
  const completedCount = orders.filter(o => o.status === "completed" && getOrderCreditBalance(o) <= 0).length;
  const creditCount = orders.filter(o => o.status === "completed" && getOrderCreditBalance(o) > 0).length;

  const filteredTotalAmount = filteredOrders
    .filter(o => o.status === "completed")
    .reduce((sum, o) => sum + (Number(o.grandTotal) || 0), 0);

  // Pagination calculation
  const totalPages = Math.ceil(filteredOrders.length / itemsPerPage) || 1;
  const validCurrentPage = Math.min(currentPage, totalPages);
  const startIndex = (validCurrentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  const paginatedOrders = filteredOrders.slice(startIndex, endIndex);

  return (
    <div className="responsive-page-container">
      {/* Header */}
      <div style={{
        display: "flex",
        flexWrap: "wrap",
        justifyContent: "space-between",
        alignItems: "center",
        gap: "12px",
        marginBottom: "16px",
        paddingBottom: "14px",
        borderBottom: "1px solid var(--sd-zinc-200)"
      }}>
        <div style={{ minWidth: 0, flex: "1 1 200px" }}>
          <h2 className="font-heading" style={{ fontSize: "1.35rem", fontWeight: 800, color: "var(--sd-black)", margin: 0 }}>
            Orders
          </h2>
          <p style={{ fontSize: "0.8rem", color: "var(--sd-zinc-600)", marginTop: "2px" }}>
            Finalized wholesale tax invoices, retailer credit records, and on-field drafts.
          </p>
        </div>

        {/* Actions: Search & Generate Report */}
        <div style={{ display: "flex", alignItems: "center", gap: "10px", flex: "1 1 360px", justifyContent: "flex-end", flexWrap: "wrap" }}>
          <div style={{ position: "relative", width: "100%", maxWidth: "280px", minWidth: 0, flex: "1 1 180px" }}>
            <Search size={16} style={{ position: "absolute", left: "12px", top: "50%", transform: "translateY(-50%)", color: "var(--sd-zinc-400)" }} />
            <input
              type="text"
              placeholder="Search by Shop, Phone, Bill #..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="text-input"
              style={{ width: "100%", paddingLeft: "36px", paddingRight: "12px", fontSize: "0.82rem" }}
            />
          </div>

          <button
            type="button"
            onClick={() => setShowReportModal(true)}
            style={{
              padding: "8px 16px",
              borderRadius: "10px",
              fontSize: "0.82rem",
              fontWeight: 800,
              background: "var(--sd-black)",
              color: "#FFFFFF",
              border: "none",
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              boxShadow: "0 2px 6px rgba(0,0,0,0.18)",
              whiteSpace: "nowrap",
              transition: "all 0.15s ease"
            }}
          >
            <BarChart3 size={15} />
            <span>Generate Report</span>
          </button>
        </div>
      </div>

      {/* Filter Tabs (Finalized Bills selected by default) */}
      <div style={{
        display: "flex",
        gap: "6px",
        marginBottom: "12px",
        overflowX: "auto",
        WebkitOverflowScrolling: "touch",
        paddingBottom: "4px"
      }}>
        <button
          onClick={() => setFilterTab("completed")}
          className={`category-pill ${filterTab === "completed" ? "active" : ""}`}
        >
          Finalized Bills ({completedCount})
        </button>

        <button
          onClick={() => setFilterTab("draft")}
          className={`category-pill ${filterTab === "draft" ? "active" : ""}`}
        >
          Saved Drafts ({draftCount})
        </button>

        <button
          onClick={() => setFilterTab("credit")}
          className={`category-pill ${filterTab === "credit" ? "active" : ""}`}
        >
          Credit ({creditCount})
        </button>

        <button
          onClick={() => setFilterTab("all")}
          className={`category-pill ${filterTab === "all" ? "active" : ""}`}
        >
          All Orders ({orders.length})
        </button>
      </div>

      {/* Date Filter Bar */}
      <div style={{
        background: "var(--sd-zinc-50)",
        borderRadius: "12px",
        padding: "10px 14px",
        border: "1px solid var(--sd-zinc-200)",
        marginBottom: "16px",
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        justifyContent: "space-between",
        gap: "10px"
      }}>
        {/* Quick Date Presets */}
        <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
          <span style={{ fontSize: "0.75rem", fontWeight: 800, color: "var(--sd-zinc-600)", textTransform: "uppercase", marginRight: "2px", display: "inline-flex", alignItems: "center", gap: "4px" }}>
            <Calendar size={13} color="var(--sd-red)" />
            <span>Date:</span>
          </span>

          {[
            { id: "all", label: "All Time" },
            { id: "today", label: "Today" },
            { id: "yesterday", label: "Yesterday" },
            { id: "week", label: "Last 7 Days" },
            { id: "month", label: "This Month" }
          ].map(p => {
            const isActive = datePreset === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => handlePresetClick(p.id)}
                style={{
                  border: isActive ? "1px solid var(--sd-black)" : "1px solid var(--sd-zinc-300)",
                  background: isActive ? "var(--sd-black)" : "var(--sd-white)",
                  color: isActive ? "var(--sd-white)" : "var(--sd-zinc-700)",
                  borderRadius: "8px",
                  padding: "5px 10px",
                  fontSize: "0.74rem",
                  fontWeight: isActive ? 800 : 600,
                  cursor: "pointer",
                  transition: "all 0.15s ease"
                }}
              >
                {p.label}
              </button>
            );
          })}
        </div>

        {/* Single Calendar Popover & Summary Info */}
        <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
          <DateRangePicker
            startDate={startDate}
            endDate={endDate}
            onRangeChange={(start, end) => {
              setStartDate(start);
              setEndDate(end);
            }}
            datePreset={datePreset}
            onPresetChange={setDatePreset}
            onClear={handleClearDateFilter}
          />

          {/* Business Entity Filter Dropdown */}
          <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <Building2 size={14} color="var(--sd-zinc-600)" />
            <select
              value={businessFilter}
              onChange={(e) => setBusinessFilter(e.target.value)}
              style={{
                padding: "6px 10px",
                borderRadius: "8px",
                border: "1px solid var(--sd-zinc-300)",
                fontSize: "0.75rem",
                fontWeight: 700,
                background: "#FFFFFF",
                color: "var(--sd-black)",
                outline: "none",
                cursor: "pointer"
              }}
              title="Filter orders by Business Name"
            >
              <option value="all">All Businesses</option>
              {businesses.map(b => (
                <option key={b.id} value={b.businessName}>
                  {b.businessName}
                </option>
              ))}
            </select>
          </div>

          {/* Revenue badge if completed filter */}
          {filterTab !== "draft" && (
            <span style={{
              fontSize: "0.75rem",
              fontWeight: 800,
              color: "var(--sd-black)",
              background: "#FFFFFF",
              border: "1px solid var(--sd-zinc-200)",
              borderRadius: "8px",
              padding: "6px 12px",
              whiteSpace: "nowrap"
            }}>
              Revenue: {formatCurrency(filteredTotalAmount)}
            </span>
          )}

          {/* Quick Report Button */}
          <button
            type="button"
            onClick={() => setShowReportModal(true)}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "5px",
              background: "#FFFFFF",
              border: "1px solid var(--sd-zinc-300)",
              borderRadius: "8px",
              padding: "6px 11px",
              fontSize: "0.74rem",
              fontWeight: 700,
              color: "var(--sd-zinc-800)",
              cursor: "pointer",
              transition: "all 0.15s ease",
              boxShadow: "0 1px 2px rgba(0,0,0,0.05)"
            }}
            title="Generate & export report for this filtered view"
          >
            <FileSpreadsheet size={14} color="#16A34A" />
            <span>Report</span>
          </button>
        </div>
      </div>

      {/* Orders Grid */}
      {filteredOrders.length === 0 ? (
        <div className="bw-card" style={{ padding: "48px 24px", textAlign: "center", color: "var(--sd-zinc-500)" }}>
          <FileText size={44} strokeWidth={1.5} color="var(--sd-zinc-300)" style={{ margin: "0 auto 10px" }} />
          <h3 className="font-heading" style={{ fontSize: "1.05rem", fontWeight: 700 }}>No orders found</h3>
          <p style={{ fontSize: "0.82rem", color: "var(--sd-zinc-400)", marginTop: "3px" }}>
            {filterTab === "draft"
              ? "No active drafts. You can create a draft in Spot Billing to resume on the counter."
              : "No orders match your filter criteria."}
          </p>
        </div>
      ) : (
        <div className="responsive-cards-grid">
          {paginatedOrders.map(order => {
            const isDraft = order.status === "draft";
            const orderBal = getOrderCreditBalance(order);
            const isPendingCredit = order.status === "completed" && (orderBal > 0 || order.paymentStatus === "pending" || order.paymentStatus === "credit" || order.paymentStatus === "partial");
            const isPartialCredit = isPendingCredit && (Number(order.paidAmount) > 0 || (Number(order.grandTotal) > orderBal && orderBal > 0));

            return (
              <div
                key={order.id}
                className="bw-card"
                style={{
                  padding: "16px",
                  display: "flex",
                  flexDirection: "column",
                  position: "relative",
                  width: "100%",
                  maxWidth: "100%",
                  minWidth: 0,
                  boxSizing: "border-box",
                  overflow: "hidden"
                }}
              >
                {/* Header row: Shop Name & Status Badge */}
                <div style={{
                  display: "flex",
                  flexWrap: "wrap",
                  justifyContent: "space-between",
                  alignItems: "flex-start",
                  gap: "8px",
                  marginBottom: "8px",
                  width: "100%",
                  minWidth: 0
                }}>
                  <div style={{ minWidth: 0, flex: "1 1 180px", maxWidth: "100%" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "6px", minWidth: 0 }}>
                      <Store size={16} color="var(--sd-red)" style={{ flexShrink: 0 }} />
                      <h3 className="font-heading" style={{
                        fontSize: "0.98rem",
                        fontWeight: 800,
                        margin: 0,
                        color: "var(--sd-black)",
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis"
                      }} title={order.customer?.shopName || "Retailer Shop"}>
                        {order.customer?.shopName || "Retailer Shop"}
                      </h3>
                    </div>
                    {order.customer?.customerName && (
                      <div style={{
                        fontSize: "0.78rem",
                        color: "var(--sd-zinc-600)",
                        marginLeft: "22px",
                        marginTop: "2px",
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        display: "block"
                      }} title={`Contact: ${order.customer.customerName}`}>
                        Contact: <span style={{ fontWeight: 700, color: "var(--sd-zinc-800)" }}>{order.customer.customerName}</span>
                      </div>
                    )}
                  </div>

                  {/* Badges container: Business Name + Status */}
                  <div style={{ display: "flex", alignItems: "center", gap: "6px", flexShrink: 0, marginLeft: "auto" }}>
                    <span style={{
                      padding: "3px 7px",
                      borderRadius: "6px",
                      fontSize: "0.68rem",
                      fontWeight: 800,
                      background: "var(--sd-zinc-100)",
                      color: "var(--sd-black)",
                      border: "1px solid var(--sd-zinc-200)",
                      whiteSpace: "nowrap"
                    }}>
                      {order.businessName || "B1 – Masalas"}
                    </span>

                    {/* Clean Status Badge */}
                    <span style={{
                      flexShrink: 0,
                      padding: "3px 8px",
                      borderRadius: "6px",
                      fontSize: "0.7rem",
                      fontWeight: 800,
                      textTransform: "uppercase",
                      whiteSpace: "nowrap",
                      background: isDraft 
                        ? "var(--sd-zinc-100)" 
                        : isPartialCredit
                        ? "#FEF3C7"
                        : isPendingCredit 
                        ? "var(--sd-red-subtle)" 
                        : "var(--sd-black)",
                      color: isDraft 
                        ? "var(--sd-zinc-800)" 
                        : isPartialCredit
                        ? "#92400E"
                        : isPendingCredit 
                        ? "var(--sd-red)" 
                        : "var(--sd-white)",
                      border: isPartialCredit ? "1px solid #FDE68A" : isPendingCredit ? "1px solid var(--sd-red-border)" : "1px solid var(--sd-zinc-200)",
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "4px"
                    }}>
                      {isDraft ? <Clock size={11} /> : isPendingCredit ? <AlertCircle size={11} /> : <CheckCircle size={11} />}
                      {isDraft ? "Draft" : isPartialCredit ? `Partial (Credit: ₹${orderBal.toFixed(0)})` : isPendingCredit ? "Credit Due" : "Completed"}
                    </span>
                  </div>
                </div>

                {/* Metadata row */}
                <div style={{
                  display: "flex",
                  flexWrap: "wrap",
                  alignItems: "center",
                  gap: "6px 8px",
                  fontSize: "0.76rem",
                  color: "var(--sd-zinc-500)",
                  margin: "2px 0 10px",
                  paddingBottom: "8px",
                  borderBottom: "1px dashed var(--sd-zinc-200)",
                  width: "100%",
                  minWidth: 0
                }}>
                  <span style={{ fontFamily: "monospace", fontWeight: 700, wordBreak: "break-all" }}>{order.invoiceNumber || "NO-NUM"}</span>
                  <span style={{ color: "var(--sd-zinc-300)" }}>•</span>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: "3px", whiteSpace: "nowrap" }}>
                    <Calendar size={12} style={{ flexShrink: 0 }} />
                    {formatDate(order.timestamp || order.createdAt)}
                  </span>
                  <span style={{ color: "var(--sd-zinc-300)" }}>•</span>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: "3px", whiteSpace: "nowrap" }}>
                    <Phone size={12} color="var(--sd-red)" style={{ flexShrink: 0 }} />
                    {order.customer?.phone || "-"}
                  </span>
                </div>

                {/* Courier & Tracking Summary Badge (if already assigned) */}
                {(order.courierCompany || order.shippingDetails?.courierCompany || order.trackingId || order.shippingDetails?.trackingId) && (
                  <div style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "6px",
                    background: "#EFF6FF",
                    border: "1px solid #BFDBFE",
                    padding: "4px 8px",
                    borderRadius: "6px",
                    fontSize: "0.72rem",
                    marginBottom: "8px"
                  }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "5px", color: "#1E40AF", fontWeight: 700 }}>
                      <Truck size={12} color="#2563EB" />
                      <span>{order.courierCompany || order.shippingDetails?.courierCompany || "Courier"}</span>
                    </div>
                    {(order.trackingId || order.shippingDetails?.trackingId) ? (
                      <span style={{ fontFamily: "monospace", fontWeight: 800, color: "#1D4ED8", background: "#DBEAFE", padding: "1px 6px", borderRadius: "3px" }}>
                        #{order.trackingId || order.shippingDetails?.trackingId}
                      </span>
                    ) : (
                      <span style={{ color: "#6B7280", fontStyle: "italic" }}>No tracking ID</span>
                    )}
                  </div>
                )}

                {/* Items Summary preview */}
                <div style={{
                  background: "var(--sd-zinc-50)",
                  borderRadius: "8px",
                  padding: "8px 10px",
                  marginBottom: "10px",
                  fontSize: "0.8rem",
                  border: "1px solid var(--sd-zinc-200)",
                  width: "100%",
                  minWidth: 0,
                  boxSizing: "border-box"
                }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", fontWeight: 700, marginBottom: "3px", gap: "8px" }}>
                    <span style={{ fontSize: "0.78rem", color: "var(--sd-zinc-700)" }}>
                      {order.totalItemsCount || order.items?.length || 0} packs ({order.items?.length || 0} items)
                    </span>
                    <div style={{ textAlign: "right" }}>
                      <span className="font-heading" style={{ color: "var(--sd-black)", fontSize: "0.95rem", fontWeight: 900, flexShrink: 0 }}>
                        {formatCurrency(order.grandTotal)}
                      </span>
                      {orderBal > 0 && (
                        <div style={{ fontSize: "0.70rem", color: "#DC2626", fontWeight: 800, marginTop: "1px" }}>
                          Credit: ₹{orderBal.toLocaleString("en-IN")}
                          {Number(order.paidAmount) > 0 && (
                            <span style={{ color: "#166534", marginLeft: "4px", fontWeight: 600 }}>
                              (Paid ₹{Number(order.paidAmount).toLocaleString("en-IN")})
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                  <div style={{
                    color: "var(--sd-zinc-500)",
                    fontSize: "0.74rem",
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    width: "100%",
                    maxWidth: "100%",
                    display: "block"
                  }}>
                    {(order.items || []).map(i => `${i.name} [HSN:${i.hsnCode || '0910'}] (x${i.quantity})`).join(", ")}
                  </div>
                </div>

                {/* Action Buttons */}
                <div style={{
                  marginTop: "auto",
                  paddingTop: "8px",
                  borderTop: "1px solid var(--sd-zinc-200)",
                  display: "flex",
                  flexWrap: "wrap",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "8px",
                  width: "100%",
                  minWidth: 0
                }}>
                  {isDraft ? (
                    <>
                      <button
                        type="button"
                        onClick={() => onResumeDraft(order)}
                        className="btn-accent"
                        style={{ padding: "6px 12px", fontSize: "0.8rem", flex: 1, minWidth: "140px" }}
                        title="Resume draft on spot"
                      >
                        <Edit3 size={14} />
                        <span>Resume & Edit on Spot</span>
                      </button>

                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await showConfirmModal({
                            title: "Delete Draft Bill",
                            message: `Are you sure you want to delete draft ${order.invoiceNumber}? This action cannot be reversed.`,
                            confirmText: "Delete Draft",
                            isDanger: true
                          });
                          if (ok) {
                            deleteOrder(order.id);
                          }
                        }}
                        style={{
                          background: "none",
                          border: "none",
                          color: "var(--sd-red)",
                          cursor: "pointer",
                          padding: "6px"
                        }}
                        title="Delete"
                      >
                        <Trash2 size={15} />
                      </button>
                    </>
                  ) : (
                    <>
                      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
                        <button
                          type="button"
                          onClick={() => onViewInvoice(order)}
                          className="btn-secondary"
                          style={{ padding: "5px 12px", fontSize: "0.78rem" }}
                          title="View tax invoice"
                        >
                          <FileText size={13} />
                          <span>Invoice</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleOpenShippingModal(order)}
                          className="btn-secondary"
                          style={{ padding: "5px 10px", fontSize: "0.78rem", display: "inline-flex", alignItems: "center", gap: "5px" }}
                          title="Edit courier and tracking details"
                        >
                          <Truck size={13} color="var(--sd-red)" />
                          <span>{(order.courierCompany || order.shippingDetails?.courierCompany) ? "Edit Courier" : "Dispatch / Courier"}</span>
                        </button>

                        {isPendingCredit && (
                          <button
                            type="button"
                            onClick={() => handleOpenPaymentModal(order)}
                            style={{
                              background: "#059669",
                              color: "var(--sd-white)",
                              border: "none",
                              borderRadius: "8px",
                              padding: "5px 12px",
                              fontSize: "0.76rem",
                              fontWeight: 700,
                              cursor: "pointer",
                              display: "inline-flex",
                              alignItems: "center",
                              gap: "4px"
                            }}
                            title="Receive payment / settle credit (partial or full)"
                          >
                            <CreditCard size={12} />
                            <span>Receive Payment</span>
                          </button>
                        )}
                      </div>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modern Pagination Controls (10 Bills per page) */}
      {filteredOrders.length > 0 && (
        <div style={{
          marginTop: "20px",
          padding: "12px 16px",
          background: "var(--sd-zinc-50)",
          borderRadius: "12px",
          border: "1px solid var(--sd-zinc-200)",
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "12px"
        }}>
          {/* Summary text */}
          <div style={{ fontSize: "0.82rem", color: "var(--sd-zinc-600)", fontWeight: 600 }}>
            Showing <strong style={{ color: "var(--sd-black)" }}>{startIndex + 1}</strong> to <strong style={{ color: "var(--sd-black)" }}>{Math.min(endIndex, filteredOrders.length)}</strong> of <strong style={{ color: "var(--sd-black)" }}>{filteredOrders.length}</strong> {filterTab === "draft" ? "drafts" : "orders"}
            {totalPages > 1 && ` • Page ${validCurrentPage} of ${totalPages}`}
          </div>

          {/* Page Buttons */}
          {totalPages > 1 && (
            <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
              <button
                type="button"
                onClick={() => {
                  setCurrentPage(prev => Math.max(prev - 1, 1));
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                disabled={validCurrentPage === 1}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "4px",
                  padding: "6px 12px",
                  borderRadius: "8px",
                  border: "1px solid var(--sd-zinc-300)",
                  background: validCurrentPage === 1 ? "var(--sd-zinc-100)" : "var(--sd-white)",
                  color: validCurrentPage === 1 ? "var(--sd-zinc-400)" : "var(--sd-zinc-800)",
                  fontSize: "0.78rem",
                  fontWeight: 700,
                  cursor: validCurrentPage === 1 ? "not-allowed" : "pointer",
                  transition: "all 0.15s ease"
                }}
              >
                <ChevronLeft size={14} />
                <span>Prev</span>
              </button>

              {/* Numbered page pills */}
              {Array.from({ length: totalPages }, (_, i) => i + 1)
                .filter(page => {
                  return page === 1 || page === totalPages || Math.abs(page - validCurrentPage) <= 1;
                })
                .map((page, index, array) => {
                  const showEllipsisBefore = index > 0 && page - array[index - 1] > 1;
                  return (
                    <React.Fragment key={page}>
                      {showEllipsisBefore && (
                        <span style={{ padding: "0 4px", color: "var(--sd-zinc-400)", fontSize: "0.8rem" }}>...</span>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setCurrentPage(page);
                          window.scrollTo({ top: 0, behavior: "smooth" });
                        }}
                        style={{
                          width: "32px",
                          height: "32px",
                          borderRadius: "8px",
                          border: page === validCurrentPage ? "1px solid var(--sd-black)" : "1px solid var(--sd-zinc-300)",
                          background: page === validCurrentPage ? "var(--sd-black)" : "var(--sd-white)",
                          color: page === validCurrentPage ? "var(--sd-white)" : "var(--sd-zinc-800)",
                          fontSize: "0.78rem",
                          fontWeight: page === validCurrentPage ? 800 : 600,
                          cursor: "pointer",
                          transition: "all 0.15s ease",
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center"
                        }}
                      >
                        {page}
                      </button>
                    </React.Fragment>
                  );
                })}

              <button
                type="button"
                onClick={() => {
                  setCurrentPage(prev => Math.min(prev + 1, totalPages));
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                disabled={validCurrentPage === totalPages}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "4px",
                  padding: "6px 12px",
                  borderRadius: "8px",
                  border: "1px solid var(--sd-zinc-300)",
                  background: validCurrentPage === totalPages ? "var(--sd-zinc-100)" : "var(--sd-white)",
                  color: validCurrentPage === totalPages ? "var(--sd-zinc-400)" : "var(--sd-zinc-800)",
                  fontSize: "0.78rem",
                  fontWeight: 700,
                  cursor: validCurrentPage === totalPages ? "not-allowed" : "pointer",
                  transition: "all 0.15s ease"
                }}
              >
                <span>Next</span>
                <ChevronRight size={14} />
              </button>
            </div>
          )}
        </div>
      )}

      {/* DISPATCH & COURIER TRACKING EDIT MODAL */}
      {shippingModalOrder && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: "480px", maxHeight: "90vh", overflowY: "auto" }}>
            <div style={{
              background: "var(--sd-white)",
              color: "var(--sd-black)",
              padding: "16px 20px",
              borderTopLeftRadius: "18px",
              borderTopRightRadius: "18px",
              borderBottom: "1px solid var(--sd-zinc-200)",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              position: "sticky",
              top: 0,
              zIndex: 10
            }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <Truck size={18} color="var(--sd-red)" />
                <h3 className="font-heading" style={{ margin: 0, fontSize: "1.05rem", fontWeight: 800 }}>
                  Order Dispatch & Tracking
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShippingModalOrder(null)}
                style={{ background: "none", border: "none", cursor: "pointer", padding: "4px" }}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveShipping} style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "14px" }}>
              {/* Order Context Banner */}
              <div style={{
                background: "var(--sd-zinc-50)",
                border: "1px solid var(--sd-zinc-200)",
                borderRadius: "8px",
                padding: "10px 12px",
                fontSize: "0.82rem"
              }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "4px" }}>
                  <span style={{ fontWeight: 800, color: "var(--sd-black)" }}>
                    {shippingModalOrder.customer?.shopName || "Retailer Customer"}
                  </span>
                  <span style={{ fontFamily: "monospace", fontWeight: 800, color: "var(--sd-red)" }}>
                    #{shippingModalOrder.invoiceNumber || "BILL"}
                  </span>
                </div>
                <div style={{ fontSize: "0.76rem", color: "var(--sd-zinc-500)", lineHeight: "1.35" }}>
                  <strong>Destination:</strong> {
                    formatAddress(shippingModalOrder.shippingAddress || shippingModalOrder.customer?.shippingAddress) ||
                    formatAddress(shippingModalOrder.customer?.billingAddress) ||
                    shippingModalOrder.customer?.address ||
                    "Direct delivery"
                  }
                </div>
              </div>

              {shippingError && (
                <div style={{
                  padding: "10px 12px",
                  background: "var(--sd-red-subtle)",
                  color: "var(--sd-red)",
                  borderRadius: "8px",
                  fontSize: "0.82rem",
                  fontWeight: 600,
                  border: "1px solid var(--sd-red-border)"
                }}>
                  {shippingError}
                </div>
              )}

              {/* Courier Partner Selection */}
              <div>
                <label style={{ display: "block", fontSize: "0.80rem", fontWeight: 700, color: "var(--sd-zinc-800)", marginBottom: "4px" }}>
                  Courier Company / Transporter <span style={{ color: "var(--sd-red)" }}>*</span>
                </label>
                <select
                  value={shippingForm.courierCompany}
                  onChange={(e) => {
                    const val = e.target.value;
                    setShippingForm(prev => ({
                      ...prev,
                      courierCompany: val,
                      isCustomCourier: val === "OTHER"
                    }));
                  }}
                  className="text-input"
                  required
                >
                  <option value="">-- Select Courier Partner --</option>
                  {courierPartners.filter(c => c.isActive !== false).map(c => (
                    <option key={c.id} value={c.name}>
                      {c.name} {c.code ? `(${c.code})` : ""}
                    </option>
                  ))}
                  <option value="OTHER">+ Other Courier / Transporter (Enter custom)</option>
                </select>
              </div>

              {/* Custom Courier input if OTHER is selected */}
              {(shippingForm.courierCompany === "OTHER" || shippingForm.isCustomCourier) && (
                <div>
                  <label style={{ display: "block", fontSize: "0.80rem", fontWeight: 700, color: "var(--sd-zinc-800)", marginBottom: "4px" }}>
                    Enter Courier Company Name <span style={{ color: "var(--sd-red)" }}>*</span>
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Navata Road Transport, KPN Parcel, Local Auto"
                    value={shippingForm.customCourierName}
                    onChange={(e) => setShippingForm(prev => ({ ...prev, customCourierName: e.target.value }))}
                    className="text-input"
                    required
                  />
                </div>
              )}

              {/* Tracking / Docket Number */}
              <div>
                <label style={{ display: "block", fontSize: "0.80rem", fontWeight: 700, color: "var(--sd-zinc-800)", marginBottom: "4px" }}>
                  Tracking ID / Docket / Consignment Number <span style={{ color: "var(--sd-red)" }}>*</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. TPC84739201, STC9482710"
                  value={shippingForm.trackingId}
                  onChange={(e) => setShippingForm(prev => ({ ...prev, trackingId: e.target.value }))}
                  className="text-input"
                  style={{ fontFamily: "monospace", fontWeight: 700 }}
                  required
                />
              </div>

              {/* Dispatch Date */}
              <div>
                <label style={{ display: "block", fontSize: "0.80rem", fontWeight: 700, color: "var(--sd-zinc-800)", marginBottom: "4px" }}>
                  Dispatch Date
                </label>
                <input
                  type="date"
                  value={shippingForm.dispatchDate}
                  onChange={(e) => setShippingForm(prev => ({ ...prev, dispatchDate: e.target.value }))}
                  className="text-input"
                />
              </div>

              {/* Shipping Charges */}
              <div>
                <label style={{ display: "block", fontSize: "0.80rem", fontWeight: 700, color: "var(--sd-zinc-800)", marginBottom: "4px" }}>
                  Shipping Charges (₹)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="0"
                  value={shippingForm.shippingCharges}
                  onChange={(e) => setShippingForm(prev => ({ ...prev, shippingCharges: e.target.value }))}
                  className="text-input"
                  style={{ fontWeight: 700 }}
                />
              </div>

              {/* Delivery Notes / Transporter Remarks */}
              <div>
                <label style={{ display: "block", fontSize: "0.80rem", fontWeight: 700, color: "var(--sd-zinc-800)", marginBottom: "4px" }}>
                  Dispatch Remarks / Notes (Optional)
                </label>
                <textarea
                  rows={2}
                  placeholder="e.g. Dispatched from Salem warehouse, expected delivery in 24 hours"
                  value={shippingForm.shippingNotes}
                  onChange={(e) => setShippingForm(prev => ({ ...prev, shippingNotes: e.target.value }))}
                  className="text-input"
                  style={{ resize: "vertical" }}
                />
              </div>

              {/* Modal Actions */}
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", marginTop: "8px" }}>
                <button
                  type="button"
                  onClick={() => setShippingModalOrder(null)}
                  disabled={shippingSaving}
                  className="btn-secondary"
                  style={{ padding: "8px 16px" }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={shippingSaving}
                  className="btn-primary"
                  style={{ padding: "8px 18px", display: "inline-flex", alignItems: "center", gap: "6px" }}
                >
                  <Truck size={14} />
                  <span>{shippingSaving ? "Saving..." : "Save Tracking Details"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Receive Credit Payment Modal (Partial & Full Support) */}
      {paymentModalOrder && (
        <div 
          role="dialog"
          aria-modal="true"
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0, 0, 0, 0.6)",
            backdropFilter: "blur(4px)",
            zIndex: 9999,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "16px"
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget && !paymentSaving) {
              setPaymentModalOrder(null);
            }
          }}
        >
          <div 
            className="bw-card animate-scale-up"
            style={{
              width: "100%",
              maxWidth: "460px",
              background: "#FFFFFF",
              borderRadius: "16px",
              padding: "24px",
              boxShadow: "0 20px 40px -15px rgba(0,0,0,0.3)",
              border: "1px solid var(--sd-zinc-200)"
            }}
          >
            {/* Header */}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
              <div>
                <h3 className="font-heading" style={{ fontSize: "1.1rem", fontWeight: 800, margin: 0, color: "var(--sd-black)" }}>
                  Receive Credit Payment
                </h3>
                <div style={{ fontSize: "0.78rem", color: "var(--sd-zinc-500)", marginTop: "2px" }}>
                  Bill #{paymentModalOrder.invoiceNumber || "—"} • {paymentModalOrder.customer?.shopName || "Customer"}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPaymentModalOrder(null)}
                disabled={paymentSaving}
                style={{
                  background: "transparent",
                  border: "none",
                  padding: "4px",
                  cursor: "pointer",
                  color: "var(--sd-zinc-400)",
                  borderRadius: "6px"
                }}
              >
                <X size={18} />
              </button>
            </div>

            {/* Bill & Credit Details Card */}
            {(() => {
              const orderBal = getOrderCreditBalance(paymentModalOrder);
              const gTotal = Math.round(Number(paymentModalOrder.grandTotal) || 0);
              const paidSoFar = Number(paymentModalOrder.paidAmount) || 0;
              const inputNum = Math.max(0, Number(paymentAmount) || 0);
              const remainingAfter = Math.max(0, orderBal - inputNum);
              const isFullPay = remainingAfter === 0 && inputNum > 0;

              return (
                <form onSubmit={handleConfirmPayment} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
                  <div style={{
                    background: "var(--sd-zinc-50)",
                    border: "1px solid var(--sd-zinc-200)",
                    borderRadius: "10px",
                    padding: "12px 14px",
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr 1fr",
                    gap: "8px",
                    textAlign: "center"
                  }}>
                    <div>
                      <div style={{ fontSize: "0.68rem", fontWeight: 700, color: "var(--sd-zinc-500)", textTransform: "uppercase" }}>
                        Bill Total
                      </div>
                      <div style={{ fontSize: "0.95rem", fontWeight: 900, color: "var(--sd-black)", marginTop: "2px" }}>
                        ₹{gTotal.toLocaleString("en-IN")}
                      </div>
                    </div>
                    <div>
                      <div style={{ fontSize: "0.68rem", fontWeight: 700, color: "var(--sd-zinc-500)", textTransform: "uppercase" }}>
                        Paid So Far
                      </div>
                      <div style={{ fontSize: "0.95rem", fontWeight: 900, color: "#166534", marginTop: "2px" }}>
                        ₹{paidSoFar.toLocaleString("en-IN")}
                      </div>
                    </div>
                    <div>
                      <div style={{ fontSize: "0.68rem", fontWeight: 700, color: "#DC2626", textTransform: "uppercase" }}>
                        Credit Due
                      </div>
                      <div style={{ fontSize: "1.05rem", fontWeight: 900, color: "#DC2626", marginTop: "2px" }}>
                        ₹{orderBal.toLocaleString("en-IN")}
                      </div>
                    </div>
                  </div>

                  {paymentError && (
                    <div style={{
                      padding: "8px 12px",
                      background: "var(--sd-red-subtle)",
                      color: "var(--sd-red)",
                      borderRadius: "8px",
                      fontSize: "0.8rem",
                      fontWeight: 600,
                      border: "1px solid var(--sd-red-border)"
                    }}>
                      {paymentError}
                    </div>
                  )}

                  {/* Payment Amount Input */}
                  <div>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
                      <label style={{ fontSize: "0.82rem", fontWeight: 800, color: "var(--sd-black)" }}>
                        Amount Received Now (₹)
                      </label>
                      <button
                        type="button"
                        onClick={() => setPaymentAmount(orderBal.toString())}
                        style={{
                          background: "#E0F2FE",
                          color: "#0369A1",
                          border: "none",
                          borderRadius: "4px",
                          fontSize: "0.72rem",
                          fontWeight: 700,
                          padding: "2px 8px",
                          cursor: "pointer"
                        }}
                      >
                        Full Due (₹{orderBal.toLocaleString("en-IN")})
                      </button>
                    </div>

                    <div style={{ position: "relative" }}>
                      <span style={{
                        position: "absolute",
                        left: "12px",
                        top: "50%",
                        transform: "translateY(-50%)",
                        fontWeight: 900,
                        color: "var(--sd-zinc-400)",
                        fontSize: "1.1rem"
                      }}>
                        ₹
                      </span>
                      <input
                        type="number"
                        min="1"
                        max={orderBal}
                        step="any"
                        placeholder="Enter payment amount"
                        value={paymentAmount}
                        onChange={(e) => {
                          setPaymentAmount(e.target.value);
                          setPaymentError("");
                        }}
                        autoFocus
                        style={{
                          width: "100%",
                          padding: "10px 12px 10px 32px",
                          borderRadius: "8px",
                          border: "1.5px solid var(--sd-zinc-300)",
                          fontSize: "1.15rem",
                          fontWeight: 900,
                          color: "var(--sd-black)",
                          outline: "none",
                          boxSizing: "border-box"
                        }}
                      />
                    </div>
                  </div>

                  {/* Summary / Impact Preview */}
                  <div style={{
                    padding: "10px 12px",
                    background: isFullPay ? "#F0FDF4" : "#FEF3C7",
                    border: isFullPay ? "1px solid #BBF7D0" : "1px solid #FDE68A",
                    borderRadius: "8px",
                    fontSize: "0.78rem"
                  }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontWeight: 700 }}>
                      <span style={{ color: isFullPay ? "#166534" : "#92400E" }}>
                        Remaining Credit After Payment:
                      </span>
                      <span style={{ fontWeight: 900, fontSize: "0.92rem", color: isFullPay ? "#166534" : "#92400E" }}>
                        ₹{remainingAfter.toLocaleString("en-IN")}
                      </span>
                    </div>
                    <div style={{ fontSize: "0.72rem", color: isFullPay ? "#15803D" : "#78350F", marginTop: "4px" }}>
                      {isFullPay 
                        ? "✓ This bill will be marked as FULLY PAID. Customer ledger credit will be cleared."
                        : `ℹ️ This bill will remain with Partial Credit of ₹${remainingAfter.toLocaleString("en-IN")}.`}
                    </div>
                  </div>

                  {/* Actions */}
                  <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", marginTop: "4px" }}>
                    <button
                      type="button"
                      onClick={() => setPaymentModalOrder(null)}
                      disabled={paymentSaving}
                      className="btn-secondary"
                      style={{ padding: "8px 16px" }}
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={paymentSaving || inputNum <= 0}
                      className="btn-primary"
                      style={{
                        padding: "8px 18px",
                        background: isFullPay ? "#059669" : "var(--sd-black)",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "6px"
                      }}
                    >
                      <CheckCircle size={14} />
                      <span>{paymentSaving ? "Saving..." : `Confirm Payment (₹${inputNum.toLocaleString("en-IN")})`}</span>
                    </button>
                  </div>
                </form>
              );
            })()}
          </div>
        </div>
      )}

      {/* Sales & Orders Report Generator Modal */}
      <OrdersReportModal
        isOpen={showReportModal}
        onClose={() => setShowReportModal(false)}
        orders={orders}
        customers={customers}
        businesses={businesses}
        BUSINESS_INFO={BUSINESS_INFO}
        initialFilterTab={filterTab}
        initialBusinessFilter={businessFilter}
        initialDatePreset={datePreset}
        initialStartDate={startDate}
        initialEndDate={endDate}
      />
    </div>
  );
}
