import db from '../../config/db.js';
import { logAdminAction } from './adminModel.js';
import { createNotificationSafe } from './notificationModel.js';

const VALID_CATEGORIES = ['ACCOUNT', 'COMMUNITY', 'NOTEBOOK', 'GENERAL'];
const VALID_QNA_STATUSES = ['WAITING', 'IN_REVIEW', 'ANSWERED'];

const normalizeCategory = (raw) => {
    const upper = String(raw || 'GENERAL').trim().toUpperCase();
    return VALID_CATEGORIES.includes(upper) ? upper : 'GENERAL';
};

const formatFaqRow = (row) => ({
    ...row,
    sort_order: Number(row.sort_order || 0),
    is_published: Boolean(Number(row.is_published ?? 1))
});

// ==================== FAQ (공개 & 관리자) ====================

export const getPublicFaqs = async ({ category = 'ALL', q = '' } = {}) => {
    const [allRows] = await db.query(
        `SELECT id, category, question, answer, sort_order, is_published, created_at, updated_at
         FROM faqs
         WHERE is_published = 1
         ORDER BY sort_order ASC, id ASC`
    );

    const allFaqs = allRows.map(formatFaqRow);
    const counts = {
        ALL: allFaqs.length,
        ACCOUNT: allFaqs.filter((f) => f.category === 'ACCOUNT').length,
        COMMUNITY: allFaqs.filter((f) => f.category === 'COMMUNITY').length,
        NOTEBOOK: allFaqs.filter((f) => f.category === 'NOTEBOOK').length,
        GENERAL: allFaqs.filter((f) => f.category === 'GENERAL').length
    };

    let filtered = allFaqs;
    const upperCat = String(category || 'ALL').trim().toUpperCase();
    if (VALID_CATEGORIES.includes(upperCat)) {
        filtered = filtered.filter((f) => f.category === upperCat);
    }

    const trimmedQ = String(q || '').trim().toLowerCase();
    if (trimmedQ) {
        filtered = filtered.filter(
            (f) =>
                String(f.question || '').toLowerCase().includes(trimmedQ) ||
                String(f.answer || '').toLowerCase().includes(trimmedQ)
        );
    }

    return { counts, faqs: filtered };
};

export const getAdminFaqs = async ({ category = 'ALL', published = 'all', q = '' } = {}) => {
    const whereClauses = ['1=1'];
    const params = [];

    const upperCat = String(category || 'ALL').trim().toUpperCase();
    if (VALID_CATEGORIES.includes(upperCat)) {
        whereClauses.push('category = ?');
        params.push(upperCat);
    }

    const lowerPub = String(published || 'all').trim().toLowerCase();
    if (lowerPub === 'true' || lowerPub === '1' || lowerPub === 'published') {
        whereClauses.push('is_published = 1');
    } else if (lowerPub === 'false' || lowerPub === '0' || lowerPub === 'hidden') {
        whereClauses.push('is_published = 0');
    }

    const trimmedQ = String(q || '').trim();
    if (trimmedQ) {
        const like = `%${trimmedQ}%`;
        whereClauses.push('(question LIKE ? OR answer LIKE ?)');
        params.push(like, like);
    }

    const [rows] = await db.query(
        `SELECT * FROM faqs WHERE ${whereClauses.join(' AND ')} ORDER BY sort_order ASC, id ASC`,
        params
    );

    const faqs = rows.map(formatFaqRow);
    return { faqs, total: faqs.length };
};

