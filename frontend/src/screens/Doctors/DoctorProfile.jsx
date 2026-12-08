import { useState, useEffect, useContext } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import {
	Camera,
	AlertTriangle,
	CreditCard,
	Pencil,
	Check,
	Landmark,
	Award,
	Upload,
	ExternalLink,
	FileCheck,
	ShieldAlert,
	CheckCircle2,
	Clock,
	Eye,
	EyeOff,
} from "lucide-react";
import { useTranslation } from "react-i18next";

import { AuthContext } from "../../context/AuthContext";
import defaultProfilePic from "../../media/default-profile.png";
import { BACKEND_URL } from "../../config";
import { clearDoctorsCache } from "../DoctorsScreen";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FieldGroup, Field, FieldLabel } from "@/components/ui/field";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Dialog, DialogContent } from "@/components/ui/dialog";

const COUNTRY_CODES = ["+91", "+1", "+44", "+971"];

const formatDobForInput = (raw) => {
	if (!raw) return "";
	const str = String(raw).trim();
	if (!str) return "";
	if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
	if (str.includes("/")) {
		const parts = str.split("/");
		if (parts.length === 3 && parts[2]?.length === 4) {
			return `${parts[2]}-${parts[1].padStart(2, "0")}-${parts[0].padStart(2, "0")}`;
		}
	}
	const dt = new Date(str);
	return isNaN(dt.getTime()) ? "" : dt.toISOString().split("T")[0];
};

const computeAgeFromDob = (dobStr) => {
	if (!dobStr) return null;
	const dt = new Date(dobStr);
	if (isNaN(dt.getTime())) return null;
	const today = new Date();
	let age = today.getFullYear() - dt.getFullYear();
	const m = today.getMonth() - dt.getMonth();
	if (m < 0 || (m === 0 && today.getDate() < dt.getDate())) age -= 1;
	return age >= 0 ? age : null;
};

const sanitizePlaceholder = (val) => {
	if (!val) return "";
	const s = String(val).trim();
	return s === "Not specified" ? "" : s;
};

