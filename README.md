# 📸 serverless-screenshot

A production-ready AWS Lambda (container-based) service that captures full-page website screenshots using **Playwright + Sparticuz Chromium**, converts them into optimized PDFs, uploads them to Amazon S3, and returns a signed download URL.

---

## 🚀 What This Project Does

This Lambda function:

1. Launches Lambda-compatible Chromium
2. Opens any given website URL
3. Waits for full page rendering (SPA safe)
4. Captures a high-quality full-page screenshot
5. Converts the image into a compressed PDF
6. Uploads the PDF to S3
7. Returns a secure signed URL

Perfect for:

- Ad-hoc PDF generation
- Dashboard exports
- Reporting engines
- Serverless automation
- Microservices architecture

---

## 🏗 Architecture

Client  
↓  
API Gateway (optional)  
↓  
AWS Lambda (Container Image)  
- Playwright Core  
- Sparticuz Chromium  
- PDF Generation  
↓  
Amazon S3  
↓  
Signed URL returned  

---

## 📦 Technologies Used

- AWS Lambda (Container-based)
- Playwright Core
- @sparticuz/chromium
- pdf-lib
- AWS SDK v3
- Docker
- Amazon S3

---

## 🧠 Why Sparticuz Chromium?

AWS Lambda does not ship with Chrome or required Linux dependencies.

`@sparticuz/chromium` provides:

- Lambda-compatible Chromium binary
- Correct launch arguments
- Serverless optimizations

Without it, Chromium will fail to launch in Lambda.

---

## ⚙️ How It Works

### 1️⃣ Launch Chromium

```js
browser = await playwright.launch({
  args: chromium.args,
  executablePath: await chromium.executablePath(),
  headless: true,
});
```

---

### 2️⃣ Create Optimized Browser Context

```js
const context = await browser.newContext({
  viewport: { width: 1366, height: 1080 },
  userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)...',
  locale: 'en-IN',
  timezoneId: 'Asia/Kolkata',
});
```

This ensures consistent rendering.

---

### 3️⃣ Wait for Stable Page Rendering

We wait for:

- DOM ready
- Network idle
- Fonts loaded
- Lazy-loaded elements
- Layout stabilization

This makes it safe for modern SPAs.

---

### 4️⃣ Capture High-Quality Screenshot

```js
const imageBuffer = await page.screenshot({
  fullPage: true,
  type: 'jpeg',
  quality: 90,
});
```

Why JPEG?

- High clarity
- Much smaller size than PNG
- Better for PDF embedding

---

### 5️⃣ Convert Screenshot to Optimized PDF

```js
const pdfDoc = await PDFDocument.create();
const image = await pdfDoc.embedJpg(imageBuffer);

const page = pdfDoc.addPage([image.width, image.height]);

page.drawImage(image, {
  x: 0,
  y: 0,
  width: image.width,
  height: image.height,
});

const pdfBytes = await pdfDoc.save({
  useObjectStreams: true,
});
```

This keeps PDF size minimal while preserving quality.

---

### 6️⃣ Upload to S3

```js
await s3.send(new PutObjectCommand({
  Bucket: process.env.BUCKET_NAME,
  Key: key,
  Body: pdfBytes,
  ContentType: 'application/pdf',
  ServerSideEncryption: 'AES256',
}));
```

---

### 7️⃣ Return Signed URL

```js
const signedUrl = await getSignedUrl(
  s3,
  new GetObjectCommand({
    Bucket: process.env.BUCKET_NAME,
    Key: key,
  }),
  { expiresIn: 600 }
);
```

Signed URLs expire in 10 minutes by default.

---

## 🐳 Deployment Guide

### Step 1 — Build Docker Image

For **x86_64 (recommended)**:

```bash
docker buildx build \
  --platform linux/amd64 \
  --provenance=false \
  -t <your-ecr-repo>:latest \
  --push .
```

For arm64:

```bash
docker buildx build \
  --platform linux/arm64 \
  --provenance=false \
  -t <your-ecr-repo>:latest \
  --push .
```

⚠ Architecture mismatch will cause:
- `cannot execute binary file`
- Browser launch failures

---

### Step 2 — Create Lambda Function

- Deployment type: Container Image
- Architecture: x86_64 (recommended)
- Memory: 1536 MB
- Timeout: 30 seconds

Higher memory = more CPU = faster rendering.

---

### Step 3 — Set Environment Variables

```
AWS_REGION=ap-south-1
BUCKET_NAME=your-s3-bucket
```

---

## 🧪 Testing

Example test event:

```json
{
  "body": {
    "url": "https://www.google.com"
  }
}
```

Example response:

```json
{
  "key": "pdf/1700000000-abc123.pdf",
  "signedUrl": "https://your-bucket.s3.amazonaws.com/..."
}
```

---

## 📊 Recommended Lambda Configuration

| Setting       | Recommended |
|--------------|------------|
| Architecture | x86_64 |
| Memory       | 1536 MB |
| Timeout      | 30 seconds |
| JPEG Quality | 90 |

---

## 🔥 Features Implemented

- Full-page screenshot
- Lazy loading support
- Font load waiting
- Layout stabilization
- Stealth tweaks
- Optimized JPEG compression
- Minimal-size PDF generation
- S3 encrypted upload
- Signed URL response

---

## 🧩 Playwright vs Puppeteer

Why Playwright?

- Better SPA handling
- More stable in serverless
- Stronger isolation
- Cleaner async APIs
- Cross-browser support

---

## ⚠ Common Issues

### "cannot execute binary file"
Architecture mismatch between Docker image and Lambda.

### "Missing libraries"
Using non-Lambda-compatible Chromium.

### Browser crash
Insufficient memory allocation.

---

## 🔐 Security Considerations

- Validate URLs to prevent SSRF
- Use IAM roles for S3 access
- Use short-lived signed URLs
- Apply strict input validation

---

## 📁 Project Structure

```
serverless-screenshot/
│
├── index.js
├── package.json
├── Dockerfile
└── README.md
```

---

## 📈 Scaling

AWS Lambda automatically scales with demand.

Ideal for:

- Burst workloads
- Ad-hoc reporting
- Microservice-based systems
- Cost-sensitive environments

---

## 🏁 Summary

This project demonstrates how to:

- Run Playwright inside AWS Lambda
- Use Sparticuz Chromium
- Generate optimized PDFs
- Upload securely to S3
- Return signed URLs
- Handle dynamic websites reliably

Production-ready. Serverless. Scalable.
