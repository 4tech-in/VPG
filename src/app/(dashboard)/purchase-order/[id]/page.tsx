"use client";

import { getImageUrl } from "@/lib/image-url";
import { getMaterialPending } from "@/lib/material-totals";

import { useParams, useRouter } from "next/navigation";
import { useState, useEffect } from "react";
import {
  ArrowLeft,
  Printer,
  Calendar,
  Clock,
  FileText,
  Box,
  Check,
  MessageSquare,
  FileQuestion,
  ShieldCheck,
  Trash2,
  Copy,
  User,
  Phone,
  MapPin,
  FolderOpen,
  Truck,
  DollarSign,
  UserCheck,
  Building,
  Loader2,
  ClipboardCheck,
  ChevronDown,
  ChevronUp,
  Eye,
  PackageX
} from "lucide-react";
import { ContentLayout } from "@/components/admin-panel/content-layout";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { purchaseOrderService } from "@/service/purchaseOrderService";
import { exportPurchaseOrderReceipt } from "@/lib/export-receipt";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { VerificationSheet } from "@/components/purchase-order/verification-sheet";
import { ReceiptHistory } from "@/components/purchase-order/receipt-history";
import { ReceiptDialog } from "@/components/purchase-order/receipt-dialog";
import { WhatsAppShareButton } from "@/components/purchase-order/send-whatsapp-dialog";
import { CompletePoDialog, canCompletePurchaseOrder } from "@/components/purchase-order/complete-po-dialog";
import { useAuthStore } from "@/store/use-auth-store";

