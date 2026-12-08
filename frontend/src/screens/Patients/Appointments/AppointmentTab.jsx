import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
	AlertCircle,
	Calendar,
	ChevronDown,
	Clock,
	Link as LinkIcon,
	Loader2,
	Mail,
	MessageSquareText,
	Pencil,
	Pill,
	Plus,
	RotateCcw,
	Salad,
	ShoppingBag,
	Star,
	Stethoscope,
	UploadCloud,
	Video,
	X,
	XCircle,
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { ExpandableText } from "@/components/ui/expandable-text";
import { cn } from "@/lib/utils";
import ShareRecordModal from "./ShareRecordModal";
import { authFetch } from "../../../utils/authFetch";
import { BACKEND_URL, CASHFREE_ENV } from "../../../config";

const BACKEND = BACKEND_URL;

// A booking is still open for sharing records: any time up to the appointment,
// or within 24h after it (matches the backend's isWithinSharingWindow check).
const isWithinSharingWindow = (dateOfAppointment) => {
	const now = new Date();
	const appointmentTime = new Date(dateOfAppointment);
	if (appointmentTime >= now) return true;
	const hoursSinceAppointment = (now - appointmentTime) / (1000 * 60 * 60);
	return hoursSinceAppointment <= 24;
};

const formatDate = (d) => new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });

const STATUS_VARIANTS = {
	Upcoming: "default",
	Pending: "warning",
	Denied: "destructive",
	Completed: "success",
	"Cancelled by Doctor": "destructive",
	Rescheduled: "warning",
};

// Collapsed by default (keeps cards short) — expands to show dosage/instructions
// per medicine, plus the visit's diagnosis if one was recorded.
const PrescriptionSummary = ({ diagnosis, supplements }) => {
	const { t } = useTranslation();
	const [open, setOpen] = useState(false);
	const count = supplements?.length || 0;
	const hasDiagnosis = Boolean(diagnosis && diagnosis.trim());
	const hasSupplements = count > 0;

	let headerTitle = t("appointedDoctor.diagnosisPrescription", "Diagnosis & Prescription");
	if (hasDiagnosis && hasSupplements) {
		headerTitle = `${t("appointedDoctor.diagnosisRecorded", "Diagnosis recorded")} · ${t("appointedDoctor.medicinesPrescribed", { count })}`;
	} else if (hasDiagnosis) {
		headerTitle = `${t("appointedDoctor.diagnosisRecorded", "Diagnosis recorded")} · ${t("appointedDoctor.medicinesNotProvided", "Medicines not provided")}`;
	} else if (hasSupplements) {
		headerTitle = `${t("appointedDoctor.diagnosisNotProvided", "Diagnosis not provided")} · ${t("appointedDoctor.medicinesPrescribed", { count })}`;
	} else {
		headerTitle = `${t("appointedDoctor.diagnosisNotProvided", "Diagnosis not provided")} · ${t("appointedDoctor.medicinesNotProvided", "Medicines not provided")}`;
	}

	return (
		<div className="mt-3 rounded-(--jh-radius-md) bg-secondary/60">
			<button
				type="button"
				onClick={() => setOpen((o) => !o)}
				aria-expanded={open}
				className="flex w-full items-center gap-1.5 px-3 py-2 text-left text-xs font-semibold text-foreground/80 hover:text-foreground"
			>
				<Stethoscope size={14} className={hasDiagnosis || hasSupplements ? "text-primary" : "text-muted-foreground"} />
				<span>{headerTitle}</span>
				<ChevronDown size={14} className={cn("ml-auto text-muted-foreground transition-transform", open && "rotate-180")} />
			</button>
			{open ? (
				<div className="flex flex-col gap-2 border-t border-border px-3 pb-3 pt-2 text-sm">
					{hasDiagnosis ? (
						<p className="flex items-start gap-1.5 text-foreground">
							<Stethoscope size={13} className="mt-0.5 shrink-0 text-primary" />
							<span><strong>{t("appointedDoctor.diagnosisLabel", "Diagnosis:")}</strong> {diagnosis}</span>
						</p>
					) : (
						<p className="flex items-start gap-1.5 text-xs text-muted-foreground">
							<Stethoscope size={13} className="mt-0.5 shrink-0" />
							<span><strong>{t("appointedDoctor.diagnosisLabel", "Diagnosis:")}</strong> {t("appointedDoctor.notProvided", "Not provided")}</span>
						</p>
					)}

					{hasSupplements ? (
						<div className="flex flex-col gap-1.5">
							{supplements.map((s, i) => (
								<div key={s._id || i} className="flex flex-col gap-0.5 rounded-md bg-card px-2.5 py-2">
									<div className="flex items-center justify-between gap-2">
										<span className="font-semibold text-foreground">
											<span className="font-medium text-muted-foreground">{t("appointedDoctor.medicineLabel", "Medicine: ")}</span>
											{s.medicineName || t("appointedDoctor.notProvided", "Not provided")}
										</span>
										{s.medicineId ? (
											<Link
												to={`/medicines/${s.medicineId}`}
												className="shrink-0 text-xs font-semibold text-primary hover:underline"
											>
												{t("appointedDoctor.viewInStore", "View in store")}
											</Link>
										) : null}
									</div>
									<span className="text-xs text-muted-foreground">
										<strong>{t("appointedDoctor.dosageLabel", "Dosage:")}</strong> {s.dosage || t("appointedDoctor.notProvided", "Not provided")}
									</span>
									<span className="text-xs text-muted-foreground">
										<strong>{t("appointedDoctor.instructionsLabel", "Instructions:")}</strong> {s.instructions || t("appointedDoctor.notProvided", "Not provided")}
									</span>
								</div>
							))}
						</div>
					) : (
						<p className="flex items-start gap-1.5 text-xs text-muted-foreground">
							<Pill size={13} className="mt-0.5 shrink-0" />
							<span><strong>{t("appointedDoctor.medicinesLabel", "Medicines:")}</strong> {t("appointedDoctor.notProvided", "Not provided")}</span>
						</p>
					)}
				</div>
			) : null}
		</div>
	);
};

