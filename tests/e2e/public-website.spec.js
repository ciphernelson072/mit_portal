const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');

const staticRoot = path.resolve(__dirname, '../../src/main/resources/static');

async function serveWorkspaceStaticFile(page, urlPattern, filePath, contentType) {
  await page.route(urlPattern, route => route.fulfill({
    status: 200,
    contentType,
    body: fs.readFileSync(path.join(staticRoot, filePath), 'utf8'),
  }));
}

const publicPages = [
  ['/public/index.html', 'Practical learning for a changing world.', '/public/images/campus-community.jpg', 'A group of people, some wearing graduation gowns, outside a glass-fronted building.'],
  ['/public/about.html', 'Technology-focused higher education.', '/public/images/academic-community.jpg', 'A line of people wearing colorful academic gowns and caps indoors.'],
  ['/public/programmes.html', 'Explore available programmes.', '/public/images/campus-gathering.jpg', 'A group gathered indoors beside national and institutional flags.'],
  ['/public/admissions.html', 'Start your application.', '/public/images/campus-activity.jpg', 'A group of people gathered in a hall while one person speaks at the front.'],
  ['/public/contact.html', 'Get in touch.', '/public/images/campus-community.jpg', 'A group of people, some wearing graduation gowns, outside a glass-fronted building.'],
];

test('public website pages render with their shared navigation and public-only footer', async ({ page }) => {
  for (const [path, heading, photoSrc, photoAlt] of publicPages) {
    await page.goto(path);
    await expect(page.getByRole('heading', { name: heading })).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Main navigation' })).toBeVisible();
    const campusLogo = page.locator('.site-header .brand-logo');
    await expect(campusLogo).toHaveAttribute('src', '/icons/logo.jpg');
    await expect.poll(() => campusLogo.evaluate(image => image.naturalWidth)).toBeGreaterThan(0);
    const campusPhoto = page.locator('.hero-art img').first();
    await expect(campusPhoto).toHaveAttribute('src', photoSrc);
    await expect(campusPhoto).toHaveAttribute('alt', photoAlt);
    await expect.poll(() => campusPhoto.evaluate(image => image.naturalWidth)).toBeGreaterThan(0);
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', /Makerere Institute of Technology/);
    const footer = page.locator('footer');
    await expect(footer.getByRole('link', { name: 'Home' })).toHaveAttribute('href', '/');
    await expect(footer.getByRole('link', { name: 'Contact' })).toHaveAttribute('href', '/public/contact.html');
    await expect(page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Portal sign in' }))
      .toHaveAttribute('href', '/portal-login.html');
    await expect(footer.getByRole('link', { name: 'Portal sign in' })).toHaveAttribute('href', '/portal-login.html');
    await expect(footer.getByRole('heading', { name: 'Follow MIT' })).toBeVisible();
    await expect(footer.locator('.social-list li')).toHaveCount(7);
    await expect(footer.locator('.social-list a')).toHaveCount(7);
    await expect(footer.locator('.social-list a[aria-label^="Open Facebook"]')).toHaveAttribute('href', 'https://www.facebook.com/');
    await expect(footer.locator('.social-list a[aria-label^="Open Instagram"]')).toHaveAttribute('href', 'https://www.instagram.com/');
    await expect(footer.locator('.social-list a[aria-label^="Open LinkedIn"]')).toHaveAttribute('href', 'https://www.linkedin.com/');
    await expect(footer.locator('.social-list a[aria-label^="Open YouTube"]')).toHaveAttribute('href', 'https://www.youtube.com/');
    await expect(footer.locator('.social-list a[aria-label^="Open WhatsApp"]')).toHaveAttribute('href', 'https://wa.me/256769234213');
    await expect(footer.locator('.social-list a[aria-label^="Open X"]')).toHaveAttribute('href', 'https://x.com/');
    await expect(footer.locator('.social-list a[aria-label^="Open TikTok"]')).toHaveAttribute('href', 'https://www.tiktok.com/');
    await expect(footer.locator('.social-note')).toContainText('ciphernelson072@gmail.com');
    await expect(footer.locator('.social-note')).toContainText('+256 769 234 213');
  }
});

test('all public information pages remain readable at narrow and tablet widths', async ({ page }) => {
  for (const [path] of publicPages) {
    for (const width of [320, 390, 768]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto(path);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await expect(page.locator('.site-header')).toHaveCSS('position', 'sticky');
      if (width <= 1024) {
        await expect(page.getByRole('button', { name: 'Open navigation' })).toBeVisible();
      }
    }
  }
});

test('root homepage offers the student, employee, and guest destinations responsively', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');

  await expect(page.getByRole('heading', { name: 'Choose how to continue' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Student Sign in to student services/ })).toHaveAttribute('href', '/index.html');
  await expect(page.getByRole('link', { name: /Employee Staff and administrator sign in/ })).toHaveAttribute('href', '/admin-login.html');
  await expect(page.getByRole('link', { name: /Guest Programmes, admissions, and contacts/ })).toHaveAttribute('href', '/public/index.html');
  await expect.poll(() => page.locator('.gateway-page').evaluate(element => getComputedStyle(element).backgroundImage))
    .toContain('/icons/campus-login.png');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await expect(page.getByRole('link', { name: /Student Sign in to student services/ })).toBeVisible();
    await expect(page.getByRole('link', { name: /Employee Staff and administrator sign in/ })).toBeVisible();
    await expect(page.getByRole('link', { name: /Guest Programmes, admissions, and contacts/ })).toBeVisible();
  }
});

