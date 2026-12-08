import { useMemo, useState, useEffect, useContext } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
	AlertCircle,
	CheckCircle2,
	ChevronRight,
	Clock,
	CreditCard,
	ListChecks,
	Loader2,
	Package,
	PackageSearch,
	Search,
	ShoppingBag,
	Star,
	Truck,
	XCircle,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ExpandableText } from "@/components/ui/expandable-text";
import { Input } from "@/components/ui/input";
import { formatDate } from "@/lib/date";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import TrackingDialog from "@/components/shipping/TrackingDialog";
import { AuthContext } from "../../context/AuthContext";
import { BACKEND_URL } from "../../config";

const API_BASE_URL = `${BACKEND_URL}`;
const FALLBACK_IMAGE =
	"https://images.unsplash.com/photo-1638310526160-ce17611bffff?q=80&w=627&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D";

const STATUS_META = {
	pending: { labelKey: "orderHistory.status.pending", label: "Pending", variant: "warning", icon: Clock },
	accepted: { labelKey: "orderHistory.status.accepted", label: "Accepted", variant: "secondary", icon: ListChecks },
	processing: { labelKey: "orderHistory.status.processing", label: "Processing", variant: "secondary", icon: ListChecks },
	shipped: { labelKey: "orderHistory.status.shipped", label: "Shipped", variant: "default", icon: Truck },
	delivered: { labelKey: "orderHistory.status.delivered", label: "Completed", variant: "success", icon: CheckCircle2 },
	rejected: { labelKey: "orderHistory.status.rejected", label: "Rejected", variant: "destructive", icon: XCircle },
	cancelled: { labelKey: "orderHistory.status.cancelled", label: "Cancelled", variant: "destructive", icon: XCircle },
};

const TAB_DEFS = [
	{ id: "all", key: "orderHistory.tabs.all", label: "All Orders", icon: ListChecks, match: () => true },
	{
		id: "pending",
		key: "orderHistory.tabs.pending",
		label: "Pending",
		icon: Clock,
		match: (s) => s === "pending" || s === "accepted" || s === "processing" || s === "shipped",
	},
	{ id: "completed", key: "orderHistory.tabs.completed", label: "Completed", icon: CheckCircle2, match: (s) => s === "delivered" },
	{ id: "cancelled", key: "orderHistory.tabs.cancelled", label: "Cancelled", icon: XCircle, match: (s) => s === "cancelled" || s === "rejected" },
];

