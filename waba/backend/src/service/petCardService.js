import * as petCardModel from '../models/petCardModel.js';

const HARD_BLOCK_KEYWORDS = [
    '추모', '사망', '안락사', '무지개다리', '별이 되', '별이되', '하늘나라',
    '장례', '사체', '학대', '실종', '유기', '응급수술', '위독', '출혈',
    '분쟁', '저격', '고발', '신고'
];

export const isTextHardBlockedForCard = (title = '', plainText = '') => {
    const combined = `${String(title || '')} ${String(plainText || '')}`.toLowerCase();
    return HARD_BLOCK_KEYWORDS.some((kw) => combined.includes(kw));
};

export const getMyPetCards = async (userId, query = {}) => {
    return await petCardModel.getMyPetCards(userId, query);
};

export const getPetCardById = async (cardId) => {
    const card = await petCardModel.getPetCardById(cardId);
    if (!card) {
        const err = new Error('CARD_NOT_FOUND');
        err.status = 404;
        throw err;
    }
    return card;
};

export const updatePetCardPet = async (cardId, userId, newPetId) => {
    if (!newPetId || !String(newPetId).trim()) {
        const err = new Error('반려동물 ID를 입력해주세요.');
        err.status = 400;
        throw err;
    }
    return await petCardModel.updatePetCardPet(cardId, userId, String(newPetId).trim());
};

export const deletePetCard = async (cardId, userId) => {
    return await petCardModel.deletePetCard(cardId, userId);
};
