const mongoose = require("mongoose");
const Doctor = require("../models/Doctor");
const Feedback = require("../models/Feedback");
const Booking = require("../models/Booking");
const DoctorData = require("../models/DoctorData");
const cashfreeService = require("../services/cashfreeService");

const UPI_REGEX = /^[a-zA-Z0-9.\-_]{1,256}@[a-zA-Z0-9.\-_]{1,64}$/;
const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;

const normalizeMediaUrl = (url) => {
	if (!url || typeof url !== "string") return null;
	const trimmed = url.trim();
	if (!trimmed) return null;
	if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) return trimmed;
	const cleanPath = trimmed.replace(/\\/g, "/").replace(/^\/+/, "");
	return `${process.env.BASE_URL || "http://localhost:5000"}/${cleanPath}`;
};

const sanitizeTextPlaceholder = (val) => {
	if (val === undefined || val === null) return "";
	const str = String(val).trim();
	return str === "Not specified" ? "" : str;
};

const normalizeSpecializationList = (spec) => {
	const rawList = Array.isArray(spec)
		? spec
		: typeof spec === "string"
			? spec.split(",")
			: [];
	return rawList
		.map((item) => (typeof item === "string" ? item.trim() : ""))
		.filter((item) => item && item !== "Not specified");
};

/**
 * Aggregate combined doctor ratings from Feedback (stars) and Booking (rating).
 * @param {string|null} doctorId Optional single doctor ID to filter by
 * @returns {Promise<Record<string, { averageRating: number, reviewCount: number }>>}
 */
async function getDoctorRatingStats(doctorId = null) {
	const feedbackMatch = { toType: 'Doctor', stars: { $gte: 1 } };
	const bookingMatch = { rating: { $gte: 1 } };
	if (doctorId && mongoose.Types.ObjectId.isValid(doctorId)) {
		const oid = new mongoose.Types.ObjectId(doctorId);
		feedbackMatch.to = oid;
		bookingMatch.doctorId = oid;
	}

	const [feedbackRatings, bookingRatings] = await Promise.all([
		Feedback.aggregate([
			{ $match: feedbackMatch },
			{ $group: { _id: '$to', sum: { $sum: '$stars' }, count: { $sum: 1 } } },
		]),
		Booking.aggregate([
			{ $match: bookingMatch },
			{ $group: { _id: '$doctorId', sum: { $sum: '$rating' }, count: { $sum: 1 } } },
		]),
	]);

	const totals = {};
	for (const row of [...feedbackRatings, ...bookingRatings]) {
		if (!row._id) continue;
		const key = row._id.toString();
		if (!totals[key]) totals[key] = { sum: 0, count: 0 };
		totals[key].sum += Number(row.sum || 0);
		totals[key].count += Number(row.count || 0);
	}

	const stats = {};
	for (const [key, { sum, count }] of Object.entries(totals)) {
		if (count > 0) {
			stats[key] = {
				averageRating: Number((sum / count).toFixed(1)),
				reviewCount: count,
			};
		}
	}
	return stats;
}

// Get All Doctors (Public)
exports.getAllDoctors = async (req, res) => {
	try {
		const doctors = await Doctor.find().select('-password -resetPasswordOTP -resetPasswordOTPExpires -isOTPVerified -bankDetails');

		const doctorsWithQrUrls = doctors.map((doc) => {
			return {
				...doc._doc,
				qrCode: doc.qrCode
					? `${process.env.BASE_URL || "http://localhost:5000"}/${doc.qrCode}`
					: null,
			};
		});

		res.status(200).json(doctorsWithQrUrls);
	} catch (error) {
		res.status(500).json({
			message: "Failed to fetch Doctors",
			error: error.message,
		});
	}
};

// Helper function to calculate age from DOB	
const calculateAge = (dob) => {
	if (!dob) return null;
	
    let birthDate;
    if (typeof dob === 'string' && dob.includes('/')) {
        const parts = dob.split('/');
        if (parts.length === 3) {
            birthDate = new Date(parts[2], parts[1] - 1, parts[0]);
        } else {
            birthDate = new Date(dob);
        }
    } else {
        birthDate = new Date(dob);
    }

    if (isNaN(birthDate.getTime())) return null;

	const today = new Date();
	let age = today.getFullYear() - birthDate.getFullYear();
	const m = today.getMonth() - birthDate.getMonth();
	if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) {
		age--;
	}
	return age;
};

