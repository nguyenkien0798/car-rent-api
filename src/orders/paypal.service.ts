import { randomBytes } from 'node:crypto';
import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { t } from '../common/i18n/messages.js';

type PaypalMode = 'sandbox' | 'live' | 'mock';

interface PaypalTokenResponse {
  access_token: string;
  expires_in: number;
}

interface PaypalLink {
  href: string;
  rel: string;
  method?: string;
}

interface PaypalOrderResponse {
  id: string;
  status: string;
  links?: PaypalLink[];
}

interface PaypalErrorResponse {
  name?: string;
  message?: string;
  details?: Array<{ issue?: string; description?: string }>;
}

export interface CreatePaypalOrderInput {
  amount: number;
  referenceId: string;
  description: string;
}

export interface CreatedPaypalOrder {
  id: string;
  status: string;
  approveUrl: string | null;
}

export interface CapturedPaypalOrder {
  id: string;
  status: string;
}

@Injectable()
export class PaypalService {
  private readonly logger = new Logger(PaypalService.name);
  private cachedAccessToken: string | null = null;
  private tokenExpiresAt = 0;

  constructor(private readonly configService: ConfigService) {}

  getMode(): PaypalMode {
    const raw = (this.configService.get<string>('PAYPAL_MODE') ?? 'sandbox').trim().toLowerCase();
    if (raw === 'live' || raw === 'mock') {
      return raw;
    }
    return 'sandbox';
  }

  private getBaseUrl(): string {
    return this.getMode() === 'live'
      ? 'https://api-m.paypal.com'
      : 'https://api-m.sandbox.paypal.com';
  }

  private getCredentials(): { clientId: string; clientSecret: string } {
    const clientId = (this.configService.get<string>('PAYPAL_CLIENT_ID') ?? '').trim();
    const clientSecret = (this.configService.get<string>('PAYPAL_CLIENT_SECRET') ?? '').trim();

    if (!clientId || !clientSecret) {
      this.logger.error('PayPal credentials (PAYPAL_CLIENT_ID / PAYPAL_CLIENT_SECRET) are missing');
      throw new ServiceUnavailableException(t('PAYPAL_UNAVAILABLE'));
    }

    return { clientId, clientSecret };
  }

  private async getAccessToken(): Promise<string> {
    if (this.cachedAccessToken && Date.now() < this.tokenExpiresAt) {
      return this.cachedAccessToken;
    }

    const { clientId, clientSecret } = this.getCredentials();
    const authHeader = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');

    const response = await this.fetchWithRetry(`${this.getBaseUrl()}/v1/oauth2/token`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${authHeader}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: 'grant_type=client_credentials',
    });

    if (!response.ok) {
      const errorText = await this.extractErrorMessage(response);
      this.logger.error(`PayPal authentication failed: ${errorText}`);
      throw new BadGatewayException(t('PAYPAL_AUTH_FAILED'));
    }

    const data = (await response.json()) as PaypalTokenResponse;
    this.cachedAccessToken = data.access_token;
    const ttlMs = Math.max(60, (data.expires_in ?? 300) - 60) * 1000;
    this.tokenExpiresAt = Date.now() + ttlMs;

    return data.access_token;
  }

  async createOrder(input: CreatePaypalOrderInput): Promise<CreatedPaypalOrder> {
    if (this.getMode() === 'mock') {
      return {
        id: `PAYPAL-${randomBytes(8).toString('hex').toUpperCase()}`,
        status: 'CREATED',
        approveUrl: null,
      };
    }

    const accessToken = await this.getAccessToken();
    const currency = (this.configService.get<string>('PAYPAL_CURRENCY') ?? 'USD')
      .trim()
      .toUpperCase();
    const value = Math.max(0.01, input.amount).toFixed(2);

    const response = await this.fetchWithRetry(`${this.getBaseUrl()}/v2/checkout/orders`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        intent: 'CAPTURE',
        purchase_units: [
          {
            reference_id: input.referenceId,
            description: input.description,
            amount: {
              currency_code: currency,
              value,
            },
          },
        ],
      }),
    });

    if (!response.ok) {
      const errorText = await this.extractErrorMessage(response);
      this.logger.error(`PayPal create order failed: ${errorText}`);
      throw new BadGatewayException(t('PAYPAL_CREATE_FAILED'));
    }

    const data = (await response.json()) as PaypalOrderResponse;
    const approveUrl = data.links?.find((link) => link.rel === 'approve')?.href ?? null;

    return {
      id: data.id,
      status: data.status,
      approveUrl,
    };
  }

  async captureOrder(paypalOrderId: string): Promise<CapturedPaypalOrder> {
    if (this.getMode() === 'mock') {
      return {
        id: paypalOrderId,
        status: 'COMPLETED',
      };
    }

    const accessToken = await this.getAccessToken();

    const response = await this.fetchWithRetry(
      `${this.getBaseUrl()}/v2/checkout/orders/${encodeURIComponent(paypalOrderId)}/capture`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: '{}',
      },
    );

    if (!response.ok) {
      const errorText = await this.extractErrorMessage(response);
      this.logger.error(`PayPal capture failed: ${errorText}`);
      throw new BadRequestException(t('PAYPAL_CAPTURE_FAILED'));
    }

    const data = (await response.json()) as PaypalOrderResponse;

    if (data.status !== 'COMPLETED') {
      throw new BadRequestException(t('PAYPAL_NOT_COMPLETED', { status: data.status }));
    }

    return {
      id: data.id,
      status: data.status,
    };
  }

  private async fetchWithRetry(url: string, init: RequestInit, retries = 2): Promise<Response> {
    let lastError: unknown;

    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        return await fetch(url, {
          ...init,
          signal: AbortSignal.timeout(20_000),
        });
      } catch (error) {
        lastError = error;
        const message = error instanceof Error ? error.message : String(error);
        this.logger.warn(
          `PayPal request failed (attempt ${attempt + 1}/${retries + 1}) for ${url}: ${message}`,
        );
        if (attempt < retries) {
          await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)));
        }
      }
    }

    const detail = lastError instanceof Error ? lastError.message : 'Network error';
    this.logger.error(`Could not reach PayPal API: ${detail}`);
    throw new BadGatewayException(t('PAYPAL_UNREACHABLE'));
  }

  private async extractErrorMessage(response: Response): Promise<string> {
    try {
      const json = (await response.json()) as PaypalErrorResponse;
      const detail = json.details?.[0]?.description ?? json.details?.[0]?.issue;
      if (detail) {
        return `${json.message ?? json.name ?? 'Error'} (${detail})`;
      }
      return json.message ?? json.name ?? `HTTP ${response.status}`;
    } catch {
      return `HTTP ${response.status} ${response.statusText}`;
    }
  }
}
