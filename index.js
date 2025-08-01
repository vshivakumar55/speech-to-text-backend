const Transcription = require('./models/Transcription');
require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const multer = require('multer');
const path = require('path');
const cors = require('cors');
const fs = require('fs');
const { exec } = require('child_process');

const app = express();
const PORT = process.env.PORT || 5000;

// --- Middleware ---
app.use(cors());
app.use(express.json());
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// --- MongoDB connection ---
mongoose.connect(process.env.MONGO_URI || '', {
  useNewUrlParser: true,
  useUnifiedTopology: true
}).then(() => {
  console.log('✅ MongoDB connected successfully');
}).catch(err => {
  console.warn('⚠️ MongoDB not connected (optional):', err.message);
});

// --- Multer configuration ---
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    const uploadDir = 'uploads/';
    if (!fs.existsSync(uploadDir)) {
      console.log(`📂 Creating upload directory: ${uploadDir}`);
      fs.mkdirSync(uploadDir);
    }
    cb(null, uploadDir);
  },
  filename: function (req, file, cb) {
    cb(null, Date.now() + '-' + file.originalname);
  }
});

const fileFilter = (req, file, cb) => {
  const allowedTypes = ['.mp3', '.wav', '.m4a'];
  const ext = path.extname(file.originalname).toLowerCase();
  if (allowedTypes.includes(ext)) {
    cb(null, true);
  } else {
    cb(new Error(`Only ${allowedTypes.join(', ')} files are allowed`), false);
  }
};

const upload = multer({ storage, fileFilter });

// --- Upload and Transcribe Route ---
app.post('/upload', upload.single('audio'), (req, res) => {
  if (!req.file) {
    console.error('❌ No file uploaded.');
    return res.status(400).json({ error: 'No file uploaded.' });
  }

  const filePath = path.join(__dirname, req.file.path);
  const audioFileName = req.file.filename;
  const outputDir = path.join(__dirname, 'uploads');
  const outputFileName = audioFileName.replace(/\.[^/.]+$/, '') + '.txt';
  const outputFilePath = path.join(outputDir, outputFileName);

  const command = `whisper "${filePath}" --language English --output_format txt --output_dir "${outputDir}"`;

  console.log(`📢 Running whisper command: ${command}`);

  exec(command, { encoding: 'utf8', shell: true }, (err, stdout, stderr) => {
    if (stdout) console.log('💬 Whisper stdout:', stdout);
    if (stderr) console.error('❗ Whisper stderr:', stderr);

    if (err) {
      console.error('❌ Whisper command execution failed:', err);
      fs.unlink(filePath, (unlinkErr) => {
        if (unlinkErr) console.error('Error deleting uploaded audio file after transcription failure:', unlinkErr);
      });
      return res.status(500).json({
        message: '❌ Transcription failed.',
        error: err.message,
        whisper_stderr: stderr,
        whisper_stdout: stdout
      });
    }

    fs.readFile(outputFilePath, 'utf8', (readErr, data) => {
      fs.unlink(filePath, (unlinkAudioErr) => {
        if (unlinkAudioErr) console.error('Error deleting uploaded audio file:', unlinkAudioErr);
      });
      fs.unlink(outputFilePath, (unlinkTxtErr) => {
        if (unlinkTxtErr && unlinkTxtErr.code !== 'ENOENT') {
          console.warn('Warning: Could not delete transcription file:', unlinkTxtErr);
        }
      });

      if (readErr) {
        console.error('❌ Failed to read transcript file:', readErr);
        return res.status(500).json({
          message: '❌ Failed to read transcription output.',
          error: readErr.message,
          expected_txt_file: outputFilePath
        });
      }

      console.log('✅ Transcription successful!');
      const newTranscription = new Transcription({
        filename: req.file.filename,
        transcription: data.trim()
      });

      newTranscription.save()
        .then(() => {
          res.json({
            message: '✅ File uploaded and transcribed successfully.',
            filename: req.file.filename,
            transcription: data.trim()
          });
        })
        .catch((err) => {
          console.error('❌ Error saving transcription to DB:', err);
          res.status(500).json({
            message: '❌ Transcription saved but DB insertion failed.',
            transcription: data.trim()
          });
        });
    });
  });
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