// Get All Doctors from unified collection (Admin & Public)
exports.getAllDoctorsData = async (req, res) => {
	try {
		if (req.user.role !== 'admin') {
			return res.status(403).json({ message: "Access denied. Admins only." });
		}
		const doctors = await Doctor.find().select('-password');
		
		// Fetch average ratings from Feedback collection
		const ratings = await Feedback.aggregate([
			{ $match: { toType: 'Doctor' } },
			{ $group: { _id: '$to', averageRating: { $avg: '$stars' } } }
		]);
		
		// Map ratings by doctor ID for quick lookup
		const ratingMap = {};
		ratings.forEach(r => {
			if (r._id) ratingMap[r._id.toString()] = r.averageRating;
		});

		const formattedDoctors = doctors.map((doc) => ({
			_id: doc._id,
			firstName: doc.firstName,
			lastName: doc.lastName,
			email: doc.email,
			phone: doc.phone,
			upiId: doc.upiId || "",
			age: doc.age,
			gender: doc.gender,
			zipCode: doc.zipCode || "Not specified",
			designation: doc.designation,
			specialization: Array.isArray(doc.specialization) && doc.specialization.length > 0
				? doc.specialization
				: doc.specialization
					? [doc.specialization]
					: ["Not specified"],
			experience: doc.experience,
			certificate: doc.certificate,
			price: doc.price,
			dietPlanFee: doc.dietPlanFee !== undefined ? doc.dietPlanFee : 299,
			education: doc.education,
			dob: doc.dob,
			approvalStatus: doc.approvalStatus || 'Pending',
			qrCode: doc.qrCode
				? `${process.env.BASE_URL || "http://localhost:5000"}/${doc.qrCode}`
				: null,
			profileImage: doc.profileImage
				? `${process.env.BASE_URL || "http://localhost:5000"}/${doc.profileImage}`
				: null,
			lastLogin: doc.lastLogin,
			rating: ratingMap[doc._id.toString()] || null
		}));

		res.status(200).json(formattedDoctors);
	} catch (error) {
		res.status(500).json({
			message: "Failed to fetch Doctors",
			error: error.message,
		});
	}
};

const PUBLIC_DOCTOR_SELECT =
	'firstName lastName email gender designation specialization experience price dietPlanFee education college timings languages introduction approvalStatus profileImage address zipCode upiId';

const formatPublicDoctorProfile = (doc, ratingInfo = null, { includeBookingMeta = false } = {}) => {
	const cleanSpecs = normalizeSpecializationList(doc.specialization);
	const base = {
		_id: doc._id,
		firstName: doc.firstName,
		lastName: doc.lastName,
		email: doc.email,
		gender: doc.gender,
		designation: doc.designation || "",
		specialization: cleanSpecs,
		experience: doc.experience,
		price: doc.price,
		dietPlanFee: doc.dietPlanFee !== undefined ? doc.dietPlanFee : 299,
		education: doc.education || "",
		college: doc.college || "",
		timings: doc.timings || "",
		address: sanitizeTextPlaceholder(doc.address),
		zipCode: sanitizeTextPlaceholder(doc.zipCode),
		languages: Array.isArray(doc.languages) ? doc.languages.filter(Boolean) : [],
		introduction: doc.introduction || "",
		approvalStatus: doc.approvalStatus || 'Pending',
		profileImage: normalizeMediaUrl(doc.profileImage),
		rating: ratingInfo ? ratingInfo.averageRating : null,
		reviewCount: ratingInfo ? ratingInfo.reviewCount : 0,
	};
	if (includeBookingMeta) {
		return {
			...base,
			id: doc._id,
			name: `${doc.firstName} ${doc.lastName}`.trim(),
			specializations: cleanSpecs,
			pricepoint: `${doc.price ?? "0"}`,
			upiId: doc.upiId || "",
		};
	}
	return base;
};

// Get Public Doctors Data (Safe fields only)
exports.getPublicDoctorsData = async (req, res) => {
	try {
		const [doctors, ratingStats] = await Promise.all([
			Doctor.find({ approvalStatus: 'Approved' })
				.select(PUBLIC_DOCTOR_SELECT)
				.lean(),
			getDoctorRatingStats(),
		]);

		const formattedDoctors = doctors.map((doc) =>
			formatPublicDoctorProfile(doc, ratingStats[doc._id.toString()] || null)
		);

		res.status(200).json(formattedDoctors);
	} catch (error) {
		res.status(500).json({
			message: "Failed to fetch Public Doctors",
			error: error.message,
		});
	}
};

