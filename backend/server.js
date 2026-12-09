import "dotenv/config";
import express from "express";
import cors from "cors";
import admin from "firebase-admin";

const app = express();
app.use(express.json());
app.use(
  cors({
    origin: [process.env.ALLOWED_ORIGIN, "http://localhost:3000", "http://127.0.0.1:5500"],
  })
);

const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON);
admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
});
const db = admin.firestore();

const PESAPAL_BASE =
  process.env.PESAPAL_ENV === "live"
    ? "https://pay.pesapal.com/v3"
    : "https://cybqa.pesapal.com/pesapalv3";

async function verifyFirebaseUser(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return res.status(401).json({ message: "Missing Firebase token" });

  try {
    req.user = await admin.auth().verifyIdToken(token);
    next();
  } catch {
    res.status(401).json({ message: "Invalid Firebase token" });
  }
}

async function getPesapalToken() {
  const res = await fetch(`${PESAPAL_BASE}/api/Auth/RequestToken`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      consumer_key: process.env.PESAPAL_CONSUMER_KEY,
      consumer_secret: process.env.PESAPAL_CONSUMER_SECRET,
    }),
  });
  const data = await res.json();
  if (!data.token) throw new Error(data.error?.message || "Pesapal auth failed");
  return data.token;
}

async function registerIpn(token) {
  const baseUrl = (process.env.PUBLIC_BASE_URL || "").replace(/\s+/g, "").replace(/\/+$/, "");
  const res = await fetch(`${PESAPAL_BASE}/api/URLSetup/RegisterIPN`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      url: `${baseUrl}/api/pesapal/ipn`,
      ipn_notification_type: "GET",
    }),
  });
  const data = await res.json();
  if (!data.ipn_id) {
    throw new Error(
      data.error?.message || JSON.stringify(data)
    );
  }
  return data.ipn_id;
}

app.post("/api/pesapal/create-order", verifyFirebaseUser, async (req, res) => {
  try {
    const { phoneNumber, callbackUrl } = req.body;
    const token = await getPesapalToken();
    const ipnId = await registerIpn(token);
    const merchantRef = `DEEPSI-${req.user.uid.slice(0, 8)}-${Date.now()}`;

    const orderRes = await fetch(`${PESAPAL_BASE}/api/Transactions/SubmitOrderRequest`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        id: merchantRef,
        currency: "KES",
        amount: 1.0,
        description: "DeepSi Pro Test Subscription",
        callback_url: callbackUrl,
        notification_id: ipnId,
        billing_address: {
          email_address: req.user.email,
          phone_number: phoneNumber,
          country_code: "KE",
        },
      }),
    });

    const orderData = await orderRes.json();
    if (!orderData.redirect_url) {
      throw new Error(orderData.error?.message || "Could not create Pesapal order");
    }

    await db.collection("orders").doc(orderData.order_tracking_id).set({
      uid: req.user.uid,
      email: req.user.email,
      phoneNumber,
      merchantRef,
      status: "PENDING",
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
    });

    res.json({ redirect_url: orderData.redirect_url });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

async function checkAndUnlockOrder(orderTrackingId) {
  const token = await getPesapalToken();
  const statusRes = await fetch(
    `${PESAPAL_BASE}/api/Transactions/GetTransactionStatus?orderTrackingId=${encodeURIComponent(orderTrackingId)}`,
    {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
    }
  );
  const statusData = await statusRes.json();
  const isCompleted = statusData.payment_status_description === "Completed";

  if (isCompleted) {
    const orderRef = db.collection("orders").doc(orderTrackingId);
    const orderSnap = await orderRef.get();
    if (orderSnap.exists) {
      const { uid } = orderSnap.data();
      await orderRef.update({ status: "COMPLETED" });
      await db.collection("users").doc(uid).set(
        {
          subscribed: true,
          plan: "pro",
          orderTrackingId,
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        },
        { merge: true }
      );
    }
  }
  return isCompleted;
}

app.get("/api/pesapal/verify", verifyFirebaseUser, async (req, res) => {
  try {
    const { orderTrackingId } = req.query;
    const subscribed = await checkAndUnlockOrder(orderTrackingId);
    res.json({ subscribed });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.get("/api/pesapal/ipn", async (req, res) => {
  try {
    const { OrderTrackingId } = req.query;
    if (OrderTrackingId) await checkAndUnlockOrder(OrderTrackingId);
    res.status(200).json({ status: 200 });
  } catch {
    res.status(500).json({ status: 500 });
  }
});

const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`DeepSi backend listening on ${port}`));