test('homepage photo carousel has pause controls and supports manual navigation', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/public/index.html');
  const carousel = page.getByRole('region', { name: 'Scenes from the institute' });
  const activePhoto = carousel.locator('.hero-carousel-image.is-active');
  const rotationButton = carousel.getByRole('button', { name: 'Pause photo rotation' });

  await expect(activePhoto).toHaveAttribute('src', '/public/images/campus-community.jpg');
  await expect(rotationButton).toBeVisible();
  await rotationButton.click();
  await expect(carousel.getByRole('button', { name: 'Start photo rotation' })).toBeVisible();
  await carousel.getByRole('button', { name: 'Show next photo' }).click();
  await expect(activePhoto).toHaveAttribute('src', '/public/images/campus-gathering.jpg');
  await expect(carousel.locator('[data-carousel-status]')).toHaveText('Photo 2 of 4: A gathering at the institute');
  await carousel.getByRole('button', { name: 'Show previous photo' }).click();
  await expect(activePhoto).toHaveAttribute('src', '/public/images/campus-community.jpg');
});

test('homepage quick links and immersive photo background fit mobile and desktop without changing the sticky header', async ({ page }) => {
  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }, { width: 320, height: 720 }]) {
    await page.setViewportSize(viewport);
    await page.goto('/public/index.html');
    const header = page.locator('.site-header');
    await expect(header).toHaveCSS('position', 'sticky');
    await expect(page.getByRole('navigation', { name: 'Quick links' }).getByRole('link')).toHaveCount(5);
    await expect(page.getByRole('navigation', { name: 'Quick links' }).getByRole('link', { name: 'Student and staff portal' }))
      .toHaveAttribute('href', '/portal-login.html');
    await expect(page.getByRole('navigation', { name: 'Quick links' }).getByRole('link', { name: 'Apply online' }))
      .toHaveAttribute('href', '/admissions.html#admissionForm');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const heroHeight = await page.locator('.hero').evaluate(element => element.getBoundingClientRect().height);
    expect(heroHeight).toBeGreaterThanOrEqual(viewport.height);
    await page.evaluate(() => window.scrollTo(0, 300));
    await expect(header).toHaveClass(/is-scrolled/);
    expect(await header.evaluate(element => element.getBoundingClientRect().top)).toBe(0);
  }
});

test('photo carousel rotates on mobile and respects reduced-motion preference', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/public/index.html');
  const carousel = page.getByRole('region', { name: 'Scenes from the institute' });
  await expect(carousel.getByRole('button', { name: 'Pause photo rotation' })).toBeVisible();
  await expect.poll(() => carousel.locator('.hero-carousel-image.is-active').getAttribute('src'), { timeout: 7500 })
    .toBe('/public/images/campus-gathering.jpg');

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/public/index.html');
  await expect(page.getByRole('region', { name: 'Scenes from the institute' }).getByRole('button', { name: /photo rotation/ }))
    .toBeHidden();
});

test('public information homepage exposes PWA install help and registers the installable app', async ({ page }) => {
  await page.goto('/public/index.html');
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', '/manifest.json');
  await expect(page.getByRole('button', { name: 'Install portal' })).toBeVisible();
  await page.getByRole('button', { name: 'Install portal' }).click();
  await expect(page.locator('#installAppStatus')).toContainText('open your browser menu');
  await page.evaluate(() => {
    const event = new Event('beforeinstallprompt');
    event.prompt = () => Promise.resolve();
    event.userChoice = Promise.resolve({ outcome: 'accepted' });
    window.dispatchEvent(event);
  });
  await page.getByRole('button', { name: 'Install portal' }).click();
  await expect(page.locator('#installAppStatus')).toHaveText('The portal has been installed.');
  await expect(page.getByRole('button', { name: 'Install portal' })).toBeHidden();
});

