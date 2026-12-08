import { useState, useEffect, useCallback } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ShoppingBag, MessageCircleMore, Mail, Phone, MapPin, ArrowLeft, Briefcase } from "lucide-react";

import { DashboardShell, DashboardPageHeader } from "@/components/layout/DashboardShell";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Empty, EmptyHeader, EmptyTitle, EmptyDescription } from "@/components/ui/empty";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import RetailerOrdersTab from "./RetailerOrdersTab";
import RetailerProfileTab from "./RetailerProfileTab";
import RetailerFeedbackTab from "./RetailerFeedbackTab";
import { BACKEND_URL } from "../../../config";
import { authFetch } from "../../../utils/authFetch";

const tabs = [
	{ name: "Profile", icon: Briefcase },
	{ name: "Orders", icon: ShoppingBag },
	{ name: "Feedback", icon: MessageCircleMore },
];

const RetailerFullDetails = () => {
	const navigate = useNavigate();
	const { id: retailerId } = useParams();
	const [activeTab, setActiveTab] = useState("Profile");
	const [retailer, setRetailer] = useState(null);
	const [loading, setLoading] = useState(Boolean(retailerId));
	const [error, setError] = useState(null);

	const loadRetailer = useCallback(async () => {
		if (!retailerId) {
			setLoading(false);
			return;
		}
		setLoading(true);
		setError(null);
		try {
			const token = localStorage.getItem("token");
			const res = await authFetch(`${BACKEND_URL}/api/retailers/getSingleRetailer/${retailerId}`, {
				headers: {
					Authorization: `Bearer ${token}`,
				},
			});

			if (!res.ok) {
				const errorData = await res.json().catch(() => ({}));
				throw new Error(errorData.message || "Failed to fetch retailer");
			}

			const data = await res.json();
			setRetailer(data);
		} catch (err) {
			console.error("Error fetching retailer:", err);
			setError(err.message || "Failed to fetch retailer");
		} finally {
			setLoading(false);
		}
	}, [retailerId]);

	useEffect(() => {
		loadRetailer();
	}, [loadRetailer]);

	const renderContent = () => {
		switch (activeTab) {
			case "Profile":
				return <RetailerProfileTab retailer={retailer} />;
			case "Orders":
				return <RetailerOrdersTab retailerId={retailerId} />;
			case "Feedback":
				return <RetailerFeedbackTab retailerId={retailerId} />;
			default:
				return null;
		}
	};

	if (loading) {
		return (
			<DashboardShell>
				<div className="flex flex-col gap-6">
					<Skeleton className="h-10 w-44" />
					<div className="grid grid-cols-1 gap-6 lg:grid-cols-[320px_1fr]">
						<Skeleton className="h-80 w-full" />
						<Skeleton className="h-96 w-full" />
					</div>
				</div>
			</DashboardShell>
		);
	}

	if (error) {
		return (
			<DashboardShell>
				<Button variant="ghost" className="mb-4 -ml-2" onClick={() => navigate(-1)}>
					<ArrowLeft data-icon="inline-start" /> Back to Retailers
				</Button>
				<Empty>
					<EmptyHeader>
						<EmptyTitle>Could not load retailer profile</EmptyTitle>
						<EmptyDescription>{error}</EmptyDescription>
					</EmptyHeader>
					<Button onClick={loadRetailer}>Retry</Button>
				</Empty>
			</DashboardShell>
		);
	}

	if (!retailer) {
		return (
			<DashboardShell>
				<Button variant="ghost" className="mb-4 -ml-2" onClick={() => navigate(-1)}>
					<ArrowLeft data-icon="inline-start" /> Back to Retailers
				</Button>
				<Empty>
					<EmptyHeader>
						<EmptyTitle>Retailer not found</EmptyTitle>
						<EmptyDescription>
							{retailerId
								? "No retailer record matched the requested ID."
								: "Select a retailer from the management list to inspect their profile."}
						</EmptyDescription>
					</EmptyHeader>
					<Button onClick={() => navigate("/admin/medicine-orders")}>Go to Retailers</Button>
				</Empty>
			</DashboardShell>
		);
	}

	const initial = (retailer.firstName || retailer.BusinessName || "?").charAt(0).toUpperCase();

	return (
		<DashboardShell>
			<Button variant="ghost" className="mb-4 -ml-2" onClick={() => navigate(-1)}>
				<ArrowLeft data-icon="inline-start" /> Back to Retailers
			</Button>

			<DashboardPageHeader title="Retailer Profile" description="Detailed information and activity" />

			<div className="grid grid-cols-1 gap-6 lg:grid-cols-[320px_1fr]">
				<Card className="h-fit p-6 text-center">
					<Avatar className="mx-auto size-20 text-2xl">
						<AvatarFallback>{initial}</AvatarFallback>
					</Avatar>
					<h2 className="mt-3 text-lg font-semibold text-foreground">
						{`${retailer.firstName || ""} ${retailer.lastName || ""}`.trim() || retailer.BusinessName || "Retailer"}
					</h2>
					<p className="text-sm text-muted-foreground">{retailer.BusinessName || "—"}</p>

					<Separator className="my-5" />

					<div className="flex flex-col gap-2 text-left text-sm text-foreground/80">
						<p className="flex items-center gap-2">
							<Mail className="size-4 shrink-0 text-muted-foreground" /> {retailer.email || "—"}
						</p>
						<p className="flex items-center gap-2">
							<Phone className="size-4 shrink-0 text-muted-foreground" /> {retailer.phone || "—"}
						</p>
						<p className="flex items-center gap-2">
							<MapPin className="size-4 shrink-0 text-muted-foreground" /> ZipCode - {retailer.zipCode || "—"}
						</p>
					</div>
				</Card>

				<div>
					<Tabs value={activeTab} onValueChange={setActiveTab}>
						<TabsList className="mb-6 h-auto flex-wrap">
							{tabs.map((tab) => (
								<TabsTrigger key={tab.name} value={tab.name}>
									<tab.icon data-icon="inline-start" />
									{tab.name}
								</TabsTrigger>
							))}
						</TabsList>
						<TabsContent value={activeTab}>{renderContent()}</TabsContent>
					</Tabs>
				</div>
			</div>
		</DashboardShell>
	);
};

export default RetailerFullDetails;
