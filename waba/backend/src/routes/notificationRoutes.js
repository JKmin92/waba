import express from 'express';
import { verifyToken } from '../middleware/authMiddleware.js';
import * as notificationController from '../controller/notificationController.js';

const router = express.Router();

router.get('/unread-count', verifyToken, notificationController.getUnreadCount);
router.get('/', verifyToken, notificationController.getNotifications);
router.patch('/read-all', verifyToken, notificationController.markAllNotificationsRead);
router.patch('/:id/read', verifyToken, notificationController.markNotificationRead);
router.delete('/read', verifyToken, notificationController.deleteReadNotifications);
router.delete('/:id', verifyToken, notificationController.deleteNotification);

export default router;