test('student portal login remains available at its explicit path', async ({ page }) => {
  await page.goto('/index.html');
  await expect(page.getByText('Student Portal', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Welcome Back' })).toBeVisible();
});

test('unified portal sign-in routes according to the server-returned role', async ({ page }) => {
  const roles = [
    { role: 'STUDENT', username: 'student1', destination: '/dashboard.html' },
    { role: 'TEACHER', username: 'teacher1', destination: '/teacher-dashboard.html' },
    { role: 'ADMIN', username: 'admin1', destination: '/admin-dashboard.html' },
    { role: 'ACADEMIC_REGISTRAR', username: 'registrar1', destination: '/operations.html' },
    { role: 'BURSAR', username: 'bursar1', destination: '/operations.html' },
    { role: 'HOD', username: 'hod1', destination: '/operations.html' },
    { role: 'ADMISSIONS_OFFICER', username: 'admissions1', destination: '/operations.html' },
    { role: 'EXAMINATION_OFFICER', username: 'exam1', destination: '/operations.html' },
  ];

  for (const account of roles) {
    let loginPayload;
    await page.route('**/api/auth/login', route => {
      loginPayload = route.request().postDataJSON();
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          role: account.role,
          username: account.username,
          activeRoleAssignmentId: 55,
        }),
      });
    });
    await page.route(`**${account.destination}`, route => route.fulfill({
      status: 200,
      contentType: 'text/html',
      body: '<!doctype html><title>Portal</title><p>Portal destination</p>',
    }));
    await page.goto('/portal-login.html');
    await expect(page.getByRole('heading', { name: 'Sign in to your portal' })).toBeVisible();
    await expect(page.locator('#role')).toHaveCount(0);
    await page.getByLabel('Username or account ID').fill(account.username);
    await page.locator('#password').fill('test-password');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(new RegExp(`${account.destination.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`));
    expect(await page.evaluate(() => localStorage.getItem('mitActiveRoleAssignmentId'))).toBe('55');
    expect(loginPayload).toEqual({ username: account.username, password: 'test-password' });
  }
});

test('unified portal sign-in preserves MFA challenge and routes after verification', async ({ page }) => {
  let loginAttempts = 0;
  await page.route('**/api/auth/login', route => {
    loginAttempts += 1;
    const request = route.request().postDataJSON();
    if (!request.otp) {
      return route.fulfill({
        status: 401,
        contentType: 'application/json',
        body: JSON.stringify({ message: 'MFA verification required', mfaRequired: true }),
      });
    }
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ role: 'ADMIN', username: 'admin1' }),
    });
  });
  await page.route('**/admin-dashboard.html', route => route.fulfill({
    status: 200,
    contentType: 'text/html',
    body: '<!doctype html><title>Admin</title><p>Admin portal</p>',
  }));
  await page.goto('/portal-login.html');
  await page.getByLabel('Username or account ID').fill('admin1');
  await page.locator('#password').fill('test-password');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByLabel('Authenticator or recovery code')).toBeVisible();
  await expect(page.getByRole('status')).toContainText('current authenticator code');
  await page.getByLabel('Authenticator or recovery code').fill('123456');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/admin-dashboard\.html$/);
  expect(loginAttempts).toBe(2);
});

test('unified portal sign-in routes required MFA enrollment from the server role', async ({ page }) => {
  await page.route('**/api/auth/login', route => route.fulfill({
    status: 403,
    contentType: 'application/json',
    body: JSON.stringify({
      role: 'TEACHER',
      username: 'teacher1',
      passwordChangeRequired: false,
      mfaEnrollmentRequired: true,
    }),
  }));
  await page.route('**/account-security.html', route => route.fulfill({
    status: 200,
    contentType: 'text/html',
    body: '<!doctype html><title>Account security</title><p>Set up MFA</p>',
  }));
  await page.goto('/portal-login.html');
  await page.getByLabel('Username or account ID').fill('teacher1');
  await page.locator('#password').fill('test-password');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/account-security\.html$/);
  await expect.poll(() => page.evaluate(() => ({
    role: localStorage.getItem('mitRole'),
    username: localStorage.getItem('mitUsername'),
    enrollmentRequired: localStorage.getItem('mitMfaEnrollmentRequired'),
  }))).toEqual({ role: 'TEACHER', username: 'teacher1', enrollmentRequired: 'true' });
});

