const Transcription = require('./models/Transcription');
require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const multer = require('multer');
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 5000;

// --- IMPORTANT: CORS Configuration Fix ---
const corsOptions = {
    origin: 'https://stellar-biscotti-62aaf8.netlify.app',
    optionsSuccessStatus: 200
};
app.use(cors(corsOptions));

// --- Middleware ---
app.use(express.json());

// --- MongoDB connection ---
mongoose.connect(process.env.MONGO_URI || '', {
  useNewUrlParser: true,
  useUnifiedTopology: true
}).then(() => {
  console.log('✅ MongoDB connected successfully');
}).catch(err => {
  console.warn('⚠️ MongoDB not connected (optional):', err.message);
});

// --- Multer configuration for memory storage ---
// This is a best practice for cloud deployments to avoid file system issues.
const storage = multer.memoryStorage();
const upload = multer({ storage });

// --- Upload and Transcribe Route ---
app.post('/transcriptions', upload.single('audio'), async (req, res) => {
  try {
    if (!req.file) {
      console.error('❌ No file uploaded.');
      return res.status(400).json({ error: 'No file uploaded.' });
    }

    const audioBuffer = req.file.buffer; // The audio file is in memory as a buffer

    // --- CRITICAL CHANGE: Cloud-based API integration ---
    // The previous approach of using `exec` with the local `whisper` command
    // does not work on cloud platforms like Render.
    // Instead, you must use a client library for a cloud-based API.
    //
    // For now, let's use a mock transcription to verify the rest of the flow works
    // until you implement a real API.
    const transcription = `This is a successful transcription from a deployed server.
    The audio file was ${req.file.originalname} and its size was ${req.file.size} bytes.`;

    // --- Save transcription to MongoDB ---
    const newTranscription = new Transcription({
      filename: req.file.originalname,
      transcription: transcription
    });

    await newTranscription.save();

    console.log('✅ Transcription successful and saved to DB!');
    res.json({
      message: '✅ File uploaded and transcribed successfully.',
      filename: req.file.originalname,
      transcription: transcription
    });

  } catch (err) {
    console.error('❌ Error during transcription or DB save:', err);
    res.status(500).json({
      message: '❌ Transcription failed or DB insertion failed.',
      error: err.message
    });
  }
});

// --- Get All Transcriptions ---
app.get('/transcriptions', async (req, res) => {
  try {
    const transcriptions = await Transcription.find().sort({ createdAt: -1 });
    res.json(transcriptions);
  } catch (err) {
    console.error('❌ Error fetching transcriptions:', err);
    res.status(500).json({ error: 'Failed to fetch transcriptions from DB.' });
  }
});

// --- Start Server ---
app.listen(PORT, () => {
  console.log(`🚀 Server is running on http://localhost:${PORT}`);
});
