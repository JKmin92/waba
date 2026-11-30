import * as notificationService from '../service/notificationService.js';

export const getNotifications = async (req, res, next) => {
    try {
        const userId = req.user?.userId;
        if (!userId) return res.status(401).json({ success: false, message: '로그인이 필요합니다.' });
        const { filter = 'all', page = 1, limit = 20 } = req.query || {};
        const result = await notificationService.getNotifications({ userId, filter, page, limit });
        return res.status(200).json({ success: true, ...result });
    } catch (err) {
        next(err);
    }
};

export const getUnreadCount = async (req, res, next) => {
    try {
        const userId = req.user?.userId;
        if (!userId) return res.status(401).json({ success: false, message: '로그인이 필요합니다.' });
        const unreadCount = await notificationService.getUnreadCount(userId);
        return res.status(200).json({ success: true, unreadCount });
    } catch (err) {
        next(err);
    }
};

export const markNotificationRead = async (req, res, next) => {
    try {
        const userId = req.user?.userId;
        if (!userId) return res.status(401).json({ success: false, message: '로그인이 필요합니다.' });
        const result = await notificationService.markNotificationRead(userId, req.params.id);
        return res.status(200).json({ success: true, ...result });
    } catch (err) {
        next(err);
    }
};

export const markAllNotificationsRead = async (req, res, next) => {
    try {
        const userId = req.user?.userId;
        if (!userId) return res.status(401).json({ success: false, message: '로그인이 필요합니다.' });
        const result = await notificationService.markAllNotificationsRead(userId);
        return res.status(200).json({ success: true, ...result });
    } catch (err) {
        next(err);
    }
};

export const deleteReadNotifications = async (req, res, next) => {
    try {
        const userId = req.user?.userId;
        if (!userId) return res.status(401).json({ success: false, message: '로그인이 필요합니다.' });
        const result = await notificationService.deleteReadNotifications(userId);
        return res.status(200).json({ success: true, ...result });
    } catch (err) {
        next(err);
    }
};

export const deleteNotification = async (req, res, next) => {
    try {
        const userId = req.user?.userId;
        if (!userId) return res.status(401).json({ success: false, message: '로그인이 필요합니다.' });
        const result = await notificationService.deleteNotification(userId, req.params.id);
        return res.status(200).json({ success: true, ...result });
    } catch (err) {
        next(err);
    }
};
