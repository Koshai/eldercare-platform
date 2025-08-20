import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import dotenv from 'dotenv';
import { createServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';

// Import routes
import voiceRoutes from './routes/voice';
import speechRoutes from './routes/speech';
import authRoutes from './routes/auth';
import medicationRoutes from './routes/medications';
import appointmentRoutes from './routes/appointments';
import healthRoutes from './routes/health';
import familyRoutes from './routes/family';
import profileRoutes from './routes/profile';

// Import middleware
import { authenticateUser, optionalAuth } from './middleware/auth';

// Load environment variables
dotenv.config();

const app = express();
const httpServer = createServer(app);

// Initialize Socket.IO for real-time features
const io = new SocketIOServer(httpServer, {
  cors: {
    origin: process.env.FRONTEND_URL || "http://localhost:3000",
    methods: ["GET", "POST"]
  }
});

// Security middleware
app.use(helmet());
app.use(cors({
  origin: process.env.FRONTEND_URL || "http://localhost:3000",
  credentials: true
}));

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // limit each IP to 100 requests per windowMs
  message: 'Too many requests from this IP, please try again later.'
});
app.use(limiter);

// Voice commands have more lenient rate limiting
const voiceLimiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute
  max: 20, // 20 voice commands per minute
  message: 'Too many voice commands, please wait a moment.'
});

// Logging
app.use(morgan('combined'));

// Body parsing middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ 
    status: 'ok', 
    timestamp: new Date().toISOString(),
    uptime: process.uptime()
  });
});

// API routes
app.use('/api/auth', authRoutes);
app.use('/api/voice', voiceLimiter, voiceRoutes);
app.use('/api/speech', voiceLimiter, speechRoutes);
app.use('/api/medications', authenticateUser, medicationRoutes);
app.use('/api/appointments', authenticateUser, appointmentRoutes);
app.use('/api/health', authenticateUser, healthRoutes);
app.use('/api/family', authenticateUser, familyRoutes);
app.use('/api/profile', authenticateUser, profileRoutes);

// Socket.IO connection handling
io.on('connection', (socket) => {
  console.log('User connected:', socket.id);

  // Join user to their personal room for notifications
  socket.on('join-user-room', (userId: string) => {
    socket.join(`user:${userId}`);
    console.log(`User ${userId} joined their notification room`);
  });

  // Join family members to senior's room for real-time updates
  socket.on('join-care-room', (seniorId: string) => {
    socket.join(`care:${seniorId}`);
    console.log(`User joined care room for senior ${seniorId}`);
  });

  socket.on('disconnect', () => {
    console.log('User disconnected:', socket.id);
  });
});

// Make io available to routes
app.locals.io = io;

// Error handling middleware
app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  console.error('Unhandled error:', err);
  
  res.status(err.status || 500).json({
    error: process.env.NODE_ENV === 'production' 
      ? 'Something went wrong!' 
      : err.message,
    ...(process.env.NODE_ENV !== 'production' && { stack: err.stack })
  });
});

// 404 handler
app.use('*', (req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

const PORT = process.env.PORT || 3001;

httpServer.listen(PORT, () => {
  console.log(`🚀 ElderCare API server running on port ${PORT}`);
  console.log(`📊 Health check: http://localhost:${PORT}/health`);
  console.log(`🎤 Voice API: http://localhost:${PORT}/api/voice`);
});

export default app;