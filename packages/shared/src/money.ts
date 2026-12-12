/**
 * Integer-paise monetary utilities for INR ecommerce.
 * All monetary amounts across DB, API, and Razorpay are stored as integer paise (1 INR = 100 paise).
 */

export function inrToPaise(inr: number): number {
  if (!Number.isFinite(inr)) {
    throw new Error('Invalid INR amount');
  }
  return Math.round(inr * 100);
}

export function paiseToInr(paise: number): number {
  return Math.round(paise) / 100;
}

export function formatInr(
  paise: number,
  options: { showDecimals?: boolean } = {},
): string {
  const { showDecimals = false } = options;
  const amount = paiseToInr(paise);
  const hasFraction = Math.abs(paise % 100) !== 0;

  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: showDecimals || hasFraction ? 2 : 0,
    maximumFractionDigits: showDecimals || hasFraction ? 2 : 0,
  }).format(amount);
}

export function calculateDiscountPercent(
  mrpPaise: number,
  pricePaise: number,
): number {
  if (mrpPaise <= 0 || pricePaise >= mrpPaise) return 0;
  return Math.round(((mrpPaise - pricePaise) * 100) / mrpPaise);
}

export interface GstCalculationInput {
  /** Final GST-inclusive line total after discount, in integer paise */
  inclusiveTotalPaise: number;
  /** GST rate in basis points (e.g. 1800 = 18.00%, 1200 = 12.00%, 500 = 5.00%) */
  gstRateBps: number;
  sellerStateCode: string;
  buyerStateCode: string;
}

export interface GstBreakdown {
  taxableValuePaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  totalTaxPaise: number;
  isInterState: boolean;
}

/**
 * Extracts Indian GST (CGST+SGST for intra-state, IGST for inter-state) from a GST-inclusive amount
 * using integer-safe arithmetic so cgst + sgst + igst === totalTaxPaise and taxable + tax === total.
 */
export function calculateGstBreakdown(input: GstCalculationInput): GstBreakdown {
  const { inclusiveTotalPaise, gstRateBps, sellerStateCode, buyerStateCode } = input;
  if (inclusiveTotalPaise <= 0 || gstRateBps <= 0) {
    return {
      taxableValuePaise: Math.max(0, inclusiveTotalPaise),
      cgstPaise: 0,
      sgstPaise: 0,
      igstPaise: 0,
      totalTaxPaise: 0,
      isInterState: false,
    };
  }

  const totalTaxPaise = Math.round(
    (inclusiveTotalPaise * gstRateBps) / (10000 + gstRateBps),
  );
  const taxableValuePaise = inclusiveTotalPaise - totalTaxPaise;
  const isInterState =
    Boolean(sellerStateCode) &&
    Boolean(buyerStateCode) &&
    sellerStateCode.trim() !== buyerStateCode.trim();

  if (isInterState) {
    return {
      taxableValuePaise,
      cgstPaise: 0,
      sgstPaise: 0,
      igstPaise: totalTaxPaise,
      totalTaxPaise,
      isInterState: true,
    };
  }

  const cgstPaise = Math.floor(totalTaxPaise / 2);
  const sgstPaise = totalTaxPaise - cgstPaise;

  return {
    taxableValuePaise,
    cgstPaise,
    sgstPaise,
    igstPaise: 0,
    totalTaxPaise,
    isInterState: false,
  };
}
