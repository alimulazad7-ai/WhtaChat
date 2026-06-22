import express from "express";
import path from "path";
import fs from "fs";
import multer from "multer";
import { createServer as createViteServer } from "vite";

const app = express();
const PORT = 3000;

// Resolve directory paths
const __dirname = path.resolve();
const UPLOADS_DIR = path.join(__dirname, "uploads");

// Ensure uploads directory exists
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

// Enable CORS and JSON parsing
app.use((req, res, next) => {
  res.header("Access-Control-Allow-Origin", "*");
  res.header("Access-Control-Allow-Headers", "*");
  res.header("Access-Control-Allow-Methods", "*");
  if (req.method === "OPTIONS") {
    return res.sendStatus(200);
  }
  next();
});

app.use(express.json());

// Serve uploaded files statically
app.use("/uploads", express.static(UPLOADS_DIR));

// 1. GET /status (and /api/status) - Connection check
const statusHandler = (req: express.Request, res: express.Response) => {
  res.json({
    status: "ok",
    message: "CHATWHAT File Server Active",
    version: "1.0.0",
    time: new Date().toISOString(),
  });
};
app.get("/status", statusHandler);
app.get("/api/status", statusHandler);

// 1.5 POST /api/gemini - Secure server-side chatbot endpoint
import { GoogleGenAI } from "@google/genai";
let aiClient: any = null;

app.post("/api/gemini", async (req, res) => {
  try {
    const { contents, systemInstruction } = req.body;
    
    if (!aiClient) {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        return res.status(500).json({ error: "GEMINI_API_KEY environment variable is not configured." });
      }
      aiClient = new GoogleGenAI({ apiKey });
    }

    console.log(`[Gemini Proxy] Requesting completion, contents count: ${contents?.length}`);
    const response = await aiClient.models.generateContent({
      model: "gemini-2.5-flash",
      contents: contents,
      config: systemInstruction ? { systemInstruction } : undefined
    });

    res.json({
      success: true,
      text: response.text || ""
    });
  } catch (err: any) {
    console.error("[Gemini Error]", err);
    res.status(500).json({ error: err.message || "Failed to generate contents from Gemini" });
  }
});

// 2. Multer storage setup
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, UPLOADS_DIR);
  },
  filename: (req, file, cb) => {
    // Generate unique name to prevent collisions
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    const ext = path.extname(file.originalname);
    const safeName = path.basename(file.originalname, ext).replace(/[^a-zA-Z0-9]/g, "_");
    cb(null, `${safeName}-${uniqueSuffix}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: 100 * 1024 * 1024, // 100MB limit for Android APKs, videos, ZIPs
  },
});

// 3. POST /upload (and /api/upload) - Upload file
const uploadHandler = (req: any, res: express.Response) => {
  if (!req.file) {
    return res.status(400).json({ error: "No file uploaded" });
  }

  // Build full access URL
  const host = req.get("host") || `localhost:${PORT}`;
  const protocol = req.protocol || "http";
  // Support both reverse proxies and direct access
  const fileUrl = `${protocol}://${host}/uploads/${req.file.filename}`;

  console.log(`[File Server] Uploaded: ${req.file.filename} (${req.file.size} bytes)`);

  res.json({
    success: true,
    url: fileUrl,
    filename: req.file.originalname,
    storedName: req.file.filename,
    size: req.file.size,
    type: req.file.mimetype,
  });
};

app.post("/upload", upload.single("file"), uploadHandler);
app.post("/api/upload", upload.single("file"), uploadHandler);

// 4. Integrating Vite for development / serve client for production
async function setupVite() {
  if (process.env.NODE_ENV !== "production") {
    console.log("[Server] Mounting Vite developer middleware...");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    console.log("[Server] Serving client in Production mode...");
    const distPath = path.join(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }
}

setupVite().then(() => {
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[CHATWHAT Backend] Running on http://0.0.0.0:${PORT}`);
  });
}).catch((err) => {
  console.error("Vite server initialization failed:", err);
});
