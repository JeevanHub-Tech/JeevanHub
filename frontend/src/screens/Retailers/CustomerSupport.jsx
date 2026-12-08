import { useState, useEffect, useContext, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
	Headset,
	Mail,
	Phone,
	Clock,
	Send,
	CheckCircle2,
	Loader2,
	LifeBuoy,
	Truck,
	Wallet,
	PackagePlus,
	ArrowRight,
	Ticket,
} from "lucide-react";

import { DashboardShell, DashboardPageHeader } from "@/components/layout/DashboardShell";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field, FieldLabel } from "@/components/ui/field";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { AuthContext } from "@/context/AuthContext";
import { authFetch } from "@/utils/authFetch";
import { BACKEND_URL } from "@/config";
import { formatDate } from "@/lib/date";

function CustomerSupport() {
	const { t } = useTranslation();
	const navigate = useNavigate();
	const { auth } = useContext(AuthContext);
	const user = auth?.user;

	const categories = [
		{ value: "payouts", label: t("retailerCustomerSupport.categories.payouts", "Payouts & 7-Day Escrow") },
		{ value: "shipping", label: t("retailerCustomerSupport.categories.shipping", "Delhivery Shipping & AWB") },
		{ value: "catalog", label: t("retailerCustomerSupport.categories.catalog", "Bulk Medicine Upload & Inventory") },
		{ value: "orders", label: t("retailerCustomerSupport.categories.orders", "Customer Orders & Disputes") },
		{ value: "account", label: t("retailerCustomerSupport.categories.account", "Account, License & Verification") },
		{ value: "general", label: t("retailerCustomerSupport.categories.general", "General Query") },
	];

	const [form, setForm] = useState({
		category: "payouts",
		subject: "",
		phone: user?.phone || "",
		email: user?.email || "",
		message: "",
	});
	const [submitting, setSubmitting] = useState(false);
	const [submitSuccess, setSubmitSuccess] = useState("");
	const [submitError, setSubmitError] = useState("");

	const [tickets, setTickets] = useState([]);
	const [ticketsLoading, setTicketsLoading] = useState(true);

	useEffect(() => {
		setForm((prev) => ({
			...prev,
			phone: prev.phone || user?.phone || "",
			email: prev.email || user?.email || "",
		}));
	}, [user?.phone, user?.email]);

	const fetchMyTickets = useCallback(async () => {
		const token = localStorage.getItem("token");
		if (!token) {
			setTicketsLoading(false);
			return;
		}
		setTicketsLoading(true);
		try {
			const res = await authFetch(`${BACKEND_URL}/api/callback-requests/my`, {
				headers: { Authorization: `Bearer ${token}` },
			});
			if (res.ok) {
				const data = await res.json();
				setTickets(Array.isArray(data.tickets) ? data.tickets : []);
			}
		} catch (err) {
			console.error("Failed to fetch support requests:", err);
		} finally {
			setTicketsLoading(false);
		}
	}, []);

	useEffect(() => {
		fetchMyTickets();
	}, [fetchMyTickets]);

	const handleSubmit = async (e) => {
		e.preventDefault();
		setSubmitError("");
		setSubmitSuccess("");
		setSubmitting(true);

		try {
			const token = localStorage.getItem("token");
			const displayName = user?.BusinessName || `${user?.firstName || ""} ${user?.lastName || ""}`.trim() || "Retailer";
			const res = await authFetch(`${BACKEND_URL}/api/callback-requests/ticket`, {
				method: "POST",
				headers: {
					"Content-Type": "application/json",
					Authorization: `Bearer ${token}`,
				},
				body: JSON.stringify({
					name: displayName,
					email: form.email,
					phone: form.phone,
					category: form.category,
					subject: form.subject,
					message: form.message,
				}),
			});
			const data = await res.json();
			if (!res.ok) {
				throw new Error(data.message || t("retailerCustomerSupport.submitError", "Failed to submit support request."));
			}

			setSubmitSuccess(t("retailerCustomerSupport.submitSuccess", "Support request submitted! Our partner team will reach out shortly."));
			setForm((prev) => ({ ...prev, subject: "", message: "" }));
			if (data.ticket) {
				setTickets((prev) => [data.ticket, ...prev]);
			} else {
				await fetchMyTickets();
			}
		} catch (err) {
			setSubmitError(err.message || t("retailerCustomerSupport.submitError", "Failed to submit support request."));
		} finally {
			setSubmitting(false);
		}
	};

	const categoryLabelMap = Object.fromEntries(categories.map((c) => [c.value, c.label]));

	const quickGuides = [
		{
			icon: Wallet,
			title: t("retailerCustomerSupport.guides.payoutsTitle", "7-Day Escrow & Cashfree Payouts"),
			body: t(
				"retailerCustomerSupport.guides.payoutsDesc",
				"Online order payouts enter a 7-day escrow hold upon delivery and settle automatically to your primary UPI or bank account via Cashfree (after 2% platform fee + shipping)."
			),
			actionLabel: t("retailerCustomerSupport.guides.payoutsAction", "Manage Payout Methods"),
			to: "/profile/retailer",
		},
		{
			icon: Truck,
			title: t("retailerCustomerSupport.guides.shippingTitle", "Delhivery AWB & Warehouse Pickup"),
			body: t(
				"retailerCustomerSupport.guides.shippingDesc",
				"Connect your Delhivery token/webhook and configure your exact pickup warehouse name in your profile before shipping orders."
			),
			actionLabel: t("retailerCustomerSupport.guides.shippingAction", "Open My Orders"),
			to: "/my-orders",
		},
		{
			icon: PackagePlus,
			title: t("retailerCustomerSupport.guides.catalogTitle", "Bulk Excel & ZIP Medicine Uploads"),
			body: t(
				"retailerCustomerSupport.guides.catalogDesc",
				"Upload your distributor price sheet (.xlsx/.csv) alongside a ZIP archive of product photos to populate or update your catalog in bulk."
			),
			actionLabel: t("retailerCustomerSupport.guides.catalogAction", "Go to Bulk Upload"),
			to: "/manage-products/add",
		},
	];

	return (
		<DashboardShell>
			<DashboardPageHeader
				title={
					<span className="flex items-center gap-2.5">
						<Headset className="size-7 text-primary" />
						{t("retailerCustomerSupport.title", "Partner Support Center")}
					</span>
				}
				description={t(
					"retailerCustomerSupport.subtitle",
					"Raise a support ticket for orders, Delhivery shipments, or Cashfree settlements, or reach our partner care team directly."
				)}
			/>

			<div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
				<div className="flex flex-col gap-6 lg:col-span-7">
					<Card className="p-6">
						<h2 className="mb-1 text-lg font-semibold text-foreground">
							{t("retailerCustomerSupport.formTitle", "Submit a Support Request")}
						</h2>
						<p className="mb-5 text-sm text-muted-foreground">
							{t("retailerCustomerSupport.formDesc", "Describe your issue below and our operations team will contact you via phone or email.")}
						</p>

						{submitSuccess && (
							<Alert className="mb-4 border-primary/30 bg-primary/5">
								<CheckCircle2 className="size-4 text-primary" />
								<AlertDescription>{submitSuccess}</AlertDescription>
							</Alert>
						)}

						{submitError && (
							<Alert variant="destructive" className="mb-4">
								<AlertDescription>{submitError}</AlertDescription>
							</Alert>
						)}

						<form onSubmit={handleSubmit} className="flex flex-col gap-4">
							<div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
								<Field>
									<FieldLabel htmlFor="support-category">
										{t("retailerCustomerSupport.categoryLabel", "Topic")}
									</FieldLabel>
									<Select
										value={form.category}
										onValueChange={(value) => setForm((prev) => ({ ...prev, category: value }))}
										items={categories}
									>
										<SelectTrigger id="support-category">
											<SelectValue />
										</SelectTrigger>
										<SelectContent>
											{categories.map((c) => (
												<SelectItem key={c.value} value={c.value}>
													{c.label}
												</SelectItem>
											))}
										</SelectContent>
									</Select>
								</Field>

								<Field>
									<FieldLabel htmlFor="support-phone">
										{t("retailerCustomerSupport.phoneLabel", "Contact Phone")}
									</FieldLabel>
									<Input
										id="support-phone"
										type="tel"
										value={form.phone}
										onChange={(e) => setForm((prev) => ({ ...prev, phone: e.target.value }))}
										placeholder={t("retailerCustomerSupport.phonePlaceholder", "10-digit phone number")}
										required
									/>
								</Field>
							</div>

							<div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
								<Field>
									<FieldLabel htmlFor="support-email">
										{t("retailerCustomerSupport.emailLabel", "Contact Email")}
									</FieldLabel>
									<Input
										id="support-email"
										type="email"
										value={form.email}
										onChange={(e) => setForm((prev) => ({ ...prev, email: e.target.value }))}
										placeholder="partner@example.com"
									/>
								</Field>

								<Field>
									<FieldLabel htmlFor="support-subject">
										{t("retailerCustomerSupport.subjectLabel", "Subject")}
									</FieldLabel>
									<Input
										id="support-subject"
										value={form.subject}
										onChange={(e) => setForm((prev) => ({ ...prev, subject: e.target.value }))}
										placeholder={t("retailerCustomerSupport.subjectPlaceholder", "e.g. Settlement status for Order #...")}
										required
									/>
								</Field>
							</div>

							<Field>
								<FieldLabel htmlFor="support-message">
									{t("retailerCustomerSupport.messageLabel", "Details")}
								</FieldLabel>
								<Textarea
									id="support-message"
									rows={4}
									value={form.message}
									onChange={(e) => setForm((prev) => ({ ...prev, message: e.target.value }))}
									placeholder={t("retailerCustomerSupport.messagePlaceholder", "Include any order ID, AWB tracking number, or SKU details to speed up resolution...")}
									required
								/>
							</Field>

							<div className="flex justify-end">
								<Button type="submit" disabled={submitting}>
									{submitting ? (
										<>
											<Loader2 className="size-4 animate-spin" />
											{t("retailerCustomerSupport.submitting", "Submitting...")}
										</>
									) : (
										<>
											<Send className="size-4" />
											{t("retailerCustomerSupport.submitButton", "Send Request")}
										</>
									)}
								</Button>
							</div>
						</form>
					</Card>

					<Card className="p-6">
						<div className="mb-4 flex items-center justify-between gap-2">
							<h2 className="flex items-center gap-2 text-lg font-semibold text-foreground">
								<Ticket className="size-5 text-primary" />
								{t("retailerCustomerSupport.historyTitle", "Your Recent Support Requests")}
							</h2>
							<Badge variant="outline">{tickets.length}</Badge>
						</div>

						{ticketsLoading ? (
							<div className="flex flex-col gap-3">
								<Skeleton className="h-16 w-full" />
								<Skeleton className="h-16 w-full" />
							</div>
						) : tickets.length === 0 ? (
							<p className="py-6 text-center text-sm text-muted-foreground">
								{t("retailerCustomerSupport.noTickets", "You have not submitted any support requests yet.")}
							</p>
						) : (
							<div className="flex flex-col gap-3">
								{tickets.map((ticket) => (
									<div key={ticket._id} className="rounded-lg border border-border bg-card p-4">
										<div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
											<span className="font-semibold text-foreground">
												{ticket.subject || categoryLabelMap[ticket.category] || t("retailerCustomerSupport.categories.general", "General Query")}
											</span>
											<div className="flex items-center gap-2">
												{ticket.category && (
													<Badge variant="outline" className="text-xs">
														{categoryLabelMap[ticket.category] || ticket.category}
													</Badge>
												)}
												<Badge variant={ticket.status === "contacted" ? "default" : "secondary"}>
													{ticket.status === "contacted"
														? t("retailerCustomerSupport.statusContacted", "Contacted")
														: t("retailerCustomerSupport.statusPending", "Pending")}
												</Badge>
											</div>
										</div>
										<p className="text-sm text-muted-foreground">{ticket.message}</p>
										<p className="mt-2 text-xs text-muted-foreground">
											{t("retailerCustomerSupport.submittedOn", "Submitted on {{date}}", {
												date: formatDate(ticket.createdAt),
											})}
										</p>
									</div>
								))}
							</div>
						)}
					</Card>
				</div>

				<div className="flex flex-col gap-6 lg:col-span-5">
					<Card className="border-primary/20 bg-primary/5 p-6">
						<h2 className="mb-4 flex items-center gap-2 text-lg font-semibold text-foreground">
							<LifeBuoy className="size-5 text-primary" />
							{t("retailerCustomerSupport.directChannelsTitle", "Direct Partner Desk")}
						</h2>
						<div className="flex flex-col gap-4 text-sm">
							<div className="flex items-start gap-3">
								<Mail className="mt-0.5 size-4 shrink-0 text-primary" />
								<div>
									<p className="font-medium text-foreground">
										{t("retailerCustomerSupport.emailSupport", "Partner Support Email")}
									</p>
									<a href="mailto:jeevanhub0@gmail.com" className="text-primary hover:underline">
										jeevanhub0@gmail.com
									</a>
								</div>
							</div>
							<div className="flex items-start gap-3">
								<Phone className="mt-0.5 size-4 shrink-0 text-primary" />
								<div>
									<p className="font-medium text-foreground">
										{t("retailerCustomerSupport.phoneSupport", "Helpline / WhatsApp")}
									</p>
									<a href="tel:+918688324518" className="text-primary hover:underline">
										+91 86883 24518
									</a>
								</div>
							</div>
							<div className="flex items-start gap-3">
								<Clock className="mt-0.5 size-4 shrink-0 text-primary" />
								<div>
									<p className="font-medium text-foreground">
										{t("retailerCustomerSupport.hoursLabel", "Support Hours")}
									</p>
									<p className="text-muted-foreground">
										{t("retailerCustomerSupport.hoursValue", "Mon – Sat, 9:00 AM – 6:00 PM IST")}
									</p>
								</div>
							</div>
						</div>
					</Card>

					<Card className="p-6">
						<h2 className="mb-4 text-lg font-semibold text-foreground">
							{t("retailerCustomerSupport.quickHelpTitle", "Retailer Self-Service Guides")}
						</h2>
						<div className="flex flex-col gap-4">
							{quickGuides.map((guide) => (
								<div key={guide.to} className="rounded-lg border border-border p-4">
									<h3 className="mb-1 flex items-center gap-2 text-sm font-semibold text-foreground">
										<guide.icon className="size-4 text-primary" />
										{guide.title}
									</h3>
									<p className="mb-3 text-xs leading-relaxed text-muted-foreground">{guide.body}</p>
									<Button variant="outline" size="sm" onClick={() => navigate(guide.to)}>
										{guide.actionLabel}
										<ArrowRight className="size-3.5" />
									</Button>
								</div>
							))}
						</div>
					</Card>
				</div>
			</div>
		</DashboardShell>
	);
}

export default CustomerSupport;
