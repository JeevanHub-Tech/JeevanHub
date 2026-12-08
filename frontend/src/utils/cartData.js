export const getDefaultCartItems = (responseData) => {
	const items = responseData?.defaultCart?.items;
	return Array.isArray(items) ? items : [];
};

export const getDoctorCart = (responseData, doctorId) => {
	if (!doctorId) return null;
	const doctorCarts = responseData?.doctorCarts;
	if (!Array.isArray(doctorCarts)) return null;
	return doctorCarts.find((dc) => String(dc?.doctorId?._id || dc?.doctorId) === String(doctorId)) || null;
};

export const getCheckoutCartItems = (responseData, doctorId) => {
	if (doctorId) {
		const matched = getDoctorCart(responseData, doctorId);
		return Array.isArray(matched?.items) ? matched.items : [];
	}
	return getDefaultCartItems(responseData);
};

export const getCheckoutCartUrl = (patientId, doctorId) =>
	doctorId
		? `/api/cart/${encodeURIComponent(patientId)}?doctorId=${encodeURIComponent(doctorId)}`
		: `/api/cart/${encodeURIComponent(patientId)}?scope=default`;