test('unified portal sign-in forces a required password change before the role dashboard', async ({ page }) => {
  await page.route('**/api/auth/login', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ role: 'STUDENT', username: 'student1', passwordChangeRequired: true }),
  }));
  await page.route('**/force-password-change.html', route => route.fulfill({
    status: 200,
    contentType: 'text/html',
    body: '<!doctype html><title>Change password</title><p>Change your password</p>',
  }));
  await page.goto('/portal-login.html');
  await page.getByLabel('Username or account ID').fill('student1');
  await page.locator('#password').fill('temporary-password');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/force-password-change\.html$/);
  await expect.poll(() => page.evaluate(() => localStorage.getItem('mitPasswordChangeRequired'))).toBe('true');
});

test('unified portal password reset uses generic account-safe confirmation', async ({ page }) => {
  let submittedEmail;
  await page.route('**/api/auth/forgot-password', route => {
    submittedEmail = route.request().postDataJSON().email;
    return route.fulfill({ status: 200, contentType: 'application/json', body: '{"message":"accepted"}' });
  });
  await page.goto('/portal-login.html');
  await page.getByRole('button', { name: 'Forgot your password?' }).click();
  await page.getByLabel('Account email').fill('student@example.test');
  await page.getByRole('button', { name: 'Request a reset link' }).click();
  await expect(page.locator('#loginMessage')).toContainText('If an account matches that email');
  expect(submittedEmail).toBe('student@example.test');
});

test('unified portal sign-in remains usable at narrow mobile widths', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto('/portal-login.html');
  await expect(page.getByRole('heading', { name: 'Sign in to your portal' })).toBeVisible();
  await expect(page.locator('#username')).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('public site and portal sign-in fit at key responsive breakpoints', async ({ page }) => {
  for (const width of [320, 560, 680, 681, 820, 821, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/public/index.html');
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.goto('/portal-login.html');
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
});

test('public pages use a transparent hero overlay header and switch to navy on scroll', async ({ page }) => {
  await page.goto('/public/index.html');
  const header = page.locator('.site-header');
  await expect(header).not.toHaveClass(/is-scrolled/);
  await expect.poll(() => header.evaluate(element => getComputedStyle(element).backgroundColor))
    .toBe('rgba(0, 0, 0, 0)');
  await expect.poll(() => page.locator('.section .eyebrow').first().evaluate(element => getComputedStyle(element).color))
    .toBe('rgb(15, 118, 110)');
  await expect.poll(() => page.locator('.section-soft').evaluate(element => getComputedStyle(element).backgroundColor))
    .toBe('rgb(237, 243, 247)');
  await page.evaluate(() => window.scrollTo(0, 200));
  await expect(header).toHaveClass(/is-scrolled/);
  await expect.poll(() => header.evaluate(element => getComputedStyle(element).backgroundColor))
    .toBe('rgba(18, 48, 74, 0.97)');
});

test('programme catalogue and current application year use the public admissions API', async ({ page }) => {
  await serveWorkspaceStaticFile(page, '**/public/programmes.html', 'public/programmes.html', 'text/html');
  await serveWorkspaceStaticFile(page, '**/public/index.html', 'public/index.html', 'text/html');
  await serveWorkspaceStaticFile(page, '**/js/auth.js', 'js/auth.js', 'application/javascript');
  await page.route('**/api/public/admissions/programs', async route => {
    await new Promise(resolve => setTimeout(resolve, 350));
    return route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify([{ id: 4, code: 'BSC-CS', name: 'BSc Computer Science', awardTitle: 'Bachelor of Science', durationYears: 3 }]),
    });
  });
  await page.route('**/api/public/admissions/academic-year', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ id: 8, name: '2026/2027 Academic Year' }),
  }));

  await page.goto('/public/programmes.html');
  await expect(page.locator('#mitRequestProcessing')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'BSc Computer Science' })).toBeVisible();
  await expect(page.getByText('Programme code: BSC-CS')).toBeVisible();
  await expect(page.getByText('Duration: 3 years')).toBeVisible();
  await expect(page.locator('[data-program-status]')).toBeEmpty();

  await page.goto('/public/index.html');
  await expect(page.locator('[data-current-year]')).toContainText('2026/2027 Academic Year');
});