// Get Single Approved Public Doctor by ID (Safe fields only)
exports.getPublicDoctorById = async (req, res) => {
	try {
		const { id } = req.params;
		if (!mongoose.Types.ObjectId.isValid(id)) {
			return res.status(400).json({ message: "Invalid Doctor ID format" });
		}

		const doc = await Doctor.findOne({ _id: id, approvalStatus: 'Approved' })
			.select(PUBLIC_DOCTOR_SELECT)
			.lean();

		if (!doc) {
			return res.status(404).json({ message: "Doctor not found" });
		}

		const ratingStats = await getDoctorRatingStats(id);
		const formattedDoctor = formatPublicDoctorProfile(doc, ratingStats[id] || null, {
			includeBookingMeta: true,
		});

		return res.status(200).json(formattedDoctor);
	} catch (error) {
		return res.status(500).json({
			message: "Failed to fetch Doctor",
			error: error.message,
		});
	}
};

// AI-assisted doctor matching (Public). Takes a patient's free-text description
// of their concern and returns the approved doctors ranked by fit, each with a
// short reason. The agent is provider-configurable (see services/doctorMatch).
exports.aiMatchDoctors = async (req, res) => {
	try {
		const query = (req.body && req.body.query) || "";
		if (!query.trim()) {
			return res.status(400).json({ message: "Please describe your health concern." });
		}

		const doctors = await Doctor.find({ approvalStatus: 'Approved' })
			.select('firstName lastName gender designation specialization experience price education languages introduction');

		if (doctors.length === 0) {
			return res.status(200).json({ status: "matched", ranked: [] });
		}

		// Attach real ratings so the model can weigh them.
		const ratings = await Feedback.aggregate([
			{ $match: { toType: 'Doctor' } },
			{ $group: { _id: '$to', averageRating: { $avg: '$stars' } } }
		]);
		const ratingMap = {};
		ratings.forEach(r => { if (r._id) ratingMap[r._id.toString()] = r.averageRating; });

		const candidates = doctors.map((doc) => ({
			id: doc._id.toString(),
			firstName: doc.firstName,
			lastName: doc.lastName,
			specialization: doc.specialization,
			designation: doc.designation,
			education: doc.education,
			experience: doc.experience,
			languages: doc.languages,
			introduction: doc.introduction,
			rating: ratingMap[doc._id.toString()] || null,
		}));

		const { rankDoctors } = require("../services/doctorMatch/doctorMatchService");
		const result = await rankDoctors({ query, doctors: candidates });
		return res.status(200).json(result);
	} catch (error) {
		// Friendly, specific messages for the config/availability cases; generic 500 otherwise.
		if (error.code === 'EMPTY_QUERY') {
			return res.status(400).json({ message: "Please describe your health concern." });
		}
		if (error.code === 'DISABLED' || error.code === 'NO_KEY' || error.code === 'PROVIDER_UNIMPLEMENTED') {
			return res.status(503).json({ message: "AI matching is unavailable right now. Please use the filters instead." });
		}
		if (error.code === 'RATE_LIMIT') {
			return res.status(429).json({ message: "We're experiencing high traffic. Please wait a moment and try again." });
		}
		if (error.code === 'JSON_PARSE_ERROR') {
			return res.status(500).json({ message: "AI response was hard to read. Please try rephrasing your concern." });
		}
		console.error("AI doctor match failed:", error.message);
		return res.status(500).json({ message: "Couldn't complete AI matching. Please try again or use the filters." });
	}
};

// Bulk Verify Doctors (Admin)
exports.bulkVerifyDoctors = async (req, res) => {
	try {
		const { doctorIds, approvalStatus } = req.body;
		
		if (!Array.isArray(doctorIds) || doctorIds.length === 0) {
			return res.status(400).json({ message: "No doctors selected for bulk update." });
		}
		
		if (!['Approved', 'Rejected', 'Pending'].includes(approvalStatus)) {
			return res.status(400).json({ message: "Invalid approval status." });
		}

		await Doctor.updateMany(
			{ _id: { $in: doctorIds } },
			{ $set: { approvalStatus } }
		);

		res.status(200).json({ message: `Successfully updated ${doctorIds.length} doctors to ${approvalStatus}.` });
	} catch (error) {
		res.status(500).json({ message: "Failed to perform bulk update", error: error.message });
	}
};

