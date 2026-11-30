import * as supportService from '../service/supportService.js';

const handleError = (err, res, next) => {
    if (err.message === 'FAQ_NOT_FOUND') {
        return res.status(404).json({ success: false, message: 'FAQ를 찾을 수 없습니다.' });
    }
    if (err.message === 'QNA_NOT_FOUND') {
        return res.status(404).json({ success: false, message: '문의를 찾을 수 없습니다.' });
    }
    if (err.message === 'QNA_FORBIDDEN') {
        return res.status(403).json({ success: false, message: '본인의 문의만 조회할 수 있습니다.' });
    }
    if (err.message === 'QNA_IN_REVIEW_LOCKED') {
        return res.status(409).json({
            success: false,
            code: 'QNA_IN_REVIEW_LOCKED',
            message: '확인중인 문의는 수정하거나 삭제할 수 없습니다.'
        });
    }
    if (err.message === 'QNA_ANSWERED_CANNOT_EDIT') {
        return res.status(409).json({
            success: false,
            code: 'QNA_ANSWERED_CANNOT_EDIT',
            message: '답변이 완료된 문의는 수정할 수 없습니다.'
        });
    }
    if (err.message === 'ANSWER_REQUIRED') {
        return res.status(400).json({ success: false, message: '답변 내용을 입력해주세요.' });
    }
    if (err.status) {
        return res.status(err.status).json({ success: false, message: err.message });
    }
    return next(err);
};

// ==================== FAQ ====================

export const getPublicFaqs = async (req, res, next) => {
    try {
        const result = await supportService.getPublicFaqs(req.query || {});
        return res.status(200).json({ success: true, ...result });
    } catch (err) {
        return handleError(err, res, next);
    }
};

export const getAdminFaqs = async (req, res, next) => {
    try {
        const result = await supportService.getAdminFaqs(req.query || {});
        return res.status(200).json({ success: true, ...result });
    } catch (err) {
        return handleError(err, res, next);
    }
};

export const createFaq = async (req, res, next) => {
    try {
        const ip = req.ip || req.headers['x-forwarded-for'] || null;
        const faq = await supportService.createFaq(req.adminUser.id, req.body || {}, ip);
        return res.status(201).json({ success: true, faq });
    } catch (err) {
        return handleError(err, res, next);
    }
};

export const updateFaq = async (req, res, next) => {
    try {
        const ip = req.ip || req.headers['x-forwarded-for'] || null;
        const faq = await supportService.updateFaq(req.adminUser.id, req.params.faqId, req.body || {}, ip);
        return res.status(200).json({ success: true, faq });
    } catch (err) {
        return handleError(err, res, next);
    }
};

export const deleteFaq = async (req, res, next) => {
    try {
        const ip = req.ip || req.headers['x-forwarded-for'] || null;
        const result = await supportService.deleteFaq(req.adminUser.id, req.params.faqId, ip);
        return res.status(200).json({ success: true, ...result });
    } catch (err) {
        return handleError(err, res, next);
    }
};

// ==================== Q&A (회원) ====================

export const getMyQnaList = async (req, res, next) => {
    try {
        const userId = req.user?.userId;
        if (!userId) return res.status(401).json({ success: false, message: '로그인이 필요합니다.' });
        const { status = 'ALL', page = 1, limit = 20 } = req.query || {};
        const result = await supportService.getMyQnaList({ userId, status, page, limit });
        return res.status(200).json({ success: true, ...result });
    } catch (err) {
        return handleError(err, res, next);
    }
};

export const getMyQnaDetail = async (req, res, next) => {
    try {
        const userId = req.user?.userId;
        if (!userId) return res.status(401).json({ success: false, message: '로그인이 필요합니다.' });
        const inquiry = await supportService.getMyQnaDetail(userId, req.params.inquiryId);
        return res.status(200).json({ success: true, inquiry });
    } catch (err) {
        return handleError(err, res, next);
    }
};

export const createQna = async (req, res, next) => {
    try {
        const userId = req.user?.userId;
        if (!userId) return res.status(401).json({ success: false, message: '로그인이 필요합니다.' });
        const inquiry = await supportService.createQna(userId, req.body || {});
        return res.status(201).json({ success: true, inquiry });
    } catch (err) {
        return handleError(err, res, next);
    }
};

export const updateMyQna = async (req, res, next) => {
    try {
        const userId = req.user?.userId;
        if (!userId) return res.status(401).json({ success: false, message: '로그인이 필요합니다.' });
        const inquiry = await supportService.updateMyQna(userId, req.params.inquiryId, req.body || {});
        return res.status(200).json({ success: true, inquiry });
    } catch (err) {
        return handleError(err, res, next);
    }
};

export const deleteMyQna = async (req, res, next) => {
    try {
        const userId = req.user?.userId;
        if (!userId) return res.status(401).json({ success: false, message: '로그인이 필요합니다.' });
        const result = await supportService.deleteMyQna(userId, req.params.inquiryId);
        return res.status(200).json({ success: true, ...result });
    } catch (err) {
        return handleError(err, res, next);
    }
};

// ==================== Q&A (관리자) ====================

export const getAdminQnaList = async (req, res, next) => {
    try {
        const result = await supportService.getAdminQnaList(req.query || {});
        return res.status(200).json({ success: true, ...result });
    } catch (err) {
        return handleError(err, res, next);
    }
};

export const getAdminQnaDetail = async (req, res, next) => {
    try {
        const inquiry = await supportService.getAdminQnaDetail(req.params.inquiryId);
        return res.status(200).json({ success: true, inquiry });
    } catch (err) {
        return handleError(err, res, next);
    }
};

export const updateAdminQnaStatus = async (req, res, next) => {
    try {
        const ip = req.ip || req.headers['x-forwarded-for'] || null;
        const inquiry = await supportService.updateAdminQnaStatus(req.adminUser.id, req.params.inquiryId, req.body?.status, ip);
        return res.status(200).json({ success: true, inquiry });
    } catch (err) {
        return handleError(err, res, next);
    }
};

export const answerAdminQna = async (req, res, next) => {
    try {
        const ip = req.ip || req.headers['x-forwarded-for'] || null;
        const inquiry = await supportService.answerAdminQna(req.adminUser.id, req.params.inquiryId, req.body?.answer_content, ip);
        return res.status(200).json({ success: true, inquiry });
    } catch (err) {
        return handleError(err, res, next);
    }
};
