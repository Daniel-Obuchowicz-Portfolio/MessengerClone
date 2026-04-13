import 'dotenv/config';
import express from 'express';
import http from 'http';
import https from 'https';
import fs from 'fs';
import path from 'path';
import cors from 'cors';

import authRoutes from './routes/auth';
import userRoutes from './routes/users';
import conversationRoutes from './routes/conversations';
import messageRoutes from './routes/messages';
import { initSocket } from './socket';

const app = express();

// ─── Middleware ──────────────────────────────────────────────────────────────
app.use(cors({
  origin: true,
  credentials: true,
}));
app.use(express.json());

// Serve uploaded files
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

// ─── REST Routes ─────────────────────────────────────────────────────────────
app.use('/auth', authRoutes);
app.use('/users', userRoutes);
app.use('/conversations', conversationRoutes);
app.use('/messages', messageRoutes);

// Health check
app.get('/health', (_req, res) => res.json({ status: 'ok' }));

// ─── HTTPS or HTTP server ────────────────────────────────────────────────────
const certDir = path.join(__dirname, '../../certs');
const keyFile = path.join(certDir, 'key.pem');
const certFile = path.join(certDir, 'cert.pem');

const server =
  fs.existsSync(keyFile) && fs.existsSync(certFile)
    ? https.createServer({ key: fs.readFileSync(keyFile), cert: fs.readFileSync(certFile) }, app)
    : http.createServer(app);

const protocol = server instanceof https.Server ? 'https' : 'http';

// ─── Socket.io ───────────────────────────────────────────────────────────────
initSocket(server);

// ─── Start ───────────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 4000;
server.listen(Number(PORT), '0.0.0.0', () => {
  console.log(`Server running on ${protocol}://0.0.0.0:${PORT}`);
});
