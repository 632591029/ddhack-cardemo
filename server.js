import express from 'express';
import cors from 'cors';
import fetch from 'node-fetch';

const app = express();
const PORT = 3001;

// Enable CORS for all routes
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Store tokens in memory (in production, use proper storage)
let tokens = {
  face: null,
  car: null
};

// API Keys (in production, use environment variables)
const FACE_API_KEY = "ffiPnHkGxnrBMuIIo3VG8NJT";
const FACE_SECRET_KEY = "JQEedDiFGNRdxPzYFTwvwqvlSFJTVwMM";
const CAR_API_KEY = "iq9EVHlacJwRarx9cmy7VzXl";
const CAR_SECRET_KEY = "ZqTw4y1denK2RS3SsD9VACpvIDNua0OF";

// Get access token from Baidu
async function getAccessToken(apiKey, secretKey) {
  try {
    const response = await fetch(
      `https://aip.baidubce.com/oauth/2.0/token?grant_type=client_credentials&client_id=${apiKey}&client_secret=${secretKey}`,
      { method: 'POST' }
    );
    const data = await response.json();
    return data.access_token;
  } catch (error) {
    console.error('Error getting access token:', error);
    throw error;
  }
}

// Initialize tokens
async function initTokens() {
  try {
    tokens.face = await getAccessToken(FACE_API_KEY, FACE_SECRET_KEY);
    tokens.car = await getAccessToken(CAR_API_KEY, CAR_SECRET_KEY);
    console.log('Tokens initialized successfully');
  } catch (error) {
    console.error('Failed to initialize tokens:', error);
  }
}

// Proxy endpoint for face detection
app.post('/api/face-detect', async (req, res) => {
  try {
    if (!tokens.face) {
      tokens.face = await getAccessToken(FACE_API_KEY, FACE_SECRET_KEY);
    }

    const response = await fetch(
      `https://aip.baidubce.com/rest/2.0/face/v3/detect?access_token=${tokens.face}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          image: req.body.image,
          image_type: req.body.image_type,
          face_field: req.body.face_field || 'quality,eye_status'
        }).toString()
      }
    );

    const data = await response.json();
    res.json(data);
  } catch (error) {
    console.error('Face detection error:', error);
    res.status(500).json({ error: 'Face detection failed' });
  }
});

// Proxy endpoint for car detection
app.post('/api/car-detect', async (req, res) => {
  try {
    if (!tokens.car) {
      tokens.car = await getAccessToken(CAR_API_KEY, CAR_SECRET_KEY);
    }

    const response = await fetch(
      `https://aip.baidubce.com/rest/2.0/image-classify/v1/vehicle_detect?access_token=${tokens.car}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `image=${encodeURIComponent(req.body.image)}`
      }
    );

    const data = await response.json();
    res.json(data);
  } catch (error) {
    console.error('Car detection error:', error);
    res.status(500).json({ error: 'Car detection failed' });
  }
});

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ status: 'OK', timestamp: new Date().toISOString() });
});

// Start server
app.listen(PORT, async () => {
  console.log(`Proxy server running on http://localhost:${PORT}`);
  await initTokens();
});
