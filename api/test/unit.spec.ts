import crypto from 'node:crypto';
import {
  calculateDiscountPercent,
  calculateGstBreakdown,
  formatInr,
  inrToPaise,
  paiseToInr,
} from '@sm-sports/shared';
import { RazorpayService } from '../src/modules/razorpay/razorpay.module';
import { generateTotpSecret, generateTotpToken, verifyTotpToken } from '../src/modules/auth/totp.util';

describe('Monetary, GST & Security Unit Tests', () => {
  test('integer paise conversion avoids floating-point drift', () => {
    expect(inrToPaise(19.99)).toBe(1999);
    expect(paiseToInr(199900)).toBe(1999);
    expect(formatInr(199900)).toContain('1,999');
    expect(calculateDiscountPercent(2499900, 1999900)).toBe(20);
  });

  test('intra-state GST splits evenly into CGST + SGST with exact sum', () => {
    const gst = calculateGstBreakdown({
      inclusiveTotalPaise: 118000, // ₹1,180.00 incl. 18% GST
      gstRateBps: 1800,
      sellerStateCode: '27',
      buyerStateCode: '27',
    });
    expect(gst.isInterState).toBe(false);
    expect(gst.totalTaxPaise).toBe(18000);
    expect(gst.cgstPaise + gst.sgstPaise).toBe(18000);
    expect(gst.igstPaise).toBe(0);
    expect(gst.taxableValuePaise + gst.totalTaxPaise).toBe(118000);
  });

  test('inter-state GST allocates 100% to IGST', () => {
    const gst = calculateGstBreakdown({
      inclusiveTotalPaise: 112001, // Odd paise edge case
      gstRateBps: 1200,
      sellerStateCode: '27',
      buyerStateCode: '29',
    });
    expect(gst.isInterState).toBe(true);
    expect(gst.cgstPaise).toBe(0);
    expect(gst.sgstPaise).toBe(0);
    expect(gst.igstPaise).toBe(gst.totalTaxPaise);
    expect(gst.taxableValuePaise + gst.totalTaxPaise).toBe(112001);
  });

  test('Razorpay HMAC-SHA256 payment and webhook signature verification', () => {
    process.env.RAZORPAY_KEY_ID = 'rzp_test_unit_key';
    process.env.RAZORPAY_KEY_SECRET = 'rzp_test_unit_secret';
    process.env.RAZORPAY_WEBHOOK_SECRET = 'rzp_test_webhook_secret';

    const svc = new RazorpayService();
    const orderId = 'order_Test123';
    const paymentId = 'pay_Test456';
    const validSig = crypto
      .createHmac('sha256', 'rzp_test_unit_secret')
      .update(`${orderId}|${paymentId}`)
      .digest('hex');

    expect(
      svc.verifyPaymentSignature({
        razorpayOrderId: orderId,
        razorpayPaymentId: paymentId,
        razorpaySignature: validSig,
      }),
    ).toBe(true);

    expect(
      svc.verifyPaymentSignature({
        razorpayOrderId: orderId,
        razorpayPaymentId: paymentId,
        razorpaySignature: 'tampered_signature_0000000000000000000000000000000000000000000000000',
      }),
    ).toBe(false);

    const webhookBody = Buffer.from(JSON.stringify({ event: 'payment.captured' }), 'utf8');
    const webhookSig = crypto
      .createHmac('sha256', 'rzp_test_webhook_secret')
      .update(webhookBody)
      .digest('hex');

    expect(svc.verifyWebhookSignature(webhookBody, webhookSig)).toBe(true);
    expect(svc.verifyWebhookSignature(webhookBody, 'invalid')).toBe(false);
  });

  test('RFC-6238 TOTP 2FA generates and verifies 6-digit codes', () => {
    const secret = generateTotpSecret();
    const token = generateTotpToken(secret);
    expect(token).toMatch(/^\d{6}$/);
    expect(verifyTotpToken(secret, token)).toBe(true);
    expect(verifyTotpToken(secret, '000000')).toBe(false);
  });
});
