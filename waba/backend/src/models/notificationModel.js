import db from '../../config/db.js';

export const createNotificationSafe = async ({
    recipientUserId,
    actorUserId = null,
    type,
    title,
    body = null,
    targetTitle = null,
    linkUrl,
    referenceType = null,
    referenceId = null,
    deduplicateWindowHours = 0
} = {}) => {
    try {
        if (!recipientUserId) return null;
        if (actorUserId && String(recipientUserId) === String(actorUserId)) return null;

        // Note: users.notification_enabled is reserved for mobile app push delivery; in-app notifications are always recorded.

        const safeRefId =
            referenceId !== null && referenceId !== undefined && String(referenceId).trim() !== ''
                ? String(referenceId).trim().slice(0, 64)
                : null;

        if (deduplicateWindowHours > 0 && actorUserId && referenceType && safeRefId !== null) {
            const [dup] = await db.query(
                `SELECT id FROM notifications
                 WHERE recipient_user_id = ?
                   AND actor_user_id = ?
                   AND type = ?
                   AND reference_type = ?
                   AND reference_id = ?
                   AND created_at >= DATE_SUB(NOW(), INTERVAL ? HOUR)
                 LIMIT 1`,
                [recipientUserId, actorUserId, type, referenceType, safeRefId, Number(deduplicateWindowHours)]
            );
            if (dup.length > 0) return null;
        }

        const safeTitle = String(title || '').slice(0, 180);
        const safeBody = body !== null && body !== undefined ? String(body).slice(0, 255) : null;
        const safeTargetTitle = targetTitle !== null && targetTitle !== undefined ? String(targetTitle).slice(0, 180) : null;
        const safeLinkUrl = String(linkUrl || '/').slice(0, 255);

        const [res] = await db.query(
            `INSERT INTO notifications (
                recipient_user_id, actor_user_id, type, title, body, target_title, link_url, reference_type, reference_id
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [recipientUserId, actorUserId || null, type, safeTitle, safeBody, safeTargetTitle, safeLinkUrl, referenceType, safeRefId]
        );
        return res.insertId;
    } catch (err) {
        console.error('⚠️ [Notification] 알림 생성 실패:', err.message);
        return null;
    }
};

export const getUnreadCount = async (userId) => {
    const [[row]] = await db.query(
        `SELECT COUNT(*) AS cnt FROM notifications WHERE recipient_user_id = ? AND is_read = 0`,
        [userId]
    );
    return Number(row?.cnt || 0);
};

export const getNotifications = async ({ userId, filter = 'all', page = 1, limit = 20 } = {}) => {
    const safePage = Math.max(1, parseInt(page, 10) || 1);
    const safeLimit = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
    const offset = (safePage - 1) * safeLimit;

    const whereClauses = ['n.recipient_user_id = ?'];
    const params = [userId];

    const lowerFilter = String(filter || 'all').trim().toLowerCase();
    if (lowerFilter === 'unread') {
        whereClauses.push('n.is_read = 0');
    } else if (lowerFilter === 'comment') {
        whereClauses.push("n.type IN ('POST_COMMENT', 'COMMENT_REPLY', 'NOTEBOOK_COMMENT')");
    } else if (lowerFilter === 'reaction') {
        whereClauses.push("n.type IN ('POST_LIKE', 'COMMENT_LIKE', 'NOTEBOOK_SCRAP')");
    }

    const whereSql = whereClauses.join(' AND ');

    const [[countRow]] = await db.query(
        `SELECT COUNT(*) AS total FROM notifications n WHERE ${whereSql}`,
        params
    );
    const total = Number(countRow?.total || 0);
    const unreadCount = await getUnreadCount(userId);

    const [rows] = await db.query(
        `SELECT
            n.id, n.type, n.title, n.body, n.target_title, n.link_url,
            n.is_read, n.created_at, n.actor_user_id,
            u.nickname AS actor_nickname,
            u.profile_image_url AS actor_profile_image_url,
            u.status AS actor_status
         FROM notifications n
         LEFT JOIN users u ON n.actor_user_id = u.id
         WHERE ${whereSql}
         ORDER BY n.created_at DESC, n.id DESC
         LIMIT ? OFFSET ?`,
        [...params, safeLimit, offset]
    );

    const items = rows.map((r) => ({
        id: r.id,
        type: r.type,
        title: r.title,
        body: r.body || null,
        target_title: r.target_title || null,
        link_url: r.link_url,
        is_read: Boolean(Number(r.is_read || 0)),
        created_at: r.created_at,
        actor: r.actor_user_id ? {
            id: r.actor_user_id,
            nickname: r.actor_status === 'WITHDRAWN' ? '탈퇴한 회원' : (r.actor_nickname || '알 수 없음'),
            profile_image_url: r.actor_status === 'WITHDRAWN' ? null : (r.actor_profile_image_url || null)
        } : null
    }));

    return {
        items,
        total,
        unreadCount,
        page: safePage,
        limit: safeLimit,
        hasMore: offset + items.length < total
    };
};

export const markNotificationRead = async (userId, notificationId) => {
    await db.query(
        `UPDATE notifications
         SET is_read = 1, read_at = COALESCE(read_at, NOW())
         WHERE id = ? AND recipient_user_id = ?`,
        [notificationId, userId]
    );
    const unreadCount = await getUnreadCount(userId);
    return { unreadCount };
};

export const markAllNotificationsRead = async (userId) => {
    await db.query(
        `UPDATE notifications
         SET is_read = 1, read_at = COALESCE(read_at, NOW())
         WHERE recipient_user_id = ? AND is_read = 0`,
        [userId]
    );
    return { unreadCount: 0 };
};

export const deleteNotification = async (userId, notificationId) => {
    await db.query(
        `DELETE FROM notifications WHERE id = ? AND recipient_user_id = ?`,
        [notificationId, userId]
    );
    const unreadCount = await getUnreadCount(userId);
    return { unreadCount };
};

export const deleteReadNotifications = async (userId) => {
    const [res] = await db.query(
        `DELETE FROM notifications WHERE recipient_user_id = ? AND is_read = 1`,
        [userId]
    );
    const unreadCount = await getUnreadCount(userId);
    return { deletedCount: Number(res.affectedRows || 0), unreadCount };
};
