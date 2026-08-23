import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

const PLAN_PRICES: Record<string, { amount: number; months: number }> = {
  monthly: { amount: 29900, months: 1 },
  yearly: { amount: 199900, months: 12 },
};

async function createSupabaseClient(req: Request) {
  const { createClient } = await import("https://esm.sh/@supabase/supabase-js@2");
  const authHeader = req.headers.get("Authorization") ?? "";
  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
  return createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
  });
}

async function createServiceClient() {
  const { createClient } = await import("https://esm.sh/@supabase/supabase-js@2");
  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  return createClient(supabaseUrl, serviceKey);
}

async function hmacSha256Hex(message: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(message)
  );
  return Array.from(new Uint8Array(signature))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  const url = new URL(req.url);
  const action = url.searchParams.get("action");

  try {
    if (action === "create-order") {
      return await handleCreateOrder(req);
    } else if (action === "verify-payment") {
      return await handleVerifyPayment(req);
    } else if (action === "webhook") {
      return await handleWebhook(req);
    } else if (req.method === "POST") {
      const body = await req.json();
      if (body.action === "create-order") return await handleCreateOrder(req);
      if (body.action === "verify-payment") return await handleVerifyPayment(req);
    }
    return new Response(
      JSON.stringify({ error: "Invalid action" }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    console.error("Razorpay edge function error:", err);
    return new Response(
      JSON.stringify({ error: "Something went wrong" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});

async function handleCreateOrder(req: Request): Promise<Response> {
  const keyId = Deno.env.get("RAZORPAY_KEY_ID");
  const keySecret = Deno.env.get("RAZORPAY_KEY_SECRET");

  if (!keyId || !keySecret) {
    return new Response(
      JSON.stringify({ error: "Payment service not configured" }),
      { status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  const supabase = await createSupabaseClient(req);
  const { data: { user }, error: userErr } = await supabase.auth.getUser();
  if (userErr || !user) {
    return new Response(
      JSON.stringify({ error: "Unauthorized" }),
      { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  const body = await req.clone().json().catch(() => ({}));
  const billingCycle = body.billing_cycle;
  if (billingCycle !== "monthly" && billingCycle !== "yearly") {
    return new Response(
      JSON.stringify({ error: "Invalid billing cycle" }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  const plan = PLAN_PRICES[billingCycle];

  // Check for existing active subscription to prevent duplicate purchases
  const { data: existingSub } = await supabase
    .from("subscriptions")
    .select("id, status, current_period_end")
    .eq("user_id", user.id)
    .maybeSingle();

  if (existingSub && existingSub.status === "active" && existingSub.current_period_end) {
    if (new Date(existingSub.current_period_end) > new Date()) {
      return new Response(
        JSON.stringify({ error: "You already have an active Pro subscription" }),
        { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
  }

  // Check for pending unpaid order to prevent duplicates
  const { data: pendingOrder } = await supabase
    .from("payment_orders")
    .select("id, razorpay_order_id, status")
    .eq("user_id", user.id)
    .eq("billing_cycle", billingCycle)
    .eq("status", "created")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (pendingOrder) {
    // Verify the order still exists on Razorpay
    const verifyRes = await fetch(`https://api.razorpay.com/v1/orders/${pendingOrder.razorpay_order_id}`, {
      headers: { Authorization: `Basic ${btoa(keyId + ":" + keySecret)}` },
    });
    if (verifyRes.ok) {
      const orderData = await verifyRes.json();
      if (
        orderData.status === "created" &&
        orderData.amount === plan.amount &&
        orderData.currency === "INR"
      ) {
        return new Response(
          JSON.stringify({
            order_id: orderData.id,
            amount: orderData.amount,
            currency: orderData.currency,
            key_id: keyId,
            billing_cycle: billingCycle,
          }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
    }
  }

  // Create new order on Razorpay
  const orderPayload = {
    amount: plan.amount,
    currency: "INR",
    receipt: `flexup_${billingCycle}_${user.id.slice(0, 8)}_${Date.now()}`,
    notes: {
      user_id: user.id,
      billing_cycle: billingCycle,
      app: "flexup",
    },
  };

  const razorpayRes = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Basic ${btoa(keyId + ":" + keySecret)}`,
    },
    body: JSON.stringify(orderPayload),
  });

  if (!razorpayRes.ok) {
    const errText = await razorpayRes.text();
    console.error("Razorpay order creation failed:", errText);
    return new Response(
      JSON.stringify({ error: "Failed to create payment order" }),
      { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  const order = await razorpayRes.json();

  if (order.amount !== plan.amount || order.currency !== "INR") {
    console.error("Razorpay order amount or currency mismatch");
    return new Response(
      JSON.stringify({ error: "Invalid payment order returned by gateway" }),
      { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  // Save order to database
  const { error: insertErr } = await supabase.from("payment_orders").insert({
    user_id: user.id,
    razorpay_order_id: order.id,
    billing_cycle: billingCycle,
    amount: plan.amount,
    currency: "INR",
    status: "created",
  });

  if (insertErr) {
    console.error("Failed to save order:", insertErr);
  }

  return new Response(
    JSON.stringify({
      order_id: order.id,
      amount: order.amount,
      currency: order.currency,
      key_id: keyId,
      billing_cycle: billingCycle,
    }),
    { headers: { ...corsHeaders, "Content-Type": "application/json" } }
  );
}

async function handleVerifyPayment(req: Request): Promise<Response> {
  const keyId = Deno.env.get("RAZORPAY_KEY_ID");
  const keySecret = Deno.env.get("RAZORPAY_KEY_SECRET");

  if (!keyId || !keySecret) {
    return new Response(
      JSON.stringify({ error: "Payment service not configured" }),
      { status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  const supabase = await createSupabaseClient(req);
  const { data: { user }, error: userErr } = await supabase.auth.getUser();
  if (userErr || !user) {
    return new Response(
      JSON.stringify({ error: "Unauthorized" }),
      { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  const body = await req.clone().json().catch(() => ({}));
  const { razorpay_order_id, razorpay_payment_id, razorpay_signature, billing_cycle } = body;

  if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature || !billing_cycle) {
    return new Response(
      JSON.stringify({ error: "Missing payment parameters" }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  // Verify the order belongs to this user
  const { data: orderRecord } = await supabase
    .from("payment_orders")
    .select("*")
    .eq("razorpay_order_id", razorpay_order_id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!orderRecord) {
    return new Response(
      JSON.stringify({ error: "Order not found" }),
      { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  if (orderRecord.status === "paid") {
    return new Response(
      JSON.stringify({ error: "Payment already verified" }),
      { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  if (orderRecord.billing_cycle !== billing_cycle) {
    return new Response(
      JSON.stringify({ error: "Billing cycle mismatch" }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  // Verify the payment signature server-side
  const expectedHex = await hmacSha256Hex(
    razorpay_order_id + "|" + razorpay_payment_id,
    keySecret
  );

  if (expectedHex !== razorpay_signature) {
    // Update order as failed
    await supabase
      .from("payment_orders")
      .update({ status: "failed", razorpay_payment_id, razorpay_signature })
      .eq("id", orderRecord.id);

    return new Response(
      JSON.stringify({ error: "Payment verification failed" }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  // Fetch payment details from Razorpay to verify amount
  const paymentRes = await fetch(
    `https://api.razorpay.com/v1/payments/${razorpay_payment_id}`,
    {
      headers: { Authorization: `Basic ${btoa(keyId + ":" + keySecret)}` },
    }
  );

  if (!paymentRes.ok) {
    return new Response(
      JSON.stringify({ error: "Failed to verify payment" }),
      { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  const payment = await paymentRes.json();
  if (payment.order_id !== razorpay_order_id) {
    return new Response(
      JSON.stringify({ error: "Payment order mismatch" }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
  if (payment.amount !== orderRecord.amount) {
    return new Response(
      JSON.stringify({ error: "Amount mismatch" }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
  if (payment.status !== "captured") {
    return new Response(
      JSON.stringify({ error: "Payment not completed" }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  // Activate subscription
  const plan = PLAN_PRICES[billing_cycle];
  const now = new Date();
  const periodEnd = new Date(now);
  periodEnd.setMonth(periodEnd.getMonth() + plan.months);

  const serviceClient = await createServiceClient();

  // Update payment order
  await serviceClient
    .from("payment_orders")
    .update({
      status: "paid",
      razorpay_payment_id,
      razorpay_signature,
    })
    .eq("id", orderRecord.id);

  // Upsert subscription
  const { data: existingSub } = await serviceClient
    .from("subscriptions")
    .select("id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (existingSub) {
    await serviceClient
      .from("subscriptions")
      .update({
        plan: "pro",
        status: "active",
        billing_cycle: billing_cycle,
        provider: "razorpay",
        provider_subscription_id: razorpay_payment_id,
        provider_order_id: razorpay_order_id,
        provider_payment_id: razorpay_payment_id,
        current_period_end: periodEnd.toISOString(),
        started_at: now.toISOString(),
        cancel_at_period_end: false,
        canceled_at: null,
      })
      .eq("id", existingSub.id);
  } else {
    await serviceClient.from("subscriptions").insert({
      user_id: user.id,
      plan: "pro",
      status: "active",
      billing_cycle: billing_cycle,
      provider: "razorpay",
      provider_subscription_id: razorpay_payment_id,
      provider_order_id: razorpay_order_id,
      provider_payment_id: razorpay_payment_id,
      current_period_end: periodEnd.toISOString(),
      started_at: now.toISOString(),
    });
  }

  return new Response(
    JSON.stringify({
      success: true,
      plan: "pro",
      billing_cycle,
      current_period_end: periodEnd.toISOString(),
    }),
    { headers: { ...corsHeaders, "Content-Type": "application/json" } }
  );
}

async function handleWebhook(req: Request): Promise<Response> {
  const webhookSecret = Deno.env.get("RAZORPAY_WEBHOOK_SECRET");

  if (!webhookSecret) {
    return new Response(
      JSON.stringify({ error: "Webhook not configured" }),
      { status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  const rawBody = await req.text();
  const body = JSON.parse(rawBody);
  const razorpaySignature = req.headers.get("X-Razorpay-Signature") ?? "";

  // Verify webhook signature
  const expectedHex = await hmacSha256Hex(rawBody, webhookSecret);

  if (expectedHex !== razorpaySignature) {
    console.error("Webhook signature verification failed");
    return new Response(
      JSON.stringify({ error: "Invalid signature" }),
      { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  const event = body.event;
  const serviceClient = await createServiceClient();

  if (event === "payment.captured") {
    const payment = body.payload?.payment?.entity;
    if (!payment) {
      return new Response(
        JSON.stringify({ received: true }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const orderId = payment.order_id;
    const paymentId = payment.id;
    const amount = payment.amount;

    // Find the order in our database
    const { data: orderRecord } = await serviceClient
      .from("payment_orders")
      .select("*")
      .eq("razorpay_order_id", orderId)
      .maybeSingle();

    if (!orderRecord) {
      return new Response(
        JSON.stringify({ received: true }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Verify amount matches
    if (amount !== orderRecord.amount) {
      console.error("Webhook amount mismatch");
      return new Response(
        JSON.stringify({ error: "Amount mismatch" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Update payment order
    await serviceClient
      .from("payment_orders")
      .update({
        status: "paid",
        razorpay_payment_id: paymentId,
      })
      .eq("id", orderRecord.id);

    // Activate subscription
    const plan = PLAN_PRICES[orderRecord.billing_cycle];
    if (plan) {
      const now = new Date();
      const periodEnd = new Date(now);
      periodEnd.setMonth(periodEnd.getMonth() + plan.months);

      const { data: existingSub } = await serviceClient
        .from("subscriptions")
        .select("id")
        .eq("user_id", orderRecord.user_id)
        .maybeSingle();

      if (existingSub) {
        await serviceClient
          .from("subscriptions")
          .update({
            plan: "pro",
            status: "active",
            billing_cycle: orderRecord.billing_cycle,
            provider: "razorpay",
            provider_subscription_id: paymentId,
            provider_order_id: orderId,
            provider_payment_id: paymentId,
            current_period_end: periodEnd.toISOString(),
            started_at: now.toISOString(),
            cancel_at_period_end: false,
            canceled_at: null,
          })
          .eq("id", existingSub.id);
      } else {
        await serviceClient.from("subscriptions").insert({
          user_id: orderRecord.user_id,
          plan: "pro",
          status: "active",
          billing_cycle: orderRecord.billing_cycle,
          provider: "razorpay",
          provider_subscription_id: paymentId,
          provider_order_id: orderId,
          provider_payment_id: paymentId,
          current_period_end: periodEnd.toISOString(),
          started_at: now.toISOString(),
        });
      }
    }
  } else if (event === "subscription.cancelled" || event === "payment.failed") {
    const payment = body.payload?.payment?.entity;
    if (payment?.order_id) {
      await serviceClient
        .from("payment_orders")
        .update({ status: "failed" })
        .eq("razorpay_order_id", payment.order_id);
    }
  }

  return new Response(
    JSON.stringify({ received: true }),
    { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
  );
}