// Bulk Delete Doctors (Admin)
exports.bulkDeleteDoctors = async (req, res) => {
	try {
		const { doctorIds } = req.body;
		
		if (!Array.isArray(doctorIds) || doctorIds.length === 0) {
			return res.status(400).json({ message: "No doctors selected for bulk delete." });
		}

		await Doctor.deleteMany({ _id: { $in: doctorIds } });

		res.status(200).json({ message: `Successfully deleted ${doctorIds.length} doctors.` });
	} catch (error) {
		res.status(500).json({ message: "Failed to perform bulk delete", error: error.message });
	}
};

// Get Doctor by ID (Public)
exports.getDoctorById = async (req, res) => {
	const { id } = req.params;

	try {
		if (req.user.role !== 'admin' && req.user._id.toString() !== id) {
			return res.status(403).json({ message: "Not authorized to view full doctor details." });
		}
		let doc = await Doctor.findById(id).select('-password');

		if (doc) {
			const formattedDoctor = {
				_id: doc._id,
				firstName: doc.firstName,
				lastName: doc.lastName,
				email: doc.email,
				countryCode: doc.countryCode || "",
				phone: doc.phone || "",
				registrationNumber: doc.registrationNumber || "",
				upiId: doc.upiId || "",
				age: doc.age,
				gender: doc.gender || "",
				zipCode: sanitizeTextPlaceholder(doc.zipCode),
				address: sanitizeTextPlaceholder(doc.address),
				designation: doc.designation || "",
				specialization: normalizeSpecializationList(doc.specialization),
				experience: doc.experience,
				college: doc.college || "",
				languages: Array.isArray(doc.languages) ? doc.languages.filter(Boolean) : [],
				introduction: doc.introduction || "",
				timings: doc.timings || "",
				certificate: normalizeMediaUrl(doc.certificate),
				price: doc.price,
				dietPlanFee: doc.dietPlanFee !== undefined ? doc.dietPlanFee : 299,
				availableSlots: doc.availableSlots || {},
				scheduleOverrides: (doc.scheduleOverrides || []).filter(o => {
					const overrideDate = new Date(o.date);
					overrideDate.setHours(0,0,0,0);
					const today = new Date();
					today.setHours(0,0,0,0);
					return overrideDate >= today;
				}),
				education: doc.education || "",
				dob: doc.dob || null,
				approvalStatus: doc.approvalStatus || 'Pending',
				cashfreeBeneficiaryId: doc.cashfreeBeneficiaryId || null,
				forcePasswordReset: Boolean(doc.forcePasswordReset),
				bankDetails: doc.bankDetails || {
					preferredMode: doc.upiId ? 'upi' : null,
					accountHolderName: null,
					accountNumber: null,
					ifscCode: null,
					bankName: null,
					upiId: doc.upiId || null,
					isSubmitted: Boolean(doc.upiId)
				},
				qrCode: normalizeMediaUrl(doc.qrCode),
				profileImage: normalizeMediaUrl(doc.profileImage),
			};
			return res.status(200).json(formattedDoctor);
		}

		return res.status(404).json({ message: "Doctor not found" });

	} catch (error) {
		res.status(500).json({
			message: "Failed to fetch doctor",
			error: error.message,
		});
	}
};

