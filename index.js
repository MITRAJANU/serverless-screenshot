const chromium = require('@sparticuz/chromium');
const { chromium: playwright } = require('playwright-core');
const {
  S3Client,
  PutObjectCommand,
  GetObjectCommand
} = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');
const crypto = require('crypto');

const s3 = new S3Client({ region: process.env.AWS_REGION });

exports.handler = async (event) => {
  const body = event.body
    ? (typeof event.body === 'string' ? JSON.parse(event.body) : event.body)
    : event;

  const browser = await playwright.launch({
    args: chromium.args,
    executablePath: await chromium.executablePath(),
    headless: chromium.headless,
  });

  const page = await browser.newPage();
  await page.goto(body.url, { waitUntil: 'networkidle' });

  const buffer = await page.screenshot({ fullPage: true });

  const key = `screenshots/${Date.now()}-${crypto.randomBytes(6).toString('hex')}.png`;

  await s3.send(new PutObjectCommand({
    Bucket: process.env.BUCKET_NAME,
    Key: key,
    Body: buffer,
    ContentType: 'image/png',
  }));

  await browser.close();

  const signedUrl = await getSignedUrl(
    s3,
    new GetObjectCommand({
      Bucket: process.env.BUCKET_NAME,
      Key: key,
    }),
    { expiresIn: 600 }
  );

  return {
    statusCode: 200,
    body: JSON.stringify({ key, signedUrl }),
  };
};