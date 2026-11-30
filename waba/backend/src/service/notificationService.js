import * as notificationModel from '../models/notificationModel.js';

export const getNotifications = async (params) => await notificationModel.getNotifications(params);
export const getUnreadCount = async (userId) => await notificationModel.getUnreadCount(userId);
export const markNotificationRead = async (userId, notificationId) => await notificationModel.markNotificationRead(userId, notificationId);
export const markAllNotificationsRead = async (userId) => await notificationModel.markAllNotificationsRead(userId);
export const deleteNotification = async (userId, notificationId) => await notificationModel.deleteNotification(userId, notificationId);
export const deleteReadNotifications = async (userId) => await notificationModel.deleteReadNotifications(userId);
