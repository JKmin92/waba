import * as petCardService from '../service/petCardService.js';

const handleError = (err, res, next) => {
    if (err.message === 'CARD_NOT_FOUND') {
        return res.status(404).json({ success: false, message: '포토카드를 찾을 수 없습니다.' });
    }
    if (err.message === 'CARD_FORBIDDEN') {
        return res.status(403).json({ success: false, message: '본인의 포토카드만 수정/삭제할 수 있습니다.' });
    }
    if (err.message === 'PET_NOT_FOUND') {
        return res.status(404).json({ success: false, message: '등록된 반려동물을 찾을 수 없습니다.' });
    }
    if (err.status) {
        return res.status(err.status).json({ success: false, message: err.message });
    }
    return next(err);
};

export const getMyPetCards = async (req, res, next) => {
    try {
        const userId = req.user?.userId;
        if (!userId) return res.status(401).json({ success: false, message: '로그인이 필요합니다.' });
        const { petId = '', grade = 'ALL' } = req.query || {};
        const result = await petCardService.getMyPetCards(userId, { petId, grade });
        return res.status(200).json({ success: true, ...result });
    } catch (err) {
        return handleError(err, res, next);
    }
};

export const getPetCardById = async (req, res, next) => {
    try {
        const card = await petCardService.getPetCardById(req.params.cardId);
        return res.status(200).json({ success: true, card });
    } catch (err) {
        return handleError(err, res, next);
    }
};

export const updatePetCardPet = async (req, res, next) => {
    try {
        const userId = req.user?.userId;
        if (!userId) return res.status(401).json({ success: false, message: '로그인이 필요합니다.' });
        const card = await petCardService.updatePetCardPet(req.params.cardId, userId, req.body?.pet_id);
        return res.status(200).json({ success: true, card });
    } catch (err) {
        return handleError(err, res, next);
    }
};

export const deletePetCard = async (req, res, next) => {
    try {
        const userId = req.user?.userId;
        if (!userId) return res.status(401).json({ success: false, message: '로그인이 필요합니다.' });
        const result = await petCardService.deletePetCard(req.params.cardId, userId);
        return res.status(200).json({ success: true, ...result });
    } catch (err) {
        return handleError(err, res, next);
    }
};