const DoctorProfile = () => {
	const { t } = useTranslation();
	const { auth, setAuth, logout, loading: authLoading } = useContext(AuthContext);
	const navigate = useNavigate();

	const [isEditing, setIsEditing] = useState(false);
	const [isEditingPayout, setIsEditingPayout] = useState(false);
	const [payoutTab, setPayoutTab] = useState("upi"); // "upi" | "bank"
	const [tempUpiId, setTempUpiId] = useState("");
	const [bankForm, setBankForm] = useState({
		accountHolderName: "",
		accountNumber: "",
		confirmAccountNumber: "",
		ifscCode: "",
		bankName: "",
	});
	const [loading, setLoading] = useState(false);
	const [uploadingCert, setUploadingCert] = useState(false);
	const [savedSnapshot, setSavedSnapshot] = useState(null);
	const [doctorData, setDoctorData] = useState({
		firstName: "",
		lastName: "",
		email: "",
		countryCode: "+91",
		phone: "",
		registrationNumber: "",
		specialization: "",
		experience: "",
		price: "",
		dietPlanFee: "",
		dob: "",
		age: "",
		gender: "",
		zipCode: "",
		address: "",
		education: "",
		college: "",
		designation: "",
		timings: "",
		languages: "",
		introduction: "",
		certificate: "",
		approvalStatus: "Pending",
		cashfreeBeneficiaryId: null,
		forcePasswordReset: false,
		profileImage: "",
		upiId: "",
		bankDetails: {
			preferredMode: null,
			accountHolderName: "",
			accountNumber: "",
			ifscCode: "",
			bankName: "",
			upiId: "",
			isSubmitted: false,
		},
	});

	const [passwords, setPasswords] = useState({
		currentPassword: "",
		newPassword: "",
		confirmPassword: "",
	});
	const [showCurrentPassword, setShowCurrentPassword] = useState(false);
	const [showNewPassword, setShowNewPassword] = useState(false);
	const [showConfirmPassword, setShowConfirmPassword] = useState(false);

	const [zoomImage, setZoomImage] = useState(false);

	useEffect(() => {
		const fetchDoctorData = async () => {
			try {
				const response = await axios.get(
					`${BACKEND_URL || "http://localhost:8080"}/api/doctors/getDoctorById/${auth.user?.id}`,
					{ headers: { Authorization: `Bearer ${auth.token}` } }
				);

				const data = response.data;
				const specList = Array.isArray(data.specialization)
					? data.specialization.filter((s) => s && s !== "Not specified")
					: sanitizePlaceholder(data.specialization)
						? [sanitizePlaceholder(data.specialization)]
						: [];

				const normalizedState = {
					firstName: data.firstName || "",
					lastName: data.lastName || "",
					email: data.email || "",
					countryCode: data.countryCode || "+91",
					phone: data.phone || "",
					registrationNumber: data.registrationNumber || "",
					specialization: specList.join(", "),
					experience: data.experience !== undefined && data.experience !== null ? data.experience : "",
					price: data.price !== undefined && data.price !== null ? data.price : "",
					dietPlanFee: data.dietPlanFee !== undefined && data.dietPlanFee !== null ? data.dietPlanFee : 299,
					dob: formatDobForInput(data.dob),
					age: data.age !== undefined && data.age !== null ? data.age : "",
					gender: data.gender === "Other" ? "Others" : (data.gender || ""),
					zipCode: sanitizePlaceholder(data.zipCode),
					address: sanitizePlaceholder(data.address),
					education: data.education || "",
					college: data.college || "",
					designation: data.designation || "",
					timings: data.timings || "",
					languages: Array.isArray(data.languages) ? data.languages.filter(Boolean).join(", ") : "",
					introduction: data.introduction || "",
					certificate: data.certificate || "",
					approvalStatus: data.approvalStatus || "Pending",
					cashfreeBeneficiaryId: data.cashfreeBeneficiaryId || null,
					forcePasswordReset: Boolean(data.forcePasswordReset || auth.user?.forcePasswordReset),
					profileImage: data.profileImage || "",
					upiId: data.upiId || "",
					bankDetails: data.bankDetails || {
						preferredMode: data.upiId ? "upi" : null,
						accountHolderName: "",
						accountNumber: "",
						ifscCode: "",
						bankName: "",
						upiId: data.upiId || "",
						isSubmitted: Boolean(data.upiId),
					},
				};
				setDoctorData(normalizedState);
				setSavedSnapshot(normalizedState);
			} catch (error) {
				console.error("Error fetching doctor data:", error);
			}
		};

		if (authLoading) return;

		if (auth.token && auth.user?.id) {
			fetchDoctorData();
		} else {
			navigate("/signin");
		}
	}, [auth, authLoading, navigate]);

	const handleInputChange = (e) => {
		const { name, value } = e.target;
		setDoctorData((prev) => ({ ...prev, [name]: value }));
	};

	const handlePasswordChange = (e) => {
		setPasswords({ ...passwords, [e.target.name]: e.target.value });
	};

	const handleCancelProfileEdit = () => {
		if (savedSnapshot) {
			setDoctorData(savedSnapshot);
		}
		setIsEditing(false);
	};

	const handleSaveProfile = async () => {
		if (!doctorData.firstName.trim() || !doctorData.lastName.trim()) {
			alert(t("doctorProfile.nameRequired", "First name and last name are required."));
			return;
		}
		const activeCode = (doctorData.countryCode || "+91").trim();
		const cleanPhone = String(doctorData.phone || "").trim();
		const cleanZip = String(doctorData.zipCode || "").trim();
		if (activeCode === "+91") {
			if (cleanPhone && !/^\d{10}$/.test(cleanPhone)) {
				alert(t("doctorProfile.invalidPhoneIn", "Phone number must be 10 digits for India (+91)."));
				return;
			}
			if (cleanZip && !/^\d{6}$/.test(cleanZip)) {
				alert(t("doctorProfile.invalidZipIn", "PIN code must be 6 digits for India (+91)."));
				return;
			}
		}

		setLoading(true);
		try {
			const specArray = String(doctorData.specialization || "")
				.split(",")
				.map((s) => s.trim())
				.filter((s) => s && s !== "Not specified");

			const langArray = String(doctorData.languages || "")
				.split(",")
				.map((l) => l.trim())
				.filter(Boolean);

			const payload = {
				firstName: doctorData.firstName.trim(),
				lastName: doctorData.lastName.trim(),
				email: doctorData.email,
				countryCode: activeCode,
				phone: cleanPhone,
				registrationNumber: doctorData.registrationNumber,
				specialization: specArray,
				experience: doctorData.experience === "" ? null : Number(doctorData.experience),
				price: doctorData.price === "" || doctorData.price === undefined ? undefined : Number(doctorData.price),
				dietPlanFee: doctorData.dietPlanFee !== "" && doctorData.dietPlanFee !== undefined ? Number(doctorData.dietPlanFee) : 299,
				dob: doctorData.dob || null,
				gender: doctorData.gender || undefined,
				zipCode: cleanZip,
				address: doctorData.address || "",
				education: doctorData.education || "",
				college: doctorData.college || "",
				designation: doctorData.designation || "",
				timings: doctorData.timings || "",
				languages: langArray,
				introduction: doctorData.introduction || "",
				profileImage: doctorData.profileImage,
				upiId: doctorData.upiId,
			};

			const response = await axios.put(
				`${BACKEND_URL || "http://localhost:8080"}/api/doctors/updateDoctor/${auth.user.id}`,
				payload,
				{ headers: { Authorization: `Bearer ${auth.token}` } }
			);

			alert(t("doctorProfile.profileUpdated", "Profile updated successfully!"));

			if (response.data.data) {
				clearDoctorsCache();
				const updated = response.data.data;
				const refreshedSpec = Array.isArray(updated.specialization)
					? updated.specialization.filter((s) => s && s !== "Not specified").join(", ")
					: sanitizePlaceholder(updated.specialization);
				const refreshedLangs = Array.isArray(updated.languages)
					? updated.languages.filter(Boolean).join(", ")
					: doctorData.languages;
				const nextState = {
					...doctorData,
					...updated,
					dob: formatDobForInput(updated.dob),
					specialization: refreshedSpec,
					languages: refreshedLangs,
					dietPlanFee: updated.dietPlanFee !== undefined ? updated.dietPlanFee : doctorData.dietPlanFee,
					certificate: updated.certificate || doctorData.certificate,
				};
				setDoctorData(nextState);
				setSavedSnapshot(nextState);
				setAuth((prev) => ({
					...prev,
					user: {
						...prev.user,
						firstName: updated.firstName,
						lastName: updated.lastName,
						profileImage: updated.profileImage || prev.user?.profileImage,
						phone: updated.phone,
						registrationNumber: updated.registrationNumber,
						price: updated.price,
						dietPlanFee: updated.dietPlanFee,
					},
				}));
			}

			setIsEditing(false);
		} catch (error) {
			console.error("Error updating profile:", error);
			alert(error.response?.data?.message || t("doctorProfile.profileUpdateFailed", "Failed to update profile."));
		} finally {
			setLoading(false);
		}
	};

	const handleOpenPayoutEdit = () => {
		setTempUpiId(doctorData.upiId || "");
		setBankForm({
			accountHolderName: doctorData.bankDetails?.accountHolderName || `${doctorData.firstName} ${doctorData.lastName}`,
			accountNumber: doctorData.bankDetails?.accountNumber || "",
			confirmAccountNumber: doctorData.bankDetails?.accountNumber || "",
			ifscCode: doctorData.bankDetails?.ifscCode || "",
			bankName: doctorData.bankDetails?.bankName || "",
		});
		setPayoutTab(
			doctorData.bankDetails?.preferredMode === "upi"
				? "upi"
				: (doctorData.bankDetails?.preferredMode === "bank_account"
					? "bank"
					: (doctorData.bankDetails?.accountNumber ? "bank" : "upi"))
		);
		setIsEditingPayout(true);
	};

	const handleSavePayout = async () => {
		if (payoutTab === "upi") {
			const upiRegex = /^[a-zA-Z0-9.\-_]{1,256}@[a-zA-Z0-9.\-_]{1,64}$/;
			if (!tempUpiId || !upiRegex.test(tempUpiId)) {
				alert(t("doctorProfile.validUpiRequired", "Please enter a valid UPI ID format (e.g., doctor@upi)."));
				return;
			}

			setLoading(true);
			try {
				const res = await axios.put(
					`${BACKEND_URL || "http://localhost:8080"}/api/doctors/updateDoctor/${auth.user.id}`,
					{
						upiId: tempUpiId,
						bankDetails: {
							...(doctorData.bankDetails || {}),
							preferredMode: "upi",
							accountHolderName: doctorData.bankDetails?.accountHolderName || `${doctorData.firstName} ${doctorData.lastName}`,
							upiId: tempUpiId,
							isSubmitted: true,
						},
					},
					{ headers: { Authorization: `Bearer ${auth.token}` } }
				);

				const updated = res.data?.data;
				setDoctorData((prev) => ({
					...prev,
					upiId: tempUpiId,
					cashfreeBeneficiaryId: updated?.cashfreeBeneficiaryId ?? prev.cashfreeBeneficiaryId,
					bankDetails: updated?.bankDetails || { ...(prev.bankDetails || {}), preferredMode: "upi", upiId: tempUpiId, isSubmitted: true },
				}));
				if (res.data?.payoutSync?.synced === false) {
					alert(`${t("doctorProfile.payoutUpdated", "Payout method updated successfully!")}\n(${res.data.payoutSync.warning})`);
				} else {
					alert(t("doctorProfile.payoutUpdated", "Payout method updated successfully!"));
				}
				setIsEditingPayout(false);
			} catch (error) {
				console.error("Error updating UPI ID:", error);
				alert(error.response?.data?.message || t("doctorProfile.upiUpdateFailed", "Failed to update UPI ID."));
			} finally {
				setLoading(false);
			}
		} else {
			if (!bankForm.accountNumber || !bankForm.ifscCode) {
				alert(t("doctorProfile.bankRequired", "Account number and IFSC code are required."));
				return;
			}
			if (bankForm.accountNumber !== bankForm.confirmAccountNumber) {
				alert(t("doctorProfile.bankMismatch", "Account numbers do not match!"));
				return;
			}
			const ifscRegex = /^[A-Z]{4}0[A-Z0-9]{6}$/;
			if (!ifscRegex.test(bankForm.ifscCode.toUpperCase().trim())) {
				alert(t("doctorProfile.invalidIfsc", "Please enter a valid 11-digit IFSC code (e.g. HDFC0001234)."));
				return;
			}

			setLoading(true);
			try {
				const bankPayload = {
					preferredMode: "bank_account",
					accountHolderName: bankForm.accountHolderName.trim() || `${doctorData.firstName} ${doctorData.lastName}`,
					accountNumber: bankForm.accountNumber.trim(),
					ifscCode: bankForm.ifscCode.toUpperCase().trim(),
					bankName: bankForm.bankName.trim() || null,
					upiId: doctorData.bankDetails?.upiId || null,
					isSubmitted: true,
				};

				const res = await axios.put(
					`${BACKEND_URL || "http://localhost:8080"}/api/doctors/updateDoctor/${auth.user.id}`,
					{ bankDetails: bankPayload },
					{ headers: { Authorization: `Bearer ${auth.token}` } }
				);

				const updated = res.data?.data;
				setDoctorData((prev) => ({
					...prev,
					cashfreeBeneficiaryId: updated?.cashfreeBeneficiaryId ?? prev.cashfreeBeneficiaryId,
					bankDetails: updated?.bankDetails || bankPayload,
				}));
				if (res.data?.payoutSync?.synced === false) {
					alert(`${t("doctorProfile.bankUpdated", "Bank details saved successfully for payouts!")}\n(${res.data.payoutSync.warning})`);
				} else {
					alert(t("doctorProfile.bankUpdated", "Bank details saved successfully for payouts!"));
				}
				setIsEditingPayout(false);
			} catch (error) {
				console.error("Error updating bank details:", error);
				alert(error.response?.data?.message || t("doctorProfile.bankUpdateFailed", "Failed to update bank details."));
			} finally {
				setLoading(false);
			}
		}
	};

	const handlePasswordSubmit = async (e) => {
		e.preventDefault();
		if (passwords.newPassword.length < 8) {
			return alert(t("doctorProfile.passwordMinLength", "New password must be at least 8 characters long."));
		}
		if (passwords.newPassword !== passwords.confirmPassword) {
			return alert(t("doctorProfile.passwordMismatch", "New passwords do not match!"));
		}

		try {
			const res = await axios.put(
				`${BACKEND_URL || "http://localhost:8080"}/api/auth/change-password`,
				{
					currentPassword: passwords.currentPassword,
					newPassword: passwords.newPassword,
				},
				{ headers: { Authorization: `Bearer ${auth.token}` } }
			);

			if (res.data?.token) {
				localStorage.setItem("token", res.data.token);
				setAuth((prev) => ({
					...prev,
					token: res.data.token,
					user: prev.user ? { ...prev.user, forcePasswordReset: false } : prev.user,
				}));
			}
			setDoctorData((prev) => ({ ...prev, forcePasswordReset: false }));
			alert(t("doctorProfile.passwordChanged", "Password changed successfully!"));
			setPasswords({ currentPassword: "", newPassword: "", confirmPassword: "" });
		} catch (error) {
			console.error("Error changing password:", error);
			alert(error.response?.data?.message || t("doctorProfile.passwordChangeFailed", "Failed to change password."));
		}
	};

	const handleImageUpload = async (e) => {
		const file = e.target.files?.[0];
		if (!file) return;

		const formData = new FormData();
		formData.append("image", file);

		try {
			setLoading(true);
			const res = await axios.post(`${BACKEND_URL || "http://localhost:8080"}/api/doctors/${auth.user.id}/profile-image`, formData, {
				headers: {
					"Content-Type": "multipart/form-data",
					Authorization: `Bearer ${auth.token}`,
				},
			});

			const newImageUrl = res.data.url || res.data.imageUrl;
			if (newImageUrl) {
				setDoctorData((prev) => ({ ...prev, profileImage: newImageUrl }));
				setSavedSnapshot((prev) => (prev ? { ...prev, profileImage: newImageUrl } : prev));
				setAuth((prev) => ({
					...prev,
					user: { ...prev.user, profileImage: newImageUrl },
				}));
				alert(t("doctorProfile.imageUpdated", "Profile image updated successfully!"));
			}
		} catch (error) {
			console.error("Error uploading image:", error);
			alert(error.response?.data?.message || t("doctorProfile.imageUploadFailed", "Failed to upload image."));
		} finally {
			setLoading(false);
		}
	};

	const handleCertificateUpload = async (e) => {
		const file = e.target.files?.[0];
		if (!file) return;
		if (file.size > 10 * 1024 * 1024) {
			alert(t("doctorProfile.certificateMaxSize", "Certificate file must be 10 MB or smaller."));
			return;
		}

		const formData = new FormData();
		formData.append("certificate", file);

		try {
			setUploadingCert(true);
			const res = await axios.post(`${BACKEND_URL || "http://localhost:8080"}/api/doctors/${auth.user.id}/certificate`, formData, {
				headers: {
					"Content-Type": "multipart/form-data",
					Authorization: `Bearer ${auth.token}`,
				},
			});

			const newCertUrl = res.data.certificate || res.data.url;
			if (newCertUrl) {
				setDoctorData((prev) => ({ ...prev, certificate: newCertUrl }));
				setSavedSnapshot((prev) => (prev ? { ...prev, certificate: newCertUrl } : prev));
				setAuth((prev) => ({
					...prev,
					user: { ...prev.user, certificate: newCertUrl },
				}));
				alert(t("doctorProfile.certificateUploaded", "Degree certificate uploaded successfully!"));
			}
		} catch (error) {
			console.error("Error uploading certificate:", error);
			alert(error.response?.data?.message || t("doctorProfile.certificateUploadFailed", "Failed to upload degree certificate."));
		} finally {
			setUploadingCert(false);
		}
	};

	const handleSignOut = () => {
		logout();
		navigate("/signin");
	};

	const currentProfilePic =
		doctorData.profileImage && doctorData.profileImage !== "undefined" && doctorData.profileImage !== "null"
			? doctorData.profileImage
			: defaultProfilePic;

	return (
		<DashboardShell>
			<div className="grid grid-cols-1 gap-6 lg:grid-cols-[320px_1fr]">
				<Card className="h-fit p-6 text-center">
					<div className="relative mx-auto w-fit">
						<Avatar className="size-28 cursor-zoom-in" onClick={() => setZoomImage(true)}>
							<AvatarImage src={currentProfilePic} alt="Profile" />
							<AvatarFallback>{doctorData.firstName?.charAt(0) || "?"}</AvatarFallback>
						</Avatar>
						<label
							htmlFor="profile-upload"
							className="absolute right-0 bottom-0 flex size-9 cursor-pointer items-center justify-center rounded-full bg-primary text-primary-foreground"
						>
							<Camera className="size-4" />
						</label>
						<input
							type="file"
							id="profile-upload"
							className="hidden"
							accept="image/*"
							onChange={handleImageUpload}
							disabled={loading}
						/>
					</div>
					<h3 className="mt-4 text-lg font-semibold text-foreground">
						Dr. {doctorData.firstName} {doctorData.lastName}
					</h3>
					<p className="mt-1 text-sm font-semibold text-primary">
						{doctorData.specialization || t("doctorProfile.generalPractitioner", "General Practitioner")}
					</p>
					<p className="text-sm text-muted-foreground">{doctorData.email}</p>
					<div className="mt-3 flex flex-wrap justify-center gap-1.5">
						{doctorData.approvalStatus === "Approved" ? (
							<Badge className="gap-1 bg-emerald-500/15 text-emerald-700 hover:bg-emerald-500/15">
								<CheckCircle2 className="size-3.5" />
								{t("doctorProfile.approvalApproved", "Approved")}
							</Badge>
						) : doctorData.approvalStatus === "Rejected" ? (
							<Badge className="gap-1 bg-destructive/15 text-destructive hover:bg-destructive/15">
								<ShieldAlert className="size-3.5" />
								{t("doctorProfile.approvalRejected", "Verification Rejected")}
							</Badge>
						) : (
							<Badge className="gap-1 bg-amber-500/15 text-amber-700 hover:bg-amber-500/15">
								<Clock className="size-3.5" />
								{t("doctorProfile.approvalPending", "Verification Pending")}
							</Badge>
						)}
					</div>
					{doctorData.forcePasswordReset ? (
						<div className="mt-3 rounded-lg border border-amber-300 bg-amber-50 p-2.5 text-left text-xs text-amber-900">
							<div className="flex items-start gap-2">
								<ShieldAlert className="mt-0.5 size-4 shrink-0 text-amber-600" />
								<span>{t("doctorProfile.tempPasswordAlert", "You are signed in with a temporary password. Please update your password below.")}</span>
							</div>
						</div>
					) : null}
					<Button variant="destructive" className="mt-4 w-full cursor-pointer" onClick={handleSignOut}>
						{t("doctorProfile.signOut", "Sign Out")}
					</Button>
				</Card>

				<div className="flex flex-col gap-6">
					<Card className="p-6">
						<div className="mb-5 flex flex-wrap items-center justify-between gap-3">
							<h2 className="text-lg font-semibold text-foreground">
								{t("doctorProfile.professionalInfo", "Professional Information")}
							</h2>
							<div className="flex gap-2">
								{isEditing ? (
									<>
										<Button onClick={handleSaveProfile} disabled={loading} className="cursor-pointer">
											{loading ? t("doctorProfile.saving", "Saving...") : t("doctorProfile.saveProfile", "Save Profile")}
										</Button>
										<Button variant="outline" onClick={handleCancelProfileEdit} className="cursor-pointer">
											{t("common.cancel", "Cancel")}
										</Button>
									</>
								) : (
									<Button variant="outline" onClick={() => setIsEditing(true)} className="cursor-pointer">
										{t("doctorProfile.editProfile", "Edit Profile")}
									</Button>
								)}
							</div>
						</div>

						{/* Payout Method Setup (Cashfree Payouts) */}
						<div className="mb-6">
							{isEditingPayout ? (
								<div className="rounded-lg border border-border bg-muted/30 p-4">
									<div className="mb-3 flex items-center justify-between">
										<div className="flex items-center gap-2">
											<Landmark className="size-5 text-primary" />
											<h4 className="font-semibold text-foreground">{t("doctorProfile.payoutMethodTitle", "Payout Settlement Setup")}</h4>
										</div>
										<div className="flex gap-1 rounded-lg bg-muted p-1">
											<Button
												type="button"
												size="sm"
												variant={payoutTab === "upi" ? "default" : "ghost"}
												onClick={() => setPayoutTab("upi")}
												className="cursor-pointer text-xs"
											>
												<CreditCard className="mr-1 size-3.5" />
												UPI ID
											</Button>
											<Button
												type="button"
												size="sm"
												variant={payoutTab === "bank" ? "default" : "ghost"}
												onClick={() => setPayoutTab("bank")}
												className="cursor-pointer text-xs"
											>
												<Landmark className="mr-1 size-3.5" />
												Bank Account
											</Button>
										</div>
									</div>
									<p className="mb-3 text-xs text-muted-foreground">
										{payoutTab === "upi"
											? t("doctorProfile.configureUpiDesc", "Enter your UPI ID to receive automatic payouts for consultation and diet plan bookings.")
											: t("doctorProfile.configureBankDesc", "Enter your Indian bank account details to receive direct IMPS/NEFT disbursements via Cashfree Payouts.")}
									</p>

									{payoutTab === "upi" ? (
										<div className="flex flex-wrap items-center gap-2">
											<Input
												placeholder={t("doctorProfile.upiPlaceholder", "e.g. doctorname@okaxis")}
												value={tempUpiId}
												onChange={(e) => setTempUpiId(e.target.value)}
												className="min-w-52 flex-1"
											/>
											<Button size="sm" onClick={handleSavePayout} disabled={loading} className="cursor-pointer">
												<Check className="mr-1 size-4" />
												{t("common.save", "Save")}
											</Button>
											<Button size="sm" variant="outline" onClick={() => setIsEditingPayout(false)} className="cursor-pointer">
												{t("common.cancel", "Cancel")}
											</Button>
										</div>
									) : (
										<div className="space-y-3">
											<div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
												<Field>
													<FieldLabel className="text-xs">{t("doctorProfile.accountHolderName", "Account Holder Name")}</FieldLabel>
													<Input
														value={bankForm.accountHolderName}
														onChange={(e) => setBankForm({ ...bankForm, accountHolderName: e.target.value })}
														placeholder="Exact name as in bank"
													/>
												</Field>
												<Field>
													<FieldLabel className="text-xs">{t("doctorProfile.bankName", "Bank Name (Optional)")}</FieldLabel>
													<Input
														value={bankForm.bankName}
														onChange={(e) => setBankForm({ ...bankForm, bankName: e.target.value })}
														placeholder="e.g. HDFC Bank, SBI"
													/>
												</Field>
											</div>
											<div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
												<Field>
													<FieldLabel className="text-xs">{t("doctorProfile.accountNumber", "Account Number")}</FieldLabel>
													<Input
														type="password"
														value={bankForm.accountNumber}
														onChange={(e) => setBankForm({ ...bankForm, accountNumber: e.target.value })}
														placeholder="1234567890"
													/>
												</Field>
												<Field>
													<FieldLabel className="text-xs">{t("doctorProfile.confirmAccountNumber", "Confirm Account Number")}</FieldLabel>
													<Input
														value={bankForm.confirmAccountNumber}
														onChange={(e) => setBankForm({ ...bankForm, confirmAccountNumber: e.target.value })}
														placeholder="Re-enter Account Number"
													/>
												</Field>
												<Field>
													<FieldLabel className="text-xs">{t("doctorProfile.ifscCode", "IFSC Code")}</FieldLabel>
													<Input
														value={bankForm.ifscCode}
														onChange={(e) => setBankForm({ ...bankForm, ifscCode: e.target.value.toUpperCase() })}
														placeholder="HDFC0001234"
													/>
												</Field>
											</div>
											<div className="flex justify-end gap-2 pt-2">
												<Button size="sm" onClick={handleSavePayout} disabled={loading} className="cursor-pointer">
													<Check className="mr-1 size-4" />
													{t("common.save", "Save Details")}
												</Button>
												<Button size="sm" variant="outline" onClick={() => setIsEditingPayout(false)} className="cursor-pointer">
													{t("common.cancel", "Cancel")}
												</Button>
											</div>
										</div>
									)}
								</div>
							) : doctorData.bankDetails?.preferredMode !== "upi" && doctorData.bankDetails?.accountNumber ? (
								<div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-muted/40 p-4">
									<div className="flex items-start gap-3">
										<Landmark className="size-6 shrink-0 text-primary" />
										<div>
											<div className="flex flex-wrap items-center gap-2">
												<h4 className="font-semibold text-foreground">{t("doctorProfile.bankConfigured", "Bank Account Linked")}</h4>
												<span className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary">Cashfree Payouts</span>
												{doctorData.cashfreeBeneficiaryId ? (
													<span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700">
														{t("doctorProfile.beneficiarySynced", "Beneficiary Synced")}
													</span>
												) : null}
											</div>
											<p className="text-sm text-muted-foreground">
												{doctorData.bankDetails.bankName ? `${doctorData.bankDetails.bankName} • ` : ""}
												••••{doctorData.bankDetails.accountNumber.slice(-4)} (IFSC: {doctorData.bankDetails.ifscCode})
											</p>
											<p className="text-xs text-muted-foreground/80">
												Holder: {doctorData.bankDetails.accountHolderName || `${doctorData.firstName} ${doctorData.lastName}`} • Direct payouts disbursed 7 days after consultations (12% platform fee retained).
											</p>
										</div>
									</div>
									<Button
										variant="outline"
										size="icon"
										onClick={handleOpenPayoutEdit}
										title={t("doctorProfile.editPayout", "Edit Payout Method")}
										className="cursor-pointer"
									>
										<Pencil />
									</Button>
								</div>
							) : doctorData.upiId ? (
								<div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-muted/40 p-4">
									<div className="flex items-start gap-3">
										<CreditCard className="size-6 shrink-0 text-primary" />
										<div>
											<div className="flex flex-wrap items-center gap-2">
												<h4 className="font-semibold text-foreground">{t("doctorProfile.upiConfigured", "UPI ID Configured")}</h4>
												<span className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary">Cashfree Payouts</span>
												{doctorData.cashfreeBeneficiaryId ? (
													<span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700">
														{t("doctorProfile.beneficiarySynced", "Beneficiary Synced")}
													</span>
												) : null}
											</div>
											<p className="text-sm text-muted-foreground">{doctorData.upiId}</p>
											<p className="text-xs text-muted-foreground/80">
												Direct payouts disbursed 7 days after consultations (12% platform fee retained).
											</p>
										</div>
									</div>
									<Button
										variant="outline"
										size="icon"
										onClick={handleOpenPayoutEdit}
										title={t("doctorProfile.editUpi", "Edit UPI ID")}
										className="cursor-pointer"
									>
										<Pencil />
									</Button>
								</div>
							) : (
								<div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-muted/40 p-4">
									<div className="flex items-start gap-3">
										<AlertTriangle className="size-6 shrink-0 text-amber-500" />
										<div>
											<h4 className="font-semibold text-foreground">{t("doctorProfile.payoutMissing", "No Payout Method Linked")}</h4>
											<p className="text-sm text-muted-foreground">
												{t("doctorProfile.payoutMissingDesc", "Configure a UPI ID or Bank Account to receive automatic 7-day post-consultation payouts.")}
											</p>
										</div>
									</div>
									<Button
										onClick={handleOpenPayoutEdit}
										className="cursor-pointer"
									>
										{t("doctorProfile.addPayoutMethod", "Configure Payout Method")}
									</Button>
								</div>
							)}
						</div>

						<FieldGroup className="grid grid-cols-1 gap-4 sm:grid-cols-2">
							<Field>
								<FieldLabel htmlFor="firstName">{t("doctorProfile.firstName", "First Name")}</FieldLabel>
								<Input id="firstName" name="firstName" value={doctorData.firstName} onChange={handleInputChange} disabled={!isEditing} />
							</Field>
							<Field>
								<FieldLabel htmlFor="lastName">{t("doctorProfile.lastName", "Last Name")}</FieldLabel>
								<Input id="lastName" name="lastName" value={doctorData.lastName} onChange={handleInputChange} disabled={!isEditing} />
							</Field>
							<Field>
								<FieldLabel htmlFor="phone">{t("doctorProfile.phone", "Phone")}</FieldLabel>
								<div className="flex gap-2">
									<Select
										value={doctorData.countryCode || "+91"}
										onValueChange={(value) => setDoctorData((prev) => ({ ...prev, countryCode: value }))}
										disabled={!isEditing}
									>
										<SelectTrigger id="countryCode" className="w-24 shrink-0">
											<SelectValue />
										</SelectTrigger>
										<SelectContent>
											{COUNTRY_CODES.map((c) => (
												<SelectItem key={c} value={c}>{c}</SelectItem>
											))}
										</SelectContent>
									</Select>
									<Input id="phone" name="phone" value={doctorData.phone} onChange={handleInputChange} disabled={!isEditing} />
								</div>
							</Field>
							<Field>
								<FieldLabel htmlFor="registrationNumber">{t("doctorProfile.registrationNumber", "Registration Number")}</FieldLabel>
								<Input
									id="registrationNumber"
									name="registrationNumber"
									value={doctorData.registrationNumber}
									onChange={handleInputChange}
									disabled={!isEditing}
								/>
							</Field>
							<Field className="sm:col-span-2">
								<FieldLabel htmlFor="specialization">{t("doctorProfile.specialization", "Specialization (Comma separated)")}</FieldLabel>
								<Input
									id="specialization"
									name="specialization"
									value={doctorData.specialization}
									onChange={handleInputChange}
									disabled={!isEditing}
								/>
							</Field>
							<Field>
								<FieldLabel htmlFor="education">{t("doctorProfile.education", "Education")}</FieldLabel>
								<Input id="education" name="education" value={doctorData.education} onChange={handleInputChange} disabled={!isEditing} />
							</Field>
							<Field>
								<FieldLabel htmlFor="college">{t("doctorProfile.college", "College / University")}</FieldLabel>
								<Input id="college" name="college" value={doctorData.college} onChange={handleInputChange} disabled={!isEditing} placeholder="e.g. Banaras Hindu University" />
							</Field>
							<Field>
								<FieldLabel htmlFor="designation">{t("doctorProfile.designation", "Designation")}</FieldLabel>
								<Input
									id="designation"
									name="designation"
									value={doctorData.designation}
									onChange={handleInputChange}
									disabled={!isEditing}
								/>
							</Field>
							<Field>
								<FieldLabel htmlFor="timings">{t("doctorProfile.timings", "Consultation Timings")}</FieldLabel>
								<Input id="timings" name="timings" value={doctorData.timings} onChange={handleInputChange} disabled={!isEditing} placeholder="e.g. 10 AM - 6 PM" />
							</Field>
							<Field>
								<FieldLabel htmlFor="experience">{t("doctorProfile.experience", "Experience (Years)")}</FieldLabel>
								<Input
									id="experience"
									type="number"
									name="experience"
									value={doctorData.experience}
									onChange={handleInputChange}
									disabled={!isEditing}
								/>
							</Field>
							<Field>
								<FieldLabel htmlFor="price">{t("doctorProfile.price", "Consultation Price (₹)")}</FieldLabel>
								<Input id="price" type="number" name="price" value={doctorData.price} onChange={handleInputChange} disabled={!isEditing} />
							</Field>
							<Field>
								<FieldLabel htmlFor="dietPlanFee">{t("doctorProfile.dietPlanFee", "Personalized Diet Plan Fee (₹)")}</FieldLabel>
								<Input
									id="dietPlanFee"
									type="number"
									name="dietPlanFee"
									value={doctorData.dietPlanFee !== undefined && doctorData.dietPlanFee !== null ? doctorData.dietPlanFee : ""}
									onChange={handleInputChange}
									disabled={!isEditing}
								/>
							</Field>
							<Field>
								<div className="flex items-center justify-between">
									<FieldLabel htmlFor="dob">{t("doctorProfile.dob", "Date of Birth")}</FieldLabel>
									{(computeAgeFromDob(doctorData.dob) ?? doctorData.age) ? (
										<span className="text-xs font-medium text-muted-foreground">
											{t("doctorProfile.age", "Age")}: {computeAgeFromDob(doctorData.dob) ?? doctorData.age}
										</span>
									) : null}
								</div>
								<Input id="dob" type="date" name="dob" value={doctorData.dob} onChange={handleInputChange} disabled={!isEditing} />
							</Field>
							<Field>
								<FieldLabel htmlFor="gender">{t("doctorProfile.gender", "Gender")}</FieldLabel>
								<Select
									value={doctorData.gender}
									onValueChange={(value) => setDoctorData((prev) => ({ ...prev, gender: value }))}
									disabled={!isEditing}
								>
									<SelectTrigger id="gender">
										<SelectValue placeholder={t("doctorProfile.select", "Select")} />
									</SelectTrigger>
									<SelectContent>
										<SelectItem value="Male">{t("common.genders.male", "Male")}</SelectItem>
										<SelectItem value="Female">{t("common.genders.female", "Female")}</SelectItem>
										<SelectItem value="Others">{t("common.genders.other", "Others")}</SelectItem>
									</SelectContent>
								</Select>
							</Field>
							<Field>
								<FieldLabel htmlFor="zipCode">{t("doctorProfile.zipCode", "PIN / Zip Code")}</FieldLabel>
								<Input id="zipCode" name="zipCode" value={doctorData.zipCode} onChange={handleInputChange} disabled={!isEditing} />
							</Field>
							<Field className="sm:col-span-2">
								<FieldLabel htmlFor="languages">{t("doctorProfile.languages", "Languages Spoken (Comma separated)")}</FieldLabel>
								<Input id="languages" name="languages" value={doctorData.languages} onChange={handleInputChange} disabled={!isEditing} placeholder="e.g. English, Hindi, Sanskrit" />
							</Field>
							<Field className="sm:col-span-2">
								<FieldLabel htmlFor="address">{t("doctorProfile.address", "Clinic Address")}</FieldLabel>
								<Input id="address" name="address" value={doctorData.address} onChange={handleInputChange} disabled={!isEditing} placeholder="Clinic address, street, city" />
							</Field>
							<Field className="sm:col-span-2">
								<FieldLabel htmlFor="introduction">{t("doctorProfile.introduction", "Doctor Biography / Introduction")}</FieldLabel>
								<Textarea
									id="introduction"
									name="introduction"
									value={doctorData.introduction}
									onChange={handleInputChange}
									disabled={!isEditing}
									rows={4}
									placeholder={t("doctorProfile.introductionPlaceholder", "Introduce yourself to patients, your clinical experience, and Ayurvedic approach...")}
								/>
							</Field>
						</FieldGroup>
					</Card>

					<Card className="p-6">
						<div className="mb-3 flex flex-wrap items-center justify-between gap-3">
							<div>
								<h3 className="flex items-center gap-2 text-lg font-semibold text-foreground">
									<Award className="size-5 text-primary" />
									{t("doctorProfile.certificateTitle", "AYUSH Degree Certificate")}
								</h3>
								<p className="text-sm text-muted-foreground">
									{t("doctorProfile.certificateDesc", "Your verified degree diploma (BAMS / MD Ayurveda / Council Registration).")}
								</p>
							</div>
						</div>

						<div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-border bg-muted/40 p-4">
							<div className="flex items-center gap-3">
								<FileCheck className={`size-6 shrink-0 ${doctorData.certificate ? "text-emerald-600" : "text-amber-500"}`} />
								<div>
									<p className="font-semibold text-foreground">
										{doctorData.certificate
											? t("doctorProfile.certificateAttached", "Degree Certificate Attached")
											: t("doctorProfile.certificatePending", "Certificate Pending")}
									</p>
									{doctorData.certificate ? (
										<a
											href={doctorData.certificate}
											target="_blank"
											rel="noreferrer"
											className="mt-1 inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
										>
											{t("doctorProfile.viewCertificate", "View Uploaded Certificate")}
											<ExternalLink className="size-3.5" />
										</a>
									) : null}
								</div>
							</div>

							<div>
								<label
									htmlFor="certificate-upload"
									className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
								>
									<Upload className="size-4" />
									{uploadingCert
										? t("doctorProfile.saving", "Saving...")
										: doctorData.certificate
											? t("doctorProfile.replaceCertificate", "Replace Certificate")
											: t("doctorProfile.uploadCertificate", "Upload Certificate (PDF/Image)")}
								</label>
								<input
									type="file"
									id="certificate-upload"
									className="hidden"
									accept="image/*,application/pdf"
									onChange={handleCertificateUpload}
									disabled={uploadingCert}
								/>
							</div>
						</div>
					</Card>

					<Card className="p-6">
						<h3 className="mb-4 text-lg font-semibold text-foreground">
							{t("doctorProfile.changePassword", "Change Password")}
						</h3>
						<form onSubmit={handlePasswordSubmit}>
							<FieldGroup>
								<Field>
									<FieldLabel htmlFor="currentPassword">{t("doctorProfile.currentPassword", "Current Password")}</FieldLabel>
									<div className="relative">
										<Input
											id="currentPassword"
											type={showCurrentPassword ? "text" : "password"}
											name="currentPassword"
											value={passwords.currentPassword}
											onChange={handlePasswordChange}
											placeholder={t("doctorProfile.currentPasswordPlaceholder", "Enter current password")}
											required
											className="pr-10"
										/>
										<button
											type="button"
											tabIndex={-1}
											onClick={() => setShowCurrentPassword((s) => !s)}
											aria-label={showCurrentPassword ? "Hide password" : "Show password"}
											className="absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer text-muted-foreground hover:text-foreground"
										>
											{showCurrentPassword ? <EyeOff size={18} /> : <Eye size={18} />}
										</button>
									</div>
								</Field>
								<Field>
									<FieldLabel htmlFor="newPassword">{t("doctorProfile.newPassword", "New Password")}</FieldLabel>
									<div className="relative">
										<Input
											id="newPassword"
											type={showNewPassword ? "text" : "password"}
											name="newPassword"
											value={passwords.newPassword}
											onChange={handlePasswordChange}
											placeholder={t("doctorProfile.newPasswordPlaceholder", "Enter new password")}
											required
											className="pr-10"
										/>
										<button
											type="button"
											tabIndex={-1}
											onClick={() => setShowNewPassword((s) => !s)}
											aria-label={showNewPassword ? "Hide password" : "Show password"}
											className="absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer text-muted-foreground hover:text-foreground"
										>
											{showNewPassword ? <EyeOff size={18} /> : <Eye size={18} />}
										</button>
									</div>
								</Field>
								<Field>
									<FieldLabel htmlFor="confirmPassword">{t("doctorProfile.confirmNewPassword", "Confirm New Password")}</FieldLabel>
									<div className="relative">
										<Input
											id="confirmPassword"
											type={showConfirmPassword ? "text" : "password"}
											name="confirmPassword"
											value={passwords.confirmPassword}
											onChange={handlePasswordChange}
											placeholder={t("doctorProfile.confirmNewPasswordPlaceholder", "Confirm new password")}
											required
											className="pr-10"
										/>
										<button
											type="button"
											tabIndex={-1}
											onClick={() => setShowConfirmPassword((s) => !s)}
											aria-label={showConfirmPassword ? "Hide password" : "Show password"}
											className="absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer text-muted-foreground hover:text-foreground"
										>
											{showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}
										</button>
									</div>
								</Field>
								<Button type="submit" className="w-fit cursor-pointer">
									{t("doctorProfile.updatePassword", "Update Password")}
								</Button>
							</FieldGroup>
						</form>
					</Card>
				</div>
			</div>

			<Dialog open={zoomImage} onOpenChange={setZoomImage}>
				<DialogContent showClose={false} className="max-w-2xl border-0 bg-transparent p-0 shadow-none">
					<img src={currentProfilePic} alt="Enlarged Profile" className="max-h-[80vh] w-full rounded-xl object-contain" />
				</DialogContent>
			</Dialog>
		</DashboardShell>
	);
};

export default DoctorProfile;
