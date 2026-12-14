import {
  BadRequestException,
  Global,
  Injectable,
  Logger,
  Module,
  ServiceUnavailableException,
} from '@nestjs/common';
import crypto from 'node:crypto';
import Razorpay from 'razorpay';

@Injectable()
export class RazorpayService {
  private readonly logger = new Logger(RazorpayService.name);

  private getCredentials() {
    const keyId = process.env.RAZORPAY_KEY_ID?.trim();
    const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
    return { keyId, keySecret };
  }

  private getClient(): Razorpay {
    const { keyId, keySecret } = this.getCredentials();
    if (!keyId || !keySecret) {
      throw new ServiceUnavailableException(
        'Razorpay gateway credentials (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET) are not configured on the server.',
      );
    }
    return new Razorpay({ key_id: keyId, key_secret: keySecret });
  }

  isConfigured(): boolean {
    const { keyId, keySecret } = this.getCredentials();
    return Boolean(keyId && keySecret);
  }

  getPublicKeyId(): string | null {
    return process.env.RAZORPAY_KEY_ID?.trim() || null;
  }

  async createGatewayOrder(params: {
    amountPaise: number;
    receipt: string;
    notes?: Record<string, string>;
  }) {
    if (!Number.isInteger(params.amountPaise) || params.amountPaise <= 0) {
      throw new BadRequestException('Order amount in paise must be a positive integer');
    }
    const client = this.getClient();
    const order = await client.orders.create({
      amount: params.amountPaise,
      currency: 'INR',
      receipt: params.receipt,
      payment_capture: true,
      notes: params.notes,
    });
    return order;
  }

  verifyPaymentSignature(params: {
    razorpayOrderId: string;
    razorpayPaymentId: string;
    razorpaySignature: string;
  }): boolean {
    const { keySecret } = this.getCredentials();
    if (!keySecret) {
      throw new ServiceUnavailableException('RAZORPAY_KEY_SECRET is not configured');
    }

    const body = `${params.razorpayOrderId}|${params.razorpayPaymentId}`;
    const expected = crypto
      .createHmac('sha256', keySecret)
      .update(body)
      .digest('hex');

    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(params.razorpaySignature.trim(), 'utf8');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  }

  verifyWebhookSignature(rawBody: Buffer | string, signatureHeader: string): boolean {
    const secret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim();
    if (!secret) {
      this.logger.error('RAZORPAY_WEBHOOK_SECRET is missing');
      return false;
    }

    const expected = crypto
      .createHmac('sha256', secret)
      .update(rawBody)
      .digest('hex');

    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(signatureHeader.trim(), 'utf8');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  }

  async fetchPayment(razorpayPaymentId: string) {
    const client = this.getClient();
    return client.payments.fetch(razorpayPaymentId);
  }

  async createRefund(params: {
    razorpayPaymentId: string;
    amountPaise: number;
    notes?: Record<string, string>;
  }) {
    const client = this.getClient();
    return client.payments.refund(params.razorpayPaymentId, {
      amount: params.amountPaise,
      notes: params.notes,
    });
  }
}

@Global()
@Module({
  providers: [RazorpayService],
  exports: [RazorpayService],
})
export class RazorpayModule {}