test('failed system requests show processing but do not announce success', async ({ page }) => {
  await page.route('**/public/index.html', route => route.fulfill({
    status: 200,
    contentType: 'text/html',
    body: '<!doctype html><html><head><script src="/js/auth.js"></script></head><body></body></html>',
  }));
  await serveWorkspaceStaticFile(page, '**/js/auth.js', 'js/auth.js', 'application/javascript');
  await page.route('**/api/feedback-check', async route => {
    await new Promise(resolve => setTimeout(resolve, 350));
    await route.fulfill({ status: 503, contentType: 'application/json', body: '{"message":"Service unavailable"}' });
  });
  await page.goto('/public/index.html');
  await page.evaluate(() => {
    window.feedbackRequest = fetch('/api/feedback-check').catch(() => {});
  });
  await expect(page.locator('#mitRequestProcessing')).toBeVisible();
  await page.evaluate(() => window.feedbackRequest);
  await expect(page.locator('#mitRequestProcessing')).toBeHidden();
  await expect(page.locator('#mitRequestSuccess')).toBeHidden();
});

test('mobile navigation is operable and public pages do not overflow at narrow widths', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 780 });
  await page.goto('/public/index.html');
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await expect(page.getByRole('button', { name: 'Close navigation' })).toHaveAttribute('aria-expanded', 'true');
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Contact' }).click();
  await expect(page).toHaveURL(/\/public\/contact\.html$/);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('contact page publishes the support telephone and supplied email/WhatsApp contacts', async ({ page }) => {
  await page.goto('/public/contact.html');
  const contactContent = page.locator('#main-content');
  await expect(contactContent.getByRole('link', { name: '+256 741 902525', exact: true })).toHaveAttribute('href', 'tel:+256741902525');
  await expect(contactContent.getByRole('link', { name: 'ciphernelson072@gmail.com' })).toHaveAttribute('href', 'mailto:ciphernelson072@gmail.com');
  await expect(contactContent.getByRole('link', { name: '+256 769 234 213' })).toHaveAttribute('href', 'https://wa.me/256769234213');
  await expect(page.getByRole('form')).toHaveCount(0);
});

test('application form provides direct social and supplied email/WhatsApp links', async ({ page }) => {
  await page.goto('/admissions.html');
  const social = page.locator('.footer-social');
  await expect(social.getByRole('heading', { name: 'Follow MIT' })).toBeVisible();
  await expect(social.locator('.social-list li')).toHaveCount(7);
  await expect(social.locator('.social-list a')).toHaveCount(7);
  await expect(social.locator('.social-list a[href="https://wa.me/256769234213"]')).toHaveCount(1);
  await expect(social.locator('.social-note a[href="mailto:ciphernelson072@gmail.com"]')).toHaveCount(1);
});

test('public admissions information reaches the existing application and status workflows', async ({ page }) => {
  await page.route('**/api/public/admissions/**', route => {
    const pathname = new URL(route.request().url()).pathname;
    if (pathname.endsWith('/programs')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([{ id: 7, code: 'BSC-CS', name: 'BSc Computer Science' }]),
      });
    }
    if (pathname.endsWith('/academic-year')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ id: 2, name: '2026/2027 Academic Year' }),
      });
    }
    if (pathname.endsWith('/document-requirements')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    }
    if (pathname.endsWith('/applications/status')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          applicationNumber: 'MIT-2026-0007',
          program: 'BSc Computer Science',
          academicYear: '2026/2027 Academic Year',
          status: 'UNDER_REVIEW',
        }),
      });
    }
    return route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify({
        applicationNumber: 'MIT-2026-0007',
        status: 'PENDING',
        emailSent: true,
        emailMessage: 'A confirmation email has been sent; check your inbox and spam folder.',
      }),
    });
  });

  await page.goto('/public/admissions.html');
  await page.getByRole('link', { name: 'Apply now' }).first().click();
  await expect(page).toHaveURL(/\/admissions\.html#admissionForm$/);
  const submitApplication = page.getByRole('button', { name: 'Submit application' });
  await expect(submitApplication).toBeDisabled();
  await page.getByLabel('Applicant name').fill('Test Applicant');
  await expect(submitApplication).toBeDisabled();
  await page.getByLabel('Email', { exact: true }).fill('applicant@example.test');
  await expect(submitApplication).toBeDisabled();
  await page.getByLabel('Programme').selectOption('7');
  await expect(submitApplication).toBeEnabled();
  await page.getByLabel('Academic year').selectOption('2');
  await expect(submitApplication).toBeEnabled();
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText: async value => { window.copiedApplicationNumber = value; } },
  }));
  await submitApplication.click();
  await expect(page.locator('#admissionStatus')).toContainText('MIT-2026-0007');
  await expect(page.locator('#admissionStatus')).toContainText('A confirmation email has been sent');
  await expect(page.locator('#admissionStatus')).toContainText('receive your username and a one-time temporary password separately');
  await expect(page.locator('#applicationConfirmation')).toBeVisible();
  await expect(page.locator('#submittedApplicationNumber')).toHaveText('MIT-2026-0007');
  await page.getByRole('button', { name: 'Copy application number' }).click();
  await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible();
  expect(await page.evaluate(() => window.copiedApplicationNumber)).toBe('MIT-2026-0007');
  await expect(page.getByRole('link', { name: 'Read the applicant privacy notice' }).first()).toHaveAttribute('href', '/privacy.html#admissions-applicants');

  await page.getByLabel('Application number').fill('MIT-2026-0007');
  await page.getByLabel('Email used on application').fill('applicant@example.test');
  await page.getByRole('button', { name: 'Check status' }).click();
  await expect(page.locator('#statusResult')).toContainText('Status: Under Review');
  await expect(page.locator('#statusResult')).toContainText('Your application is being reviewed.');
});

