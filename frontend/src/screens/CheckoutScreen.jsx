import React, { useState, useEffect, useContext, useMemo, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Loader2, ShoppingCart, Stethoscope, X } from 'lucide-react';
import { AuthContext } from '../context/AuthContext';
import { CartContext } from '../context/CartContext';
import { authFetch } from '../utils/authFetch';
import { BACKEND_URL, CASHFREE_ENV } from '../config';
import { getCheckoutCartItems, getCheckoutCartUrl, getDoctorCart } from '../utils/cartData';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Field, FieldContent, FieldDescription, FieldLabel, FieldTitle } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { cn } from '@/lib/utils';

// Olive-tinted botanical placeholder, used only when a medicine truly has no
// uploaded image or the image URL fails to load (matches Cart.jsx's fallback).
const FALLBACK_IMAGE =
	'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="%23556b2f" stroke-width="1.5"><path d="M12 2C9 6 6 9 6 13a6 6 0 0 0 12 0c0-4-3-7-6-11Z"/><path d="M12 13v9"/></svg>';

// Medicine.images is an array of paths/URLs, not a single `image` string --
// take the first real one, resolving it against the backend if it's relative.
const getMedicineThumb = (images) => {
	const first = (images || []).filter(Boolean)[0];
	if (!first) return FALLBACK_IMAGE;
	return first.startsWith('http') ? first : `${BACKEND_URL}/${first}`;
};

const STEP_LABELS = {
	summary: 'Order Summary',
	shipping: 'Shipping',
	prescription: 'Prescription',
	payment: 'Payment',
	confirmation: 'Confirmation'
};

const PAYMENT_METHODS = [
	{
		value: 'onlinePayment',
		label: 'Online Payment',
		description: 'Pay now using UPI, Net Banking, or other online methods.'
	},
	{
		value: 'cashOnDelivery',
		label: 'Cash on Delivery',
		description: 'Pay with cash when your order is delivered.'
	}
];