export const createFaq = async (adminId, data = {}, ipAddress = null) => {
    const question = String(data.question || '').trim();
    const answer = String(data.answer || '').trim();
    if (!question || question.length > 255) {
        const err = new Error('질문을 입력해주세요. (최대 255자)');
        err.status = 400;
        throw err;
    }
    if (!answer) {
        const err = new Error('답변을 입력해주세요.');
        err.status = 400;
        throw err;
    }

    const category = normalizeCategory(data.category);
    const sortOrder = parseInt(data.sort_order, 10) || 0;
    const isPublished = data.is_published === undefined ? 1 : (data.is_published ? 1 : 0);

    const [res] = await db.query(
        `INSERT INTO faqs (category, question, answer, sort_order, is_published, created_by, updated_by)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [category, question, answer, sortOrder, isPublished, adminId, adminId]
    );

    await logAdminAction({
        adminUserId: adminId,
        action: 'FAQ_CREATE',
        targetType: 'FAQ',
        targetId: String(res.insertId),
        summary: `FAQ '${question.slice(0, 60)}' 등록`,
        detail: { category, is_published: Boolean(isPublished) },
        ipAddress
    });

    const [[created]] = await db.query(`SELECT * FROM faqs WHERE id = ? LIMIT 1`, [res.insertId]);
    return formatFaqRow(created);
};

export const updateFaq = async (adminId, faqId, data = {}, ipAddress = null) => {
    const [[existing]] = await db.query(`SELECT * FROM faqs WHERE id = ? LIMIT 1`, [faqId]);
    if (!existing) {
        const err = new Error('FAQ_NOT_FOUND');
        err.status = 404;
        throw err;
    }

    const question = data.question !== undefined ? String(data.question || '').trim() : existing.question;
    const answer = data.answer !== undefined ? String(data.answer || '').trim() : existing.answer;
    if (!question || question.length > 255) {
        const err = new Error('질문을 입력해주세요. (최대 255자)');
        err.status = 400;
        throw err;
    }
    if (!answer) {
        const err = new Error('답변을 입력해주세요.');
        err.status = 400;
        throw err;
    }

    const category = data.category !== undefined ? normalizeCategory(data.category) : existing.category;
    const sortOrder = data.sort_order !== undefined ? (parseInt(data.sort_order, 10) || 0) : existing.sort_order;
    const isPublished = data.is_published !== undefined ? (data.is_published ? 1 : 0) : existing.is_published;

    await db.query(
        `UPDATE faqs
         SET category = ?, question = ?, answer = ?, sort_order = ?, is_published = ?, updated_by = ?, updated_at = NOW()
         WHERE id = ?`,
        [category, question, answer, sortOrder, isPublished, adminId, faqId]
    );

    await logAdminAction({
        adminUserId: adminId,
        action: 'FAQ_UPDATE',
        targetType: 'FAQ',
        targetId: String(faqId),
        summary: `FAQ '${question.slice(0, 60)}' 수정`,
        detail: { category, is_published: Boolean(isPublished) },
        ipAddress
    });

    const [[updated]] = await db.query(`SELECT * FROM faqs WHERE id = ? LIMIT 1`, [faqId]);
    return formatFaqRow(updated);
};

export const deleteFaq = async (adminId, faqId, ipAddress = null) => {
    const [[existing]] = await db.query(`SELECT id, question FROM faqs WHERE id = ? LIMIT 1`, [faqId]);
    if (!existing) {
        const err = new Error('FAQ_NOT_FOUND');
        err.status = 404;
        throw err;
    }

    await db.query(`DELETE FROM faqs WHERE id = ?`, [faqId]);

    await logAdminAction({
        adminUserId: adminId,
        action: 'FAQ_DELETE',
        targetType: 'FAQ',
        targetId: String(faqId),
        summary: `FAQ '${String(existing.question || '').slice(0, 60)}' 삭제`,
        detail: { id: Number(faqId) },
        ipAddress
    });

    return { deletedId: Number(faqId) };
};

// ==================== Q&A (회원 전용) ====================

export const getMyQnaList = async ({ userId, status = 'ALL', page = 1, limit = 20 } = {}) => {
    const safePage = Math.max(1, parseInt(page, 10) || 1);
    const safeLimit = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
    const offset = (safePage - 1) * safeLimit;

    const [[cntRow]] = await db.query(
        `SELECT
            COUNT(*) AS ALL_CNT,
            SUM(CASE WHEN status = 'WAITING' THEN 1 ELSE 0 END) AS WAITING_CNT,
            SUM(CASE WHEN status = 'IN_REVIEW' THEN 1 ELSE 0 END) AS IN_REVIEW_CNT,
            SUM(CASE WHEN status = 'ANSWERED' THEN 1 ELSE 0 END) AS ANSWERED_CNT
         FROM qna_inquiries
         WHERE user_id = ?`,
        [userId]
    );

    const counts = {
        ALL: Number(cntRow?.ALL_CNT || 0),
        WAITING: Number(cntRow?.WAITING_CNT || 0),
        IN_REVIEW: Number(cntRow?.IN_REVIEW_CNT || 0),
        ANSWERED: Number(cntRow?.ANSWERED_CNT || 0)
    };

    const whereClauses = ['q.user_id = ?'];
    const params = [userId];

    const upperStatus = String(status || 'ALL').trim().toUpperCase();
    if (VALID_QNA_STATUSES.includes(upperStatus)) {
        whereClauses.push('q.status = ?');
        params.push(upperStatus);
    }

    const whereSql = whereClauses.join(' AND ');
    const [[totalRow]] = await db.query(`SELECT COUNT(*) AS total FROM qna_inquiries q WHERE ${whereSql}`, params);
    const total = Number(totalRow?.total || 0);

    const [items] = await db.query(
        `SELECT
            q.id, q.user_id, q.category, q.title, q.content, q.status,
            q.answer_content, q.answered_by, q.answered_at, q.created_at, q.updated_at,
            au.nickname AS answered_by_nickname
         FROM qna_inquiries q
         LEFT JOIN users au ON q.answered_by = au.id
         WHERE ${whereSql}
         ORDER BY q.created_at DESC, q.id DESC
         LIMIT ? OFFSET ?`,
        [...params, safeLimit, offset]
    );

    return {
        items,
        total,
        counts,
        page: safePage,
        limit: safeLimit,
        hasMore: offset + items.length < total
    };
};

export const getMyQnaDetail = async (userId, inquiryId) => {
    const [[row]] = await db.query(
        `SELECT
            q.*, au.nickname AS answered_by_nickname
         FROM qna_inquiries q
         LEFT JOIN users au ON q.answered_by = au.id
         WHERE q.id = ?
         LIMIT 1`,
        [inquiryId]
    );
    if (!row) {
        const err = new Error('QNA_NOT_FOUND');
        err.status = 404;
        throw err;
    }
    if (String(row.user_id) !== String(userId)) {
        const err = new Error('QNA_FORBIDDEN');
        err.status = 403;
        throw err;
    }
    return row;
};

export const createQna = async (userId, { category, title, content } = {}) => {
    const trimmedTitle = String(title || '').trim();
    const trimmedContent = String(content || '').trim();
    if (!trimmedTitle || trimmedTitle.length > 200) {
        const err = new Error('문의 제목을 입력해주세요. (최대 200자)');
        err.status = 400;
        throw err;
    }
    if (!trimmedContent) {
        const err = new Error('문의 내용을 입력해주세요.');
        err.status = 400;
        throw err;
    }

    const normCat = normalizeCategory(category);
    const [res] = await db.query(
        `INSERT INTO qna_inquiries (user_id, category, title, content, status)
         VALUES (?, ?, ?, ?, 'WAITING')`,
        [userId, normCat, trimmedTitle, trimmedContent]
    );

    return await getMyQnaDetail(userId, res.insertId);
};

export const updateMyQna = async (userId, inquiryId, { category, title, content } = {}) => {
    const existing = await getMyQnaDetail(userId, inquiryId);

    if (existing.status === 'IN_REVIEW') {
        const err = new Error('QNA_IN_REVIEW_LOCKED');
        err.status = 409;
        throw err;
    }
    if (existing.status === 'ANSWERED') {
        const err = new Error('QNA_ANSWERED_CANNOT_EDIT');
        err.status = 409;
        throw err;
    }

    const nextCategory = category !== undefined ? normalizeCategory(category) : existing.category;
    const nextTitle = title !== undefined ? String(title || '').trim() : existing.title;
    const nextContent = content !== undefined ? String(content || '').trim() : existing.content;

    if (!nextTitle || nextTitle.length > 200) {
        const err = new Error('문의 제목을 입력해주세요. (최대 200자)');
        err.status = 400;
        throw err;
    }
    if (!nextContent) {
        const err = new Error('문의 내용을 입력해주세요.');
        err.status = 400;
        throw err;
    }

    await db.query(
        `UPDATE qna_inquiries
         SET category = ?, title = ?, content = ?, updated_at = NOW()
         WHERE id = ? AND user_id = ?`,
        [nextCategory, nextTitle, nextContent, inquiryId, userId]
    );

    return await getMyQnaDetail(userId, inquiryId);
};

export const deleteMyQna = async (userId, inquiryId) => {
    const existing = await getMyQnaDetail(userId, inquiryId);

    if (existing.status === 'IN_REVIEW') {
        const err = new Error('QNA_IN_REVIEW_LOCKED');
        err.status = 409;
        throw err;
    }

    await db.query(`DELETE FROM qna_inquiries WHERE id = ? AND user_id = ?`, [inquiryId, userId]);
    return { deletedId: Number(inquiryId) };
};

// ==================== Q&A (관리자) ====================

export const getAdminQnaList = async ({ status = 'ALL', category = 'ALL', q = '', page = 1, limit = 20 } = {}) => {
    const safePage = Math.max(1, parseInt(page, 10) || 1);
    const safeLimit = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
    const offset = (safePage - 1) * safeLimit;

    const [[cntRow]] = await db.query(
        `SELECT
            COUNT(*) AS ALL_CNT,
            SUM(CASE WHEN status = 'WAITING' THEN 1 ELSE 0 END) AS WAITING_CNT,
            SUM(CASE WHEN status = 'IN_REVIEW' THEN 1 ELSE 0 END) AS IN_REVIEW_CNT,
            SUM(CASE WHEN status = 'ANSWERED' THEN 1 ELSE 0 END) AS ANSWERED_CNT
         FROM qna_inquiries`
    );

    const counts = {
        ALL: Number(cntRow?.ALL_CNT || 0),
        WAITING: Number(cntRow?.WAITING_CNT || 0),
        IN_REVIEW: Number(cntRow?.IN_REVIEW_CNT || 0),
        ANSWERED: Number(cntRow?.ANSWERED_CNT || 0)
    };

    const whereClauses = ['1=1'];
    const params = [];

    const upperStatus = String(status || 'ALL').trim().toUpperCase();
    if (VALID_QNA_STATUSES.includes(upperStatus)) {
        whereClauses.push('q.status = ?');
        params.push(upperStatus);
    }

    const upperCat = String(category || 'ALL').trim().toUpperCase();
    if (VALID_CATEGORIES.includes(upperCat)) {
        whereClauses.push('q.category = ?');
        params.push(upperCat);
    }

    const trimmedQ = String(q || '').trim();
    if (trimmedQ) {
        const like = `%${trimmedQ}%`;
        whereClauses.push('(q.title LIKE ? OR q.content LIKE ? OR u.nickname LIKE ? OR u.email LIKE ?)');
        params.push(like, like, like, like);
    }

    const whereSql = whereClauses.join(' AND ');
    const [[totalRow]] = await db.query(
        `SELECT COUNT(*) AS total
         FROM qna_inquiries q
         LEFT JOIN users u ON q.user_id = u.id
         WHERE ${whereSql}`,
        params
    );
    const total = Number(totalRow?.total || 0);

    const [items] = await db.query(
        `SELECT
            q.*, u.nickname AS author_nickname, u.email AS author_email, u.profile_image_url AS author_profile_image_url,
            au.nickname AS answered_by_nickname
         FROM qna_inquiries q
         LEFT JOIN users u ON q.user_id = u.id
         LEFT JOIN users au ON q.answered_by = au.id
         WHERE ${whereSql}
         ORDER BY CASE WHEN q.status = 'WAITING' THEN 0 WHEN q.status = 'IN_REVIEW' THEN 1 ELSE 2 END, q.created_at DESC, q.id DESC
         LIMIT ? OFFSET ?`,
        [...params, safeLimit, offset]
    );

    return {
        items,
        total,
        counts,
        page: safePage,
        limit: safeLimit,
        hasMore: offset + items.length < total
    };
};

export const getAdminQnaDetail = async (inquiryId) => {
    const [[row]] = await db.query(
        `SELECT
            q.*, u.nickname AS author_nickname, u.email AS author_email, u.profile_image_url AS author_profile_image_url,
            au.nickname AS answered_by_nickname
         FROM qna_inquiries q
         LEFT JOIN users u ON q.user_id = u.id
         LEFT JOIN users au ON q.answered_by = au.id
         WHERE q.id = ?
         LIMIT 1`,
        [inquiryId]
    );
    if (!row) {
        const err = new Error('QNA_NOT_FOUND');
        err.status = 404;
        throw err;
    }
    return row;
};

export const updateAdminQnaStatus = async (adminId, inquiryId, status, ipAddress = null) => {
    const upperStatus = String(status || '').trim().toUpperCase();
    if (!VALID_QNA_STATUSES.includes(upperStatus)) {
        const err = new Error('올바른 문의 상태(WAITING, IN_REVIEW, ANSWERED)를 선택해주세요.');
        err.status = 400;
        throw err;
    }

    const existing = await getAdminQnaDetail(inquiryId);
    await db.query(
        `UPDATE qna_inquiries SET status = ?, updated_at = NOW() WHERE id = ?`,
        [upperStatus, inquiryId]
    );

    await logAdminAction({
        adminUserId: adminId,
        action: 'QNA_STATUS_UPDATE',
        targetType: 'QNA',
        targetId: String(inquiryId),
        summary: `1:1 문의 #${inquiryId} 상태 변경 (${existing.status} → ${upperStatus})`,
        detail: { previousStatus: existing.status, nextStatus: upperStatus },
        ipAddress
    });

    return await getAdminQnaDetail(inquiryId);
};