export default function PODetailPage() {
  const params = useParams();
  const router = useRouter();
  const user = useAuthStore((state) => state.user);
  const roleName = String(user?.roleId?.name || "").toLowerCase().trim();
  const roleScope = String(user?.roleId?.scope || "").toLowerCase().trim();
  const isSuperAdminOrAdmin = 
    roleScope === "organization" || 
    ["admin", "superadmin", "super admin"].includes(roleName) ||
    Boolean(user?.roleId?.permissions?.includes("*"));
  const isAdmin = isSuperAdminOrAdmin;
  const [po, setPo] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isVerificationSheetOpen, setIsVerificationSheetOpen] = useState(false);
  const [isReceiptOpen, setIsReceiptOpen] = useState(false);
  const [selectedReceiptIndex, setSelectedReceiptIndex] = useState<
    number | null
  >(null);
  const [verificationReceiptId, setVerificationReceiptId] = useState<
    string | undefined
  >();
  const [verificationInitialAction, setVerificationInitialAction] = useState<
    "approve" | "reject" | null
  >(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showConditions, setShowConditions] = useState(true);
  const [expandedReceiptIdx, setExpandedReceiptIdx] = useState<number | null>(
    0
  );
  const [isCompletePoOpen, setIsCompletePoOpen] = useState(false);

  const fetchPO = async () => {
    try {
      const res = await purchaseOrderService.getPurchaseOrderById(
        params.id as string
      );
      setPo(res);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    if (params.id) {
      setIsLoading(true);
      fetchPO().finally(() => setIsLoading(false));
    }
  }, [params.id]);

  if (isLoading) {
    return (
      <ContentLayout title="Loading Purchase Order...">
        <div className="flex flex-col items-center justify-center py-20 gap-2 min-h-screen">
          <Loader2 className="h-6 w-6 text-zinc-400 animate-spin" />
          <p className="text-zinc-500 font-bold text-xs">
            Loading purchase order details...
          </p>
        </div>
      </ContentLayout>
    );
  }

  if (!po) {
    return (
      <ContentLayout title="Purchase Order Not Found">
        <div className="flex flex-col items-center justify-center py-20 gap-2 min-h-screen">
          <p className="text-zinc-500 font-bold text-xs">
            Purchase order details could not be found.
          </p>
          <Button size="sm" onClick={() => router.push("/purchase-order")}>
            Go Back
          </Button>
        </div>
      </ContentLayout>
    );
  }

  const items = po.items || [];

  const totalOrderedQuantity = items.reduce(
    (acc: number, item: any) =>
      acc + Number(item.orderQuantity || item.indentQuantity || 0),
    0
  );

  const totalReceivedQuantity = items.reduce(
    (acc: number, item: any) => acc + Number(item.receivedQuantity || 0),
    0
  );

  const totalRemainingQuantity = Math.max(
    totalOrderedQuantity - totalReceivedQuantity,
    0
  );

  const pendingFromPo = getMaterialPending(po);
  const remainingItemsValue =
    totalOrderedQuantity > 0 ? totalRemainingQuantity : (pendingFromPo ?? 0);

  const totalQuantityValue =
    po.totalQuantity ??
    (totalOrderedQuantity > 0 ? totalOrderedQuantity : (po.totalCount ?? 0));

  const totalCountValue = po.totalCount ?? items.length;
  const materialUsedValue = po.materialUsed ?? totalReceivedQuantity;

  // Calculations
  const calculatedSubtotal = items.reduce((acc: number, item: any) => {
    return (
      acc +
      Number(
        item.amount ||
          (item.orderQuantity || item.indentQuantity) * (item.rate || 0)
      )
    );
  }, 0);

  const isPendingVerification = po.verificationStatus === "PendingVerification";
  const showCompletePo = canCompletePurchaseOrder(po, user);

  const getInitials = (name: string) => {
    if (!name) return "VD";
    return name
      .split(" ")
      .map((n) => n[0])
      .join("")
      .toUpperCase()
      .slice(0, 2);
  };

  // Days left calculation
  const getDaysLeft = () => {
    if (!po.expectedDeliveryDate) return "N/A";
    const diffTime =
      new Date(po.expectedDeliveryDate).getTime() - new Date().getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    if (diffDays < 0) return "Delivered / Overdue";
    return `${diffDays} Days Left`;
  };

  // Validity Period Duration Calculation
  const getValidityDays = () => {
    if (!po.validFrom || !po.validTo) return "N/A";
    const diffTime =
      new Date(po.validTo).getTime() - new Date(po.validFrom).getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return `${diffDays} Days`;
  };

  const handleCancelPO = async () => {
    if (confirm("Are you sure you want to cancel this purchase order?")) {
      try {
        await purchaseOrderService.cancelPurchaseOrder(po._id || po.id);
        toast.success("Purchase order cancelled successfully");
        await fetchPO();
      } catch (err: any) {
        toast.error(err.message || "Failed to cancel Purchase Order");
      }
    }
  };

  return (
    <ContentLayout title={`Purchase Order Detail: ${po.poNo || "N/A"}`}>
      <div className="flex w-full min-w-0 flex-col gap-4 p-3 sm:gap-6 sm:p-6 max-w-[1500px] mx-auto min-h-screen bg-zinc-50/45">
        {/* Navigation Breadcrumb / Back Link */}
        <div className="flex items-center gap-1 text-zinc-500 text-[11px] font-bold hover:text-zinc-800 transition-colors">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.push("/purchase-order")}
            className="h-7 px-2 rounded-md text-zinc-500 font-bold hover:bg-zinc-100 flex items-center gap-1"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Purchase Order</span>
          </Button>
        </div>

        {isPendingVerification && (
          <div className="bg-orange-50 border-l-4 border-orange-500 rounded-r-lg p-5 flex flex-col gap-2 shadow-sm relative overflow-hidden">
            <div className="absolute top-0 right-0 p-4 opacity-10">
              <Clock className="h-24 w-24 text-orange-900" />
            </div>
            <h3 className="text-orange-800 font-black text-lg flex items-center gap-2 relative z-10">
              <Clock className="h-5 w-5" /> Receipt Submitted — Waiting for
              Admin Verification
            </h3>
            <p className="text-orange-700 font-bold text-sm leading-relaxed max-w-3xl relative z-10">
              A goods receipt has been submitted by the manager. However, the
              material has{" "}
              <strong className="text-orange-900">
                NOT yet been added to stock
              </strong>
              . An Admin must verify and approve this receipt before stock
              quantities are officially updated.
            </p>
          </div>
        )}

        {/* PO Header Title Row */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-3">
              <h1 className="text-3xl font-black text-zinc-950 tracking-tight">
                {po.poNo || "N/A"}
              </h1>
              <Badge
                className={cn(
                  "rounded-md px-2.5 py-1 font-black text-[9px] border shadow-sm uppercase tracking-wider pointer-events-none gap-1",
                  po.status === "Draft" &&
                    "bg-zinc-100 text-zinc-600 border-zinc-200",
                  po.status === "PendingApproval" &&
                    "bg-amber-50 text-amber-600 border-amber-100",
                  po.status === "Approved" &&
                    "bg-emerald-50 text-emerald-700 border-emerald-100",
                  po.status === "Rejected" &&
                    "bg-rose-50 text-rose-600 border-rose-100",
                  po.status === "Ordered" &&
                    "bg-indigo-50 text-indigo-600 border-indigo-100",
                  po.status === "PartiallyReceived" &&
                    "bg-orange-50 text-orange-600 border-orange-100",
                  po.status === "Received" &&
                    "bg-emerald-50 text-emerald-700 border-emerald-100",
                  po.status === "Issued" &&
                    "bg-teal-50 text-teal-600 border-teal-100",
                  po.status === "Cancelled" &&
                    "bg-zinc-50 text-zinc-400 border-zinc-150",
                  po.status === "Completed" &&
                    "bg-blue-50 text-blue-700 border-blue-200"
                )}
              >
                <span className="h-1 w-1 rounded-full bg-current" />
                {po.status || "Draft"}
              </Badge>
            </div>

            {/* Sub-Header Metadata Row */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-bold text-zinc-400">
              <div className="flex items-center gap-1.5">
                <Building className="h-3.5 w-3.5 text-zinc-400" />
                <span>
                  Project:{" "}
                  <strong className="text-zinc-600">
                    {po.projectId?.projectName || po.projectId?.name || "N/A"}
                  </strong>
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <User className="h-3.5 w-3.5 text-zinc-400" />
                <span>
                  Vendor:{" "}
                  <strong className="text-zinc-600">{po.vendorName}</strong>
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-zinc-400" />
                <span>
                  Drop Location:{" "}
                  <strong className="text-zinc-600">
                    {po.locationAddress ||
                      po.deliveryAddress ||
                      po.storageLocation ||
                      po.indentId?.storageLocation ||
                      "N/A"}
                  </strong>
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-zinc-400" />
                <span>
                  Created:{" "}
                  <strong className="text-zinc-600">
                    {po.createdAt
                      ? `${new Date(po.createdAt).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" })} • ${new Date(po.createdAt).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}`
                      : "N/A"}
                  </strong>
                </span>
              </div>
            </div>
          </div>

          {/* Action Buttons Top Right */}
          <div className="flex items-center gap-2 flex-wrap">
            <Button
              onClick={() => setShowConditions((prev) => !prev)}
              variant="outline"
              className={`h-9 rounded-lg font-bold text-[11px] gap-1.5 px-4 shadow-sm border ${
                showConditions
                  ? "bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100"
                  : "bg-zinc-50 border-zinc-200 text-zinc-500 hover:bg-zinc-100"
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              {showConditions ? "Conditions: ON" : "Conditions: OFF"}
            </Button>
            <Button
              onClick={() => exportPurchaseOrderReceipt(po, showConditions)}
              variant="outline"
              className="h-9 rounded-lg border-zinc-200 font-bold text-[11px] gap-1.5 px-4 shadow-sm bg-white hover:bg-zinc-50"
            >
              <Printer className="h-3.5 w-3.5 text-zinc-500" /> Print
            </Button>
            {isAdmin && (
              <>
                <Button
                  onClick={() => {
                    setSelectedReceiptIndex(null);
                    setIsReceiptOpen(true);
                  }}
                  variant="outline"
                  className="h-9 rounded-lg border-zinc-200 font-bold text-[11px] gap-1.5 px-4 shadow-sm bg-white hover:bg-zinc-50"
                >
                  <ClipboardCheck className="h-3.5 w-3.5 text-emerald-600" />{" "}
                  Receipt
                </Button>
                <WhatsAppShareButton
                  po={po}
                  variant="button"
                  label="Send WhatsApp"
                />
                {showCompletePo && (
                  <Button
                    onClick={() => setIsCompletePoOpen(true)}
                    variant="outline"
                    className="h-9 rounded-lg border-amber-300 font-bold text-[11px] gap-1.5 px-3.5 shadow-sm bg-amber-50 text-amber-800 hover:bg-amber-100"
                  >
                    <PackageX className="h-3.5 w-3.5 text-amber-600" /> Complete PO
                  </Button>
                )}
              </>
            )}
          </div>
        </div>

        <CompletePoDialog
          po={po}
          open={isCompletePoOpen}
          onOpenChange={setIsCompletePoOpen}
          onSuccess={async () => {
            await fetchPO();
          }}
        />

        <ReceiptDialog
          allReceived={selectedReceiptIndex === null}
          open={isReceiptOpen}
          onOpenChange={setIsReceiptOpen}
          po={
            selectedReceiptIndex === null
              ? po
              : { ...po, receipts: [po.receipts[selectedReceiptIndex]] }
          }
          onApprove={isSuperAdminOrAdmin ? (receiptId) => {
            setIsReceiptOpen(false);
            setVerificationReceiptId(receiptId);
            setVerificationInitialAction("approve");
            setIsVerificationSheetOpen(true);
          } : undefined}
          onReject={isSuperAdminOrAdmin ? (receiptId) => {
            setIsReceiptOpen(false);
            setVerificationReceiptId(receiptId);
            setVerificationInitialAction("reject");
            setIsVerificationSheetOpen(true);
          } : undefined}
        />

        {/* 5-Column Core Dashboard Summary Info Grid */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          {[
            {
              label: "Order Date",
              val: po.createdAt
                ? new Date(po.createdAt).toLocaleDateString("en-US", {
                    year: "numeric",
                    month: "short",
                    day: "numeric"
                  })
                : "N/A",
              sub: po.createdAt
                ? new Date(po.createdAt).toLocaleTimeString("en-US", {
                    hour: "2-digit",
                    minute: "2-digit"
                  })
                : "",
              icon: Calendar,
              color: "text-emerald-500",
              bg: "bg-emerald-50"
            },
            {
              label: "Expected Delivery",
              val: po.expectedDeliveryDate
                ? new Date(po.expectedDeliveryDate).toLocaleDateString(
                    "en-US",
                    { year: "numeric", month: "short", day: "numeric" }
                  )
                : "N/A",
              sub: getDaysLeft(),
              subColor: "text-blue-500",
              icon: Truck,
              color: "text-blue-500",
              bg: "bg-blue-50"
            },
            {
              label: "Validity Period",
              val:
                po.validFrom && po.validTo
                  ? `${new Date(po.validFrom).toLocaleDateString("en-US", { month: "short", day: "numeric" })} – ${new Date(po.validTo).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`
                  : "N/A",
              sub: getValidityDays(),
              icon: Clock,
              color: "text-purple-500",
              bg: "bg-purple-50"
            },
            {
              label: "Indent Reference",
              val: po.indentId?.indentId || po.indentId?.indentNo || "N/A",
              sub: po.indentId?.status
                ? po.indentId.status.replace(/([A-Z])/g, " $1").trim()
                : "Converted to PO",
              icon: FileText,
              color: "text-amber-500",
              bg: "bg-amber-50"
            },
            {
              label: "Total Amount",
              val: `₹ ${Number(po.totalAmount || 0).toLocaleString("en-IN")}`,
              sub: "Grand Total",
              subColor: "text-emerald-600 font-bold",
              icon: DollarSign,
              color: "text-emerald-600",
              bg: "bg-emerald-50"
            }
          ].map((card, i) => (
            <div
              key={i}
              className="bg-white p-4 rounded-lg border border-zinc-200/80 shadow-sm flex flex-col justify-between min-h-[90px] gap-1.5"
            >
              <div className="flex items-center justify-between">
                <span className="text-[9px] font-black text-zinc-400 uppercase tracking-widest leading-none">
                  {card.label}
                </span>
                <div
                  className={cn(
                    "h-7 w-7 rounded-md flex items-center justify-center shrink-0",
                    card.bg
                  )}
                >
                  <card.icon className={cn("h-3.5 w-3.5", card.color)} />
                </div>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="text-xs font-black text-zinc-900 tracking-tight">
                  {card.val}
                </span>
                {card.sub && (
                  <span
                    className={cn(
                      "text-[9px] font-bold",
                      card.subColor || "text-zinc-400"
                    )}
                  >
                    {card.sub}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Material Summary / Quantities Section */}
        <section
          className="rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-sm sm:p-6"
          aria-label="Material summary"
        >
          <div className="mb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-teal-50 p-2.5 text-teal-600 border border-teal-100">
                <Box className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-zinc-900">
                  Material Summary
                </h3>
                <p className="text-xs text-zinc-500">
                  Usage and quantities for this purchase order
                </p>
              </div>
            </div>
            {remainingItemsValue > 0 ? (
              <Badge className="w-fit bg-amber-50 text-amber-700 border-amber-200 font-bold text-xs px-3 py-1">
                {remainingItemsValue.toLocaleString("en-IN")} Units Available
              </Badge>
            ) : (
              <Badge className="w-fit bg-emerald-50 text-emerald-700 border-emerald-200 font-bold text-xs px-3 py-1">
                Fully Received
              </Badge>
            )}
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {[
              {
                label: "Material Used",
                value: materialUsedValue,
                icon: Check,
                theme: "border-teal-100 bg-teal-50/60",
                accent: "text-teal-700",
                iconBackground: "bg-teal-100"
              },
              {
                label: "Available Material",
                value: remainingItemsValue,
                icon: Clock,
                theme: "border-amber-100 bg-amber-50/60",
                accent: "text-amber-700",
                iconBackground: "bg-amber-100"
              }
            ].map(
              ({ label, value, icon: Icon, theme, accent, iconBackground }) => (
                <div key={label} className={cn("rounded-xl border p-4", theme)}>
                  <div className="mb-4 flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-zinc-600">
                      {label}
                    </p>
                    <span
                      className={cn("rounded-lg p-2", iconBackground, accent)}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                  </div>
                  <p
                    className={cn(
                      "break-words text-3xl font-bold tabular-nums tracking-tight",
                      accent
                    )}
                  >
                    {value != null && Number.isFinite(Number(value))
                      ? Number(value).toLocaleString("en-IN", {
                          maximumFractionDigits: 2
                        })
                      : "—"}
                  </p>
                </div>
              )
            )}
          </div>
        </section>

        {/* Dashboard Panels Grid */}
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 sm:gap-6 xl:grid-cols-[minmax(0,1fr),330px]">
          {/* LEFT AREA: Material, Remarks, Governance, Approval Timeline */}
          <div className="min-w-0 space-y-6">
            {/* Material List Card */}
            <div className="bg-white p-5 rounded-lg border border-zinc-200/80 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="h-8 w-8 rounded-lg bg-teal-50 flex items-center justify-center text-teal-600 border border-teal-100">
                    <Box className="h-4.5 w-4.5" />
                  </div>
                  <h4 className="text-xs font-black text-zinc-900 uppercase tracking-wider">
                    Material List
                  </h4>
                </div>
                <Badge className="bg-zinc-100 hover:bg-zinc-100 text-zinc-600 font-bold text-[9px] px-2.5 py-0.5 rounded-md border border-zinc-200">
                  {items.length} Item(s)
                </Badge>
              </div>

              {/* Material List Table */}
              <div className="border border-zinc-200 rounded-lg overflow-hidden bg-white shadow-sm">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-zinc-50 border-b border-zinc-250">
                      <th className="px-4 py-3 text-[9px] font-black text-zinc-400 uppercase tracking-widest">
                        Material List
                      </th>
                      <th className="px-4 py-3 text-[9px] font-black text-zinc-400 uppercase tracking-widest text-center">
                        Ordered Qty
                      </th>
                      <th className="px-4 py-3 text-[9px] font-black text-zinc-400 uppercase tracking-widest text-center font-bold">
                        Unit
                      </th>
                      <th className="px-4 py-3 text-[9px] font-black text-zinc-400 uppercase tracking-widest text-center">
                        Amount
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200/50">
                    {items.map((item: any, idx: number) => (
                      <tr
                        key={idx}
                        className="group hover:bg-zinc-50/20 transition-colors"
                      >
                        <td className="px-4 py-3.5">
                          <div className="flex items-start gap-3">
                            <div className="h-8 w-8 rounded-lg bg-zinc-50 flex items-center justify-center text-zinc-400 group-hover:bg-teal-500 group-hover:text-white transition-all shrink-0 border border-zinc-200">
                              <Box className="h-4.5 w-4.5" />
                            </div>
                            <div className="flex flex-col gap-0.5">
                              <span className="text-xs font-black text-zinc-900 tracking-tight">
                                {item.itemId?.itemName ||
                                  item.itemId?.name ||
                                  "Material"}
                              </span>
                              <span className="text-[9px] font-bold text-zinc-400 uppercase">
                                ID:{" "}
                                {item.itemId?._id
                                  ? item.itemId._id.slice(-6).toUpperCase()
                                  : "N/A"}
                              </span>
                              <span className="text-[9px] font-semibold text-zinc-400 mt-0.5">
                                Specification:{" "}
                                <span className="text-zinc-600 font-bold">
                                  {item.itemId?.specification ||
                                    item.itemId?.unindentSpecification ||
                                    item.specification ||
                                    "N/A"}
                                </span>
                              </span>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-center">
                          <div className="flex flex-col items-center gap-1">
                            <span
                              className="bg-zinc-100 px-2.5 py-0.5 rounded text-[11px] font-black text-zinc-700 min-w-6 text-center"
                              title="Total Ordered"
                            >
                              {item.orderQuantity || item.indentQuantity}
                            </span>
                            {!isPendingVerification && (
                              <div className="flex flex-col items-center gap-0.5 mt-1 border-t border-zinc-100 pt-1 w-full">
                                <span className="text-[9px] text-zinc-400 font-semibold">
                                  Received:{" "}
                                  <strong className="text-emerald-600 font-bold">
                                    {item.receivedQuantity || 0}
                                  </strong>
                                </span>
                                <span className="text-[9px] text-zinc-400 font-semibold">
                                  Pending:{" "}
                                  <strong className="text-amber-600 font-bold">
                                    {Math.max(
                                      (item.orderQuantity ||
                                        item.indentQuantity ||
                                        0) - (item.receivedQuantity || 0),
                                      0
                                    )}
                                  </strong>
                                </span>
                              </div>
                            )}
                            {isPendingVerification && (
                              <span className="text-[9px] text-orange-600 font-bold mt-1 bg-orange-50 px-2 py-0.5 rounded border border-orange-100 w-full text-center">
                                Pending Verification
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-center">
                          <div className="flex flex-col items-center gap-0.5">
                            <span className="text-[11px] font-black text-zinc-800 tracking-tight">
                              {item.unitId?.name || "Nos"}
                            </span>
                            <span className="text-[9px] text-zinc-400 font-semibold">
                              Rate:{" "}
                              <span className="text-zinc-700 font-bold font-black">
                                ₹
                                {Number(item.rate || 0).toLocaleString("en-IN")}
                              </span>
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <div className="flex flex-col items-end gap-1.5 pr-1">
                            <span className="text-xs font-black text-zinc-900">
                              ₹
                              {Number(
                                item.amount ||
                                  (item.orderQuantity || item.indentQuantity) *
                                    (item.rate || 0)
                              ).toLocaleString("en-IN")}
                            </span>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <ReceiptHistory
              receipts={po.receipts ?? []}
              items={items}
              canApprove={isSuperAdminOrAdmin}
              onViewReceipt={(index) => {
                setSelectedReceiptIndex(index);
                setIsReceiptOpen(true);
              }}
              onApprove={isSuperAdminOrAdmin ? (receiptId) => {
                setVerificationReceiptId(receiptId);
                setVerificationInitialAction("approve");
                setIsVerificationSheetOpen(true);
              } : undefined}
              onReject={isSuperAdminOrAdmin ? (receiptId) => {
                setVerificationReceiptId(receiptId);
                setVerificationInitialAction("reject");
                setIsVerificationSheetOpen(true);
              } : undefined}
            />

            {/* Remarks & Notes Card row */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="bg-white p-5 rounded-lg border border-zinc-200/80 shadow-sm space-y-4">
                <div className="flex items-center gap-2.5">
                  <div className="h-8 w-8 rounded-lg bg-teal-50 flex items-center justify-center text-teal-600 border border-teal-100">
                    <MessageSquare className="h-4.5 w-4.5" />
                  </div>
                  <h4 className="text-xs font-black text-zinc-900 uppercase tracking-wider">
                    Order Remarks
                  </h4>
                </div>
                <div className="bg-emerald-50/20 p-4 rounded-lg border border-emerald-100/30 italic text-xs font-bold text-emerald-800 leading-relaxed relative">
                  <span className="text-3xl text-emerald-200/60 font-black absolute top-0.5 left-2 pointer-events-none">
                    &ldquo;
                  </span>
                  <p className="pl-5 relative z-10">
                    {po.remark || "No remarks provided"}
                  </p>
                </div>
              </div>

              <div className="bg-white p-5 rounded-lg border border-zinc-200/80 shadow-sm space-y-4">
                <div className="flex items-center gap-2.5">
                  <div className="h-8 w-8 rounded-lg bg-emerald-50 flex items-center justify-center text-emerald-600 border border-emerald-100">
                    <FileQuestion className="h-4.5 w-4.5" />
                  </div>
                  <h4 className="text-xs font-black text-zinc-900 uppercase tracking-wider">
                    Terms & Notes
                  </h4>
                </div>
                {po.notes ? (
                  <div className="bg-zinc-50/50 p-4 rounded-lg border border-zinc-150/50 text-[11px] font-semibold text-zinc-650 leading-relaxed whitespace-pre-wrap">
                    {po.notes}
                  </div>
                ) : (
                  <div className="bg-zinc-50/50 p-4 rounded-lg border border-zinc-150/50 text-[11px] font-semibold text-zinc-400 italic leading-relaxed text-center">
                    No notes provided
                  </div>
                )}
              </div>
            </div>

            {po.indentId?.description && (
              <div className="bg-white p-5 rounded-lg border border-amber-200/80 shadow-sm space-y-3">
                <div className="flex items-center gap-2.5">
                  <div className="h-8 w-8 rounded-lg bg-amber-50 flex items-center justify-center text-amber-600 border border-amber-100">
                    <FileText className="h-4.5 w-4.5" />
                  </div>
                  <h4 className="text-xs font-black text-zinc-900 uppercase tracking-wider">
                    Indent Notes
                  </h4>
                </div>
                <div className="bg-amber-50/40 p-4 rounded-lg border border-amber-100 text-xs font-semibold text-zinc-800 leading-relaxed whitespace-pre-wrap">
                  {po.indentId.description}
                </div>
              </div>
            )}

            {/* Governance and Attachments dual panel */}
            <div className="grid grid-cols-1 md:grid-cols-[1.1fr,1.3fr] gap-6">
              {/* Governance Details */}
              <div className="bg-white p-5 rounded-lg border border-zinc-200/80 shadow-sm space-y-4">
                <div className="flex items-center gap-2.5">
                  <div className="h-8 w-8 rounded-lg bg-blue-50 flex items-center justify-center text-blue-600 border border-blue-100">
                    <ShieldCheck className="h-4.5 w-4.5" />
                  </div>
                  <h4 className="text-xs font-black text-zinc-900 uppercase tracking-wider">
                    Governance
                  </h4>
                </div>

                <div className="space-y-3 pt-1">
                  {[
                    {
                      label: "Requested By",
                      val:
                        po.indentId?.requestedBy?.name ||
                        po.receiverMaterial?.name ||
                        po.receiverMaterial?.firstName ||
                        (typeof po.receiverMaterial === "string"
                          ? po.receiverMaterial
                          : "N/A")
                    },
                    {
                      label: "Approved By",
                      val:
                        po.approvedBy?.name ||
                        po.approvedBy?.firstName ||
                        (typeof po.approvedBy === "string"
                          ? po.approvedBy
                          : "N/A")
                    },
                    {
                      label: "Approved At",
                      val: po.approvedAt
                        ? `${new Date(po.approvedAt).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" })} • ${new Date(po.approvedAt).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}`
                        : "N/A"
                    }
                  ].map((row, i) => (
                    <div
                      key={i}
                      className="flex justify-between items-center text-[11px] border-b border-zinc-150/40 pb-1.5 last:border-0 last:pb-0"
                    >
                      <span className="font-bold text-zinc-400">
                        {row.label}
                      </span>
                      <span
                        className="font-black text-zinc-800 text-right max-w-[70%] truncate leading-normal"
                        title={row.val}
                      >
                        {row.val}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Attachments Card */}
              <div className="bg-white p-5 rounded-lg border border-zinc-200/80 shadow-sm space-y-4 flex flex-col justify-between min-h-[220px]">
                <div className="flex items-center gap-2.5">
                  <div className="h-8 w-8 rounded-lg bg-emerald-50 flex items-center justify-center text-emerald-600 border border-emerald-100">
                    <FolderOpen className="h-4.5 w-4.5" />
                  </div>
                  <h4 className="text-xs font-black text-zinc-900 uppercase tracking-wider">
                    Attachments
                  </h4>
                </div>

                {po.images && po.images.length > 0 ? (
                  <div className="grid grid-cols-2 gap-3 my-auto pt-1">
                    {po.images.map((img: string, idx: number) => {
                      const fullUrl = getImageUrl(img);
                      const isPdf = img.toLowerCase().endsWith(".pdf");
                      return (
                        <a
                          key={idx}
                          href={fullUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex flex-col items-center justify-center border border-zinc-200 rounded-lg p-3 hover:bg-zinc-50 transition-colors group"
                        >
                          {isPdf ? (
                            <FileText className="h-6 w-6 text-zinc-400 group-hover:text-primary transition-colors" />
                          ) : (
                            <img
                              src={fullUrl}
                              alt="PO Attachment"
                              className="h-10 w-10 object-cover rounded-md border border-zinc-100"
                            />
                          )}
                          <span className="text-[8px] font-black text-zinc-500 mt-1 truncate w-full text-center">
                            {img.split("/").pop()}
                          </span>
                        </a>
                      );
                    })}
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center py-4 text-center border border-dashed border-zinc-200 rounded-lg my-auto bg-zinc-50/50 gap-1.5">
                    <FolderOpen className="h-6 w-6 text-zinc-300" />
                    <div className="flex flex-col gap-0.5">
                      <p className="text-[11px] font-black text-zinc-500">
                        No attachments available
                      </p>
                      <p className="text-[9px] text-zinc-400 font-bold">
                        Upload documents related to this PO
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* RIGHT SIDEBAR PANEL */}
          <div className="space-y-6">
            {/* Vendor Details Sidebar Card */}
            <div className="bg-white p-5 rounded-lg border border-zinc-200/80 shadow-sm space-y-4 relative overflow-hidden">
              <div className="flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-lg bg-teal-50 flex items-center justify-center text-teal-600 border border-teal-100">
                  <User className="h-4.5 w-4.5" />
                </div>
                <h4 className="text-xs font-black text-zinc-900 tracking-tight uppercase tracking-[0.12em]">
                  Vendor Details
                </h4>
              </div>

              <div className="flex items-center gap-3 pt-1">
                <div className="h-10 w-10 rounded-full bg-teal-600 text-white flex items-center justify-center font-black text-sm shadow-sm shrink-0">
                  {getInitials(po.vendorName)}
                </div>
                <div className="flex flex-col">
                  <h5 className="text-xs font-black text-zinc-900 leading-none">
                    {po.vendorName}
                  </h5>
                  <Badge className="bg-amber-50 hover:bg-amber-50 text-amber-600 border border-amber-200 px-1.5 py-0.5 rounded text-[8px] font-black tracking-wider uppercase w-fit mt-1">
                    ★ Preferred Vendor
                  </Badge>
                </div>
              </div>

              <div className="space-y-3 pt-2 border-t border-zinc-100">
                <div className="flex items-start gap-2.5">
                  <Phone className="h-3.5 w-3.5 text-zinc-400 shrink-0 mt-0.5" />
                  <span className="text-[11px] font-bold text-zinc-650 leading-tight">
                    {po.vendorMobile || "+91 93255 72418"}
                  </span>
                </div>
                <div className="flex items-start gap-2.5">
                  <MapPin className="h-3.5 w-3.5 text-zinc-400 shrink-0 mt-0.5" />
                  <span className="text-[11px] font-bold text-zinc-655 leading-tight">
                    {po.vendorAddress || "M27C+4V6"}
                  </span>
                </div>
              </div>

              {/* Vendor stats micro-cards */}
            </div>

            {/* Cost Summary Sidebar Card */}
            <div className="bg-white p-5 rounded-lg border border-zinc-200/80 shadow-sm space-y-4 relative overflow-hidden">
              <div className="flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-lg bg-teal-50 flex items-center justify-center text-teal-600 border border-teal-100">
                  <FileText className="h-4.5 w-4.5" />
                </div>
                <h4 className="text-xs font-black text-zinc-900 tracking-tight uppercase tracking-[0.12em]">
                  Cost Summary
                </h4>
              </div>

              <div className="space-y-3">
                {[
                  {
                    label: "Items Subtotal",
                    val: `₹${Number(calculatedSubtotal).toLocaleString("en-IN")}`
                  },
                  {
                    label: "GST / Taxes",
                    val: `${Number(po.gst || 0).toLocaleString("en-IN")}%`
                  },
                  {
                    label: "Freight Charges",
                    val: `₹${Number(po.freightCharges || 0).toLocaleString("en-IN")}`
                  },
                  {
                    label: "Packaging Charges",
                    val: `₹${Number(po.packagingCharges || 0).toLocaleString("en-IN")}`
                  },
                  {
                    label: "Other Charges",
                    val: `₹${Number(po.otherCharges || 0).toLocaleString("en-IN")}`
                  }
                ].map((item, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between text-[11px] border-b border-zinc-50 pb-2 last:border-0 last:pb-0"
                  >
                    <span className="font-bold text-zinc-400">
                      {item.label}
                    </span>
                    <span className="font-black text-zinc-800">{item.val}</span>
                  </div>
                ))}

                <div className="h-px bg-zinc-150 my-4" />

                <div className="flex items-end justify-between relative z-10">
                  <div className="flex flex-col">
                    <span className="text-[9px] font-black text-zinc-300 uppercase tracking-widest leading-none">
                      Grand Total
                    </span>
                    <span className="text-2xl font-black text-zinc-950 tracking-tighter mt-1.5">
                      ₹ {Number(po.totalAmount || 0).toLocaleString("en-IN")}
                    </span>
                  </div>
                  {/* Faded currency background icon */}
                  <div className="h-10 w-10 rounded-full bg-zinc-50 flex items-center justify-center text-zinc-200 shadow-inner">
                    <DollarSign className="h-6 w-6" />
                  </div>
                </div>
              </div>
            </div>

            {/* Quick Actions Sidebar Card */}
            <div className="bg-white p-5 rounded-lg border border-zinc-200/80 shadow-sm space-y-4">
              <h4 className="text-xs font-black text-zinc-900 tracking-tight uppercase tracking-[0.12em]">
                Quick Actions
              </h4>
              <div className="flex flex-col gap-2">
                {isPendingVerification && isSuperAdminOrAdmin && (
                  <Button
                    className="w-full justify-start gap-2 bg-orange-600 hover:bg-orange-700 text-white font-bold"
                    onClick={() => {
                      setVerificationReceiptId(undefined);
                      setVerificationInitialAction(null);
                      setIsVerificationSheetOpen(true);
                    }}
                  >
                    <ClipboardCheck className="h-4 w-4" /> Verify Receipt
                  </Button>
                )}
                {(!isPendingVerification || !isSuperAdminOrAdmin) && (
                  <p className="text-xs text-zinc-500 font-bold">
                    No quick actions available.
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {isSuperAdminOrAdmin && (
        <VerificationSheet
          key={verificationReceiptId || "pending-receipt"}
          po={po}
          receiptId={verificationReceiptId}
          initialAction={verificationInitialAction}
          isOpen={isVerificationSheetOpen}
          onClose={() => {
            setIsVerificationSheetOpen(false);
            setVerificationInitialAction(null);
          }}
          onSuccess={() => {
            fetchPO();
          }}
        />
      )}
    </ContentLayout>
  );
}