exports.updateDoctor = async (req, res) => {
    const { id } = req.params;
    const updates = req.body; 

    try {
        if (req.user.role !== 'admin' && req.user._id.toString() !== id) {
            return res.status(403).json({ success: false, message: "Not authorized to update this doctor" });
        }

        // --- ATTEMPT 1: Check if ID belongs to Doctor (Schema 1) ---
        let doctor = await Doctor.findById(id);

        if (doctor) {
            const prevBank = doctor.bankDetails || {};
            const prevPreferredMode = prevBank.preferredMode || (doctor.upiId ? 'upi' : (prevBank.accountNumber ? 'bank_account' : null));
            const prevActiveInstrument = prevPreferredMode === 'bank_account'
                ? `${prevBank.accountNumber || ''}|${prevBank.ifscCode || ''}`
                : `${prevBank.upiId || doctor.upiId || ''}`;

            if (updates.firstName !== undefined) doctor.firstName = String(updates.firstName).trim();
            if (updates.lastName !== undefined) doctor.lastName = String(updates.lastName).trim();
            if (updates.email !== undefined) doctor.email = String(updates.email).trim().toLowerCase();
            if (updates.countryCode !== undefined) {
                doctor.countryCode = updates.countryCode ? String(updates.countryCode).trim() : undefined;
            }
            if (updates.phone !== undefined) doctor.phone = updates.phone ? String(updates.phone).trim() : "";
            if (updates.registrationNumber !== undefined) {
                const reg = String(updates.registrationNumber || "").trim();
                // Empty string would collide with the unique sparse index across multiple unverified doctors
                doctor.registrationNumber = reg || undefined;
            }
            if (updates.experience !== undefined) {
                doctor.experience = updates.experience === "" || updates.experience === null
                    ? undefined
                    : Number(updates.experience);
            }
            if (updates.specialization !== undefined) {
                doctor.specialization = normalizeSpecializationList(updates.specialization);
            }
            if (updates.gender !== undefined) doctor.gender = updates.gender || undefined;
            if (updates.dob !== undefined) {
                if (updates.dob === "" || updates.dob === null) {
                    doctor.dob = null;
                } else {
                    doctor.dob = updates.dob;
                    if (!(doctor.dob instanceof Date) || isNaN(doctor.dob.getTime())) {
                        return res.status(400).json({ success: false, message: "Invalid Date of Birth format" });
                    }
                    if (doctor.dob > new Date()) {
                        return res.status(400).json({ success: false, message: "Date of Birth cannot be in the future" });
                    }
                }
            }
            if (updates.zipCode !== undefined) doctor.zipCode = sanitizeTextPlaceholder(updates.zipCode);
            if (updates.address !== undefined) doctor.address = sanitizeTextPlaceholder(updates.address);
            if (updates.price !== undefined && updates.price !== "" && updates.price !== null) {
                const parsedPrice = Number(updates.price);
                if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
                    return res.status(400).json({ success: false, message: "Consultation fee must be a valid non-negative number" });
                }
                doctor.price = parsedPrice;
            }
            if (updates.dietPlanFee !== undefined && updates.dietPlanFee !== "" && updates.dietPlanFee !== null) {
                const parsedDietFee = Number(updates.dietPlanFee);
                if (!Number.isFinite(parsedDietFee) || parsedDietFee < 0) {
                    return res.status(400).json({ success: false, message: "Diet plan fee must be a valid non-negative number" });
                }
                doctor.dietPlanFee = parsedDietFee;
            }
            if (updates.education !== undefined) doctor.education = updates.education ? String(updates.education).trim() : "";
            if (updates.college !== undefined) doctor.college = updates.college ? String(updates.college).trim() : "";
            if (updates.designation !== undefined) doctor.designation = updates.designation ? String(updates.designation).trim() : "";
            if (updates.timings !== undefined) doctor.timings = updates.timings ? String(updates.timings).trim() : "";
            if (updates.profileImage !== undefined) doctor.profileImage = updates.profileImage;
            if (updates.certificate !== undefined) doctor.certificate = updates.certificate;
            if (updates.introduction !== undefined) doctor.introduction = updates.introduction ? String(updates.introduction).trim() : "";
            if (updates.languages !== undefined) {
                const rawLangs = Array.isArray(updates.languages)
                    ? updates.languages
                    : typeof updates.languages === 'string'
                        ? updates.languages.split(',')
                        : [];
                doctor.languages = rawLangs.map((l) => String(l).trim()).filter(Boolean);
            }
            if (updates.availableSlots !== undefined) doctor.availableSlots = updates.availableSlots;

            if (updates.upiId !== undefined) {
                const cleanedUpi = updates.upiId ? String(updates.upiId).trim() : "";
                if (cleanedUpi && !UPI_REGEX.test(cleanedUpi)) {
                    return res.status(400).json({ success: false, message: "Invalid UPI ID format" });
                }
                doctor.upiId = cleanedUpi;
            }

            const payoutFieldsUpdated = updates.upiId !== undefined || updates.bankDetails !== undefined;
            if (updates.bankDetails !== undefined) {
                const b = updates.bankDetails || {};
                const resolvedPreferredMode = ['bank_account', 'upi'].includes(b.preferredMode)
                    ? b.preferredMode
                    : (b.accountNumber ? 'bank_account' : (b.upiId ? 'upi' : (prevBank.preferredMode || null)));

                const nextAccountHolderName = b.accountHolderName !== undefined
                    ? (b.accountHolderName ? String(b.accountHolderName).trim() : `${doctor.firstName} ${doctor.lastName}`.trim())
                    : (prevBank.accountHolderName || `${doctor.firstName} ${doctor.lastName}`.trim());
                const nextAccountNumber = b.accountNumber !== undefined
                    ? (b.accountNumber ? String(b.accountNumber).trim() : null)
                    : (prevBank.accountNumber || null);
                const nextIfscCode = b.ifscCode !== undefined
                    ? (b.ifscCode ? String(b.ifscCode).toUpperCase().trim() : null)
                    : (prevBank.ifscCode || null);
                const nextBankName = b.bankName !== undefined
                    ? (b.bankName ? String(b.bankName).trim() : null)
                    : (prevBank.bankName || null);

                const rawBankUpi = b.upiId !== undefined
                    ? (b.upiId ? String(b.upiId).trim() : null)
                    : (resolvedPreferredMode === 'bank_account'
                        ? (prevBank.upiId || null)
                        : (doctor.upiId ? String(doctor.upiId).trim() : prevBank.upiId || null));

                if (rawBankUpi && !UPI_REGEX.test(rawBankUpi)) {
                    return res.status(400).json({ success: false, message: "Invalid UPI ID format" });
                }
                if (nextIfscCode && !IFSC_REGEX.test(nextIfscCode)) {
                    return res.status(400).json({ success: false, message: "Invalid IFSC code format (expected e.g. SBIN0001234)" });
                }

                doctor.bankDetails = {
                    preferredMode: resolvedPreferredMode,
                    accountHolderName: nextAccountHolderName,
                    accountNumber: nextAccountNumber,
                    ifscCode: nextIfscCode,
                    bankName: nextBankName,
                    upiId: rawBankUpi,
                    isSubmitted: Boolean(nextAccountNumber || rawBankUpi)
                };
                if (resolvedPreferredMode === 'upi' && rawBankUpi) {
                    doctor.upiId = rawBankUpi;
                }
            }

            let payoutSync = null;
            let shouldSyncBeneficiary = false;
            if (payoutFieldsUpdated) {
                const nextBank = doctor.bankDetails || {};
                const nextMode = nextBank.preferredMode || (doctor.upiId ? 'upi' : (nextBank.accountNumber ? 'bank_account' : null));
                const nextActiveInstrument = nextMode === 'bank_account'
                    ? `${nextBank.accountNumber || ''}|${nextBank.ifscCode || ''}`
                    : `${nextBank.upiId || doctor.upiId || ''}`;
                const instrumentChanged = nextMode !== prevPreferredMode || nextActiveInstrument !== prevActiveInstrument;

                if (instrumentChanged) {
                    doctor.cashfreeBeneficiaryId = null;
                }

                const hasActiveCredentials = nextMode === 'bank_account'
                    ? Boolean(nextBank.accountNumber && nextBank.ifscCode)
                    : Boolean(nextBank.upiId || doctor.upiId);
                shouldSyncBeneficiary = hasActiveCredentials && (instrumentChanged || !doctor.cashfreeBeneficiaryId);
            }

            await doctor.save();

            if (shouldSyncBeneficiary) {
                const activeBank = doctor.bankDetails || {};
                const activeMode = activeBank.preferredMode || (doctor.upiId ? 'upi' : 'bank_account');
                const activeUpi = activeMode === 'upi' ? (activeBank.upiId || doctor.upiId) : null;
                try {
                    const beneRes = await cashfreeService.syncBeneficiary({
                        entityType: 'doctor',
                        entityId: doctor._id,
                        name: activeBank.accountHolderName || `${doctor.firstName} ${doctor.lastName}`.trim(),
                        email: doctor.email,
                        phone: doctor.phone,
                        bankAccount: activeMode === 'bank_account' ? activeBank.accountNumber : null,
                        ifsc: activeMode === 'bank_account' ? activeBank.ifscCode : null,
                        upiId: activeUpi
                    });
                    doctor.cashfreeBeneficiaryId = beneRes.beneficiaryId;
                    await doctor.save();
                    payoutSync = {
                        synced: true,
                        beneficiaryId: beneRes.beneficiaryId,
                        simulated: Boolean(beneRes.simulated)
                    };
                } catch (syncErr) {
                    console.warn(`Non-blocking Cashfree beneficiary sync warning for doctor ${doctor._id}:`, syncErr.message);
                    payoutSync = {
                        synced: false,
                        warning: syncErr.message
                    };
                }
            }

            console.log("Updated Doctor details successfully");

            const safeData = doctor.toObject();
            delete safeData.password;
            delete safeData.resetPasswordOTP;
            delete safeData.resetPasswordOTPExpires;
            delete safeData.isOTPVerified;
            delete safeData.forcePasswordReset;
            safeData.profileImage = normalizeMediaUrl(safeData.profileImage);
            safeData.certificate = normalizeMediaUrl(safeData.certificate);
            safeData.qrCode = normalizeMediaUrl(safeData.qrCode);

            return res.status(200).json({
                success: true,
                message: "Doctor profile updated",
                data: safeData,
                ...(payoutSync ? { payoutSync } : {})
            });
        }

        // --- If ID is not found ---
        return res.status(404).json({ success: false, message: "Doctor not found" });

    } catch (error) {
        console.error("Update Error:", error);
        if (error.name === 'CastError') {
            return res.status(400).json({ success: false, message: "Invalid field format" });
        }
        if (error.name === 'ValidationError') {
            const firstErr = Object.values(error.errors || {})[0];
            return res.status(400).json({
                success: false,
                message: firstErr?.message || error.message || "Validation failed"
            });
        }
        if (error.code === 11000) {
            const dupField = Object.keys(error.keyPattern || error.keyValue || {})[0] || "field";
            const friendlyField = dupField === 'registrationNumber'
                ? 'AYUSH Registration Number'
                : dupField === 'email'
                    ? 'Email address'
                    : dupField;
            return res.status(400).json({
                success: false,
                message: `${friendlyField} is already registered to another account.`
            });
        }
        return res.status(500).json({ success: false, message: "Internal Server Error", error: error.message });
    }
};

