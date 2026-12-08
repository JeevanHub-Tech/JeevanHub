import { useState, useContext, useEffect, useMemo } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { jwtDecode } from "jwt-decode";
import { ArrowLeft, Calendar, Clock, Loader2, Plus, Salad, Star, X } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { ExpandableText } from "@/components/ui/expandable-text";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { formatDate } from "@/lib/date";
import { AuthContext } from "../../context/AuthContext";
import { authFetch } from "../../utils/authFetch";
import { BACKEND_URL, CASHFREE_ENV } from "../../config";
import defaultProfilePic from "../../media/default-profile.png";

const getLocalDateString = (d = new Date()) => {
	const year = d.getFullYear();
	const month = String(d.getMonth() + 1).padStart(2, "0");
	const day = String(d.getDate()).padStart(2, "0");
	return `${year}-${month}-${day}`;
};

function DoctorDetail() {
	const { t, i18n } = useTranslation();
	const location = useLocation();
	const navigate = useNavigate();
	const initialDoctor = location.state?.doctor;
	const [doctor, setDoctor] = useState(initialDoctor || null);

	useEffect(() => {
		const searchParams = new URLSearchParams(location.search);
		const doctorId = initialDoctor?._id || initialDoctor?.id || searchParams.get("id");

		if (!doctorId && !initialDoctor) {
			navigate("/doctors", { replace: true });
			return;
		}

		if (doctorId) {
			const token = localStorage.getItem("token");
			authFetch(`${BACKEND_URL}/api/doctors/public/${doctorId}`, {
				headers: token ? { Authorization: `Bearer ${token}` } : {},
			})
				.then((res) => (res.ok ? res.json() : null))
				.then((data) => {
					if (data) {
						setDoctor((prev) => ({ ...(prev || {}), ...data }));
						if (data.upiId) {
							setDoctorUpiId(data.upiId);
						}
					}
				})
				.catch((err) => {
					console.error("Error fetching fresh doctor details:", err);
				});
		}
	}, [initialDoctor, location.search, navigate]);

	const specializations = doctor
		? Array.isArray(doctor.specialization)
			? doctor.specialization
			: typeof doctor.specialization === "string"
				? doctor.specialization.split(",").map((s) => s.trim()).filter(Boolean)
				: Array.isArray(doctor.specializations)
					? doctor.specializations
					: []
		: [];

	const doctorFullName = doctor?.name || `${doctor?.firstName || ""} ${doctor?.lastName || ""}`.trim() || "Doctor";
	const doctorDisplayName = doctorFullName.replace(/^Dr\.?\s*/i, "");

	const { auth } = useContext(AuthContext);
	const patientFirstName = auth?.user?.firstName || "Patient";
	const patientLastName = auth?.user?.lastName || "";
	const patientGender = auth?.user?.gender || "";
	const patientAge = auth?.user?.age || "";
	const patientName = `${patientFirstName} ${patientLastName}`.trim();

	const [patientIllness, setPatientIllness] = useState("");
	const [dateOfAppointment, setDateOfAppointment] = useState(getLocalDateString());
	const [selectedTime, setSelectedTime] = useState(null);
	const [availableSlots, setAvailableSlots] = useState([]);
	const [doctorUpiId, setDoctorUpiId] = useState(doctor?.upiId || "");
	const [statusMessage, setStatusMessage] = useState({ message: "", type: "" });
	const [reviews, setReviews] = useState([]);
	const [paymentModalOpen, setPaymentModalOpen] = useState(false);
	const [currentBooking, setCurrentBooking] = useState(null);
	const [includeDietPlan, setIncludeDietPlan] = useState(false);
	const [screenshotFiles, setScreenshotFiles] = useState([]);
	const [uploadingScreenshot, setUploadingScreenshot] = useState(false);
	const [payingViaCashfree, setPayingViaCashfree] = useState(false);
	const [showManualUpi, setShowManualUpi] = useState(false);
	const [uploadAlert, setUploadAlert] = useState(null);
	const [timeLeft, setTimeLeft] = useState(600);
	const [loadingSlots, setLoadingSlots] = useState(false);
	const [showAllSlots, setShowAllSlots] = useState(false);
	const [zoomImage, setZoomImage] = useState(false);
	const [carouselStartDate, setCarouselStartDate] = useState(getLocalDateString());

	useEffect(() => {
		if (!paymentModalOpen || !currentBooking) return;

		const bookingTime = new Date(currentBooking.createdAt).getTime();
		const updateTimer = () => {
			const now = new Date().getTime();
			const diffInSeconds = Math.floor((bookingTime + 10 * 60 * 1000 - now) / 1000);
			if (diffInSeconds <= 0) {
				setTimeLeft(0);
				handleCancelPayment(true);
			} else {
				setTimeLeft(diffInSeconds);
			}
		};

		updateTimer();
		const interval = setInterval(updateTimer, 1000);
		return () => clearInterval(interval);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [paymentModalOpen, currentBooking]);

	// Paid slots no longer require the doctor to have a UPI ID on file --
	// Cashfree is a platform-level gateway, not tied to a per-doctor payout ID.
	const filteredSlots = Array.isArray(availableSlots) ? availableSlots : [];

	const dates = useMemo(() => {
		const d = [];
		const [year, month, day] = carouselStartDate.split("-").map(Number);
		for (let i = 0; i < 14; i++) {
			const date = new Date(year, month - 1, day);
			date.setDate(date.getDate() + i);
			d.push(date);
		}
		return d;
	}, [carouselStartDate]);

	const getPatientIdFromToken = () => {
		const token = localStorage.getItem("token");
		if (token) {
			try {
				const decoded = jwtDecode(token);
				return decoded.id || decoded.userId || null;
			} catch (e) {
				console.error("Failed to decode token:", e);
				return null;
			}
		}
		return null;
	};

	const patientId = getPatientIdFromToken();

	const fetchSlots = async () => {
		if (!dateOfAppointment || !doctor) return;
		setLoadingSlots(true);
		try {
			const token = localStorage.getItem("token");
			const res = await authFetch(`${BACKEND_URL}/api/doctors/${doctor.id || doctor._id}/slots/${dateOfAppointment}`, {
				headers: { Authorization: `Bearer ${token}` },
			});
			const data = await res.json();
			if (res.ok) {
				setAvailableSlots(Array.isArray(data.slots) ? data.slots : []);
				if (data.upiId !== undefined) {
					setDoctorUpiId(data.upiId);
				}
			}
		} catch (e) {
			console.error("Error fetching slots", e);
		} finally {
			setLoadingSlots(false);
		}
	};

	const handleBookAppointment = async () => {
		if (selectedTime && patientIllness && dateOfAppointment) {
			const email = localStorage.getItem("email");
			const role = localStorage.getItem("role");

			const convertTo24Hour = (timeStr) => {
				let [time, modifier] = timeStr.split(" ");
				let [hours, minutes] = time.split(":");

				if (modifier === "PM" && hours !== "12") {
					hours = parseInt(hours, 10) + 12;
				}
				if (modifier === "AM" && hours === "12") {
					hours = "00";
				}

				return `${hours}:${minutes}`;
			};

			const time24 = convertTo24Hour(selectedTime.startTime);
			const [year, month, day] = dateOfAppointment.split("-");
			const [hours, minutes] = time24.split(":");

			if (!patientId) {
				setStatusMessage({ message: "Authentication failed. Please log in again.", type: "error" });
				return;
			}

			if (role !== "patient") {
				setStatusMessage({ message: "Only patients can book appointments.", type: "error" });
				return;
			}

			const patientEmail = localStorage.getItem("email");
			const dietPlanPrice = doctor.dietPlanFee !== undefined ? Number(doctor.dietPlanFee) : 299;
			const slotFee = selectedTime.fee !== undefined ? Number(selectedTime.fee) : (Number(doctor.pricepoint || doctor.price || 0));
			const totalAmount = slotFee + (includeDietPlan ? dietPlanPrice : 0);

			let bookingData = {
				doctorId: doctor.id || doctor._id,
				doctorName: doctor.name || `${doctor.firstName || ''} ${doctor.lastName || ''}`.trim(),
				doctorEmail: doctor.email,
				slotId: selectedTime._id,
				dateOfAppointment: dateOfAppointment,
				patientId: patientId,
				patientEmail: patientEmail,
				email: email,
				patientName: patientName,
				patientGender: patientGender,
				patientAge: patientAge,
				patientIllness: patientIllness,
				amountPaid: totalAmount,
				dietPlanRequested: includeDietPlan,
				dietPlanFee: includeDietPlan ? dietPlanPrice : 0,
				meetLink: "no",
			};

			if (role === "patient") {
				bookingData.email = email;
			} else {
				alert("Only patients can book appointments.");
				return;
			}

			try {
				const token = localStorage.getItem("token");
				const response = await authFetch(`${BACKEND_URL}/api/bookings`, {
					method: "POST",
					headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
					body: JSON.stringify(bookingData),
				});

				const result = await response.json();

				if (response.ok) {
					if ((result.booking?.amountPaid ?? bookingData.amountPaid) > 0) {
						setCurrentBooking(result.booking);
						setShowManualUpi(false);
						setPaymentModalOpen(true);
					} else {
						alert("Appointment booked successfully!");
					}
				} else {
					alert(result.error || "Failed to book appointment");
				}
			} catch (error) {
				console.error("Error booking appointment:", error);
			}
		} else {
			setStatusMessage({ message: "Please fill all fields and select a time slot.", type: "error" });
		}
	};

	const handleCashfreePayment = async () => {
		setPayingViaCashfree(true);
		try {
			const token = localStorage.getItem("token");
			const res = await authFetch(`${BACKEND_URL}/api/payment/create-order`, {
				method: "POST",
				headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
				body: JSON.stringify({
					amount: currentBooking.amountPaid,
					customerName: patientName || undefined,
					bookingId: currentBooking._id,
					purpose: "consultation"
				}),
			});
			const cfOrder = await res.json();
			if (!res.ok || !cfOrder.payment_session_id) {
				throw new Error(cfOrder.error || "Could not start payment session");
			}

			if (!window.Cashfree) {
				throw new Error("Cashfree SDK is loading. Please try again in a moment.");
			}

			try {
				sessionStorage.setItem("jh_pending_cashfree_order", JSON.stringify({
					type: "consultation",
					bookingId: currentBooking._id,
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

			// Finalize booking verification with Cashfree order ID
			try {
				const verifyRes = await authFetch(`${BACKEND_URL}/api/bookings/${currentBooking._id}/verify-payment`, {
					method: "PUT",
					headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
					body: JSON.stringify({
						cashfreeOrderId: cfOrder.order_id,
						cashfreePaymentId: cfOrder.cf_order_id ? String(cfOrder.cf_order_id) : cfOrder.order_id
					}),
				});
				const verifyData = await verifyRes.json();
				if (!verifyRes.ok) throw new Error(verifyData.error || "Payment verification failed");

				try { sessionStorage.removeItem("jh_pending_cashfree_order"); } catch {}
				setPaymentModalOpen(false);
				setCurrentBooking(null);
				alert("Payment successful! Your appointment is confirmed.");
				fetchSlots();
			} catch (err) {
				console.error("Error verifying payment:", err);
				alert(`Payment received, but error confirming appointment: ${err.message}. Please contact support with Order ID ${cfOrder.order_id}.`);
			} finally {
				setPayingViaCashfree(false);
			}
		} catch (err) {
			console.error("Payment error:", err);
			alert(err.message || "Payment failed");
			setPayingViaCashfree(false);
		}
	};

	const handleUploadProof = async (e) => {
		e.preventDefault();
		if (screenshotFiles.length === 0) {
			alert("Please choose at least one screenshot file to upload.");
			return;
		}

		setUploadingScreenshot(true);
		const formData = new FormData();
		screenshotFiles.forEach((file) => {
			formData.append("paymentScreenshots", file);
		});

		try {
			const token = localStorage.getItem("token");
			const response = await authFetch(`${BACKEND_URL}/api/bookings/${currentBooking._id}/payment`, {
				method: "POST",
				headers: { Authorization: `Bearer ${token}` },
				body: formData,
			});

			const result = await response.json();
			if (response.ok) {
				setPaymentModalOpen(false);
				setCurrentBooking(null);
				setScreenshotFiles([]);
				alert("Payment proof uploaded! Your appointment is confirmed.");
				fetchSlots();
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

	const handleCancelPayment = async (autoCancel = false) => {
		if (!autoCancel && !window.confirm("Are you sure you want to cancel booking? The held slot will be released immediately.")) return;

		const bookingIdToCancel = currentBooking._id;

		setPaymentModalOpen(false);
		setCurrentBooking(null);
		setScreenshotFiles([]);

		try {
			const token = localStorage.getItem("token");
			const response = await authFetch(`${BACKEND_URL}/api/bookings/delete/${bookingIdToCancel}`, {
				method: "DELETE",
				headers: { Authorization: `Bearer ${token}` },
			});

			if (response.ok) {
				alert(
					autoCancel
						? "Your 10-minute payment window has expired. The slot has been released."
						: "Booking cancelled. The slot has been released.",
				);
				fetchSlots();
			} else {
				const result = await response.json();
				alert(autoCancel ? "Your 10-minute payment window has expired." : result.error || "Failed to release the slot.");
			}
		} catch (error) {
			console.error("Error cancelling booking:", error);
			alert(autoCancel ? "Your 10-minute payment window has expired." : "Failed to cancel booking.");
		}
	};

	useEffect(() => {
		if (!doctor?.email) return;
		const fetchReviews = async () => {
			try {
				const res = await fetch(`${BACKEND_URL}/api/bookings/reviews/${doctor.email}`);
				setReviews(await res.json());
			} catch (err) {
				console.error("Error fetching reviews:", err);
			}
		};
		fetchReviews();
	}, [doctor?.email]);

	useEffect(() => {
		if (!doctor) return;
		fetchSlots();
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [dateOfAppointment, doctor?._id, doctor?.id]);

	const formatDateLabel = (dateObj) => {
		const today = new Date();
		const tomorrow = new Date();
		tomorrow.setDate(today.getDate() + 1);

		const dateStr = formatDate(dateObj);
		if (dateStr === formatDate(today)) return t("doctorDetail.today");
		if (dateStr === formatDate(tomorrow)) return t("doctorDetail.tomorrow");
		return dateObj.toLocaleDateString(i18n.language === "hi" ? "hi-IN" : "en-GB", { weekday: "short", day: "numeric", month: "short" });
	};

	const isSlotPassed = (timeStr) => {
		if (dateOfAppointment !== getLocalDateString()) return false;
		const [time, modifier] = timeStr.split(" ");
		let [hours, minutes] = time.split(":").map(Number);
		if (modifier === "PM" && hours !== 12) hours += 12;
		if (modifier === "AM" && hours === 12) hours = 0;
		const slotTime = new Date();
		slotTime.setHours(hours, minutes, 0, 0);
		return slotTime <= new Date();
	};

	const formatTime12Hour = (time24) => {
		if (!time24) return "";
		const [hours, minutes] = time24.split(":");
		const h = parseInt(hours, 10);
		const ampm = h >= 12 ? "PM" : "AM";
		const h12 = h % 12 || 12;
		return `${h12}:${minutes} ${ampm}`;
	};

	if (!doctor) {
		return (
			<main className="flex min-h-[60vh] items-center justify-center bg-background">
				<Loader2 className="size-8 animate-spin text-primary" />
			</main>
		);
	}

	const currentProfilePic =
		doctor.profileImage && doctor.profileImage !== "undefined" && doctor.profileImage !== "null"
			? doctor.profileImage
			: defaultProfilePic;

	return (
		<main className="bg-background">
			<div className="mx-auto max-w-5xl px-4 pt-6 sm:px-6 lg:px-8">
				<button
					onClick={() => navigate(-1)}
					className="inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-foreground transition-colors"
				>
					<ArrowLeft size={16} />
					{t("doctorDetail.backToDoctors")}
				</button>
			</div>
			<div className="mx-auto grid max-w-5xl gap-6 px-4 pb-10 pt-2 sm:px-6 lg:grid-cols-[1fr_1.1fr] lg:px-8">
				<div className="flex flex-col gap-6">
					<div className="rounded-(--jh-radius-lg) bg-card p-5 shadow-(--jh-shadow-rest) sm:p-6">
						<div className="flex items-start gap-4">
							<img
								src={currentProfilePic}
								alt="Doctor"
								onClick={() => setZoomImage(true)}
								className="size-20 shrink-0 cursor-zoom-in rounded-full border border-border object-cover"
							/>
							<div className="min-w-0 flex-1">
								<h1 className="font-display text-2xl text-foreground">{doctorDisplayName}</h1>
								{doctor.designation ? (
									<p className="text-sm font-medium text-primary">{doctor.designation}</p>
								) : null}
								<p className="text-sm text-muted-foreground">{t("doctorDetail.experience", { years: parseInt(doctor.experience) || doctor.experience || 0 })}</p>
								<div className="mt-2 flex flex-wrap gap-1.5">
									{specializations.map((spec, idx) => (
										<Badge key={idx} variant="secondary">
											{spec}
										</Badge>
									))}
								</div>
							</div>
						</div>

						<div className="mt-4 space-y-3 border-t border-border pt-4">
							<div>
								<p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("doctorDetail.education")}</p>
								<p className="mt-1 text-sm text-foreground">
									{doctor.education || "Ayurvedic Practitioner"}
									{doctor.college ? ` • ${doctor.college}` : ""}
								</p>
							</div>

							{doctor.introduction ? (
								<div>
									<p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("doctorDetail.aboutDoctor", "About Doctor")}</p>
									<ExpandableText text={doctor.introduction} maxLength={240} className="mt-1 text-sm text-foreground" />
								</div>
							) : null}

							{(Array.isArray(doctor.languages) && doctor.languages.length > 0) || doctor.address || doctor.timings ? (
								<div className="grid grid-cols-1 gap-2 pt-1 text-sm sm:grid-cols-2">
									{Array.isArray(doctor.languages) && doctor.languages.length > 0 ? (
										<div>
											<p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("doctorDetail.languages", "Languages Spoken")}</p>
											<p className="mt-0.5 text-foreground">{doctor.languages.join(", ")}</p>
										</div>
									) : null}
									{doctor.timings ? (
										<div>
											<p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("doctorDetail.timings", "Consultation Timings")}</p>
											<p className="mt-0.5 text-foreground">{doctor.timings}</p>
										</div>
									) : null}
									{doctor.address && doctor.address !== "Not specified" ? (
										<div className="sm:col-span-2">
											<p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("doctorDetail.clinicAddress", "Clinic Location")}</p>
											<p className="mt-0.5 text-foreground">
												{doctor.address}
												{doctor.zipCode && doctor.zipCode !== "Not specified" ? `, ${doctor.zipCode}` : ""}
											</p>
										</div>
									) : null}
								</div>
							) : null}
						</div>
					</div>

					<div className="rounded-(--jh-radius-lg) bg-card p-5 shadow-(--jh-shadow-rest) sm:p-6">
						<h2 className="font-display text-xl text-foreground">{t("doctorDetail.patientReviews")}</h2>
						{reviews.length > 0 ? (
							<div className="mt-3 flex flex-col gap-3">
								{reviews.map((r, i) => (
									<div key={i} className="rounded-(--jh-radius-md) bg-secondary/60 p-3">
										<p className="flex items-center gap-1 text-sm text-foreground">
											<strong className="font-semibold">{r.patientName}</strong>
											<span className="flex items-center gap-0.5 text-(--jh-turmeric-gold)">
												{r.rating} <Star size={12} className="fill-current" />
											</span>
										</p>
										<ExpandableText text={r.review} maxLength={180} className="mt-1" />
										<p className="mt-1 text-xs text-muted-foreground">{formatDate(r.dateOfAppointment)}</p>
									</div>
								))}
							</div>
						) : (
							<p className="mt-2 text-sm text-muted-foreground">{t("doctorDetail.noReviews")}</p>
						)}
					</div>
				</div>

				<div className="flex flex-col rounded-(--jh-radius-lg) bg-card p-5 shadow-(--jh-shadow-rest) sm:p-6">
					<div className="mb-5">
						<div className="mb-2 flex items-center justify-between gap-2">
							<Label htmlFor="doctor-date-picker" className="cursor-pointer font-semibold">{t("doctorDetail.selectDate")}</Label>
							<div className="relative inline-flex items-center gap-2 rounded-md border border-input bg-card px-2.5 py-1 text-sm shadow-xs transition-colors hover:border-ring focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50">
								<span className="select-none font-medium text-foreground tracking-wide">
									{carouselStartDate ? carouselStartDate.split("-").reverse().join("-") : ""}
								</span>
								<Calendar size={15} className="text-muted-foreground shrink-0" />
								<input
									id="doctor-date-picker"
									type="date"
									min={getLocalDateString()}
									value={carouselStartDate}
									onClick={(e) => {
										try {
											e.currentTarget.showPicker();
										} catch {}
									}}
									onChange={(e) => {
										if (e.target.value) {
											setCarouselStartDate(e.target.value);
											setDateOfAppointment(e.target.value);
											setSelectedTime(null);
											setShowAllSlots(false);
										}
									}}
									className="absolute inset-0 size-full cursor-pointer opacity-0"
								/>
							</div>
						</div>
						<div className="grid grid-cols-[repeat(auto-fill,minmax(96px,1fr))] gap-2">
							{dates.map((d) => {
								const dateStr = getLocalDateString(d);
								const isSelected = dateOfAppointment === dateStr;
								return (
									<button
										key={dateStr}
										onClick={() => {
											setDateOfAppointment(dateStr);
											setSelectedTime(null);
											setShowAllSlots(false);
										}}
										className={cn(
											"rounded-(--jh-radius-md) px-2.5 py-2 text-center text-sm font-semibold whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
											isSelected ? "bg-primary text-primary-foreground" : "bg-secondary/60 text-foreground hover:bg-secondary",
										)}
									>
										{formatDateLabel(d)}
									</button>
								);
							})}
						</div>
					</div>

					<p className="text-sm font-semibold text-foreground">{t("doctorDetail.availableSlots")}</p>
					<div className="mt-2 grid grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-3">
						{loadingSlots ? (
							<p className="text-sm text-muted-foreground">{t("doctorDetail.loadingSlots")}</p>
						) : filteredSlots.length > 0 ? (
							(showAllSlots ? filteredSlots : filteredSlots.slice(0, 4)).map((slot, idx) => {
								const isBooked = slot.remainingCapacity <= 0;
								const isPast = isSlotPassed(slot.startTime);
								const isDisabled = isBooked || isPast;
								const isSelected = selectedTime?.startTime === slot.startTime;

								return (
									<button
										key={idx}
										disabled={isDisabled}
										onClick={() => setSelectedTime(slot)}
										className={cn(
											"relative flex flex-col gap-1 rounded-(--jh-radius-md) border p-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
											isDisabled
												? "cursor-not-allowed border-border bg-secondary/40 opacity-60"
												: isSelected
													? "border-primary bg-primary/10"
													: "border-border bg-card hover:border-ring",
										)}
									>
										<div className="flex items-center justify-between gap-2">
											<div className="flex items-baseline gap-1.5">
												<span className="text-sm font-bold text-foreground">{formatTime12Hour(slot.startTime)}</span>
												<span className="text-xs text-border">|</span>
												<span className="text-xs font-semibold text-muted-foreground">{t("doctorDetail.min", { duration: slot.duration })}</span>
											</div>
											<span className="text-sm font-bold text-primary">₹{slot.fee !== undefined ? slot.fee : doctor.pricepoint}</span>
										</div>
										<div className="flex items-center justify-between gap-2">
											<span className="truncate text-[10px] text-muted-foreground">
												{slot.consultationType === "Both"
													? t("doctorDetail.both")
													: slot.consultationType === "Online"
														? t("doctorDetail.online")
														: slot.consultationType === "In-Person"
															? t("doctorDetail.inPerson")
															: slot.consultationType}
											</span>
											{slot.sessionType === "Group" ? (
												<Badge variant="secondary" className="shrink-0 px-1.5 py-0 text-[10px]">
													{t("doctorDetail.groupLeft", { count: slot.remainingCapacity })}
												</Badge>
											) : null}
										</div>
										{isBooked ? (
											<span className="absolute right-2 top-2 rounded-(--jh-radius-sm) bg-destructive px-1.5 py-0.5 text-[10px] font-bold text-white">
												{t("doctorDetail.full")}
											</span>
										) : null}
									</button>
								);
							})
						) : (
							<p className="text-sm text-muted-foreground">{t("doctorDetail.noSlotsAvailable")}</p>
						)}
					</div>

					{!loadingSlots && filteredSlots.length > 4 ? (
						<div className="mt-2 text-center">
							<button
								type="button"
								onClick={() => setShowAllSlots(!showAllSlots)}
								className="text-xs font-semibold text-muted-foreground hover:text-primary"
							>
								{showAllSlots ? t("doctorDetail.showLess") : t("doctorDetail.showMore", { count: filteredSlots.length - 4 })}
							</button>
						</div>
					) : null}

					<div className="mt-4 flex flex-col gap-1.5">
						<Label htmlFor="patientIllness">{t("doctorDetail.describeIllness")}</Label>
						<textarea
							id="patientIllness"
							value={patientIllness}
							onChange={(e) => setPatientIllness(e.target.value)}
							placeholder={t("doctorDetail.illnessPlaceholder")}
							rows={3}
							required
							className="w-full rounded-lg border border-input bg-transparent px-3 py-2 text-sm outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
						/>
					</div>

					<div className={`mt-4 rounded-xl border p-3.5 transition-all ${includeDietPlan ? 'border-primary/50 bg-gradient-to-r from-primary/15 via-primary/10 to-amber-500/10 shadow-xs' : 'border-border bg-card/60 hover:border-primary/30'}`}>
						<label className="flex cursor-pointer items-start gap-3.5">
							<input
								type="checkbox"
								checked={includeDietPlan}
								onChange={(e) => setIncludeDietPlan(e.target.checked)}
								className="mt-1 size-4.5 rounded border-border text-primary focus:ring-primary cursor-pointer accent-primary"
							/>
							<div className="flex-1 min-w-0">
								<div className="flex items-center justify-between gap-2">
									<span className="flex items-center gap-1.5 text-sm font-bold text-foreground">
										<Salad size={16} className="text-primary" />
										{t("doctorDetail.personalizedDietPlan")}
									</span>
									<span className="rounded-full bg-primary/15 px-2.5 py-0.5 text-xs font-bold text-primary">
										+₹{doctor.dietPlanFee !== undefined ? doctor.dietPlanFee : 299}
									</span>
								</div>
								<p className="mt-1 text-xs text-muted-foreground leading-relaxed">
									{t("doctorDetail.dietPlanDesc")}
								</p>
							</div>
						</label>
					</div>

					<p className="mt-4 text-xs leading-relaxed text-muted-foreground">
						<strong className="font-semibold">{t("doctorDetail.noteLabel")}</strong> {t("doctorDetail.bookingNote")}
					</p>

					<div className="sticky bottom-0 mt-5 border-t border-border bg-card pt-4">
						<Button onClick={handleBookAppointment} className="w-full">
							{t("doctorDetail.bookAppointment")}
						</Button>

						{statusMessage.message ? (
							<p className={cn("mt-2 text-sm", statusMessage.type === "error" ? "text-destructive" : "text-primary")}>
								{statusMessage.message}
							</p>
						) : null}
					</div>
				</div>
			</div>

			<Dialog open={zoomImage} onOpenChange={setZoomImage}>
				<DialogContent showClose={false} className="max-w-2xl bg-transparent p-0 shadow-none">
					<img src={currentProfilePic} alt="Enlarged profile" className="max-h-[85vh] w-full rounded-(--jh-radius-lg) object-contain" />
				</DialogContent>
			</Dialog>

			<Dialog open={paymentModalOpen && Boolean(currentBooking) && !payingViaCashfree} onOpenChange={(open) => { if (!open && !payingViaCashfree) handleCancelPayment(); }}>
				<DialogContent className="max-w-2xl">
					<DialogTitle>{t("doctorDetail.paymentModal.title")}</DialogTitle>
					<p className="rounded-(--jh-radius-md) bg-secondary/60 px-3 py-2 text-sm text-muted-foreground">
						{t("doctorDetail.paymentModal.slotLocked")}
					</p>

					<div className="grid gap-6 sm:grid-cols-2">
						<div className="flex flex-col gap-4">
							<div className="flex flex-col gap-2 text-sm">
								<div className="flex items-center justify-between">
									<span className="text-muted-foreground">{t("doctorDetail.paymentModal.doctor")}</span>
									<strong className="font-semibold text-foreground">
										Dr. {doctorDisplayName}
									</strong>
								</div>
								<div className="flex items-center justify-between">
									<span className="text-muted-foreground">{t("doctorDetail.paymentModal.totalFee")}</span>
									<strong className="font-semibold text-primary">₹{currentBooking?.amountPaid}</strong>
								</div>
								{currentBooking?.dietPlanRequested ? (
									<p className="text-xs text-muted-foreground">
										{t("doctorDetail.paymentModal.includesDiet", {
											fee: currentBooking?.dietPlanFee !== undefined
												? currentBooking.dietPlanFee
												: (doctor?.dietPlanFee !== undefined ? doctor.dietPlanFee : 299)
										})}
									</p>
								) : null}
							</div>

							<Button type="button" variant="destructive" onClick={() => handleCancelPayment()} disabled={uploadingScreenshot} className="hidden sm:inline-flex">
								{t("doctorDetail.paymentModal.cancelBooking")}
							</Button>
						</div>

						<div className="flex flex-col gap-4">
							<span className="mx-auto inline-flex items-center gap-1.5 rounded-(--jh-radius-pill) bg-secondary px-3 py-1 text-xs font-semibold text-secondary-foreground">
								<Clock size={13} />
								<span className={timeLeft < 60 ? "text-destructive" : undefined}>
									{Math.floor(timeLeft / 60)}:{(timeLeft % 60).toString().padStart(2, "0")}
								</span>
								{t("doctorDetail.paymentModal.timeRemaining")}
							</span>

							<Button type="button" className="w-full" onClick={handleCashfreePayment} disabled={payingViaCashfree}>
								{payingViaCashfree ? <Loader2 className="size-4 animate-spin" /> : null}
								{payingViaCashfree ? t("doctorDetail.paymentModal.processing") : t("doctorDetail.paymentModal.payNow")}
							</Button>

							{doctorUpiId ? (
								showManualUpi ? (
									<div className="flex flex-col gap-4">
										<div className="flex flex-col items-center gap-2 sm:hidden">
											<Button
												type="button"
												variant="outline"
												className="w-full"
												onClick={() => {
													const upiUrl = `upi://pay?pa=${doctorUpiId}&pn=Dr.%20${encodeURIComponent(doctorDisplayName)}&am=${currentBooking?.amountPaid}&cu=INR&tn=AyuHub-${currentBooking?._id}`;
													window.open(upiUrl, "_self");
												}}
											>
												{t("doctorDetail.paymentModal.payAnyUpi")}
											</Button>
											<span className="text-xs text-muted-foreground">OR</span>
										</div>

										<div className="flex flex-col items-center gap-2 text-center">
											<p className="text-sm font-semibold text-foreground">{t("doctorDetail.paymentModal.scanQr")}</p>
											<img
												src={`https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(
													`upi://pay?pa=${doctorUpiId}&pn=Dr.%20${encodeURIComponent(doctorDisplayName)}&am=${currentBooking?.amountPaid}&cu=INR&tn=AyuHub-${currentBooking?._id}`,
												)}`}
												alt="UPI payment QR code"
												className="size-40 rounded-(--jh-radius-md) bg-secondary/60 p-2"
											/>
										</div>

										<form onSubmit={handleUploadProof} className="flex flex-col gap-3">
								<div>
									<Label>{t("doctorDetail.paymentModal.uploadScreenshots")}</Label>
									<p className="mt-1 text-xs text-muted-foreground">{t("doctorDetail.paymentModal.uploadScreenshotsDesc")}</p>
								</div>

								<div className="flex flex-wrap gap-2">
									{screenshotFiles.map((file, index) => (
										<div key={index} className="relative size-16 overflow-hidden rounded-(--jh-radius-md) bg-secondary/60">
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
											onClick={() => document.getElementById("multi-screenshot-input").click()}
											className="flex size-16 items-center justify-center rounded-(--jh-radius-md) border border-dashed border-border text-muted-foreground hover:border-ring hover:text-foreground"
										>
											<Plus size={20} />
										</button>
									) : null}
								</div>
								<input
									type="file"
									id="multi-screenshot-input"
									multiple
									accept="image/*,application/pdf"
									className="sr-only"
									onChange={(e) => {
										const files = Array.from(e.target.files);
										const availableSpace = 5 - screenshotFiles.length;

										if (files.length > availableSpace) {
											const discardedFiles = files.slice(availableSpace);
											setUploadAlert({
												message: "Maximum 5 files allowed. The following files were discarded:",
												files: discardedFiles.map((f) => f.name),
											});
										}

										setScreenshotFiles([...screenshotFiles, ...files].slice(0, 5));
										e.target.value = null;
									}}
								/>

								<DialogFooter>
									<Button type="button" variant="destructive" onClick={() => handleCancelPayment()} disabled={uploadingScreenshot} className="sm:hidden">
										{t("doctorDetail.paymentModal.cancelBooking")}
									</Button>
									<Button type="submit" disabled={uploadingScreenshot}>
										{uploadingScreenshot ? <Loader2 className="size-4 animate-spin" /> : null}
										{uploadingScreenshot ? t("doctorDetail.paymentModal.uploading") : t("doctorDetail.paymentModal.submitProof")}
									</Button>
								</DialogFooter>
										</form>

										<button
											type="button"
											onClick={() => setShowManualUpi(false)}
											className="mx-auto bg-transparent p-0 text-xs font-medium text-muted-foreground underline hover:text-foreground"
										>
											{t("doctorDetail.paymentModal.backToPayNow")}
										</button>
									</div>
								) : (
									<button
										type="button"
										onClick={() => setShowManualUpi(true)}
										className="mx-auto bg-transparent p-0 text-xs font-medium text-muted-foreground underline hover:text-foreground"
									>
										{t("doctorDetail.paymentModal.payManuallyUpi")}
									</button>
								)
							) : null}
						</div>
					</div>
				</DialogContent>
			</Dialog>

			<Dialog open={Boolean(uploadAlert)} onOpenChange={(open) => !open && setUploadAlert(null)}>
				<DialogContent className="max-w-sm text-center">
					<DialogTitle>Some files were skipped</DialogTitle>
					<p className="text-sm text-muted-foreground">{uploadAlert?.message}</p>
					<div className="flex flex-wrap justify-center gap-1.5">
						{uploadAlert?.files.map((name, i) => (
							<Badge key={i} variant="secondary">
								{name}
							</Badge>
						))}
					</div>
					<Button onClick={() => setUploadAlert(null)}>OK</Button>
				</DialogContent>
			</Dialog>
		</main>
	);
}

export default DoctorDetail;