const OrderHistory = () => {
	const { t } = useTranslation();
	const [orders, setOrders] = useState([]);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState(null);
	const [activeTab, setActiveTab] = useState("all");
	const [searchTerm, setSearchTerm] = useState("");
	const { auth } = useContext(AuthContext);
	const userId = auth?.user?.id;
	const navigate = useNavigate();
	const [reportingId, setReportingId] = useState(null);
	const [trackOrderId, setTrackOrderId] = useState(null);

	// Fairness/escrow: the retailer's payout for a paid order is held for a
	// window after delivery — this is the patient's chance to flag "paid but
	// never received it" before that hold auto-releases.
	const handleReportIssue = async (order) => {
		const reason = window.prompt(t("orderHistory.disputePrompt", "What went wrong with this order? (e.g. never received the medicines)"));
		if (!reason || !reason.trim()) return;
		setReportingId(order._id);
		try {
			await axios.post(
				`${API_BASE_URL}/api/orders/${order._id}/dispute`,
				{ reason },
				{ headers: { Authorization: `Bearer ${auth.token}` } }
			);
			alert(t("orderHistory.disputeSuccess", "Thanks — we've flagged this and will review it before any payout goes out."));
		} catch (err) {
			alert(err.response?.data?.message || t("orderHistory.disputeError", "Could not report this issue. Please try again."));
		} finally {
			setReportingId(null);
		}
	};

	useEffect(() => {
		const fetchOrders = async () => {
			try {
				setLoading(true);
				const response = await axios.get(`${API_BASE_URL}/api/orders/getOrdersByBuyerId/${userId}`, {
					headers: { Authorization: `Bearer ${auth.token}` },
				});
				setOrders(response.data.orders || []);
				setLoading(false);
			} catch (error) {
				if (error.response?.status === 404) {
					// No orders yet -- not a failure, just an empty list.
					setOrders([]);
				} else {
					console.error("Error fetching orders:", error);
					setError(t("orderHistory.errorDefault", "Failed to load your orders. Please try again later."));
				}
				setLoading(false);
			}
		};

		if (userId) fetchOrders();
	}, [userId, auth.token, t]);

	const getImageUrl = (imagePath) => {
		if (!imagePath) return FALLBACK_IMAGE;
		if (imagePath.startsWith("http")) return imagePath;
		if (imagePath.startsWith("/")) return `${API_BASE_URL}${imagePath}`;
		return `${API_BASE_URL}/${imagePath}`;
	};

	const tabCounts = useMemo(() => {
		const counts = {};
		TAB_DEFS.forEach((tab) => {
			counts[tab.id] = orders.filter((o) => tab.match(o.orderStatus?.toLowerCase())).length;
		});
		return counts;
	}, [orders]);

	const visibleOrders = useMemo(() => {
		const activeTabDef = TAB_DEFS.find((t) => t.id === activeTab) || TAB_DEFS[0];
		const term = searchTerm.trim().toLowerCase();
		return orders.filter((order) => {
			if (!activeTabDef.match(order.orderStatus?.toLowerCase())) return false;
			if (!term) return true;
			const idMatch = order._id.slice(-6).toLowerCase().includes(term);
			const itemMatch = order.items.some((item) => item.medicineId?.name?.toLowerCase().includes(term));
			return idMatch || itemMatch;
		});
	}, [orders, activeTab, searchTerm]);

	return (
		<main className="bg-background">
			<div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
				<div className="flex flex-wrap items-center justify-between gap-4">
					<div className="flex items-center gap-3">
						<span className="flex size-12 shrink-0 items-center justify-center rounded-(--jh-radius-md) bg-(--jh-turmeric-gold)/20 text-(--jh-bark-brown)">
							<ShoppingBag className="size-6" aria-hidden="true" />
						</span>
						<div>
							<h1 className="font-display text-3xl text-foreground sm:text-4xl">
								{t("orderHistory.title", "Your Orders")}
							</h1>
							{!loading && !error ? (
								<p className="mt-0.5 text-sm text-muted-foreground">
									{orders.length === 1
										? t("orderHistory.ordersPlaced_one", "{{count}} order placed", { count: 1 })
										: t("orderHistory.ordersPlaced_other", "{{count}} orders placed", { count: orders.length })}
								</p>
							) : null}
						</div>
					</div>

					{!loading && !error && orders.length > 0 ? (
						<div className="relative w-full max-w-xs">
							<Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
							<Input
								type="search"
								placeholder={t("orderHistory.searchPlaceholder", "Search orders...")}
								value={searchTerm}
								onChange={(e) => setSearchTerm(e.target.value)}
								className="pl-9"
							/>
						</div>
					) : null}
				</div>

				{!loading && !error && orders.length > 0 ? (
					<Card className="mt-6 p-2">
						<Tabs value={activeTab} onValueChange={setActiveTab}>
							<div className="w-full overflow-x-auto overflow-y-hidden touch-pan-x [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
								<TabsList variant="line" className="h-auto w-max min-w-full justify-start gap-1 px-1 pt-1 pb-2">
									{TAB_DEFS.map((tab) => (
										<TabsTrigger key={tab.id} value={tab.id} className="flex-none shrink-0 gap-1.5 px-3 py-1.5 sm:flex-1">
											<tab.icon className="size-4" aria-hidden="true" />
											{t(tab.key, tab.label)}
											<Badge variant="secondary" className="ml-1">
												{tabCounts[tab.id] ?? 0}
											</Badge>
										</TabsTrigger>
									))}
								</TabsList>
							</div>
						</Tabs>
					</Card>
				) : null}

				{loading ? (
					<div className="mt-10 flex flex-col items-center gap-3 py-16 text-muted-foreground">
						<Loader2 className="size-8 animate-spin" />
						<p>{t("orderHistory.loading", "Loading your orders...")}</p>
					</div>
				) : error ? (
					<div className="mt-10 flex flex-col items-center gap-3 py-16 text-destructive">
						<AlertCircle className="size-8" />
						<p>{error}</p>
					</div>
				) : orders.length === 0 ? (
					<div className="mt-10">
						<EmptyState
							icon={PackageSearch}
							title={t("orderHistory.noOrdersTitle", "No orders yet")}
							description={t("orderHistory.noOrdersDesc", "Medicines you order will show up here so you can track them from purchase to delivery.")}
							action={<Button onClick={() => navigate("/medicines")}>{t("orderHistory.shopNow", "Shop now")}</Button>}
						/>
					</div>
				) : visibleOrders.length === 0 ? (
					<div className="mt-10">
						<EmptyState
							icon={PackageSearch}
							title={t("orderHistory.noMatchingOrdersTitle", "No matching orders")}
							description={t("orderHistory.noMatchingOrdersDesc", "Try a different search term or switch tabs.")}
						/>
					</div>
				) : (
					<div className="mt-6 flex flex-col gap-5">
						{visibleOrders.map((order) => {
							const statusKey = order.orderStatus?.toLowerCase();
							const statusMeta = STATUS_META[statusKey] || { label: order.orderStatus, labelKey: null, variant: "secondary", icon: Package };
							const StatusIcon = statusMeta.icon;
							const statusLabel = statusMeta.labelKey ? t(statusMeta.labelKey, statusMeta.label) : statusMeta.label;
							const canViewDetail = statusKey === "shipped" || statusKey === "delivered";

							return (
								<Card key={order._id}>
									<CardContent className="flex flex-col gap-4">
										<div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
											<div className="flex items-start gap-3">
												<span className="flex size-10 shrink-0 items-center justify-center rounded-(--jh-radius-md) bg-(--jh-turmeric-gold)/20 text-(--jh-bark-brown)">
													<Package className="size-5" aria-hidden="true" />
												</span>
												<div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
													<div>
														<p className="text-xs text-muted-foreground">{t("orderHistory.orderPlaced", "Order placed")}</p>
														<p className="font-medium text-foreground">{formatDate(order.createdAt)}</p>
													</div>
													<div>
														<p className="text-xs text-muted-foreground">{t("orderHistory.total", "Total")}</p>
														<p className="font-medium text-foreground">
															₹{((Number(order.totalPrice) || 0) + (Number(order.shippingCharge) || 0)).toFixed(2)}
														</p>
													</div>
													<div>
														<p className="text-xs text-muted-foreground">{t("orderHistory.orderNumber", "Order #")}</p>
														<p className="font-medium text-foreground">{order._id.slice(-6)}</p>
													</div>
												</div>
											</div>
											<Badge variant={statusMeta.variant} className="gap-1">
												<StatusIcon className="size-3.5" aria-hidden="true" />
												{statusLabel}
											</Badge>
										</div>

										{order.retailers?.length > 0 ? (
											<p className="text-sm text-muted-foreground">
												{t("orderHistory.soldBy", "Sold by {{retailers}}", { retailers: order.retailers.join(", ") })}
											</p>
										) : null}

										<ul className="flex flex-col gap-3">
											{order.items.map((item, index) => {
												const medicineImage = item.medicineId?.images?.[0];
												return (
													<li key={index} className="flex items-center gap-3">
														<img
															src={medicineImage ? getImageUrl(medicineImage) : FALLBACK_IMAGE}
															alt={item.medicineId?.name}
															onError={(e) => {
																e.target.onerror = null;
																e.target.src = FALLBACK_IMAGE;
															}}
															className="size-14 shrink-0 rounded-(--jh-radius-md) object-cover"
														/>
														<div className="min-w-0 flex-1">
															<p className="truncate text-sm font-medium text-foreground">{item.medicineId?.name}</p>
															<p className="text-xs text-muted-foreground">
																₹{(Number(item.medicineId?.price) || 0).toFixed(2)} × {item.quantity}
															</p>
														</div>
														<p className="shrink-0 text-sm font-semibold text-foreground">
															₹{(Number(item.subTotal) || 0).toFixed(2)}
														</p>
													</li>
												);
											})}
										</ul>

										{order.shipments?.length > 0 ? (
											<div className="flex flex-col gap-3">
												{order.shipments.map((shipment, idx) => (
													<div key={idx} className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-(--jh-radius-md) border border-border bg-secondary/40 p-3">
														<Truck className="size-4 text-(--jh-bark-brown)" aria-hidden="true" />
														<div className="min-w-0 flex-1">
															<p className="text-sm font-medium text-foreground">
																{shipment.lastPolledStatus || t("orderHistory.handedToDelhivery", "Handed to Delhivery")}
																{shipment.lastPolledLocation ? (
																	<span className="font-normal text-muted-foreground"> · {shipment.lastPolledLocation}</span>
																) : null}
															</p>
															<p className="text-xs text-muted-foreground">
																Delhivery AWB {shipment.trackingId}
																{shipment.shippedAt ? ` · ${t("orderHistory.shipped", "shipped")} ${formatDate(shipment.shippedAt)}` : ""}
															</p>
														</div>
														<Button size="sm" variant="outline" onClick={() => setTrackOrderId({ orderId: order._id, retailerId: shipment.retailerId })}>
															<PackageSearch className="size-3.5" aria-hidden="true" />
															{t("orderHistory.trackShipment", "Track shipment")}
														</Button>
													</div>
												))}
											</div>
										) : null}

										{statusKey === "delivered" && order.review ? (
											<div className="rounded-(--jh-radius-md) bg-secondary/60 p-3">
												<h4 className="text-xs font-semibold text-muted-foreground">{t("orderHistory.yourFeedback", "Your feedback")}</h4>
												<div className="mt-1 flex gap-0.5">
													{[1, 2, 3, 4, 5].map((i) => (
														<Star
															key={i}
															size={16}
															className={
																i <= order.review.rating
																	? "fill-(--jh-turmeric-gold) text-(--jh-turmeric-gold)"
																	: "text-border"
															}
														/>
													))}
												</div>
												{order.review.comment ? (
													<ExpandableText
														text={order.review.comment}
														maxLength={180}
														className="mt-1 text-sm text-foreground"
													/>
												) : null}
												{order.review.deliveredAt ? (
													<p className="mt-1 text-xs text-muted-foreground">
														{t("orderHistory.deliveredOn", "Delivered on {{date}}", { date: formatDate(order.review.deliveredAt) })}
													</p>
												) : null}
											</div>
										) : null}

										<div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
											<div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
												<span className="flex items-center gap-1.5">
													<Truck className="size-3.5" aria-hidden="true" />
													{t("orderHistory.paymentMethod", "Payment method:")}{" "}
													{order.paymentMethod === "cashOnDelivery"
														? t("orderHistory.cod", "Cash on delivery")
														: t("orderHistory.online", "Online payment")}
												</span>
												<span className="flex items-center gap-1.5">
													<CreditCard className="size-3.5" aria-hidden="true" />
													{t("orderHistory.paymentStatus", "Payment status:")} {order.paymentStatus ? (order.paymentStatus.charAt(0).toUpperCase() + order.paymentStatus.slice(1)) : ""}
												</span>
											</div>

											<div className="flex items-center gap-2">
												{order.payoutStatus === "held" ? (
													<Button
														size="sm"
														variant="ghost"
														title="Flag a problem with this order before payout to the retailer is released"
														onClick={() => handleReportIssue(order)}
														disabled={reportingId === order._id}
													>
														{reportingId === order._id ? t("orderHistory.reporting", "Reporting…") : t("orderHistory.reportIssue", "Report an Issue")}
													</Button>
												) : null}

												{canViewDetail ? (
													<Button
														size="sm"
														className="gap-1.5 bg-(--jh-bark-brown) text-primary-foreground hover:bg-(--jh-bark-brown)/90"
														onClick={() => navigate(`/BuyerFeedback/${order._id}`)}
													>
														<Package className="size-4" aria-hidden="true" />
														{statusKey === "shipped"
															? t("orderHistory.updateOrderStatus", "Update order status")
															: t("orderHistory.viewOrder", "View order")}
														<ChevronRight className="size-4" aria-hidden="true" />
													</Button>
												) : null}
											</div>
										</div>
									</CardContent>
								</Card>
							);
						})}
					</div>
				)}
			</div>

			<TrackingDialog
				open={Boolean(trackOrderId)}
				onOpenChange={(next) => !next && setTrackOrderId(null)}
				orderId={trackOrderId?.orderId}
				retailerId={trackOrderId?.retailerId}
				token={auth.token}
			/>
		</main>
	);
};

export default OrderHistory;