const CheckoutScreen = () => {
	const navigate = useNavigate();
	const [searchParams] = useSearchParams();
	const doctorId = searchParams.get('doctorId');
	const { auth } = useContext(AuthContext);
	const cartContext = useContext(CartContext);
	const userId = auth?.user?.id;

	// State variables
	const [cartItems, setCartItems] = useState([]);
	const [doctorCartName, setDoctorCartName] = useState('');
	const [cartLoading, setCartLoading] = useState(true);
	const [currentStepIndex, setCurrentStepIndex] = useState(0);
	const [address, setAddress] = useState({
		street: '',
		city: '',
		state: '',
		postalCode: '',
		country: 'India'
	});
	const [paymentMethod, setPaymentMethod] = useState('onlinePayment');
	const [prescriptionFiles, setPrescriptionFiles] = useState([]);
	const [prescriptionUrls, setPrescriptionUrls] = useState([]);
	const [prescriptionUploading, setPrescriptionUploading] = useState(false);
	const [orderId, setOrderId] = useState(null);
	const [loading, setLoading] = useState(false);
	const [error, setError] = useState('');
	const [notificationsAvailable, setNotificationsAvailable] = useState(false);
	// Shipping charge estimation
	const [freightEstimates, setFreightEstimates] = useState([]); // [{ retailerId, retailerName, originPin, destPin, weightGrams, totalAmount, zone, error }]
	const [freightLoading, setFreightLoading] = useState(false);
	const [serviceabilityErrors, setServiceabilityErrors] = useState([]); // [{ retailerId, retailerName, message }]

	// Calculate total price from the real cart data (backend-priced, not client-supplied)
	const totalPrice = cartItems.reduce(
		(total, item) => total + (item.medicineId?.price || 0) * item.quantity,
		0
	);

	// Total shipping charge from all retailer freight estimates
	const shippingCharge = freightEstimates.reduce(
		(sum, est) => sum + (est[paymentMethod]?.totalAmount || 0),
		0
	);

	// Grand total = medicines + shipping
	const grandTotal = totalPrice + shippingCharge;

	const prescriptionNeeded = useMemo(
		() => cartItems.some(item => item.medicineId?.prescription === true),
		[cartItems]
	);

	// Ordered list of steps; the prescription step only appears when the cart
	// actually contains an Rx-flagged medicine.
	const steps = useMemo(() => {
		const base = ['summary', 'shipping'];
		if (prescriptionNeeded) base.push('prescription');
		base.push('confirmation');
		return base;
	}, [prescriptionNeeded]);

	const currentStep = steps[currentStepIndex];

	// Fetch the real cart from the backend (localStorage never held cart data)
	useEffect(() => {
		const fetchCart = async () => {
			if (!userId) {
				setCartLoading(false);
				return;
			}
			try {
				const response = await authFetch(`${BACKEND_URL}${getCheckoutCartUrl(userId, doctorId)}`, {
					method: 'GET',
					headers: { 'Content-Type': 'application/json' }
				});
				const data = await response.json();
				if (!response.ok) {
					throw new Error(data.message || 'Failed to load cart');
				}
				setCartItems(getCheckoutCartItems(data, doctorId));
				const matchedDoctorCart = getDoctorCart(data, doctorId);
				if (matchedDoctorCart?.doctorId) {
					const docName = `Dr. ${matchedDoctorCart.doctorId.firstName || ''} ${matchedDoctorCart.doctorId.lastName || ''}`.trim();
					setDoctorCartName(docName);
				} else {
					setDoctorCartName('');
				}
			} catch (err) {
				console.error('Error fetching cart:', err);
				setError('Could not load your cart. Please go back and try again.');
			} finally {
				setCartLoading(false);
			}
		};

		fetchCart();

		const savedAddress = localStorage.getItem('userAddress');
		if (savedAddress) {
			setAddress(JSON.parse(savedAddress));
		}

		checkNotificationsAPI();
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [userId, doctorId]);

	// Save address when it changes
	useEffect(() => {
		if (address.street || address.city || address.state || address.postalCode) {
			localStorage.setItem('userAddress', JSON.stringify(address));
		}
	}, [address]);

	// Auto-fetch freight estimates if a valid pin is present (handles pre-fill)
	useEffect(() => {
		if (currentStep === 'shipping' && address.postalCode?.trim().length === 6 && cartItems.length > 0) {
			fetchFreightEstimates(address.postalCode.trim());
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [currentStep, address.postalCode, cartItems.length]);

	const checkNotificationsAPI = async () => {
		try {
			await authFetch(`${BACKEND_URL}/api/notifications`, { method: 'HEAD' });
			setNotificationsAvailable(true);
		} catch (err) {
			setNotificationsAvailable(false);
		}
	};

	const handleAddressChange = (e) => {
		const { name, value } = e.target;
		setAddress(prev => ({ ...prev, [name]: value }));
	};

	const freightCache = useRef({});

	const fetchFreightEstimates = async (postalCode) => {
		if (!postalCode || postalCode.length !== 6 || cartItems.length === 0) return;

		const cacheKey = `${postalCode}-${cartItems.map(i => `${i.medicineId._id}-${i.quantity}`).join(',')}`;
		if (freightCache.current[cacheKey]) {
			setFreightEstimates(freightCache.current[cacheKey].estimates);
			setServiceabilityErrors(freightCache.current[cacheKey].errors);
			return;
		}

		setFreightLoading(true);
		setFreightEstimates([]);
		setServiceabilityErrors([]);

		// Group items by retailerId
		const retailerGroups = {};
		for (const item of cartItems) {
			const rid = item.medicineId?.retailerId?._id || item.medicineId?.retailerId;
			if (!rid) continue;
			if (!retailerGroups[rid]) {
				retailerGroups[rid] = {
					retailerId: rid,
					retailerName: item.medicineId?.retailerId?.BusinessName || item.medicineId?.retailerId?.firstName || 'Retailer',
					items: []
				};
			}
			retailerGroups[rid].items.push({ medicineId: item.medicineId._id, quantity: item.quantity });
		}

		const estimates = [];
		const errors = [];

		for (const group of Object.values(retailerGroups)) {
			try {
				const [resOnline, resCod] = await Promise.all([
					authFetch(`${BACKEND_URL}/api/shipping/estimate-freight`, {
						method: 'POST',
						headers: { 'Content-Type': 'application/json' },
						body: JSON.stringify({
							platform: 'delhivery',
							retailerId: group.retailerId,
							destPin: postalCode,
							items: group.items,
							paymentMethod: 'onlinePayment'
						})
					}),
					authFetch(`${BACKEND_URL}/api/shipping/estimate-freight`, {
						method: 'POST',
						headers: { 'Content-Type': 'application/json' },
						body: JSON.stringify({
							platform: 'delhivery',
							retailerId: group.retailerId,
							destPin: postalCode,
							items: group.items,
							paymentMethod: 'cashOnDelivery'
						})
					})
				]);
				
				const dataOnline = await resOnline.json();
				const dataCod = await resCod.json();
				
				const estimateData = {
					retailerId: group.retailerId,
					retailerName: group.retailerName,
					originPin: dataOnline.originPin || dataCod.originPin,
					destPin: dataOnline.destPin || dataCod.destPin,
					weightGrams: dataOnline.weightGrams || dataCod.weightGrams,
					zone: dataOnline.zone || dataCod.zone || '',
					onlinePayment: {
						totalAmount: resOnline.ok ? dataOnline.totalAmount || 0 : 0,
						error: resOnline.ok ? null : dataOnline.message || 'Could not estimate'
					},
					cashOnDelivery: {
						totalAmount: resCod.ok ? dataCod.totalAmount || 0 : 0,
						error: resCod.ok ? null : dataCod.message || 'Could not estimate'
					}
				};
				estimates.push(estimateData);
			} catch (err) {
				estimates.push({
					retailerId: group.retailerId,
					retailerName: group.retailerName,
					onlinePayment: { totalAmount: 0, error: 'Shipping estimation unavailable' },
					cashOnDelivery: { totalAmount: 0, error: 'Shipping estimation unavailable' }
				});
			}
		}

		freightCache.current[cacheKey] = { estimates, errors };
		setFreightEstimates(estimates);
		setServiceabilityErrors(errors);
		setFreightLoading(false);
	};

	const handlePaymentMethodChange = (value) => {
		setPaymentMethod(value);
	};

	const handlePrescriptionFilesChange = (e) => {
		const files = Array.from(e.target.files || []).slice(0, 5);
		setPrescriptionFiles(files);
		setPrescriptionUrls([]);
	};

	const removePrescriptionFile = (index) => {
		setPrescriptionFiles(prev => prev.filter((_, i) => i !== index));
	};

	const uploadPrescription = async () => {
		if (prescriptionFiles.length === 0) {
			setError('Please select at least one prescription image to upload');
			return;
		}
		try {
			setPrescriptionUploading(true);
			setError('');
			const formData = new FormData();
			prescriptionFiles.forEach(file => formData.append('prescriptions', file));

			const response = await authFetch(`${BACKEND_URL}/api/orders/upload-prescription`, {
				method: 'POST',
				body: formData
			});
			const data = await response.json();
			if (!response.ok) {
				throw new Error(data.message || 'Failed to upload prescription');
			}
			setPrescriptionUrls(data.urls || (data.url ? [data.url] : []));
		} catch (err) {
			console.error('Error uploading prescription:', err);
			setError(err.message || 'Failed to upload prescription. Please try again.');
		} finally {
			setPrescriptionUploading(false);
		}
	};

	const nextStep = () => setCurrentStepIndex(prev => Math.min(prev + 1, steps.length - 1));
	const prevStep = () => setCurrentStepIndex(prev => Math.max(prev - 1, 0));

	const validateStep = () => {
		if (currentStep === 'shipping') {
			if (!address.street || !address.city || !address.state || !address.postalCode) {
				setError('Please fill in all address fields');
				return false;
			}
		}
		if (currentStep === 'prescription') {
			if (prescriptionUrls.length === 0) {
				setError('Please upload your prescription to continue');
				return false;
			}
		}
		setError('');
		return true;
	};

	const handleNext = () => {
		if (validateStep()) {
			nextStep();
		}
	};

	const buildOrderPayload = (extra = {}) => ({
		items: cartItems.map(item => ({
			medicineId: item.medicineId._id,
			quantity: item.quantity
		})),
		buyer: {
			firstName: auth.user.firstName,
			lastName: auth.user.lastName,
			type: auth.user.role
		},
		shippingAddress: address,
		paymentMethod,
		shippingCharge,
		...(doctorId ? { doctorCartId: doctorId } : {}),
		...(prescriptionNeeded ? { prescriptionUrls } : {}),
		...extra
	});

	const submitOrder = async (payload) => {
		const response = await authFetch(`${BACKEND_URL}/api/orders`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify(payload)
		});
		const data = await response.json();
		if (!response.ok) {
			throw new Error(data.message || 'Failed to place order');
		}
		return data;
	};

	const handleOnlinePayment = async () => {
		try {
			const res = await authFetch(`${BACKEND_URL}/api/payment/create-order`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					amount: Number(grandTotal.toFixed(2)),
					customerName: `${auth?.user?.firstName || ''} ${auth?.user?.lastName || ''}`.trim() || undefined,
					customerEmail: auth?.user?.email || undefined,
					customerPhone: auth?.user?.phone || undefined
				})
			});
			const cfOrder = await res.json();
			if (!res.ok || !cfOrder.payment_session_id) {
				throw new Error(cfOrder.error || 'Could not start payment session');
			}

			if (!window.Cashfree) {
				throw new Error('Cashfree SDK is loading. Please try again in a moment.');
			}

			const orderPayload = buildOrderPayload();
			try {
				sessionStorage.setItem('jh_pending_cashfree_order', JSON.stringify({
					type: 'medicine_order',
					cashfreeOrderId: cfOrder.order_id,
					orderPayload
				}));
			} catch {
				// Ignore storage quota issues
			}

			const cashfree = window.Cashfree({ mode: CASHFREE_ENV });
			const checkoutOptions = {
				paymentSessionId: cfOrder.payment_session_id,
				redirectTarget: "_modal"
			};

			const result = await cashfree.checkout(checkoutOptions);
			if (result?.redirect) {
				// Browser is redirecting to /order-success return_url
				return;
			}
			if (result?.error) {
				try { sessionStorage.removeItem('jh_pending_cashfree_order'); } catch {}
				console.error("Cashfree checkout error:", result.error);
				setError(result.error.message || "Payment was not completed.");
				setLoading(false);
				return;
			}

			// When modal completes successfully or redirects, finalize the order
			try {
				const order = await submitOrder({
					...orderPayload,
					cashfreeOrderId: cfOrder.order_id,
					cashfreePaymentId: cfOrder.cf_order_id ? String(cfOrder.cf_order_id) : cfOrder.order_id
				});
				try { sessionStorage.removeItem('jh_pending_cashfree_order'); } catch {}
				cartContext?.fetchCartCount?.();
				setOrderId(order._id);
				setCurrentStepIndex(steps.length - 1);
			} catch (err) {
				console.error('Error finalizing paid order:', err);
				setError(`Payment was received but we could not finalize your order: ${err.message}. Please contact support with Order ID ${cfOrder.order_id}.`);
			} finally {
				setLoading(false);
			}
		} catch (err) {
			console.error('Payment error:', err);
			setError(err.message || 'Payment failed');
			setLoading(false);
		}
	};

	const placeOrder = async () => {
		setError('');
		setLoading(true);

		if (paymentMethod === 'onlinePayment') {
			// loading stays true until the Cashfree handler/dismiss resolves it
			await handleOnlinePayment();
			return;
		}

		try {
			const order = await submitOrder(buildOrderPayload());
			cartContext?.fetchCartCount?.();
			setOrderId(order._id);
			setCurrentStepIndex(steps.length - 1);
		} catch (err) {
			console.error('Error placing order:', err);
			setError(err.message || 'Failed to place order. Please try again.');
		} finally {
			setLoading(false);
		}
	};

	if (cartLoading) {
		return (
			<div className="flex min-h-screen items-center justify-center bg-background">
				<div className="flex flex-col items-center gap-3 text-muted-foreground">
					<Loader2 className="size-8 animate-spin text-primary" />
					<p>Loading your cart…</p>
				</div>
			</div>
		);
	}

	if (cartItems.length === 0 && currentStep !== 'confirmation') {
		return (
			<div className="flex min-h-screen items-center justify-center bg-background px-4">
				<EmptyState
					icon={ShoppingCart}
					title={doctorId ? 'Prescribed cart is empty' : 'Your cart is empty'}
					description={doctorId ? 'This doctor-prescribed cart has no remaining items.' : 'Add some medicines to your cart before checking out.'}
					action={
						<div className="flex flex-wrap justify-center gap-3">
							{doctorId && (
								<Button variant="outline" onClick={() => navigate('/cart')}>
									Back to Cart
								</Button>
							)}
							<Button onClick={() => navigate('/medicines')}>Browse Medicines</Button>
						</div>
					}
				/>
			</div>
		);
	}

	const renderStepContent = () => {
		switch (currentStep) {
			case 'summary':
				return (
					<div>
						<div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
							<h2 className="font-display text-xl font-semibold text-foreground">
								Order Summary
							</h2>
							{doctorId && (
								<Badge variant="secondary" className="gap-1.5">
									<Stethoscope className="size-3.5" />
									{doctorCartName ? `Prescribed by ${doctorCartName}` : 'Doctor Prescribed Cart'}
								</Badge>
							)}
						</div>
						<div className="mb-5 flex flex-col gap-4">
							{cartItems.map((item) => (
								<div key={item._id} className="flex gap-4 border-b border-border pb-4 last:border-b-0 last:pb-0">
									<img
										src={getMedicineThumb(item.medicineId?.images)}
										alt={item.medicineId?.name}
										className="size-20 shrink-0 rounded-lg object-cover"
										onError={(e) => { e.currentTarget.onerror = null; e.currentTarget.src = FALLBACK_IMAGE; }}
									/>
									<div className="flex-1">
										<h3 className="text-base font-medium text-foreground">{item.medicineId?.name}</h3>
										{item.medicineId?.prescription && (
											<Badge variant="warning" className="mt-1">Prescription required</Badge>
										)}
										<p className="mt-1 text-sm text-muted-foreground">
											Price: ₹{(item.medicineId?.price || 0).toFixed(2)} × {item.quantity}
										</p>
										<p className="text-sm font-semibold text-foreground">
											Subtotal: ₹{((item.medicineId?.price || 0) * item.quantity).toFixed(2)}
										</p>
									</div>
								</div>
							))}
						</div>
						<div className="mb-5 flex justify-end border-t border-border pt-4 text-lg font-semibold text-foreground">
							Total: ₹{totalPrice.toFixed(2)}
						</div>
						<div className="flex flex-wrap justify-between gap-3">
							<Button type="button" variant="outline" onClick={() => navigate('/cart')}>
								Back to Cart
							</Button>
							<Button type="button" onClick={handleNext}>
								Next: Shipping Details
							</Button>
						</div>
					</div>
				);

			case 'shipping':
				return (
					<div>
						<h2 className="font-display mb-5 border-b border-border pb-3 text-xl font-semibold text-foreground">
							Shipping Address
						</h2>
						<form className="flex flex-col gap-4">
							<Field>
								<FieldLabel htmlFor="street">Street Address</FieldLabel>
								<Input
									type="text"
									id="street"
									name="street"
									value={address.street}
									onChange={handleAddressChange}
									placeholder="Enter your street address"
									required
								/>
							</Field>

							<Field>
								<FieldLabel htmlFor="city">City</FieldLabel>
								<Input
									type="text"
									id="city"
									name="city"
									value={address.city}
									onChange={handleAddressChange}
									placeholder="Enter your city"
									required
								/>
							</Field>

							<div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
								<Field>
									<FieldLabel htmlFor="state">State</FieldLabel>
									<Input
										type="text"
										id="state"
										name="state"
										value={address.state}
										onChange={handleAddressChange}
										placeholder="Enter your state"
										required
									/>
								</Field>

								<Field>
									<FieldLabel htmlFor="postalCode">Postal Code</FieldLabel>
									<Input
										type="text"
										id="postalCode"
										name="postalCode"
										value={address.postalCode}
										onChange={handleAddressChange}
										placeholder="Enter 6-digit postal code"
										required
										maxLength={6}
									/>
								</Field>
							</div>

							<Field>
								<FieldLabel htmlFor="country">Country</FieldLabel>
								<Input
									type="text"
									id="country"
									name="country"
									value={address.country}
									onChange={handleAddressChange}
									readOnly
								/>
							</Field>
						</form>

						{/* Shipping cost estimation */}
						{address.postalCode?.length === 6 && (
							<div className="mt-5 rounded-lg border border-border p-4">
								<h3 className="mb-3 text-sm font-semibold text-foreground">
									Estimated Shipping Charges
								</h3>
								{freightLoading ? (
									<div className="flex items-center gap-2 text-sm text-muted-foreground">
										<Loader2 className="size-4 animate-spin" />
										Calculating shipping costs…
									</div>
								) : freightEstimates.length > 0 ? (
									<div className="flex flex-col gap-2">
										{freightEstimates.map((est) => (
											<div key={est.retailerId} className="flex items-center justify-between text-sm">
												<div className="flex flex-col">
													<span className="text-foreground">{est.retailerName}</span>
													{est[paymentMethod]?.error ? (
														<span className="text-xs text-muted-foreground">{est[paymentMethod]?.error}</span>
													) : (
														<span className="text-xs text-muted-foreground">
															{est.weightGrams ? `${(est.weightGrams / 1000).toFixed(1)} kg` : ''}{est.zone ? ` · ${est.zone}` : ''}
														</span>
													)}
												</div>
												<span className="font-medium text-foreground">
													{est[paymentMethod]?.error ? '—' : `₹${(est[paymentMethod]?.totalAmount || 0).toFixed(2)}`}
												</span>
											</div>
										))}
										{shippingCharge > 0 && (
											<div className="mt-1 flex items-center justify-between border-t border-border pt-2 text-sm font-semibold text-foreground">
												<span>Total shipping</span>
												<span>₹{shippingCharge.toFixed(2)}</span>
											</div>
										)}
									</div>
								) : (
									<p className="text-xs text-muted-foreground">
										Shipping estimates will appear after entering your postal code.
									</p>
								)}

								{serviceabilityErrors.length > 0 && (
									<Alert variant="destructive" className="mt-3">
										<AlertDescription>
											{serviceabilityErrors.map(e => `${e.retailerName}: ${e.message}`).join('. ')}
										</AlertDescription>
									</Alert>
								)}
							</div>
						)}

						<div className="mt-8 border-t border-border pt-6">
							<h3 className="font-display mb-4 text-lg font-semibold text-foreground">
								Payment Method
							</h3>
							{(() => {
								const totalOnline = freightEstimates.reduce((s, e) => s + (e.onlinePayment?.totalAmount || 0), 0);
								const totalCod = freightEstimates.reduce((s, e) => s + (e.cashOnDelivery?.totalAmount || 0), 0);
								const codDiff = totalCod - totalOnline;
								
								return (
									<RadioGroup
										value={paymentMethod}
										onValueChange={handlePaymentMethodChange}
										className="mb-5 gap-3"
									>
										{PAYMENT_METHODS.map((method) => (
											<FieldLabel key={method.value} htmlFor={method.value}>
												<Field orientation="horizontal">
													<RadioGroupItem value={method.value} id={method.value} />
													<FieldContent>
														<FieldTitle className="flex items-center gap-2">
															{method.label}
															{method.value === 'cashOnDelivery' && freightEstimates.length > 0 && !freightLoading && (
																<span className="text-sm font-normal text-muted-foreground">
																	({codDiff >= 0 ? '+' : '-'} ₹{Math.abs(codDiff).toFixed(2)})
																</span>
															)}
														</FieldTitle>
														<FieldDescription>{method.description}</FieldDescription>
													</FieldContent>
												</Field>
											</FieldLabel>
										))}
									</RadioGroup>
								);
							})()}

							<div className="mb-5 rounded-lg bg-secondary/30 p-4">
								<div className="flex items-center justify-between text-sm text-muted-foreground">
									<span>Subtotal (medicines)</span>
									<span>₹{totalPrice.toFixed(2)}</span>
								</div>
								{shippingCharge > 0 && (
									<div className="mt-1 flex items-center justify-between text-sm text-muted-foreground">
										<span>Shipping</span>
										<span>₹{shippingCharge.toFixed(2)}</span>
									</div>
								)}
								<div className="mt-3 flex items-center justify-between border-t border-border pt-3 text-lg font-semibold text-foreground">
									<span>Order Total</span>
									<span>₹{grandTotal.toFixed(2)}</span>
								</div>
							</div>
						</div>

						{error && (
							<Alert variant="destructive" className="mt-4">
								<AlertDescription>{error}</AlertDescription>
							</Alert>
						)}

						<div className="mt-5 flex flex-wrap justify-between gap-3">
							<Button type="button" variant="outline" onClick={prevStep}>
								Back to Order Summary
							</Button>
							{prescriptionNeeded ? (
								<Button type="button" onClick={handleNext}>
									Next: Upload Prescription
								</Button>
							) : (
								<Button type="button" onClick={placeOrder} disabled={loading}>
									{loading ? 'Processing...' : paymentMethod === 'onlinePayment' ? 'Proceed to Pay' : 'Place Order'}
								</Button>
							)}
						</div>
					</div>
				);

			case 'prescription':
				return (
					<div>
						<h2 className="font-display mb-5 border-b border-border pb-3 text-xl font-semibold text-foreground">
							Upload Prescription
						</h2>
						<p className="mb-4 text-sm text-muted-foreground">
							Your cart contains one or more prescription-required medicines.
							Please upload a clear photo or scan of a valid prescription before continuing — you can add multiple pages/files at once.
						</p>

						<Field className="mb-4">
							<FieldLabel htmlFor="prescriptionFiles">Prescription Image(s)</FieldLabel>
							<Input
								type="file"
								id="prescriptionFiles"
								accept="image/*,application/pdf"
								multiple
								onChange={handlePrescriptionFilesChange}
								disabled={prescriptionUrls.length > 0}
							/>
						</Field>

						{prescriptionFiles.length > 0 && prescriptionUrls.length === 0 && (
							<ul className="mb-4 flex flex-col gap-2">
								{prescriptionFiles.map((file, index) => (
									<li key={index} className="flex items-center justify-between gap-3 rounded-(--jh-radius-md) bg-secondary/60 px-3 py-2 text-sm text-foreground">
										<span className="truncate">{file.name}</span>
										<button
											type="button"
											onClick={() => removePrescriptionFile(index)}
											aria-label={`Remove ${file.name}`}
											className="shrink-0 text-muted-foreground hover:text-destructive"
										>
											<X size={16} />
										</button>
									</li>
								))}
							</ul>
						)}

						{prescriptionUrls.length > 0 && (
							<Badge variant="warning" className="mb-4">
								{prescriptionUrls.length} prescription file{prescriptionUrls.length > 1 ? 's' : ''} uploaded successfully.
							</Badge>
						)}

						{error && (
							<Alert variant="destructive" className="mb-4">
								<AlertDescription>{error}</AlertDescription>
							</Alert>
						)}

						<div className="flex flex-wrap justify-between gap-3">
							<Button type="button" variant="outline" onClick={prevStep}>
								Back to Shipping
							</Button>
							{prescriptionUrls.length === 0 ? (
								<Button
									type="button"
									onClick={uploadPrescription}
									disabled={prescriptionUploading || prescriptionFiles.length === 0}
								>
									{prescriptionUploading ? 'Uploading...' : 'Upload Prescription'}
								</Button>
							) : (
								<Button type="button" onClick={placeOrder} disabled={loading}>
									{loading ? 'Processing...' : paymentMethod === 'onlinePayment' ? 'Proceed to Pay' : 'Place Order'}
								</Button>
							)}
						</div>
					</div>
				);


			case 'confirmation':
				return (
					<div className="flex flex-col items-center gap-3 py-10 text-center">
						<CheckCircle2 className="size-12 text-primary" />
						<h2 className="font-display text-2xl font-semibold text-foreground">Order Placed Successfully!</h2>
						<p className="text-muted-foreground">Thank you for your order.</p>

						<div className="mt-2 flex flex-col gap-2 text-sm text-foreground">
							<p>Order ID: <span className="font-semibold">{orderId}</span></p>
							{paymentMethod === 'cashOnDelivery' ? (
								<p>You have selected Cash on Delivery. Please keep cash ready at the time of delivery.</p>
							) : (
								<p>Your payment has been received. You will receive order updates via email.</p>
							)}
							{notificationsAvailable && (
								<p>Order updates will be available in your notifications.</p>
							)}
						</div>

						<div className="mt-6 flex flex-wrap justify-center gap-3">
							<Button type="button" onClick={() => navigate('/order-history')}>
								View My Orders
							</Button>
							<Button type="button" variant="outline" onClick={() => navigate('/')}>
								Continue Shopping
							</Button>
						</div>
					</div>
				);

			default:
				return <div>Unknown step</div>;
		}
	};

	const showSidebar = currentStep !== 'confirmation';

	return (
		<div className="min-h-screen bg-background pb-16">
			<div className={cn('mx-auto px-4 sm:px-6 lg:px-8', showSidebar ? 'max-w-5xl' : 'max-w-3xl')}>
				<div className="relative mb-10">
					<div className="absolute top-4 right-0 left-0 h-0.5 bg-border" />
					<div className="relative flex justify-between">
						{steps.map((step, index) => (
							<div key={step} className="flex flex-col items-center gap-2">
								<span
									className={cn(
										'flex size-8 items-center justify-center rounded-full text-sm font-semibold',
										currentStepIndex >= index
											? 'bg-primary text-primary-foreground'
											: 'bg-secondary text-muted-foreground'
									)}
								>
									{index + 1}
								</span>
								<span
									className={cn(
										'text-xs',
										currentStepIndex >= index ? 'font-semibold text-foreground' : 'text-muted-foreground'
									)}
								>
									{STEP_LABELS[step]}
								</span>
							</div>
						))}
					</div>
				</div>

				<div className={cn(showSidebar && 'grid gap-6 lg:grid-cols-[1fr_320px]')}>
					<Card className="p-6">
						{renderStepContent()}
					</Card>

					{showSidebar && (
						<Card className="h-fit p-6 lg:sticky lg:top-6">
							<h3 className="font-display mb-4 text-base font-semibold text-foreground">Order total</h3>
							<div className="flex flex-col gap-3">
								{cartItems.map((item) => (
									<div key={item._id} className="flex items-center justify-between gap-3 text-sm">
										<span className="truncate text-muted-foreground">
											{item.medicineId?.name} × {item.quantity}
										</span>
										<span className="shrink-0 font-medium text-foreground">
											₹{((item.medicineId?.price || 0) * item.quantity).toFixed(2)}
										</span>
									</div>
								))}
							</div>
							<div className="mt-4 flex flex-col gap-2 border-t border-border pt-4">
								<div className="flex items-center justify-between text-sm text-muted-foreground">
									<span>Subtotal</span>
									<span>₹{totalPrice.toFixed(2)}</span>
								</div>
								{shippingCharge > 0 && (
									<div className="flex items-center justify-between text-sm text-muted-foreground">
										<span>Shipping</span>
										<span>₹{shippingCharge.toFixed(2)}</span>
									</div>
								)}
								<div className="mt-1 flex items-center justify-between border-t border-border/60 pt-2">
									<span className="font-semibold text-foreground">Total</span>
									<span className="text-lg font-semibold text-foreground">₹{grandTotal.toFixed(2)}</span>
								</div>
							</div>
						</Card>
					)}
				</div>
			</div>
		</div>
	);
};

export default CheckoutScreen;