// The reason-for-visit is often a full paragraph — it gets its own section
// (same visual treatment as the doctor's-message note) instead of being
// squeezed into the meta strip. Only editable on upcoming appointments.
const IllnessSection = ({ appointmentId, illness, editable, onSaved }) => {
	const { t } = useTranslation();
	const [editing, setEditing] = useState(false);
	const [value, setValue] = useState(illness || "");
	const [saving, setSaving] = useState(false);

	if (!illness && !editable) return null;

	if (editing) {
		const handleSave = async () => {
			const trimmed = value.trim();
			if (!trimmed) {
				alert("Description cannot be empty.");
				return;
			}
			setSaving(true);
			try {
				const response = await authFetch(`${BACKEND}/api/bookings/${appointmentId}/illness`, {
					method: "PUT",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({ patientIllness: trimmed }),
				});
				if (!response.ok) {
					const err = await response.json().catch(() => ({}));
					throw new Error(err.error || "Failed to update");
				}
				onSaved(appointmentId, trimmed);
				setEditing(false);
			} catch (err) {
				alert(err.message);
			} finally {
				setSaving(false);
			}
		};

		return (
			<div className="mt-3 flex flex-col gap-1.5 rounded-(--jh-radius-md) bg-secondary/60 p-3">
				<span className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
					<Stethoscope size={13} /> {t("appointedDoctor.reasonForVisit", "Reason for visit")}
				</span>
				<textarea
					value={value}
					onChange={(e) => setValue(e.target.value)}
					rows={3}
					placeholder={t("appointedDoctor.describeSymptomsPlaceholder", "Describe your symptoms or reason for this visit...")}
					className="w-full rounded-md border border-input bg-card px-2.5 py-1.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
				/>
				<div className="flex gap-2">
					<Button size="sm" onClick={handleSave} disabled={saving}>
						{saving ? t("appointedDoctor.saving", "Saving...") : t("appointedDoctor.save", "Save")}
					</Button>
					<Button
						size="sm"
						variant="ghost"
						onClick={() => {
							setValue(illness || "");
							setEditing(false);
						}}
						disabled={saving}
					>
						{t("appointedDoctor.cancel", "Cancel")}
					</Button>
				</div>
			</div>
		);
	}

	return (
		<div className="mt-3 rounded-(--jh-radius-md) bg-secondary/60 p-3">
			<span className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
				<Stethoscope size={13} /> {t("appointedDoctor.reasonForVisit", "Reason for visit")}
				{editable ? (
					<button
						type="button"
						onClick={() => {
							setValue(illness || "");
							setEditing(true);
						}}
						aria-label="Edit reason for visit"
						className="ml-auto rounded p-0.5 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
					>
						<Pencil size={12} />
					</button>
				) : null}
			</span>
			<p className="mt-1 text-sm text-foreground">{illness || t("appointedDoctor.notProvided", "Not provided")}</p>
		</div>
	);
};

