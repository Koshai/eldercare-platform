import express from 'express';
import multer from 'multer';
import { authenticateUser } from '../middleware/auth';
import * as sdk from 'microsoft-cognitiveservices-speech-sdk';

const router = express.Router();

// Configure multer for audio file uploads
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024 // 10MB limit
  }
});

// Speech recognition endpoint
router.post('/recognize', 
  authenticateUser,
  upload.single('audio'),
  async (req, res) => {
    try {
      const { language = 'en-US' } = req.body;
      const audioBuffer = req.file?.buffer;

      if (!audioBuffer) {
        return res.status(400).json({ error: 'No audio file provided' });
      }

      // Configure Azure Speech SDK
      const speechConfig = sdk.SpeechConfig.fromSubscription(
        process.env.AZURE_SPEECH_KEY!,
        process.env.AZURE_SPEECH_REGION!
      );
      speechConfig.speechRecognitionLanguage = language;
      
      // Create audio config from buffer
      const audioFormat = sdk.AudioStreamFormat.getWaveFormatPCM(16000, 16, 1);
      const audioStream = sdk.AudioInputStream.createPushStream(audioFormat);
      
      // Push audio data to stream
      audioStream.write(audioBuffer);
      audioStream.close();
      
      const audioConfig = sdk.AudioConfig.fromStreamInput(audioStream);
      
      // Create recognizer
      const recognizer = new sdk.SpeechRecognizer(speechConfig, audioConfig);
      
      // Perform recognition
      const result = await new Promise<sdk.SpeechRecognitionResult>((resolve, reject) => {
        recognizer.recognizeOnceAsync(
          (result) => {
            recognizer.close();
            resolve(result);
          },
          (error) => {
            recognizer.close();
            reject(error);
          }
        );
      });

      if (result.reason === sdk.ResultReason.RecognizedSpeech) {
        res.json({
          text: result.text,
          confidence: result.privJson ? JSON.parse(result.privJson).NBest?.[0]?.Confidence || 0.9 : 0.9,
          language: language
        });
      } else if (result.reason === sdk.ResultReason.NoMatch) {
        res.json({
          text: '',
          confidence: 0,
          error: 'No speech detected'
        });
      } else {
        res.status(400).json({
          error: 'Speech recognition failed',
          reason: result.reason
        });
      }

    } catch (error) {
      console.error('Azure Speech recognition error:', error);
      res.status(500).json({
        error: 'Speech recognition failed',
        details: error.message
      });
    }
  }
);

// Speech synthesis endpoint
router.post('/synthesize',
  authenticateUser,
  async (req, res) => {
    try {
      const { text, language = 'en-US', voiceSpeed = 1.0 } = req.body;

      if (!text) {
        return res.status(400).json({ error: 'No text provided' });
      }

      // Configure Azure Speech SDK
      const speechConfig = sdk.SpeechConfig.fromSubscription(
        process.env.AZURE_SPEECH_KEY!,
        process.env.AZURE_SPEECH_REGION!
      );
      
      // Set voice for seniors (slower, clearer voices)
      const voiceMap: { [key: string]: string } = {
        'en-US': 'en-US-AriaNeural', // Clear, friendly female voice
        'en-GB': 'en-GB-SoniaNeural',
        'es-US': 'es-US-PalomaNeural'
      };
      
      speechConfig.speechSynthesisVoiceName = voiceMap[language] || voiceMap['en-US'];
      
      // Configure audio output
      const audioConfig = sdk.AudioConfig.fromDefaultSpeakerOutput();
      
      // Create synthesizer
      const synthesizer = new sdk.SpeechSynthesizer(speechConfig, audioConfig);
      
      // Create SSML with speed control
      const ssml = `
        <speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="${language}">
          <voice name="${speechConfig.speechSynthesisVoiceName}">
            <prosody rate="${voiceSpeed}">
              ${text}
            </prosody>
          </voice>
        </speak>
      `;
      
      // Synthesize speech
      const result = await new Promise<sdk.SpeechSynthesisResult>((resolve, reject) => {
        synthesizer.speakSsmlAsync(
          ssml,
          (result) => {
            synthesizer.close();
            resolve(result);
          },
          (error) => {
            synthesizer.close();
            reject(error);
          }
        );
      });

      if (result.reason === sdk.ResultReason.SynthesizingAudioCompleted) {
        res.setHeader('Content-Type', 'audio/wav');
        res.setHeader('Content-Length', result.audioData.byteLength);
        res.send(Buffer.from(result.audioData));
      } else {
        res.status(400).json({
          error: 'Speech synthesis failed',
          reason: result.reason
        });
      }

    } catch (error) {
      console.error('Azure Speech synthesis error:', error);
      res.status(500).json({
        error: 'Speech synthesis failed',
        details: error.message
      });
    }
  }
);

export default router;