// Upload / replace the doctor's profile image
exports.uploadProfileImage = async (req, res) => {
    const { id } = req.params;
    try {
        if (req.user.role !== 'admin' && req.user._id.toString() !== id) {
            return res.status(403).json({ message: "Not authorized to update this doctor's image" });
        }
        if (!req.file || !req.file.path) {
            return res.status(400).json({ message: "No image file uploaded" });
        }

        const doctor = await Doctor.findById(id);
        if (!doctor) {
            return res.status(404).json({ message: "Doctor not found" });
        }

        doctor.profileImage = req.file.path;
        await doctor.save();

        return res.status(200).json({
            message: "Profile image updated successfully",
            url: req.file.path,
        });
    } catch (error) {
        console.error("Error uploading doctor profile image:", error);
        return res.status(500).json({ message: "Failed to upload profile image", error: error.message });
    }
};

// Verify Doctor (Admin)
exports.verifyDoctor = async (req, res) => {
	try {
		// Strict RBAC check
		if (req.user.role !== 'admin') {
			return res.status(403).json({ message: "Access denied. Admins only." });
		}
		
		if (!req.user.permissions || !req.user.permissions.manageDoctors) {
			return res.status(403).json({ message: "Access denied. Missing manageDoctors permission." });
		}

		const { id } = req.params;
		const { approvalStatus } = req.body;

		if (!['Approved', 'Rejected', 'Pending'].includes(approvalStatus)) {
			return res.status(400).json({ message: "Invalid approval status." });
		}

		const updatedDoctor = await Doctor.findByIdAndUpdate(
			id,
			{ $set: { approvalStatus } },
			{ new: true }
		).select('-password -resetPasswordOTP -resetPasswordOTPExpires -isOTPVerified');

		if (!updatedDoctor) {
			return res.status(404).json({ message: "Doctor not found." });
		}

		res.status(200).json({ message: `Doctor successfully updated to ${approvalStatus}.`, doctor: updatedDoctor });
	} catch (error) {
		res.status(500).json({ message: "Failed to verify doctor", error: error.message });
	}
};
