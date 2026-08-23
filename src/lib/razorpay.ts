import { supabase } from '@/lib/supabase';

const RAZORPAY_CHECKOUT_URL = 'https://checkout.razorpay.com/v1/checkout.js';

let scriptLoaded = false;

function loadRazorpayScript(): Promise<void> {
  if (scriptLoaded && window.Razorpay) return Promise.resolve();

  return new Promise((resolve, reject) => {
    const existing = document.getElementById('razorpay-checkout-script');
    if (existing) {
      if (window.Razorpay) {
        scriptLoaded = true;
        resolve();
      } else {
        existing.addEventListener('load', () => {
          scriptLoaded = true;
          resolve();
        });
        existing.addEventListener('error', () => reject(new Error('Failed to load Razorpay')));
      }
      return;
    }

    const script = document.createElement('script');
    script.id = 'razorpay-checkout-script';
    script.src = RAZORPAY_CHECKOUT_URL;
    script.async = true;
    script.onload = () => {
      scriptLoaded = true;
      resolve();
    };
    script.onerror = () => reject(new Error('Failed to load Razorpay checkout'));
    document.body.appendChild(script);
  });
}

interface CreateOrderResponse {
  order_id: string;
  amount: number;
  currency: string;
  key_id: string;
  billing_cycle: 'monthly' | 'yearly';
  error?: string;
}

interface VerifyPaymentResponse {
  success: boolean;
  plan?: string;
  billing_cycle?: string;
  current_period_end?: string;
  error?: string;
}

async function getFunctionUrl(): Promise<string> {
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string;
  return `${supabaseUrl}/functions/v1/razorpay-payments`;
}

function getSupabaseAnonKey(): string {
  return import.meta.env.VITE_SUPABASE_ANON_KEY as string;
}

export async function createOrder(
  billingCycle: 'monthly' | 'yearly'
): Promise<CreateOrderResponse> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('You must be logged in to upgrade');

  const functionUrl = await getFunctionUrl();
  const res = await fetch(`${functionUrl}?action=create-order`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${session.access_token}`,
      apikey: getSupabaseAnonKey(),
    },
    body: JSON.stringify({ billing_cycle: billingCycle }),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error ?? 'Failed to create order');
  }
  return data as CreateOrderResponse;
}

export async function verifyPayment(
  razorpayOrderId: string,
  razorpayPaymentId: string,
  razorpaySignature: string,
  billingCycle: 'monthly' | 'yearly'
): Promise<VerifyPaymentResponse> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('You must be logged in');

  const functionUrl = await getFunctionUrl();
  const res = await fetch(`${functionUrl}?action=verify-payment`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${session.access_token}`,
      apikey: getSupabaseAnonKey(),
    },
    body: JSON.stringify({
      razorpay_order_id: razorpayOrderId,
      razorpay_payment_id: razorpayPaymentId,
      razorpay_signature: razorpaySignature,
      billing_cycle: billingCycle,
    }),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error ?? 'Payment verification failed');
  }
  return data as VerifyPaymentResponse;
}

export interface CheckoutResult {
  success: boolean;
  billingCycle: 'monthly' | 'yearly';
  error?: string;
}

interface RazorpayOptions {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  order_id: string;
  prefill?: {
    name?: string;
    email?: string;
    contact?: string;
  };
  notes?: Record<string, string>;
  theme?: {
    color: string;
  };
  modal?: {
    ondismiss: () => void;
  };
  handler: (response: RazorpayPaymentResponse) => Promise<void>;
}

interface RazorpayPaymentResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

interface RazorpayInstance {
  on: (event: string, handler: (err: unknown) => void) => void;
  open: () => void;
}

declare global {
  interface Window {
    Razorpay: new (options: RazorpayOptions) => RazorpayInstance;
  }
}

export async function startRazorpayCheckout(
  billingCycle: 'monthly' | 'yearly',
  userDetails?: { name?: string; email?: string; phone?: string }
): Promise<CheckoutResult> {
  await loadRazorpayScript();

  const order = await createOrder(billingCycle);

  return new Promise<CheckoutResult>((resolve) => {
    const options: RazorpayOptions = {
      key: order.key_id,
      amount: order.amount,
      currency: order.currency,
      name: 'AMAFHH',
      description: billingCycle === 'monthly' ? 'Monthly Pro Subscription' : 'Yearly Pro Subscription',
      order_id: order.order_id,
      prefill: {
        name: userDetails?.name,
        email: userDetails?.email,
      },
      notes: {
        billing_cycle: billingCycle,
        app: 'flexup',
      },
      theme: {
        color: '#6366f1',
      },
      modal: {
        ondismiss: () => {
          resolve({ success: false, billingCycle, error: 'Payment cancelled' });
        },
      },
      handler: async (response: RazorpayPaymentResponse) => {
        try {
          const result = await verifyPayment(
            response.razorpay_order_id,
            response.razorpay_payment_id,
            response.razorpay_signature,
            billingCycle
          );
          if (result.success) {
            resolve({ success: true, billingCycle });
          } else {
            resolve({ success: false, billingCycle, error: result.error ?? 'Verification failed' });
          }
        } catch (err) {
          resolve({
            success: false,
            billingCycle,
            error: err instanceof Error ? err.message : 'Verification failed',
          });
        }
      },
    };

    const rzp = new window.Razorpay(options);
    rzp.on('payment.failed', (err: unknown) => {
      const error = err as { error?: { description?: string } };
      resolve({
        success: false,
        billingCycle,
        error: error?.error?.description ?? 'Payment failed',
      });
    });
    rzp.open();
  });
}
