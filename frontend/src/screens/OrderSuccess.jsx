import { useContext, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CheckCircle2, Clock, XCircle, Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { authFetch } from "../utils/authFetch";
import { BACKEND_URL } from "../config";
import { CartContext } from "../context/CartContext";

const PENDING_CF_KEY = "jh_pending_cashfree_order";

function OrderSuccess() {
	const [searchParams] = useSearchParams();
	const cartContext = useContext(CartContext);
	const orderId = searchParams.get("order_id");

	const [status, setStatus] = useState("verifying"); // 'verifying' | 'paid' | 'pending' | 'failed'
	const [message, setMessage] = useState("Verifying your Cashfree payment...");
	const [flowType, setFlowType] = useState("medicine_order");
	const [createdOrderId, setCreatedOrderId] = useState(null);

	useEffect(() => {
		let cancelled = false;

		const verifyAndFinalize = async () => {
			if (!orderId) {
				setStatus("failed");
				setMessage("Missing payment reference ID in return URL.");
				return;
			}

			let pendingMeta = null;
			try {
				const raw = sessionStorage.getItem(PENDING_CF_KEY);
				if (raw) {
					const parsed = JSON.parse(raw);
					if (parsed?.cashfreeOrderId === orderId) {
						pendingMeta = parsed;
						setFlowType(parsed.type || "medicine_order");
					}
				}
			} catch {
				// Ignore malformed sessionStorage
			}

			try {
				const verifyRes = await authFetch(`${BACKEND_URL}/api/payment/verify-payment`, {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({ cashfreeOrderId: orderId }),
				});
				const verifyData = await verifyRes.json();

				if (!verifyRes.ok || !verifyData.verified) {
					if (!cancelled) {
						setStatus(verifyData.status === "ACTIVE" ? "pending" : "failed");
						setMessage(verifyData.message || "Payment has not been completed yet.");
					}
					return;
				}

				if (pendingMeta?.type === "medicine_order" && pendingMeta.orderPayload) {
					const orderRes = await authFetch(`${BACKEND_URL}/api/orders/add-orders`, {
						method: "POST",
						headers: { "Content-Type": "application/json" },
						body: JSON.stringify({
							...pendingMeta.orderPayload,
							cashfreeOrderId: orderId,
							cashfreePaymentId: verifyData.cfOrderId ? String(verifyData.cfOrderId) : orderId,
						}),
					});
					const orderData = await orderRes.json();
					if (orderRes.ok) {
						setCreatedOrderId(orderData._id);
						cartContext?.fetchCartCount?.();
						sessionStorage.removeItem(PENDING_CF_KEY);
					} else if (orderRes.status === 409) {
						// Already created before redirect completed
						sessionStorage.removeItem(PENDING_CF_KEY);
					} else {
						throw new Error(orderData.message || "Payment succeeded, but order placement failed.");
					}
				} else if (pendingMeta?.type === "consultation" && pendingMeta.bookingId) {
					const bkgRes = await authFetch(`${BACKEND_URL}/api/bookings/${pendingMeta.bookingId}/verify-payment`, {
						method: "PUT",
						headers: { "Content-Type": "application/json" },
						body: JSON.stringify({
							cashfreeOrderId: orderId,
							cashfreePaymentId: verifyData.cfOrderId ? String(verifyData.cfOrderId) : orderId,
						}),
					});
					const bkgData = await bkgRes.json();
					if (!bkgRes.ok) {
						throw new Error(bkgData.error || "Payment received, but booking verification failed.");
					}
					sessionStorage.removeItem(PENDING_CF_KEY);
				} else if (pendingMeta?.type === "diet_plan" && pendingMeta.bookingId) {
					const dietRes = await authFetch(`${BACKEND_URL}/api/bookings/${pendingMeta.bookingId}/add-diet-plan`, {
						method: "POST",
						headers: { "Content-Type": "application/json" },
						body: JSON.stringify({
							cashfreeOrderId: orderId,
							cashfreePaymentId: verifyData.cfOrderId ? String(verifyData.cfOrderId) : orderId,
						}),
					});
					const dietData = await dietRes.json();
					if (!dietRes.ok && dietRes.status !== 409) {
						throw new Error(dietData.error || "Payment received, but diet plan confirmation failed.");
					}
					sessionStorage.removeItem(PENDING_CF_KEY);
				}

				if (!cancelled) {
					setStatus("paid");
					setMessage("Your payment has been verified successfully.");
				}
			} catch (err) {
				if (!cancelled) {
					setStatus("failed");
					setMessage(err.message || "Unable to verify payment status.");
				}
			}
		};

		verifyAndFinalize();
		return () => {
			cancelled = true;
		};
	}, [orderId]);

	return (
		<main className="flex min-h-[70vh] items-center justify-center bg-background px-4 py-12">
			<Card className="w-full max-w-md text-center">
				<CardHeader>
					<div className="mx-auto mb-2 flex size-12 items-center justify-center rounded-full bg-secondary">
						{status === "verifying" && <Loader2 className="size-6 animate-spin text-primary" />}
						{status === "paid" && <CheckCircle2 className="size-7 text-emerald-600" />}
						{status === "pending" && <Clock className="size-7 text-amber-500" />}
						{status === "failed" && <XCircle className="size-7 text-destructive" />}
					</div>
					<CardTitle className="font-display text-xl">
						{status === "verifying" && "Confirming Payment"}
						{status === "paid" && "Payment Successful"}
						{status === "pending" && "Payment Pending"}
						{status === "failed" && "Payment Verification Issue"}
					</CardTitle>
				</CardHeader>
				<CardContent className="flex flex-col gap-4">
					<p className="text-sm text-muted-foreground">{message}</p>
					{orderId && (
						<p className="rounded-md bg-secondary/50 px-3 py-2 text-xs font-mono text-foreground">
							Reference ID: {orderId}
						</p>
					)}
					{createdOrderId && (
						<p className="text-xs text-muted-foreground">Order ID: #{createdOrderId.slice(-6)}</p>
					)}
					<div className="mt-2 flex flex-wrap justify-center gap-3">
						{flowType === "medicine_order" ? (
							<Button asChild>
								<Link to="/order-history">View Order History</Link>
							</Button>
						) : (
							<Button asChild>
								<Link to="/appointed-doctor">View Appointments</Link>
							</Button>
						)}
						<Button variant="outline" asChild>
							<Link to="/patient-home">Go to Home</Link>
						</Button>
					</div>
				</CardContent>
			</Card>
		</main>
	);
}

export default OrderSuccess;
