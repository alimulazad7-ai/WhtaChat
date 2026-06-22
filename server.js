/**
 * ==============================================================================
 * CHATWHAT PWA - CUSTOM STANDALONE FILE SERVER & CHATBOT PROXY
 * ==============================================================================
 * 
 * This is your standalone, highly robust local Node.js server. You can run 
 * this server on any machine (Local computer, Virtual Private Server (VPS), 
 * Heroku, render, etc.) to handle file storage, voice messages, API uploads, 
 * and proxy secure requests to the Gemini AI chatbot assistant.
 * 
 * ------------------------------------------------------------------------------
 *  QUICK START GUIDE:
 * ------------------------------------------------------------------------------
 *  1. Put this `server.js` file and an empty `uploads/` folder in a directory.
 *  2. Open your terminal in that folder and run:
 *         npm init -y
 *         npm install express multer @google/genai
 *  3. Set your Gemini API key (Optional):
 *         On Linux/macOS:  export GEMINI_API_KEY="your-api-key"
 *         On Windows CMD:  set GEMINI_API_KEY="your-api-key"
 *         On Powershell:   $env:GEMINI_API_KEY="your-api-key"
 *  4. Start the server:
 *         node server.js
 *  5. Copy the URL of your server (e.g. http://192.168.1.100:3000 or custom tunnel URL)
 *     and paste it into the "File Server Config" in the CHATWHAT App Settings!
 * ==============================================================================
 */

const express = require("express");
const path = require("path");
const fs = require("fs");
const multer = require("multer");

const app = express();
const PORT = process.env.PORT || 3000;

// Resolve directory paths
const UPLOADS_DIR = path.join(__dirname, "uploads");

// Ensure physical uploads directory exists on the system
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

// Enable liberal CORS (Cross-Origin Resource Sharing) headers to accept requests
// from Sketchware WebView wrappers, PWAs, normal browser viewports, and local IP loops.
app.use((req, res, next) => {
  res.header("Access-Control-Allow-Origin", "*");
  res.header("Access-Control-Allow-Headers", "Origin, X-Requested-With, Content-Type, Accept, Authorization");
  res.header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
  if (req.method === "OPTIONS") {
    return res.sendStatus(200);
  }
  next();
});

app.use(express.json());

// Serve uploaded multimedia files (audio, APK, video, pictures) statically
app.use("/uploads", express.static(UPLOADS_DIR));

/**
 * 1. STATUS MONITOR ROUTE
 * Check if the server is alive and functioning correctly
 */
const statusHandler = (req, res) => {
  res.json({
    status: "ok",
    message: "CHATWHAT Custom File Server is online!",
    version: "1.1.0",
    engine: "NodeJS " + process.version,
    time: new Date().toISOString()
  });
};
app.get("/status", statusHandler);
app.get("/api/status", statusHandler);

/**
 * 2. SECURE GEMINI AI PROXY ROUTE
 * Handshake and respond to chatbot interactions securely without exposing your secrets
 */
let aiClient = null;
app.post("/api/gemini", async (req, res) => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({
      error: "GEMINI_API_KEY environment variable is not configured on this server.",
      suggestion: "Please run 'export GEMINI_API_KEY=\"your_key_here\"' before booting node."
    });
  }

  try {
    const { contents, systemInstruction } = req.body;
    
    // Lazy initialize SDK
    if (!aiClient) {
      const { GoogleGenAI } = require("@google/genai");
      aiClient = new GoogleGenAI({ apiKey });
    }

    console.log(`[Gemini Proxy] Dispatching query. History turn size: ${contents ? contents.length : 0}`);
    
    const response = await aiClient.models.generateContent({
      model: "gemini-2.5-flash",
      contents: contents,
      config: systemInstruction ? { systemInstruction } : undefined
    });

    res.json({
      success: true,
      text: response.text || ""
    });
  } catch (err) {
    console.error("[Gemini Proxy Error]", err);
    res.status(500).json({ error: err.message || "Failed to process chat with AI Companion." });
  }
});

/**
 * 3. MULTIPART FILE UPLOADER CONFIG (MULTER)
 */
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, UPLOADS_DIR);
  },
  filename: (req, file, cb) => {
    // Clean Original Filenames & append unique high-resolution timestamps
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    const ext = path.extname(file.originalname);
    const safeName = path.basename(file.originalname, ext).replace(/[^a-zA-Z0-9]/g, "_");
    cb(null, `${safeName}-${uniqueSuffix}${ext}`);
  },
});

const upload = multer({
  storage: storage,
  limits: {
    fileSize: 100 * 1024 * 1024, // 100MB File limit (ideal for custom zipped files, videos, android APKs)
  },
});

/**
 * 4. UPLOAD ACTION ROUTE
 */
const uploadHandler = (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: "Please choose a valid file to upload" });
  }

  // Calculate dynamic access URL address
  const host = req.get("host") || `localhost:${PORT}`;
  const protocol = req.protocol || "http";
  
  // This constructs the full accessible download link returned to the client
  const fileUrl = `${protocol}://${host}/uploads/${req.file.filename}`;

  console.log(`[File Server] Saved File: "${req.file.filename}" Size: (${(req.file.size/1024).toFixed(1)} KB)`);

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

// Capture fallback uncaught routes
app.use((req, res) => {
  res.status(404).send("ChatWhat local server resource not found. Access /status or /uploads directory.");
});

// Start the server listener
app.listen(PORT, "0.0.0.0", () => {
  console.log("\n==================================================================");
  console.log(` 💬 CHATWHAT SERVER RUNNING SUCCESSFULLY!`);
  console.log(` 🚀 Listening at: http://0.0.0.0:${PORT}`);
  console.log(` 📂 Uploads Folder Path: ${UPLOADS_DIR}`);
  console.log("==================================================================\n");
});
