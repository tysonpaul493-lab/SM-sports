import { expect, test } from '@playwright/test';

const ADMIN_URL = process.env.ADMIN_URL ?? 'http://localhost:3001';
const API_URL = process.env.API_URL ?? 'http://localhost:4000/api/v1';
const E2E_ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL;
const E2E_ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD;

test.describe('SM Sports All Pages, Storefront Login & Admin Operations', () => {
  test('Storefront login has no default credentials; full customer registration, logout, clean sign-in, and all Storefront pages work', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    page.on('response', (res) => {
      if (res.status() >= 500) {
        errors.push(`5xx ${res.status()} ${res.url()}`);
      }
    });

    // Public Storefront pages
    for (const path of [
      '/',
      '/shop',
      '/category/cricket',
      '/brands/sg',
      '/products/nivia-shining-star-football',
      '/cart',
      '/compare',
      '/journal',
      '/account/forgot-password',
      '/account/reset-password',
      '/account/verify-email',
    ]) {
      const res = await page.goto(path);
      expect(res?.status(), `GET ${path} status`).toBeLessThan(400);
    }

    // Verify Storefront login has NO prefilled/default credentials or demo autofill buttons
    await page.goto('/account/login');
    const emailInput = page.getByPlaceholder('Enter your email');
    const passwordInput = page.getByPlaceholder('Enter password');
    await expect(emailInput).toBeVisible();
    await expect(passwordInput).toBeVisible();
    await expect(emailInput).toHaveValue('');
    await expect(passwordInput).toHaveValue('');
    await expect(page.getByText(/Demo Customer|Customer@12345|arjun\.mehta/i)).toHaveCount(0);

    // Add item as guest before registering
    await page.goto('/products/nivia-shining-star-football');
    await page.getByPlaceholder('Enter 6-digit PIN code for delivery date').fill('400018');
    await page.getByRole('button', { name: 'Check' }).click();
    await expect(page.getByText(/Estimated delivery/i)).toBeVisible();
    await page.getByRole('button', { name: 'Add to Bag', exact: true }).click();
    await expect(page.getByText(/Your Gear Bag/i)).toBeVisible();

    // Register a new customer account
    const customerEmail = `e2e_user_${Date.now()}@example.com`;
    const customerPassword = `Store!User#${Date.now()}`;
    await page.goto('/account/register');
    await page.getByPlaceholder('First Name').fill('Kavya');
    await page.getByPlaceholder('Last Name').fill('Menon');
    await page.getByPlaceholder('Email Address').fill(customerEmail);
    await page.getByPlaceholder('10-digit Mobile (optional)').fill('9876543210');
    await page
      .getByPlaceholder('Password (8+ chars, uppercase & number)')
      .fill(customerPassword);
    await page.getByRole('button', { name: 'Create Account' }).click();
    await page.waitForURL('**/account');
    await expect(page.getByRole('button', { name: 'Sign Out' })).toBeVisible();

    // Sign out cleanly, then verify simple Storefront login from empty inputs
    await page.getByRole('button', { name: 'Sign Out' }).click();
    await page.waitForURL('**/');

    await page.goto('/account/login');
    await expect(page.getByPlaceholder('Enter your email')).toHaveValue('');
    await expect(page.getByPlaceholder('Enter password')).toHaveValue('');
    await page.getByPlaceholder('Enter your email').fill(customerEmail);
    await page.getByPlaceholder('Enter password').fill(customerPassword);
    await page.getByRole('button', { name: 'Sign In' }).click();
    await page.waitForURL('**/account');
    await expect(page.getByText('Personal Details')).toBeVisible();

    // Visit every authenticated Storefront Account page cleanly
    for (const path of [
      '/account',
      '/account/addresses',
      '/account/orders',
      '/account/returns',
      '/account/refunds',
      '/account/support',
      '/account/notifications',
      '/account/wishlist',
      '/checkout',
    ]) {
      const res = await page.goto(path, { waitUntil: 'networkidle' });
      expect(res?.status(), `Authenticated GET ${path}`).toBeLessThan(400);
      await expect(page.getByText(/Sign in to view|Sign In To Complete/i)).toHaveCount(0);
    }

    // Complete inline address & COD checkout -> invoice PDF -> order cancel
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

    await page.getByText('Cash on Delivery (COD)').click();
    await page.getByRole('button', { name: 'Confirm COD Order' }).click();
    await page.waitForURL(/\/orders\/[A-Z0-9-]+$/);
    const placedOrderNumber = page.url().split('/').pop() ?? '';
    expect(placedOrderNumber).toMatch(/^[A-Z]+-ORD-/);

    const [invoiceResponse] = await Promise.all([
      page.waitForResponse((res) => res.url().includes(`/orders/${placedOrderNumber}/invoice`)),
      page.getByRole('button', { name: 'Download GST Invoice' }).click(),
    ]);
    expect(invoiceResponse.status()).toBe(200);
    expect(invoiceResponse.headers()['content-type']).toContain('application/pdf');

    await page.getByRole('button', { name: /Cancel Order/i }).click();
    await expect(page.getByText('CANCELLED').first()).toBeVisible();

    expect(errors, `Uncaught errors: ${errors.join('; ')}`).toEqual([]);
  });

  test('All Admin pages load cleanly with RBAC, Analytics, Reports, Settings, and portal cookie isolation', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    if (!E2E_ADMIN_EMAIL || !E2E_ADMIN_PASSWORD) {
      throw new Error('E2E_ADMIN_EMAIL and E2E_ADMIN_PASSWORD are required.');
    }
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    page.on('response', (res) => {
      if (res.status() >= 500) {
        errors.push(`5xx ${res.status()} ${res.url()}`);
      }
    });

    // Verify Admin Login has NO prefilled default credentials
    await page.goto(`${ADMIN_URL}/login`);
    await expect(page.getByPlaceholder('Enter staff email')).toHaveValue('');
    await expect(page.getByPlaceholder('Enter password')).toHaveValue('');
    await expect(page.getByText(/Demo Super Admin|Admin@12345|superadmin@smsports/i)).toHaveCount(0);

    // Reject customer role on Admin portal
    const nonAdminEmail = `e2e_nonadmin_${Date.now()}@example.com`;
    const nonAdminPassword = `Cust!Pass#${Date.now()}`;
    const regRes = await page.request.post(`${API_URL}/auth/register`, {
      data: {
        firstName: 'Non',
        lastName: 'Admin',
        email: nonAdminEmail,
        password: nonAdminPassword,
      },
    });
    expect(regRes.ok()).toBeTruthy();

    await page.getByPlaceholder('Enter staff email').fill(nonAdminEmail);
    await page.getByPlaceholder('Enter password').fill(nonAdminPassword);
    await page.getByRole('button', { name: 'Sign In' }).click();
    await expect(page.getByText(/cannot access the admin portal/i)).toBeVisible();

    // Sign in as Super Admin
    await page.getByPlaceholder('Enter staff email').fill(E2E_ADMIN_EMAIL);
    await page.getByPlaceholder('••••••••').or(page.getByPlaceholder('Enter password')).fill(E2E_ADMIN_PASSWORD);
    await page.getByRole('button', { name: 'Sign In' }).click();
    await page.waitForURL(`${ADMIN_URL}/`);

    // Verify ALL 10 operational Admin routes render cleanly
    const adminChecks: Array<[string, RegExp]> = [
      ['/', /Executive Analytics/i],
      ['/products', /Product & Media Management/i],
      ['/categories', /Categories & Brands/i],
      ['/orders', /Orders, Shipments, Returns & Refunds/i],
      ['/inventory', /Inventory, Stock Ledger & Suppliers/i],
      ['/customers', /Customers & Support Insights/i],
      ['/coupons', /Coupons & Promotions/i],
      ['/marketing', /CMS, Banners, Journal & Engagement/i],
      ['/reports', /Financial, GST & Operational Reports/i],
      ['/settings', /Settings, GST, RBAC & Audit Logs/i],
    ];
    for (const [path, headingRe] of adminChecks) {
      const res = await page.goto(`${ADMIN_URL}${path}`);
      expect(res?.status(), `Admin GET ${path}`).toBeLessThan(400);
      await expect(page.getByText(headingRe).first()).toBeVisible();
    }

    // Cross-website coupon & product verification
    const couponCode = `E2E${Date.now().toString().slice(-6)}`;
    await page.goto(`${ADMIN_URL}/coupons`);
    await page.getByPlaceholder('CODE (e.g. RUN20)').fill(couponCode);
    await page.getByPlaceholder('Campaign Title').fill('E2E Live Offer');
    await page.getByRole('button', { name: 'Create Coupon' }).click();
    await expect(page.getByText(couponCode)).toBeVisible();
    const activeCouponsRes = await page.request.get(`${API_URL}/coupons/active`);
    const activeCoupons = (await activeCouponsRes.json()) as Array<{ code: string }>;
    expect(activeCoupons.some((c) => c.code === couponCode)).toBeTruthy();
    await page.locator('div.flex', { hasText: couponCode }).getByLabel('Delete coupon').first().click();

    const ts = Date.now().toString().slice(-6);
    const prodSlug = `e2e-cricket-kit-${ts}`;
    const prodName = `E2E Pro Cricket Kit ${ts}`;
    await page.goto(`${ADMIN_URL}/products`);
    await page.getByRole('button', { name: 'Add Product' }).click();
    await page.getByPlaceholder('Product Name', { exact: true }).fill(prodName);
    await page.getByPlaceholder('URL Slug (e.g. apex-pro-cricket-pads)').fill(prodSlug);
    await page.getByPlaceholder('SKU Prefix (e.g. SM-PRO-01)').fill(`E2EKIT${ts}`);
    await page.getByPlaceholder('Short description (min 10 chars)').fill('E2E verified tournament grade kit');
    await page
      .getByPlaceholder('Full engineering & specification description (min 20 chars)')
      .fill('Engineered for tournament athletics and cross-website database validation testing.');
    await page.getByRole('button', { name: 'Save Product' }).click();
    await expect(page.getByText(prodName)).toBeVisible();

    await page.goto(`/products/${prodSlug}`);
    await expect(page.getByRole('heading', { name: prodName })).toBeVisible();

    await page.goto(`${ADMIN_URL}/products`);
    await page.locator('tr', { hasText: prodName }).getByTitle('Delete / Archive product').click();
    await page.getByRole('button', { name: 'Remove Product' }).click();

    expect(errors, `Uncaught errors: ${errors.join('; ')}`).toEqual([]);
  });

  test('Responsive viewport check: Mobile (390px), Tablet (768px), Desktop (1280px) have no horizontal overflow', async ({
    page,
  }) => {
    for (const vp of [
      { width: 390, height: 844 },
      { width: 768, height: 1024 },
      { width: 1280, height: 800 },
    ]) {
      await page.setViewportSize(vp);
      await page.goto('/');
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2),
      ).toBe(false);
      await page.goto('/shop');
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2),
      ).toBe(false);
    }
  });
});