export const answerAdminQna = async (adminId, inquiryId, answerContent, ipAddress = null) => {
    const trimmedAnswer = String(answerContent || '').trim();
    if (!trimmedAnswer) {
        const err = new Error('ANSWER_REQUIRED');
        err.status = 400;
        throw err;
    }

    const existing = await getAdminQnaDetail(inquiryId);
    await db.query(
        `UPDATE qna_inquiries
         SET answer_content = ?, answered_by = ?, answered_at = COALESCE(answered_at, NOW()), status = 'ANSWERED', updated_at = NOW()
         WHERE id = ?`,
        [trimmedAnswer, adminId, inquiryId]
    );

    await logAdminAction({
        adminUserId: adminId,
        action: 'QNA_ANSWER',
        targetType: 'QNA',
        targetId: String(inquiryId),
        summary: `1:1 문의 #${inquiryId} 답변 등록`,
        detail: { title: existing.title },
        ipAddress
    });

    await createNotificationSafe({
        recipientUserId: existing.user_id,
        actorUserId: adminId,
        type: 'SYSTEM',
        title: '1:1 문의에 답변이 등록되었어요',
        body: trimmedAnswer.slice(0, 120),
        targetTitle: existing.title,
        linkUrl: `/qna/${inquiryId}`,
        referenceType: 'QNA',
        referenceId: String(inquiryId)
    });

    return await getAdminQnaDetail(inquiryId);
};
