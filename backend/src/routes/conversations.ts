import { Router } from 'express';
import {
  getConversations,
  createConversation,
  createGroup,
  addMember,
  removeMember,
} from '../controllers/conversationController';
import { authMiddleware } from '../middleware/auth';

const router = Router();
router.use(authMiddleware);

router.get('/', getConversations);
router.post('/', createConversation);
router.post('/group', createGroup);
router.post('/:id/members', addMember);
router.delete('/:id/members/:userId', removeMember);

export default router;
