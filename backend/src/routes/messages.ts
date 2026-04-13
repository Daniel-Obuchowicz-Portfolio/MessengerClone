import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import { getMessages, sendMessage, sendFileMessage, logCallMessage } from '../controllers/messageController';
import { authMiddleware } from '../middleware/auth';

const storage = multer.diskStorage({
  destination: path.join(__dirname, '../../uploads'),
  filename: (_req, file, cb) => {
    const unique = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    cb(null, `${unique}${path.extname(file.originalname)}`);
  },
});

const upload = multer({ storage, limits: { fileSize: 50 * 1024 * 1024 } }); // 50 MB

const router = Router();
router.use(authMiddleware);

router.get('/:conversationId', getMessages);
router.post('/', sendMessage);
router.post('/upload', upload.single('file'), sendFileMessage);
router.post('/call', logCallMessage);

export default router;
