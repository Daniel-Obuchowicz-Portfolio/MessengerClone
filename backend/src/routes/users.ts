import { Router } from 'express';
import { getUsers, getMe, updateMe, getUserById } from '../controllers/userController';
import { authMiddleware } from '../middleware/auth';

const router = Router();
router.use(authMiddleware);

router.get('/', getUsers);
router.get('/me', getMe);
router.patch('/me', updateMe);
router.get('/:id', getUserById);

export default router;