const AppointmentTab = ({
	activeTab,
	upcomingAppointments,
	pendingDoctors,
	deniedDoctors,
	previousAppointments,
	supplements,
	onRatingClick,
	onIllnessUpdated,
	onRequestCancelled,
	onReload,
}) => {
	const { t } = useTranslation();
	const navigate = useNavigate();
	// { bookingId, mode: 'upload' | 'reference' } — which action opened the modal
	// decides which of ShareRecordModal's two modes it should start on.
	const [shareModal, setShareModal] = useState(null);
	const [cancellingId, setCancellingId] = useState(null);
	const [rebookingId, setRebookingId] = useState(null);
	const [reportingId, setReportingId] = useState(null);
	const [dietModalAppointment, setDietModalAppointment] = useState(null);
	const [showManualUpi, setShowManualUpi] = useState(false);
	const [screenshotFiles, setScreenshotFiles] = useState([]);
	const [uploadingScreenshot, setUploadingScreenshot] = useState(false);
	const [payingViaCashfree, setPayingViaCashfree] = useState(false);

	const getDietFee = (appointment) => {
		if (!appointment) return 299;
		const docFee = appointment.doctorId?.dietPlanFee;
		if (docFee !== undefined && docFee !== null) {
			return Number(docFee);
		}
		if (appointment.dietPlanFee && Number(appointment.dietPlanFee) > 0) {
			return Number(appointment.dietPlanFee);
		}
		return 299;
	};

	const handleCashfreeDietPayment = async (appointment) => {
		if (!appointment) return;
		setPayingViaCashfree(true);
		try {
			const fee = getDietFee(appointment);
			const token = localStorage.getItem("token");

			const orderRes = await authFetch(`${BACKEND}/api/payment/create-order`, {
				method: "POST",
				headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
				body: JSON.stringify({
					amount: fee,
					customerName: appointment.patientName || undefined,
					bookingId: appointment._id,
					purpose: "diet_plan"
				}),
			});
			const cfOrder = await orderRes.json();
			if (!orderRes.ok || !cfOrder.payment_session_id) {
				throw new Error(cfOrder.error || "Could not initialize payment order.");
			}

			if (!window.Cashfree) {
				throw new Error("Cashfree SDK is loading. Please try again in a moment.");
			}

			try {
				sessionStorage.setItem("jh_pending_cashfree_order", JSON.stringify({
					type: "diet_plan",
					bookingId: appointment._id,
					cashfreeOrderId: cfOrder.order_id
				}));
			} catch {}

			const cashfree = window.Cashfree({ mode: CASHFREE_ENV });
			const checkoutOptions = {
				paymentSessionId: cfOrder.payment_session_id,
				redirectTarget: "_modal"
			};

			const result = await cashfree.checkout(checkoutOptions);
			if (result?.redirect) {
				return;
			}
			if (result?.error) {
				try { sessionStorage.removeItem("jh_pending_cashfree_order"); } catch {}
				console.error("Cashfree checkout error:", result.error);
				alert(result.error.message || "Payment was not completed.");
				setPayingViaCashfree(false);
				return;
			}

			try {
				const submitRes = await authFetch(`${BACKEND}/api/bookings/${appointment._id}/add-diet-plan`, {
					method: "POST",
					headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
					body: JSON.stringify({
						cashfreeOrderId: cfOrder.order_id,
						cashfreePaymentId: cfOrder.cf_order_id ? String(cfOrder.cf_order_id) : cfOrder.order_id,
					}),
				});
				const submitData = await submitRes.json();
				if (!submitRes.ok) throw new Error(submitData.error || "Failed to confirm request");

				try { sessionStorage.removeItem("jh_pending_cashfree_order"); } catch {}
				setDietModalAppointment(null);
				setShowManualUpi(false);
				setScreenshotFiles([]);
				alert(`Payment successful! Your Personalized Diet Plan request has been sent to Dr. ${appointment.doctorName}.`);
				onReload?.();
			} catch (err) {
				console.error("Error confirming diet plan payment:", err);
				alert(`Payment received, but error updating record: ${err.message}`);
			} finally {
				setPayingViaCashfree(false);
			}
		} catch (err) {
			console.error("Payment error:", err);
			alert(err.message || "Could not start online payment. You can use manual UPI transfer instead.");
			setShowManualUpi(true);
			setPayingViaCashfree(false);
		}
	};

	const handleUploadDietProof = async (e, appointment) => {
		e.preventDefault();
		if (screenshotFiles.length === 0) {
			alert("Please choose at least one screenshot file to upload as proof of payment.");
			return;
		}
		setUploadingScreenshot(true);
		const formData = new FormData();
		screenshotFiles.forEach((file) => {
			formData.append("paymentScreenshots", file);
		});
		formData.append("dietPlanRequested", "true");

		try {
			const token = localStorage.getItem("token");
			const response = await authFetch(`${BACKEND}/api/bookings/${appointment._id}/payment`, {
				method: "POST",
				headers: { Authorization: `Bearer ${token}` },
				body: formData,
			});
			const result = await response.json();
			if (response.ok) {
				setDietModalAppointment(null);
				setScreenshotFiles([]);
				setShowManualUpi(false);
				alert("Payment proof uploaded! Your doctor has been notified and will customize your 7-day Ayurvedic diet plan.");
				onReload?.();
			} else {
				alert(result.error || "Failed to upload payment proof.");
			}
		} catch (error) {
			console.error("Error uploading payment proof:", error);
			alert("Failed to upload payment proof.");
		} finally {
			setUploadingScreenshot(false);
		}
	};

	// Fairness/escrow: the doctor's payout for a paid appointment is held for a
	// window after the slot — this is the patient's chance to flag a problem
	// (e.g. the doctor never joined) before it auto-releases.
	const handleReportIssue = async (appointment) => {
		const reason = window.prompt("What went wrong with this appointment? (e.g. the doctor never joined the call)");
		if (!reason || !reason.trim()) return;
		setReportingId(appointment._id);
		try {
			const response = await authFetch(`${BACKEND}/api/bookings/${appointment._id}/dispute`, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ reason }),
			});
			const data = await response.json();
			if (!response.ok) throw new Error(data.error || "Failed to report this issue");
			alert("Thanks — we've flagged this and will review it before any payout goes out.");
		} catch (err) {
			alert(err.message || "Could not report this issue. Please try again.");
		} finally {
			setReportingId(null);
		}
	};

	const handleCancelRequest = async (appointment) => {
		if (!window.confirm(`Cancel your pending request with Dr. ${appointment.doctorName}?`)) return;
		setCancellingId(appointment._id);
		try {
			const response = await authFetch(`${BACKEND}/api/bookings/delete/${appointment._id}`, {
				method: "DELETE",
			});
			if (!response.ok) throw new Error("Failed to cancel request");
			onRequestCancelled(appointment._id);
		} catch {
			alert("Could not cancel this request. Please try again.");
		} finally {
			setCancellingId(null);
		}
	};

	const handleRebook = async (appointment) => {
		setRebookingId(appointment._id);
		try {
			// doctorId may be a populated object (from getBookingsByPatientId's
			// .populate('doctorId')) or a plain string ID depending on the
			// endpoint the booking came from — handle both.
			const targetDoctorId = appointment.doctorId?._id || appointment.doctorId;
			const response = await authFetch(`${BACKEND}/api/doctors/publicDoctors`);
			if (!response.ok) throw new Error("Failed to load doctor");
			const doctors = await response.json();
			const rawDoctor = (doctors.doctors || doctors).find((d) => d._id === targetDoctorId);
			if (!rawDoctor) throw new Error("This doctor is no longer available.");
			// DoctorDetailPage.js expects the same shape DoctorsScreen.js builds when a
			// patient clicks a doctor card normally (a combined `name`, not raw
			// firstName/lastName) — publicDoctors returns the raw shape, so map it here too.
			const doctor = { ...rawDoctor, name: `${rawDoctor.firstName} ${rawDoctor.lastName}` };
			navigate("/doctor-detail", { state: { doctor } });
		} catch (err) {
			alert(err.message || "Could not start a new booking with this doctor.");
		} finally {
			setRebookingId(null);
		}
	};

	const [joiningId, setJoiningId] = useState(null);
	const handleJoinDaily = async (bookingId) => {
		setJoiningId(bookingId);
		try {
			const response = await authFetch(`${BACKEND}/api/bookings/${bookingId}/daily-join`);
			const data = await response.json();
			if (!response.ok) throw new Error(data.error || "Failed to join meeting");
			window.open(data.url, "_blank");
		} catch (err) {
			alert(err.message || "Could not join the meeting. Please try again.");
		} finally {
			setJoiningId(null);
		}
	};

	// Shared card shell used by all four tabs — variant controls which
	// meta/action pieces are relevant for that appointment's state.
	const AppointmentCard = ({ appointment, variant }) => {
		const isRescheduled = appointment.isRescheduledByDoctor;
		const isCancelledByDoctor = appointment.isCancelledByDoctor;

		const statusLabels = {
			Upcoming: t("appointedDoctor.status.upcoming", "Upcoming"),
			Pending: t("appointedDoctor.status.pending", "Pending"),
			Denied: t("appointedDoctor.status.denied", "Denied"),
			Completed: t("appointedDoctor.status.completed", "Completed"),
			"Cancelled by Doctor": t("appointedDoctor.status.cancelledByDoctor", "Cancelled by Doctor"),
			Rescheduled: t("appointedDoctor.status.rescheduled", "Rescheduled"),
		};

		let rawBadgeKey = variant === "previous" ? appointment.source : variant.charAt(0).toUpperCase() + variant.slice(1);
		if (variant === "denied" && isCancelledByDoctor) rawBadgeKey = "Cancelled by Doctor";
		const badgeVariant = STATUS_VARIANTS[rawBadgeKey] || (variant === "denied" ? "destructive" : "default");
		const badgeLabel = statusLabels[rawBadgeKey] || rawBadgeKey;

		const rowSupplements = supplements[appointment._id];

		const getAppointmentEndTime = () => {
			const end = new Date(appointment.dateOfAppointment);
			if (appointment.timeSlot && appointment.timeSlot.includes(":")) {
				const [hours, minutes] = appointment.timeSlot.split(":").map(Number);
				end.setHours(hours, minutes || 0, 0, 0);
				end.setMinutes(end.getMinutes() + (appointment.timeSlotDuration || 30));
			}
			return end;
		};

		const isPastAppointment = getAppointmentEndTime() < new Date();
		const showRating =
			(variant === "previous" && appointment.source === "Completed") ||
			(variant === "upcoming" && isPastAppointment);

		const canShare = variant !== "denied" && isWithinSharingWindow(appointment.dateOfAppointment);
		const canRebook = variant === "denied" || (variant === "previous" && appointment.source !== "Pending");
		// doctorId comes back populated (a full object) from getBookingsByPatientId,
		// not a plain string — anything that needs the raw ID has to unwrap it.
		const doctorIdStr = appointment.doctorId?._id || appointment.doctorId;

		return (
			<div className="rounded-(--jh-radius-lg) bg-card p-4 shadow-(--jh-shadow-rest) sm:p-5">
				<div className="flex flex-wrap items-start justify-between gap-2">
					<h3 className="font-display text-lg text-foreground">Dr. {appointment.doctorName}</h3>
					<div className="flex flex-wrap items-center gap-1.5">
						{isRescheduled ? <Badge variant="warning">{t("appointedDoctor.status.rescheduled", "Rescheduled")}</Badge> : null}
						<Badge variant={badgeVariant}>{badgeLabel}</Badge>
					</div>
				</div>

				<div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
					<span className="flex items-center gap-1.5"><Calendar size={13} /> {formatDate(appointment.dateOfAppointment)}</span>
					{appointment.timeSlot ? <span className="flex items-center gap-1.5"><Clock size={13} /> {appointment.timeSlot}</span> : null}
					<span className="flex items-center gap-1.5 text-xs"><Mail size={12} /> {appointment.doctorEmail}</span>
				</div>

				<IllnessSection
					appointmentId={appointment._id}
					illness={appointment.patientIllness}
					editable={variant === "upcoming"}
					onSaved={onIllnessUpdated}
				/>

				{variant === "denied" && (
					<div className="mt-3 rounded-(--jh-radius-md) border border-destructive/20 bg-destructive/5 p-3">
						<span className="flex items-center gap-1.5 text-xs font-semibold text-destructive">
							<AlertCircle size={13} /> {t("appointedDoctor.reasonForCancellation", "Reason for Cancellation")}
						</span>
						<p className="mt-1 text-sm text-foreground">{appointment.doctorsMessage || t("appointedDoctor.noSpecificReason", "No specific reason provided by doctor.")}</p>
					</div>
				)}

				{variant === "previous" && appointment.doctorsMessage ? (
					<div className="mt-3 rounded-(--jh-radius-md) bg-secondary/60 p-3">
						<span className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
							<MessageSquareText size={13} /> {t("appointedDoctor.doctorsNote", "Doctor's Note")}
						</span>
						<p className="mt-1 text-sm text-foreground">{appointment.doctorsMessage}</p>
					</div>
				) : null}

				{variant === "upcoming" || variant === "previous" ? (
					<PrescriptionSummary diagnosis={appointment.diagnosis} supplements={rowSupplements} />
				) : null}

				{showRating && appointment.rating != null ? (
					<div className="mt-3 flex flex-wrap items-center gap-2">
						<span className="flex items-center gap-0.5">
							{[...Array(5)].map((_, i) => (
								<Star
									key={i}
									size={15}
									className={i < appointment.rating ? "fill-(--jh-turmeric-gold) text-(--jh-turmeric-gold)" : "text-border"}
								/>
							))}
						</span>
						{appointment.review ? (
							<ExpandableText
								as="span"
								text={`"${appointment.review}"`}
								maxLength={120}
								className="text-sm italic text-muted-foreground"
							/>
						) : null}
					</div>
				) : null}

				{appointment.dietPlanRequested ? (
					appointment.dietPlanStatus === "completed" ? (
						<div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/30 bg-gradient-to-r from-primary/15 via-primary/10 to-amber-500/10 p-3 text-xs shadow-xs">
							<span className="flex items-center gap-2 font-bold text-foreground">
								<span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/20 text-primary">
									<Salad size={14} />
								</span>
								{t("appointedDoctor.dietPlanMade", "Personalized diet plan is made by your doctor")}
							</span>
							<Link
								to="/prescription-wellness?tab=diet"
								className="inline-flex items-center gap-1 rounded-lg bg-primary px-3.5 py-1.5 text-xs font-bold text-primary-foreground shadow-xs transition-all hover:bg-primary/90 hover:shadow-sm"
							>
								{t("appointedDoctor.viewMealPlan", "View Meal Plan →")}
							</Link>
						</div>
					) : (
						<div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/30 bg-gradient-to-r from-primary/15 via-primary/10 to-amber-500/10 p-3 text-xs shadow-xs">
							<span className="flex items-center gap-2 font-bold text-foreground">
								<span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/20 text-primary">
									<Salad size={14} />
								</span>
								{t("appointedDoctor.dietPlanRequested", "Personalized Diet Plan Requested")}
							</span>
						</div>
					)
				) : null}

				<div className="mt-4 flex flex-wrap gap-2">
					{variant === "upcoming" && (
						<>
							<Button size="sm" onClick={() => handleJoinDaily(appointment._id)} disabled={joiningId === appointment._id}>
								<Video size={14} /> {joiningId === appointment._id ? t("appointedDoctor.joining", "Joining…") : t("appointedDoctor.joinMeet", "Join Meet")}
							</Button>
							{appointment.meetLink && appointment.meetLink !== "no" ? (
								<Button
									size="sm"
									variant="outline"
									title="Backup link from your doctor, in case the built-in video call fails"
									onClick={() => window.open(appointment.meetLink, "_blank")}
								>
									<LinkIcon size={14} /> {t("appointedDoctor.alternateLink", "Alternate Link")}
								</Button>
							) : null}
						</>
					)}

					{(!appointment.dietPlanRequested || appointment.dietPlanStatus === "none") && variant !== "denied" && variant !== "pending" ? (
						<Button
							size="sm"
							variant="outline"
							className="inline-flex items-center gap-1.5 rounded-lg border border-primary/40 bg-card px-3 py-1.5 text-xs font-semibold text-primary shadow-xs transition-all hover:bg-primary hover:text-primary-foreground dark:border-primary/50 dark:hover:bg-primary"
							onClick={() => setDietModalAppointment(appointment)}
						>
							<Salad size={14} className="text-primary" /> {t("appointedDoctor.requestDietPlan", { fee: getDietFee(appointment), defaultValue: `Request Diet Plan (+₹${getDietFee(appointment)})` })}
						</Button>
					) : null}

					{(variant === "upcoming" || variant === "previous") && appointment.payoutStatus === "held" ? (
						<Button
							size="sm"
							variant="ghost"
							title="Flag a problem with this appointment before payout to the doctor is released"
							onClick={() => handleReportIssue(appointment)}
							disabled={reportingId === appointment._id}
						>
							{reportingId === appointment._id ? t("appointedDoctor.reporting", "Reporting…") : t("appointedDoctor.reportAnIssue", "Report an Issue")}
						</Button>
					) : null}

					{variant === "pending" ? (
						<Button
							size="sm"
							variant="destructive"
							onClick={() => handleCancelRequest(appointment)}
							disabled={cancellingId === appointment._id}
						>
							<XCircle size={14} /> {cancellingId === appointment._id ? t("appointedDoctor.cancelling", "Cancelling...") : t("appointedDoctor.cancelRequest", "Cancel Request")}
						</Button>
					) : null}

					{showRating && appointment.rating == null ? (
						<Button
							size="sm"
							variant="ghost"
							onClick={() => (variant === "previous" ? navigate(`/PatientFeedback/${appointment._id}`) : onRatingClick(appointment._id))}
						>
							<Star size={14} /> {t("appointedDoctor.giveRating", "Give Rating")}
						</Button>
					) : null}

					{canShare ? (
						<Button size="sm" variant="outline" onClick={() => setShareModal({ bookingId: appointment._id, mode: "upload" })}>
							<UploadCloud size={14} /> {t("appointedDoctor.sharePrescription", "Share Prescription")}
						</Button>
					) : null}

					{variant === "previous" && appointment.source === "Completed" && rowSupplements?.length > 0 ? (
						<Button size="sm" variant="ghost" onClick={() => navigate("/cart")}>
							<ShoppingBag size={14} /> {t("appointedDoctor.viewInCart", "View in Cart")}
						</Button>
					) : null}

					{canRebook ? (
						<Button size="sm" variant="ghost" onClick={() => handleRebook(appointment)} disabled={rebookingId === appointment._id}>
							<RotateCcw size={14} /> {rebookingId === appointment._id ? t("appointedDoctor.loading", "Loading...") : t("appointedDoctor.rebookWithDoctor", "Rebook with this Doctor")}
						</Button>
					) : null}
				</div>
			</div>
		);
	};

	const renderList = (items, variant, sortDirection, emptyText) => {
		const sorted = [...items].sort((a, b) =>
			sortDirection === "asc"
				? new Date(a.dateOfAppointment) - new Date(b.dateOfAppointment)
				: new Date(b.dateOfAppointment) - new Date(a.dateOfAppointment),
		);
		return (
			<div className="flex flex-col gap-4">
				{sorted.length > 0 ? (
					sorted.map((a) => <AppointmentCard key={a._id} appointment={a} variant={variant} />)
				) : (
					<EmptyState title={emptyText} />
				)}
			</div>
		);
	};

	let content;
	switch (activeTab) {
		case "Upcoming":
			content = renderList(
				upcomingAppointments,
				"upcoming",
				"asc",
				t("appointedDoctor.emptyUpcomingTitle", "No upcoming appointments"),
			);
			break;
		case "Pending":
			content = renderList(
				pendingDoctors,
				"pending",
				"asc",
				t("appointedDoctor.emptyPendingTitle", "No pending requests"),
			);
			break;
		case "Denied":
			content = renderList(
				deniedDoctors,
				"denied",
				"desc",
				t("appointedDoctor.emptyDeniedTitle", "No denied appointments"),
			);
			break;
		case "Previous":
			content = renderList(
				previousAppointments,
				"previous",
				"desc",
				t("appointedDoctor.emptyPreviousTitle", "No previous appointments"),
			);
			break;
		default:
			content = <p className="text-muted-foreground">{t("appointedDoctor.selectTab", "Select a tab to view appointments")}</p>;
	}

	return (
		<>
			{content}
			{shareModal ? (
				<ShareRecordModal bookingId={shareModal.bookingId} initialMode={shareModal.mode} onClose={() => setShareModal(null)} />
			) : null}

			<Dialog
				open={Boolean(dietModalAppointment) && !payingViaCashfree}
				onOpenChange={(open) => {
					if (!open && !payingViaCashfree) {
						setDietModalAppointment(null);
						setShowManualUpi(false);
						setScreenshotFiles([]);
					}
				}}
			>
				<DialogContent className="max-w-lg">
					<DialogTitle className="flex items-center gap-2">
						<Salad className="size-5 text-primary" />
						{t("appointedDoctor.dietModal.title", "Request Personalized Diet Plan")}
					</DialogTitle>
					<div className="flex flex-col gap-4 py-1 text-sm">
						<div className="flex flex-col gap-2 rounded-xl border border-primary/25 bg-gradient-to-r from-primary/10 via-primary/5 to-amber-500/10 p-3.5">
							<div className="flex items-center justify-between">
								<span className="text-muted-foreground">{t("appointedDoctor.dietModal.doctorLabel", "Doctor:")}</span>
								<strong className="font-semibold text-foreground">Dr. {dietModalAppointment?.doctorName}</strong>
							</div>
							<div className="flex items-center justify-between">
								<span className="text-muted-foreground">{t("appointedDoctor.dietModal.addonLabel", "Add-on:")}</span>
								<span className="font-medium text-foreground">{t("appointedDoctor.dietModal.addonName", "7-Day Ayurvedic Diet Plan")}</span>
							</div>
							<div className="flex items-center justify-between border-t border-border/60 pt-2 font-semibold">
								<span className="text-foreground">{t("appointedDoctor.dietModal.amountToPay", "Amount to Pay:")}</span>
								<span className="text-base text-primary">₹{getDietFee(dietModalAppointment)}</span>
							</div>
						</div>

						{!showManualUpi ? (
							<div className="flex flex-col gap-3">
								<p className="text-xs text-muted-foreground">
									{t("appointedDoctor.dietModal.desc", "The doctor will analyze your Prakriti (Dosha) and health conditions to design tailored daily meals, cooking advice, and avoidance guidelines.")}
								</p>

								<Button
									type="button"
									className="w-full"
									onClick={() => handleCashfreeDietPayment(dietModalAppointment)}
									disabled={payingViaCashfree}
								>
									{payingViaCashfree ? <Loader2 className="size-4 animate-spin" /> : null}
									{payingViaCashfree ? t("appointedDoctor.dietModal.openingGateway", "Opening payment gateway...") : t("appointedDoctor.dietModal.payNow", { fee: getDietFee(dietModalAppointment), defaultValue: `Pay Now (₹${getDietFee(dietModalAppointment)})` })}
								</Button>

								<button
									type="button"
									onClick={() => setShowManualUpi(true)}
									className="mx-auto bg-transparent p-0 text-xs font-medium text-muted-foreground underline hover:text-foreground"
								>
									{t("appointedDoctor.dietModal.payManuallyUpi", "Or pay manually via UPI (QR / screenshot upload)")}
								</button>
							</div>
						) : (
							<div className="flex flex-col gap-4">
								{(() => {
									const upiId = dietModalAppointment?.doctorId?.upiId || dietModalAppointment?.doctorUpiId || "payments@jeevanhub";
									const fee = getDietFee(dietModalAppointment);
									const upiUrl = `upi://pay?pa=${upiId}&pn=Dr.%20${encodeURIComponent(dietModalAppointment?.doctorName || "")}&am=${fee}&cu=INR&tn=DietPlan-${dietModalAppointment?._id}`;
									return (
										<>
											<div className="flex flex-col items-center gap-2 text-center">
												<p className="text-xs font-semibold text-foreground">{t("appointedDoctor.dietModal.scanQr", "Scan QR code using GPay, PhonePe, Paytm, or any UPI app")}</p>
												<img
													src={`https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(upiUrl)}`}
													alt="UPI Payment QR Code"
													className="size-36 rounded-lg bg-white p-2 shadow-xs"
												/>
												<span className="text-xs text-muted-foreground">{t("appointedDoctor.dietModal.upiId", "UPI ID:")} <strong className="text-foreground">{upiId}</strong></span>
											</div>

											<form onSubmit={(e) => handleUploadDietProof(e, dietModalAppointment)} className="flex flex-col gap-3 border-t border-border/60 pt-3">
												<div>
													<label className="text-xs font-semibold text-foreground">{t("appointedDoctor.dietModal.uploadScreenshot", "Upload Payment Screenshot (Max 5)")}</label>
													<p className="text-[11px] text-muted-foreground">{t("appointedDoctor.dietModal.uploadScreenshotDesc", "Upload a screenshot of your completed UPI transaction.")}</p>
												</div>

												<div className="flex flex-wrap gap-2">
													{screenshotFiles.map((file, index) => (
														<div key={index} className="relative size-14 overflow-hidden rounded-md bg-secondary/60">
															{file.type.startsWith("image/") ? (
																<img src={URL.createObjectURL(file)} alt={`preview-${index}`} className="size-full object-cover" />
															) : (
																<div className="flex size-full items-center justify-center text-xs font-semibold text-muted-foreground">PDF</div>
															)}
															<button
																type="button"
																onClick={() => setScreenshotFiles((prev) => prev.filter((_, i) => i !== index))}
																aria-label="Remove file"
																className="absolute right-0.5 top-0.5 flex size-4 items-center justify-center rounded-full bg-destructive text-[10px] text-white"
															>
																<X size={10} />
															</button>
														</div>
													))}
													{screenshotFiles.length < 5 ? (
														<button
															type="button"
															onClick={() => document.getElementById("diet-multi-screenshot-input").click()}
															className="flex size-14 items-center justify-center rounded-md border border-dashed border-border text-muted-foreground hover:border-ring hover:text-foreground"
														>
															<Plus size={18} />
														</button>
													) : null}
												</div>
												<input
													type="file"
													id="diet-multi-screenshot-input"
													multiple
													accept="image/*,application/pdf"
													className="sr-only"
													onChange={(e) => {
														const files = Array.from(e.target.files);
														setScreenshotFiles((prev) => [...prev, ...files].slice(0, 5));
														e.target.value = null;
													}}
												/>

												<div className="flex justify-end gap-2 pt-1">
													<Button
														type="button"
														variant="ghost"
														size="sm"
														onClick={() => setShowManualUpi(false)}
														disabled={uploadingScreenshot}
													>
														{t("appointedDoctor.dietModal.back", "Back")}
													</Button>
													<Button type="submit" size="sm" disabled={uploadingScreenshot || screenshotFiles.length === 0}>
														{uploadingScreenshot ? <Loader2 className="size-4 animate-spin" /> : null}
														{uploadingScreenshot ? t("appointedDoctor.dietModal.uploading", "Uploading...") : t("appointedDoctor.dietModal.submitProof", "Submit Payment Proof")}
													</Button>
												</div>
											</form>
										</>
									);
								})()}
							</div>
						)}
					</div>
				</DialogContent>
			</Dialog>
		</>
	);
};

export default AppointmentTab;
