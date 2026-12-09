async function postWithCsrf(page, url, options = {}) {
  let payload;
  let tokenResponse;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    tokenResponse = await page.request.get('/api/auth/csrf');
    if (tokenResponse.status() === 429) {
      await new Promise(resolve => setTimeout(resolve, 6500));
      continue;
    }
    if (!tokenResponse.ok()) {
      throw new Error(`Could not load CSRF token (${tokenResponse.status()})`);
    }
    payload = await tokenResponse.json();
    break;
  }
  if (!payload) {
    throw new Error(`Could not load CSRF token (${tokenResponse?.status() || 'unknown'})`);
  }
  if (typeof payload.token !== 'string' || !payload.token) {
    throw new Error('CSRF token response was invalid');
  }

  for (let attempt = 0; attempt < 4; attempt += 1) {
    const response = await page.request.post(url, {
      ...options,
      headers: {
        ...options.headers,
        'X-XSRF-TOKEN': payload.token,
      },
    });
    if (response.status() !== 429) return response;
    await new Promise(resolve => setTimeout(resolve, 6500));
  }
  throw new Error('Could not complete throttled request after retries');
}

async function routeApiWithCsrf(page, handler) {
  await page.route('**/api/**', route => {
    const pathname = new URL(route.request().url()).pathname;
    if (pathname.endsWith('/auth/csrf')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ token: 'test-csrf-token' }),
      });
    }
    return handler(route);
  });
}

module.exports = { postWithCsrf, routeApiWithCsrf };
