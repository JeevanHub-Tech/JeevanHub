const cashfreeService = require("../services/cashfreeService");
const Order = require("../models/Order");
const Booking = require("../models/Booking");

/**
 * Create a payment order via Cashfree PG
 * POST /api/payment/create-order
 */
exports.createOrder = async (req, res) => {
    try {
        const { amount, orderId, customerName, customerEmail, customerPhone } = req.body;
        if (amount === undefined || amount === null || isNaN(amount) || Number(amount) <= 0) {
            return res.status(400).json({ error: "Valid positive amount is required" });
        }

        const uniqueOrderId = orderId || `order_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
        
        const customer = {
            customerId: req.user?._id?.toString() || `cust_${Date.now()}`,
            name: customerName || (req.user ? `${req.user.firstName || ''} ${req.user.lastName || ''}`.trim() : 'Patient'),
            email: customerEmail || req.user?.email || 'patient@jeevanhub.com',
            phone: customerPhone || req.user?.phone || '9999999999'
        };

        const cfOrder = await cashfreeService.createPgOrder({
            orderId: uniqueOrderId,
            orderAmount: Number(amount),
            customer
        });

        res.status(200).json({
            id: cfOrder.order_id,
            order_id: cfOrder.order_id,
            cf_order_id: cfOrder.cf_order_id,
            payment_session_id: cfOrder.payment_session_id,
            amount: cfOrder.order_amount,
            currency: cfOrder.order_currency,
            order_status: cfOrder.order_status
        });
    } catch (err) {
        console.error("Cashfree createOrder controller error:", err.message);
        res.status(500).json({ error: err.message || "Failed to create payment session" });
    }
};

/**
 * Verify payment status directly with Cashfree
 * POST /api/payment/verify-payment
 */
exports.verifyPayment = async (req, res) => {
    try {
        const { orderId, cashfreeOrderId } = req.body;
        const targetId = cashfreeOrderId || orderId;

        if (!targetId) {
            return res.status(400).json({ verified: false, message: "Missing order ID" });
        }

        const cfOrder = await cashfreeService.getOrderStatus(targetId);

        if (cfOrder.order_status === "PAID") {
            return res.status(200).json({
                verified: true,
                orderId: cfOrder.order_id,
                cfOrderId: cfOrder.cf_order_id,
                amount: cfOrder.order_amount,
                status: cfOrder.order_status
            });
        }

        return res.status(400).json({
            verified: false,
            status: cfOrder.order_status,
            message: `Order status is ${cfOrder.order_status}, not PAID`
        });
    } catch (error) {
        console.error("Cashfree verifyPayment error:", error.message);
        res.status(500).json({ verified: false, message: error.message || "Verification failed" });
    }
};

/**
 * Cashfree Webhook Handler
 * POST /api/payment/cashfree-webhook
 */
exports.handleCashfreeWebhook = async (req, res) => {
    try {
        const signature = req.headers["x-webhook-signature"];
        const timestamp = req.headers["x-webhook-timestamp"];
        const rawBody = req.rawBody || JSON.stringify(req.body);

        const isValid = cashfreeService.verifyWebhookSignature(rawBody, signature, timestamp);
        if (!isValid) {
            console.warn("⚠️ Untrusted Cashfree webhook signature received");
            return res.status(400).json({ error: "Invalid webhook signature" });
        }

        const payload = req.body;
        const eventType = payload?.type;
        const orderData = payload?.data?.order;
        const orderId = orderData?.order_id;

        console.log(`[Cashfree Webhook] Event: ${eventType}, Order: ${orderId}`);

        if (eventType === "PAYMENT_SUCCESS_WEBHOOK" || eventType === "ORDER_PAID_WEBHOOK") {
            if (orderId) {
                // Check if it's a medicine order
                const existingOrder = await Order.findOne({ 
                    $or: [{ cashfreeOrderId: orderId }, { _id: orderId }] 
                });
                if (existingOrder && existingOrder.paymentStatus !== "paid") {
                    existingOrder.paymentStatus = "paid";
                    existingOrder.cashfreePaymentId = payload.data?.payment?.cf_payment_id || orderData?.cf_order_id;
                    await existingOrder.save();
                    console.log(`[Cashfree Webhook] Marked Order ${existingOrder._id} as paid`);
                }

                // Check if it's a consultation booking
                const existingBooking = await Booking.findOne({
                    $or: [{ "paymentDetails.cashfreeOrderId": orderId }, { _id: orderId }]
                });
                if (existingBooking && existingBooking.paymentStatus !== "Completed") {
                    existingBooking.paymentStatus = "Completed";
                    existingBooking.paymentConfirmedAt = new Date();
                    existingBooking.requestAccept = "accepted";
                    await existingBooking.save();
                    console.log(`[Cashfree Webhook] Marked Booking ${existingBooking._id} as Completed`);
                }
            }
        }

        return res.status(200).json({ status: "ok" });
    } catch (err) {
        console.error("Cashfree webhook processing error:", err);
        return res.status(500).json({ error: "Webhook error" });
    }
};

/**
 * Hosted Cashfree PG Checkout page for Expo Go / Mobile Browser AuthSession.
 * GET /api/payment/mobile-checkout
 */
exports.renderMobileCheckoutPage = (req, res) => {
    const {
        paymentSessionId = "",
        orderId = "",
        cfOrderId = "",
        redirectUri = "jeevanhubmobile://cashfree-callback",
    } = req.query;

    const allowedRedirect = /^(jeevanhubmobile:\/\/|exp:\/\/|https?:\/\/)/i.test(String(redirectUri));
    if (!allowedRedirect) {
        return res.status(400).send("Invalid redirectUri");
    }

    if (!paymentSessionId || !orderId || !/^[A-Za-z0-9_-]+$/.test(String(orderId))) {
        return res.status(400).send("Missing or invalid Cashfree session parameters");
    }

    const pgEnv = (cashfreeService.getPgConfig().env || "PROD").toUpperCase();
    const mode = pgEnv === "PROD" || pgEnv === "PRODUCTION" ? "production" : "sandbox";
    const safeJson = (val) => JSON.stringify(String(val || "")).replace(/</g, "\\u003c");

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>JeevanHub Cashfree Checkout</title>
  <style>
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: #f8f4eb;
      color: #2f3524;
      display: flex;
      min-height: 100vh;
      align-items: center;
      justify-content: center;
      padding: 20px;
      text-align: center;
    }
    .card {
      background: #ffffff;
      border-radius: 18px;
      padding: 28px 22px;
      max-width: 360px;
      width: 100%;
      box-shadow: 0 8px 24px rgba(47, 53, 36, 0.08);
    }
    h1 { font-size: 18px; margin: 0 0 8px; color: #3f4f22; }
    p { font-size: 13px; color: #5f6a55; margin: 0 0 18px; line-height: 1.5; }
    button {
      background: #4a5c28;
      color: #fff;
      border: none;
      border-radius: 999px;
      padding: 12px 22px;
      font-size: 14px;
      font-weight: 700;
      cursor: pointer;
      width: 100%;
    }
    .cancel {
      margin-top: 10px;
      background: #eef2e3;
      color: #3f4f22;
    }
  </style>
  <script src="https://sdk.cashfree.com/js/v3/cashfree.js"></script>
</head>
<body>
  <div class="card">
    <h1>JeevanHub Secure Checkout</h1>
    <p id="statusMsg">Opening Cashfree payment window...</p>
    <button id="payBtn" onclick="openCheckout()">Pay Now</button>
    <button class="cancel" onclick="goBack('cancelled')">Cancel &amp; Return</button>
  </div>
  <script>
    var redirectBase = ${safeJson(redirectUri)};
    var sessionId = ${safeJson(paymentSessionId)};
    var orderId = ${safeJson(orderId)};
    var cfOrderId = ${safeJson(cfOrderId)};
    var cfMode = ${safeJson(mode)};

    function goBack(status, extra) {
      var sep = redirectBase.indexOf('?') === -1 ? '?' : '&';
      var q = 'status=' + encodeURIComponent(status) + '&orderId=' + encodeURIComponent(orderId);
      if (cfOrderId) {
        q += '&cfOrderId=' + encodeURIComponent(cfOrderId);
      }
      if (extra) {
        Object.keys(extra).forEach(function (k) {
          if (extra[k] !== undefined && extra[k] !== null) {
            q += '&' + encodeURIComponent(k) + '=' + encodeURIComponent(extra[k]);
          }
        });
      }
      window.location.href = redirectBase + sep + q;
    }

    function openCheckout() {
      if (typeof window.Cashfree !== "function") {
        document.getElementById("statusMsg").textContent = "Cashfree SDK failed to load. Please retry.";
        return;
      }
      var cashfree = window.Cashfree({ mode: cfMode });
      cashfree.checkout({
        paymentSessionId: sessionId,
        redirectTarget: "_modal"
      }).then(function (result) {
        if (result && result.error) {
          goBack("failed", { error: result.error.message || "Payment was not completed." });
          return;
        }
        goBack("success");
      }).catch(function (err) {
        goBack("failed", { error: (err && err.message) || "Payment failed." });
      });
    }

    window.addEventListener("load", function () {
      setTimeout(openCheckout, 250);
    });
  </script>
</body>
</html>`;

    res.setHeader("Content-Type", "text/html; charset=utf-8");
    return res.status(200).send(html);
};