test('signed-in students do not see public admissions application calls to action', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('mitRole', 'STUDENT'));

  for (const [path] of publicPages) {
    await page.goto(path);
    await expect(page.locator('a[href="/admissions.html#admissionForm"]')).toHaveCount(0);
    await expect(page.getByRole('navigation', { name: 'Main navigation' })
      .getByRole('link', { name: 'Admissions' })).toBeVisible();
  }
});

test('public application submission shows processing and success feedback', async ({ page }) => {
  await page.route('**/admissions.html', route => route.fulfill({
    status: 200,
    contentType: 'text/html',
    body: fs.readFileSync(path.join(staticRoot, 'admissions.html'), 'utf8'),
  }));
  await page.route('**/js/auth.js', route => route.fulfill({
    status: 200,
    contentType: 'application/javascript',
    body: fs.readFileSync(path.join(staticRoot, 'js/auth.js'), 'utf8'),
  }));
  await page.route('**/api/public/admissions/**', async route => {
    const path = new URL(route.request().url()).pathname;
    await new Promise(resolve => setTimeout(resolve, 350));
    if (path.endsWith('/programs')) {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([
        { id: 7, code: 'BSC', name: 'Bachelor of Science' },
      ]) });
    } else if (path.endsWith('/academic-year')) {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
        id: 2, name: '2027 Academic Year',
      }) });
    } else if (path.endsWith('/document-requirements')) {
      await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    } else if (path.endsWith('/applications') && route.request().method() === 'POST') {
      await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({
        applicationNumber: 'APP-2027-001',
        emailSent: true,
        emailMessage: 'Application saved. A confirmation email has been sent.',
      }) });
    } else {
      await route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
    }
  });

  await page.goto('/admissions.html');
  if (!await page.evaluate(() => window.__mitRequestFeedbackInstalled === true)) {
    await page.addScriptTag({ path: path.join(staticRoot, 'js/auth.js') });
  }
  await expect.poll(() => page.evaluate(() => window.__mitRequestFeedbackInstalled === true)).toBe(true);
  await expect(page.locator('#programId')).toBeEnabled();
  await page.getByLabel('Applicant name').fill('Test Applicant');
  await page.getByRole('textbox', { name: 'Email', exact: true }).fill('applicant@example.test');
  await page.getByLabel('Programme').selectOption('7');
  await page.getByLabel('Academic year').selectOption('2');
  await page.getByRole('button', { name: 'Submit application' }).click();

  await expect(page.locator('#mitRequestProcessing')).toBeVisible();
  await expect(page.locator('#mitRequestSuccess')).toContainText('completed successfully');
  await expect(page.locator('#admissionStatus')).toContainText('APP-2027-001');
});

test('public admissions page explains the application and current information gaps', async ({ page }) => {
  await page.goto('/public/admissions.html');
  await expect(page.getByRole('heading', { name: 'Common questions' })).toBeVisible();
  await page.getByText('What are the entry requirements, application fee, and closing date?').click();
  await expect(page.getByText('These details are not published in the current public admissions data.')).toBeVisible();
  await expect(page.getByRole('link', { name: '+256 741 902525', exact: true })).toHaveAttribute('href', 'tel:+256741902525');
});
