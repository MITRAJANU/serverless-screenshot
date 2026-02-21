import chromium from '@sparticuz/chromium';
import { chromium as playwright } from 'playwright-core';
import { PDFDocument } from 'pdf-lib';
import { S3Client, PutObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { randomBytes } from 'crypto';

const s3 = new S3Client({ region: process.env.AWS_REGION });

export async function handler(event) {
  let browser;

  try {
    const body = event.body
      ? (typeof event.body === 'string' ? JSON.parse(event.body) : event.body)
      : event;

    if (!body?.url) {
      return response(400, { error: 'URL is required' });
    }

    browser = await playwright.launch({
    args: chromium.args,
    executablePath: await chromium.executablePath(),
    headless: true,
});

    const context = await browser.newContext({
      viewport: { width: 1366, height: 1080 },
      userAgent:
        body.userAgent ||
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36',
      locale: 'en-IN',
      timezoneId: 'Asia/Kolkata',
      extraHTTPHeaders: body.headers || {
        'Accept-Language': 'en-IN,en-US;q=0.9,en;q=0.8'
      }
    });

    const page = await context.newPage();

    /* ============================= */
    /* Hide webdriver (stealth lite) */
    /* ============================= */
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'webdriver', {
        get: () => false,
      });
    });

    /* ============================= */
    /* Block heavy unnecessary calls */
    /* ============================= */
    await page.route('**/*', (route) => {
      const url = route.request().url();
      if (
        url.includes('google-analytics') ||
        url.includes('doubleclick') ||
        url.includes('facebook') ||
        url.includes('hotjar')
      ) {
        return route.abort();
      }
      route.continue();
    });

    /* ============================= */
    /* Navigation */
    /* ============================= */

    await page.goto(body.url, {
      waitUntil: 'domcontentloaded',
      timeout: 30000,
    });

    await page.waitForLoadState('networkidle');

    await page.waitForFunction(() => document.readyState === 'complete');

    await page.evaluate(async () => {
      if (document.fonts?.ready) {
        await document.fonts.ready;
      }
    });

    await autoScroll(page);
    await waitForStableLayout(page);

    /* ============================= */
    /* High Quality Screenshot */
    /* ============================= */

    const imageBuffer = await page.screenshot({
      fullPage: true,
      type: 'jpeg',
      quality: 90, // 90 = sharp + reasonable size
    });

    await browser.close();

    /* ============================= */
    /* PDF Creation */
    /* ============================= */

    const pdfDoc = await PDFDocument.create();
    const image = await pdfDoc.embedJpg(imageBuffer);

    const pdfPage = pdfDoc.addPage([image.width, image.height]);

    pdfPage.drawImage(image, {
      x: 0,
      y: 0,
      width: image.width,
      height: image.height,
    });

    const pdfBytes = await pdfDoc.save({
      useObjectStreams: true,
      addDefaultPage: false,
    });

    const key = `pdf/${Date.now()}-${randomBytes(6).toString('hex')}.pdf`;

    await s3.send(new PutObjectCommand({
      Bucket: process.env.BUCKET_NAME,
      Key: key,
      Body: pdfBytes,
      ContentType: 'application/pdf',
      ServerSideEncryption: 'AES256',
    }));

    const signedUrl = await getSignedUrl(
      s3,
      new GetObjectCommand({
        Bucket: process.env.BUCKET_NAME,
        Key: key,
      }),
      { expiresIn: 600 }
    );

    return response(200, { key, signedUrl });

  } catch (error) {
    console.error(error);
    return response(500, { error: error.message });
  } finally {
    if (browser) {
      try { await browser.close(); } catch (_) {}
    }
  }
}

/* ========================= */
/* ===== Helper Utils ====== */
/* ========================= */

async function autoScroll(page) {
  await page.evaluate(async () => {
    await new Promise((resolve) => {
      let totalHeight = 0;
      const distance = 500;
      const timer = setInterval(() => {
        window.scrollBy(0, distance);
        totalHeight += distance;

        if (totalHeight >= document.body.scrollHeight) {
          clearInterval(timer);
          resolve();
        }
      }, 100);
    });
  });

  await page.waitForTimeout(300);
}

async function waitForStableLayout(page, stableTime = 600, timeout = 6000) {
  let lastHeight = await page.evaluate(() => document.body.scrollHeight);
  let stableStart = Date.now();

  while (Date.now() - stableStart < timeout) {
    await page.waitForTimeout(250);

    const newHeight = await page.evaluate(() => document.body.scrollHeight);

    if (newHeight === lastHeight) {
      if (Date.now() - stableStart >= stableTime) return;
    } else {
      stableStart = Date.now();
      lastHeight = newHeight;
    }
  }
}

function response(statusCode, body) {
  return {
    statusCode,
    body: JSON.stringify(body),
  };
}