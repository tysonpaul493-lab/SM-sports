import { expect, test } from '@playwright/test';

const ADMIN_URL = process.env.ADMIN_URL ?? 'http://localhost:3001';

test.describe('SM Sports End-to-End Customer & Admin Journeys', () => {
  test('Full customer journey: browse, filter, PIN estimate, cart merge on registration, address creation, COD checkout & order tracking', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.getByText('SM SPORTS').first()).toBeVisible();
    await expect(page.getByText('Gear Up Across 15 Sports')).toBeVisible();
    await expect(page.getByText('Cricket').first()).toBeVisible();

    // Navigate to Shop, apply Football filter, and confirm catalog renders
    await page.goto('/shop');
    await expect(page.getByText('All Performance Sports Gear')).toBeVisible();
    await page.getByRole('button', { name: 'Football', exact: true }).click();
    await expect(
      page.getByText('Nivia Shining Star Hand-Stitched Football Size 5').first(),
    ).toBeVisible();

    // Open Product Detail & check delivery estimator + Add to Bag as guest
    await page.goto('/products/nivia-shining-star-football');
    await expect(
      page.getByRole('heading', {
        name: /Nivia Shining Star Hand-Stitched Football Size 5/i,
      }),
    ).toBeVisible();

    await page
      .getByPlaceholder('Enter 6-digit PIN code for delivery date')
      .fill('400018');
    await page.getByRole('button', { name: 'Check' }).click();
    await expect(page.getByText(/Estimated delivery/i)).toBeVisible();

    await page.getByRole('button', { name: 'Add to Bag', exact: true }).click();
    await expect(page.getByText(/Your Gear Bag/i)).toBeVisible();

    // Register a brand-new customer & redirect to Checkout
    const email = `e2e_athlete_${Date.now()}@example.com`;
    await page.goto('/account/register?next=/checkout');
    await page.getByPlaceholder('First Name').fill('Kavya');
    await page.getByPlaceholder('Last Name').fill('Menon');
    await page.getByPlaceholder('Email Address').fill(email);
    await page.getByPlaceholder('10-digit Mobile (optional)').fill('9876543210');
    await page
      .getByPlaceholder('Password (8+ chars, uppercase & number)')
      .fill('Athlete@12345');
    await page.getByRole('button', { name: 'Create Account' }).click();

    await page.waitForURL('**/checkout');
    await expect(
      page.getByRole('heading', { name: 'Shipping & Razorpay Payment' }),
    ).toBeVisible();

    // Add delivery address inline
    await page.getByPlaceholder('Recipient Full Name').fill('Kavya Menon');
    await page.getByPlaceholder('10-digit Mobile Number').fill('9876543210');
    await page.getByPlaceholder('6-digit PIN Code').fill('400018');
    await page
      .getByPlaceholder('Flat, House No., Building, Street')
      .fill('402 Marine Drive Residency');
    await page.getByPlaceholder('City').fill('Mumbai');
    await page.getByPlaceholder('State (e.g. Maharashtra)').fill('Maharashtra');
    await page.getByRole('button', { name: 'Save & Select Address' }).click();

    await expect(page.getByText('402 Marine Drive Residency')).toBeVisible();

    // Complete checkout with COD (₹3,499 <= ₹15,000 COD limit)
    await page.getByText('Cash on Delivery (COD)').click();
    await page.getByRole('button', { name: 'Confirm COD Order' }).click();

    await page.waitForURL('**/orders/SMS-ORD-*');
    await expect(page.getByText('Order Tracking & Invoice').first()).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Download GST Invoice' }),
    ).toBeVisible();
  });

  test('Admin Portal rejects customers and renders live PostgreSQL analytics for Super Admin', async ({
    page,
  }) => {
    await page.goto(`${ADMIN_URL}/login`);
    await page.getByPlaceholder('superadmin@smsports.in').fill('arjun.mehta@example.com');
    await page.getByPlaceholder('••••••••').fill('Customer@12345');
    await page.getByRole('button', { name: 'Sign In' }).click();
    await expect(page.getByText(/cannot access the admin portal/i)).toBeVisible();

    await page.getByPlaceholder('superadmin@smsports.in').fill('superadmin@smsports.in');
    await page.getByPlaceholder('••••••••').fill('Admin@12345');
    await page.getByRole('button', { name: 'Sign In' }).click();

    await page.waitForURL(`${ADMIN_URL}/`);
    await expect(page.getByText('Executive Analytics')).toBeVisible();
    await expect(page.getByText('Total Revenue')).toBeVisible();
    await expect(page.getByText('Estimated Profit', { exact: true })).toBeVisible();

    await page.goto(`${ADMIN_URL}/reports`);
    await expect(page.getByText('Monthly Product & GST Reports')).toBeVisible();
    await expect(page.getByText('SG-BAT-SC-SH-BLU')).toBeVisible();

    await page.goto(`${ADMIN_URL}/inventory`);
    await expect(page.getByText('Inventory, Stock Ledger & Suppliers')).toBeVisible();
  });
});
