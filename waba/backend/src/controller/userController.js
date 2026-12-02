import * as userService from '../service/userService.js';

export const checkNickname = async (req, res, next) => {
    try {
        const nickname = req.query.nickname;
        if (!nickname) {
            return res.status(400).json({ message: '닉네임을 입력해주세요.' });
        }
        const count = await userService.checkNickname(nickname);
        const isAvailable = count === 0;
        return res.status(200).json({ isAvailable, count });
    } catch (e) {
        next(e);
    }
};

export const checkEmail = async (req, res, next) => {
    try {
        const email = req.query.email;
        if (!email) {
            return res.status(400).json({ message: '이메일을 입력해주세요.' });
        }
        const exists = await userService.checkEmail(email);
        return res.status(200).json({ isAvailable: !exists });
    } catch (e) {
        next(e);
    }
};

export const joinUser = async (req, res, next) => {
    try {
        const data = req.body;
        const clientIp = req.headers['x-forwarded-for'] || req.socket.remoteAddress;
        const result = await userService.joinUser(data, clientIp);
        return res.status(201).json(result);
    } catch (e) {
        if (e.message === 'ALREADY_EXIST_EMAIL') {
            return res.status(409).json({ message: '이미 가입된 이메일 주소입니다.' });
        }
        if (e.message === 'EMAIL_REGISTERED_WITH_SOCIAL') {
            return res.status(409).json({ message: '이미 소셜 계정(구글/카카오/네이버 등)으로 등록된 이메일입니다. 해당 소셜 로그인으로 접속해 주세요.' });
        }
        if (e.message === 'ALREADY_EXIST_NICKNAME') {
            return res.status(409).json({ message: '이미 사용 중인 닉네임입니다.' });
        }
        if (e.status) {
            return res.status(e.status).json({ success: false, code: e.code, message: e.message });
        }
        next(e);
    }
};

export const sendSignupEmailOtp = async (req, res, next) => {
    try {
        const { email } = req.body || {};
        const result = await userService.sendSignupEmailOtp(email);
        return res.status(200).json(result);
    } catch (e) {
        if (e.status) {
            return res.status(e.status).json({
                success: false,
                code: e.code,
                message: e.message,
                ...(e.retryAfter !== undefined ? { retryAfter: e.retryAfter } : {}),
            });
        }
        next(e);
    }
};

export const verifySignupEmailOtp = async (req, res, next) => {
    try {
        const { email, code } = req.body || {};
        const result = await userService.verifySignupEmailOtp(email, code);
        return res.status(200).json(result);
    } catch (e) {
        if (e.status) {
            return res.status(e.status).json({
                success: false,
                code: e.code,
                message: e.message,
                ...(e.remainingAttempts !== undefined ? { remainingAttempts: e.remainingAttempts } : {}),
            });
        }
        next(e);
    }
};

export const changePassword = async (req, res, next) => {
    try {
        const userId = req.user?.userId;
        if (!userId) {
            return res.status(401).json({ success: false, message: '로그인이 필요한 서비스입니다.' });
        }
        const { currentPassword, newPassword } = req.body || {};
        const result = await userService.changeUserPassword(userId, { currentPassword, newPassword });
        return res.status(200).json({ success: true, ...result });
    } catch (e) {
        if (e.status) {
            return res.status(e.status).json({ success: false, code: e.code, message: e.message });
        }
        next(e);
    }
};

export const loginUser = async (req, res, next) => {
    try {
        const { email, password, keepLogin } = req.body;
        if (!email || !password) {
            return res.status(400).json({ message: '이메일과 비밀번호를 모두 입력해주세요.' });
        }
        const clientIp = req.headers['x-forwarded-for'] || req.socket.remoteAddress;
        const result = await userService.loginUser({ email, password, keepLogin }, clientIp);
        return res.status(200).json(result);
    } catch (e) {
        if (e.message === 'INVALID_CREDENTIALS') {
            return res.status(401).json({ message: '이메일 또는 비밀번호가 일치하지 않습니다.' });
        }
        if (e.code === 'USER_WITHDRAWN') {
            return res.status(403).json({ success: false, code: e.code, message: e.message });
        }
        if (e.message === 'ACCOUNT_SUSPENDED') {
            return res.status(403).json({ message: '이용이 정지된 계정입니다. 고객센터에 문의해주세요.' });
        }
        next(e);
    }
};

export const getNotificationSetting = async (req, res, next) => {
    try {
        const userId = req.user?.userId;
        if (!userId) return res.status(401).json({ success: false, message: '로그인이 필요합니다.' });
        const notification_enabled = await userService.getNotificationSetting(userId);
        return res.status(200).json({ success: true, notification_enabled });
    } catch (e) {
        next(e);
    }
};

export const updateNotificationSetting = async (req, res, next) => {
    try {
        const userId = req.user?.userId;
        if (!userId) return res.status(401).json({ success: false, message: '로그인이 필요합니다.' });
        const { enabled } = req.body || {};
        const notification_enabled = await userService.updateNotificationSetting(userId, enabled);
        return res.status(200).json({ success: true, notification_enabled });
    } catch (e) {
        next(e);
    }
};

export const withdrawUser = async (req, res, next) => {
    try {
        const userId = req.user?.userId;
        if (!userId) {
            return res.status(401).json({ success: false, message: '로그인이 필요한 서비스입니다.' });
        }
        const { currentPassword, confirmText, deleteContent, reason } = req.body || {};
        const result = await userService.withdrawUser(userId, { currentPassword, confirmText, deleteContent, reason });
        return res.status(200).json({ success: true, ...result });
    } catch (e) {
        if (e.status) {
            return res.status(e.status).json({ success: false, code: e.code, message: e.message });
        }
        next(e);
    }
};

export const refreshToken = async (req, res, next) => {
    try {
        const result = await userService.refreshAccessToken(req.body?.refreshToken);
        return res.status(200).json(result);
    } catch (e) {
        if (e.message === 'INVALID_REFRESH_TOKEN') {
            return res.status(401).json({ message: '로그인이 만료되었습니다. 다시 로그인해주세요.' });
        }
        next(e);
    }
};

export const getUserPets = async (req, res, next) => {
    try {
        const userId = req.user?.userId;
        if (!userId) {
            return res.status(401).json({ success: false, message: '로그인이 필요한 서비스입니다.' });
        }
        const pets = await userService.getUserPets(userId);
        return res.status(200).json({ success: true, pets });
    } catch (e) {
        next(e);
    }
};

export const getUserProfile = async (req, res, next) => {
    try {
        const userId = req.user?.userId;
        if (!userId) {
            return res.status(401).json({ success: false, message: '로그인이 필요한 서비스입니다.' });
        }
        const profile = await userService.getUserProfile(userId);
        if (!profile) {
            return res.status(404).json({ success: false, message: '사용자를 찾을 수 없습니다.' });
        }
        return res.status(200).json({ success: true, profile });
    } catch (e) {
        next(e);
    }
};

export const updateUserProfile = async (req, res, next) => {
    try {
        const userId = req.user?.userId;
        if (!userId) {
            return res.status(401).json({ success: false, message: '로그인이 필요한 서비스입니다.' });
        }
        const file = req.file || null;
        const result = await userService.updateUserProfile(userId, req.body, file);
        return res.status(200).json({ success: true, ...result });
    } catch (e) {
        if (e.message === 'ALREADY_EXIST_NICKNAME') {
            return res.status(409).json({ success: false, message: '이미 사용 중인 닉네임입니다.' });
        }
        if (e.message && e.message.includes('최소 가로 150px')) {
            return res.status(400).json({ success: false, message: e.message });
        }
        next(e);
    }
};


export const createUserPet = async (req, res, next) => {
    try {
        const userId = req.user?.userId;
        if (!userId) {
            return res.status(401).json({ success: false, message: '로그인이 필요한 서비스입니다.' });
        }
        const file = req.file || null;
        const petData = {
            ...req.body,
            custom_species: req.body.custom_species,
            is_birth_estimated: req.body.is_birth_estimated
        };
        const result = await userService.createUserPet(userId, petData, file);
        return res.status(201).json({
            success: true,
            message: '반려동물이 성공적으로 등록되었습니다.',
            ...result
        });
    } catch (e) {
        if (e.message === 'PET_NAME_REQUIRED') {
            return res.status(400).json({ success: false, message: '반려동물 이름을 입력해주세요.' });
        }
        if (e.message && e.message.includes('최소 가로 150px')) {
            return res.status(400).json({ success: false, message: e.message });
        }
        next(e);
    }
};


export const updateUserPet = async (req, res, next) => {
    try {
        const userId = req.user?.userId;
        if (!userId) {
            return res.status(401).json({ success: false, message: '로그인이 필요한 서비스입니다.' });
        }
        const { petId } = req.params;
        const file = req.file || null;
        const petData = {
            ...req.body,
            custom_species: req.body.custom_species,
            is_birth_estimated: req.body.is_birth_estimated
        };
        const result = await userService.updateUserPet(userId, petId, petData, file);
        return res.status(200).json({
            success: true,
            message: '반려동물 정보가 수정되었습니다.',
            ...result
        });
    } catch (e) {
        if (e.message === 'PET_NOT_FOUND') {
            return res.status(404).json({ success: false, message: '반려동물 정보를 찾을 수 없습니다.' });
        }
        if (e.message === 'PET_NAME_REQUIRED') {
            return res.status(400).json({ success: false, message: '반려동물 이름을 입력해주세요.' });
        }
        if (e.message && e.message.includes('최소 가로 150px')) {
            return res.status(400).json({ success: false, message: e.message });
        }
        next(e);
    }
};

export const deleteUserPet = async (req, res, next) => {
    try {
        const userId = req.user?.userId;
        if (!userId) {
            return res.status(401).json({ success: false, message: '로그인이 필요한 서비스입니다.' });
        }
        const { petId } = req.params;
        const { password, confirm_name } = req.body || {};
        const result = await userService.deleteUserPet(userId, petId, { password, confirm_name });
        return res.status(200).json({
            success: true,
            ...result
        });
    } catch (e) {
        if (e.message === 'PET_NOT_FOUND') {
            return res.status(404).json({ success: false, message: '반려동물 정보를 찾을 수 없습니다.' });
        }
        if (e.message === 'INVALID_PASSWORD') {
            return res.status(401).json({ success: false, message: '비밀번호가 일치하지 않습니다.' });
        }
        if (e.message === 'INVALID_CONFIRM_NAME') {
            return res.status(400).json({ success: false, message: '반려동물의 이름이 일치하지 않습니다.' });
        }
        next(e);
    }
};

export const restoreUserPet = async (req, res, next) => {
    try {
        const userId = req.user?.userId;
        if (!userId) {
            return res.status(401).json({ success: false, message: '로그인이 필요한 서비스입니다.' });
        }
        const { petId } = req.params;
        const result = await userService.restoreUserPet(userId, petId);
        return res.status(200).json({
            success: true,
            ...result
        });
    } catch (e) {
        if (e.message === 'PET_NOT_FOUND') {
            return res.status(404).json({ success: false, message: '해당 반려동물 정보를 찾을 수 없습니다.' });
        }
        if (e.message === 'PET_NOT_DELETED') {
            return res.status(400).json({ success: false, message: '삭제된 상태가 아닌 반려동물입니다.' });
        }
        next(e);
    }
};

export const getUserHistories = async (req, res, next) => {
    try {
        const userId = req.user?.userId;
        if (!userId) {
            return res.status(401).json({ success: false, message: '로그인이 필요한 서비스입니다.' });
        }
        const { pet_id, pet_ids, unclassified, limit, offset } = req.query || {};
        const result = await userService.getUserHistories(userId, { pet_id, pet_ids, unclassified, limit, offset });
        return res.status(200).json({ success: true, ...result });
    } catch (e) {
        next(e);
    }
};

export const createUserHistory = async (req, res, next) => {
    try {
        const userId = req.user?.userId;
        if (!userId) {
            return res.status(401).json({ success: false, message: '로그인이 필요한 서비스입니다.' });
        }
        const history = await userService.createUserHistory(userId, req.body);
        return res.status(201).json({
            success: true,
            message: '히스토리가 성공적으로 등록되었습니다.',
            history
        });
    } catch (e) {
        if (e.message === 'PET_IDS_REQUIRED') {
            return res.status(400).json({ success: false, message: '최소 1마리 이상의 반려동물을 선택해주세요.' });
        }
        if (e.message === 'PET_NOT_FOUND') {
            return res.status(404).json({ success: false, message: '반려동물 정보를 찾을 수 없습니다.' });
        }
        if (e.message === 'EVENT_DATE_REQUIRED') {
            return res.status(400).json({ success: false, message: '날짜를 입력해주세요.' });
        }
        if (e.message === 'TITLE_REQUIRED') {
            return res.status(400).json({ success: false, message: '제목을 입력해주세요.' });
        }
        next(e);
    }
};

export const updateUserHistory = async (req, res, next) => {
    try {
        const userId = req.user?.userId;
        if (!userId) {
            return res.status(401).json({ success: false, message: '로그인이 필요한 서비스입니다.' });
        }
        const { historyId } = req.params;
        const history = await userService.updateUserHistory(userId, historyId, req.body);
        return res.status(200).json({
            success: true,
            message: '히스토리가 성공적으로 수정되었습니다.',
            history
        });
    } catch (e) {
        if (e.message === 'PET_IDS_REQUIRED') {
            return res.status(400).json({ success: false, message: '최소 1마리 이상의 반려동물을 선택해주세요.' });
        }
        if (e.message === 'PET_NOT_FOUND' || e.message === 'HISTORY_NOT_FOUND') {
            return res.status(404).json({ success: false, message: '해당 기록을 찾을 수 없습니다.' });
        }
        if (e.message === 'EVENT_DATE_REQUIRED') {
            return res.status(400).json({ success: false, message: '날짜를 입력해주세요.' });
        }
        if (e.message === 'TITLE_REQUIRED') {
            return res.status(400).json({ success: false, message: '제목을 입력해주세요.' });
        }
        next(e);
    }
};

export const deleteUserHistory = async (req, res, next) => {
    try {
        const userId = req.user?.userId;
        if (!userId) {
            return res.status(401).json({ success: false, message: '로그인이 필요한 서비스입니다.' });
        }
        const { historyId } = req.params;
        const result = await userService.deleteUserHistory(userId, historyId);
        return res.status(200).json({
            success: true,
            message: '히스토리가 삭제되었습니다.',
            ...result
        });
    } catch (e) {
        if (e.message === 'HISTORY_NOT_FOUND') {
            return res.status(404).json({ success: false, message: '해당 기록을 찾을 수 없습니다.' });
        }
        next(e);
    }
};

export const getPetHistories = async (req, res, next) => {
    try {
        const userId = req.user?.userId;
        if (!userId) {
            return res.status(401).json({ success: false, message: '로그인이 필요한 서비스입니다.' });
        }
        const { petId } = req.params;
        const histories = await userService.getPetHistories(userId, petId);
        return res.status(200).json({ success: true, histories });
    } catch (e) {
        if (e.message === 'PET_NOT_FOUND') {
            return res.status(404).json({ success: false, message: '반려동물 정보를 찾을 수 없습니다.' });
        }
        next(e);
    }
};

export const createPetHistory = async (req, res, next) => {
    try {
        const userId = req.user?.userId;
        if (!userId) {
            return res.status(401).json({ success: false, message: '로그인이 필요한 서비스입니다.' });
        }
        const { petId } = req.params;
        const history = await userService.createPetHistory(userId, petId, req.body);
        return res.status(201).json({
            success: true,
            message: '히스토리가 성공적으로 등록되었습니다.',
            history
        });
    } catch (e) {
        if (e.message === 'PET_NOT_FOUND') {
            return res.status(404).json({ success: false, message: '반려동물 정보를 찾을 수 없습니다.' });
        }
        if (e.message === 'EVENT_DATE_REQUIRED') {
            return res.status(400).json({ success: false, message: '날짜를 입력해주세요.' });
        }
        if (e.message === 'TITLE_REQUIRED') {
            return res.status(400).json({ success: false, message: '제목을 입력해주세요.' });
        }
        next(e);
    }
};

export const updatePetHistory = async (req, res, next) => {
    try {
        const userId = req.user?.userId;
        if (!userId) {
            return res.status(401).json({ success: false, message: '로그인이 필요한 서비스입니다.' });
        }
        const { petId, historyId } = req.params;
        const history = await userService.updatePetHistory(userId, petId, historyId, req.body);
        return res.status(200).json({
            success: true,
            message: '히스토리가 성공적으로 수정되었습니다.',
            history
        });
    } catch (e) {
        if (e.message === 'PET_NOT_FOUND' || e.message === 'HISTORY_NOT_FOUND') {
            return res.status(404).json({ success: false, message: '해당 기록을 찾을 수 없습니다.' });
        }
        if (e.message === 'EVENT_DATE_REQUIRED') {
            return res.status(400).json({ success: false, message: '날짜를 입력해주세요.' });
        }
        if (e.message === 'TITLE_REQUIRED') {
            return res.status(400).json({ success: false, message: '제목을 입력해주세요.' });
        }
        next(e);
    }
};

export const deletePetHistory = async (req, res, next) => {
    try {
        const userId = req.user?.userId;
        if (!userId) {
            return res.status(401).json({ success: false, message: '로그인이 필요한 서비스입니다.' });
        }
        const { petId, historyId } = req.params;
        const result = await userService.deletePetHistory(userId, petId, historyId);
        return res.status(200).json({
            success: true,
            message: '히스토리가 삭제되었습니다.',
            ...result
        });
    } catch (e) {
        if (e.message === 'PET_NOT_FOUND' || e.message === 'HISTORY_NOT_FOUND') {
            return res.status(404).json({ success: false, message: '해당 기록을 찾을 수 없습니다.' });
        }
        next(e);
    }
};

export const getPetJourneys = async (req, res, next) => {
    try {
        const userId = req.user?.userId;
        if (!userId) {
            return res.status(401).json({ success: false, message: '로그인이 필요한 서비스입니다.' });
        }
        const { petId } = req.params;
        const journeys = await userService.getPetJourneys(userId, petId);
        return res.status(200).json({
            success: true,
            journeys
        });
    } catch (e) {
        if (e.message === 'PET_NOT_FOUND') {
            return res.status(404).json({ success: false, message: '반려동물 정보를 찾을 수 없습니다.' });
        }
        next(e);
    }
};

export const createPetJourney = async (req, res, next) => {
    try {
        const userId = req.user?.userId;
        if (!userId) {
            return res.status(401).json({ success: false, message: '로그인이 필요한 서비스입니다.' });
        }
        const { petId } = req.params;
        const journey = await userService.createPetJourney(userId, petId, req.body);
        return res.status(201).json({
            success: true,
            message: '치료기 그룹이 성공적으로 등록되었습니다.',
            journey
        });
    } catch (e) {
        if (e.message === 'PET_NOT_FOUND') {
            return res.status(404).json({ success: false, message: '반려동물 정보를 찾을 수 없습니다.' });
        }
        if (e.message === 'TITLE_REQUIRED') {
            return res.status(400).json({ success: false, message: '제목을 입력해주세요.' });
        }
        next(e);
    }
};

export const updatePetJourney = async (req, res, next) => {
    try {
        const userId = req.user?.userId;
        if (!userId) {
            return res.status(401).json({ success: false, message: '로그인이 필요한 서비스입니다.' });
        }
        const { petId, journeyId } = req.params;
        const journey = await userService.updatePetJourney(userId, petId, journeyId, req.body);
        return res.status(200).json({
            success: true,
            message: '치료기 그룹이 성공적으로 수정되었습니다.',
            journey
        });
    } catch (e) {
        if (e.message === 'PET_NOT_FOUND' || e.message === 'JOURNEY_NOT_FOUND') {
            return res.status(404).json({ success: false, message: '해당 치료기 그룹을 찾을 수 없습니다.' });
        }
        if (e.message === 'TITLE_REQUIRED') {
            return res.status(400).json({ success: false, message: '제목을 입력해주세요.' });
        }
        next(e);
    }
};

export const deletePetJourney = async (req, res, next) => {
    try {
        const userId = req.user?.userId;
        if (!userId) {
            return res.status(401).json({ success: false, message: '로그인이 필요한 서비스입니다.' });
        }
        const { petId, journeyId } = req.params;
        const result = await userService.deletePetJourney(userId, petId, journeyId);
        return res.status(200).json({
            success: true,
            message: '치료기 그룹이 삭제되었습니다.',
            ...result
        });
    } catch (e) {
        if (e.message === 'PET_NOT_FOUND' || e.message === 'JOURNEY_NOT_FOUND') {
            return res.status(404).json({ success: false, message: '해당 치료기 그룹을 찾을 수 없습니다.' });
        }
        next(e);
    }
};

export const getUserSimplePosts = async (req, res, next) => {
    try {
        const userId = req.user?.userId;
        if (!userId) {
            return res.status(401).json({ success: false, message: '로그인이 필요한 서비스입니다.' });
        }
        const { page = 1, limit = 10, q = '' } = req.query;
        const result = await userService.getUserSimplePosts(userId, { page, limit, q });
        return res.status(200).json({
            success: true,
            ...result
        });
    } catch (e) {
        next(e);
    }
};

export const getPublicJourneyBySlug = async (req, res, next) => {
    try {
        const { slug } = req.params;
        const data = await userService.getPublicJourneyBySlug(slug);
        const mergedJourney = {
            ...data.journey,
            pet: data.pet,
            author: data.author,
            histories: data.histories
        };
        return res.status(200).json({
            success: true,
            journey: mergedJourney,
            ...mergedJourney
        });
    } catch (e) {
        if (e.message === 'JOURNEY_NOT_FOUND') {
            return res.status(404).json({ success: false, message: '존재하지 않는 케어 저니입니다.' });
        }
        if (e.message === 'JOURNEY_IS_PRIVATE') {
            return res.status(403).json({ success: false, message: '비공개된 케어 저니입니다.' });
        }
        if (e.message === 'SLUG_REQUIRED') {
            return res.status(400).json({ success: false, message: '잘못된 요청입니다.' });
        }
        next(e);
    }
};

const handleGeminiError = (e, res, next) => {
    if (e.message === 'GEMINI_API_KEY_MISSING' || e.message === 'GEMINI_AUTH_ERROR') {
        return res.status(503).json({
            success: false,
            code: e.message,
            message: 'AI 분석 서비스 설정이 완료되지 않았습니다.'
        });
    }
    if (e.message === 'GEMINI_QUOTA_EXCEEDED' || e.message === 'GEMINI_UNAVAILABLE' || e.message === 'GEMINI_TIMEOUT') {
        return res.status(e.status || 503).json({
            success: false,
            code: e.message,
            message: 'AI 분석 요청이 일시적으로 혼잡하거나 응답 시간이 초과되었습니다. 잠시 후 다시 시도해주세요.'
        });
    }
    if (e.message === 'GEMINI_EMPTY_RESPONSE' || e.message === 'GEMINI_REQUEST_FAILED') {
        return res.status(502).json({
            success: false,
            code: e.message,
            message: 'AI 건강 기록 추출 중 일시적인 오류가 발생했습니다.'
        });
    }
    return next(e);
};

export const extractHealthEvent = async (req, res, next) => {
    try {
        const userId = req.user?.userId;
        if (!userId) {
            return res.status(401).json({ success: false, message: '로그인이 필요한 서비스입니다.' });
        }

        const { title = '', content = '', pet_id = null } = req.body || {};
        const hasTitle = Boolean(String(title || '').trim());
        const hasContent = Array.isArray(content) ? content.length > 0 : Boolean(String(content || '').trim());

        if (!hasTitle && !hasContent) {
            return res.status(400).json({
                success: false,
                message: '분석할 게시글 제목 또는 본문을 입력해주세요.'
            });
        }

        const extracted = await userService.extractHealthEvent(userId, { title, content, pet_id });
        return res.status(200).json({
            success: true,
            extracted
        });
    } catch (e) {
        return handleGeminiError(e, res, next);
    }
};

export const getAutoJournalSetting = async (req, res, next) => {
    try {
        const userId = req.user?.userId;
        if (!userId) {
            return res.status(401).json({ success: false, message: '로그인이 필요한 서비스입니다.' });
        }
        const auto_journal_enabled = await userService.getAutoJournalSetting(userId);
        return res.status(200).json({
            success: true,
            auto_journal_enabled
        });
    } catch (e) {
        next(e);
    }
};

export const updateAutoJournalSetting = async (req, res, next) => {
    try {
        const userId = req.user?.userId;
        if (!userId) {
            return res.status(401).json({ success: false, message: '로그인이 필요한 서비스입니다.' });
        }
        const { enabled } = req.body || {};
        if (enabled === undefined) {
            return res.status(400).json({ success: false, message: 'enabled 값을 전달해주세요.' });
        }
        const auto_journal_enabled = await userService.updateAutoJournalSetting(userId, enabled);
        return res.status(200).json({
            success: true,
            auto_journal_enabled
        });
    } catch (e) {
        next(e);
    }
};

export const disconnectSocialIdentity = async (req, res, next) => {
    try {
        const userId = req.user?.userId;
        if (!userId) {
            return res.status(401).json({ success: false, message: '로그인이 필요한 서비스입니다.' });
        }
        const { provider } = req.params;
        const identities = await userService.disconnectSocialIdentity(userId, provider);
        return res.status(200).json({
            success: true,
            identities
        });
    } catch (e) {
        if (e.status) {
            return res.status(e.status).json({ success: false, code: e.code, message: e.message });
        }
        next(e);
    }
};

export const getKakaoAuthorizeUrl = async (req, res, next) => {
    try {
        const { mode, returnTo, origin } = req.query || {};
        const result = userService.createKakaoAuthorizeUrl({ mode, returnTo, origin });
        return res.status(200).json({ success: true, ...result });
    } catch (e) {
        if (e.status) {
            return res.status(e.status).json({ success: false, code: e.code, message: e.message });
        }
        next(e);
    }
};

export const handleKakaoLoginCallback = async (req, res, next) => {
    try {
        const { code, state } = req.body || {};
        const clientIp = req.headers['x-forwarded-for'] || req.socket.remoteAddress;
        const result = await userService.handleKakaoLoginCallback({ code, state, clientIp });
        return res.status(200).json({ success: true, ...result });
    } catch (e) {
        if (e.status) {
            return res.status(e.status).json({ success: false, code: e.code, message: e.message });
        }
        next(e);
    }
};

export const completeSocialSignup = async (req, res, next) => {
    try {
        const { signupToken, nickname, email, agreeMarketing } = req.body || {};
        const clientIp = req.headers['x-forwarded-for'] || req.socket.remoteAddress;
        const result = await userService.completeSocialSignup({
            signupToken,
            nickname,
            email,
            agreeMarketing,
            clientIp,
        });
        return res.status(201).json({ success: true, ...result });
    } catch (e) {
        if (e.status) {
            return res.status(e.status).json({ success: false, code: e.code, message: e.message });
        }
        next(e);
    }
};

export const handleKakaoLinkCallback = async (req, res, next) => {
    try {
        const userId = req.user?.userId;
        if (!userId) {
            return res.status(401).json({ success: false, message: '로그인이 필요한 서비스입니다.' });
        }
        const { code, state } = req.body || {};
        const result = await userService.handleKakaoLinkCallback({ userId, code, state });
        return res.status(200).json(result);
    } catch (e) {
        if (e.status) {
            return res.status(e.status).json({ success: false, code: e.code, message: e.message });
        }
        next(e);
    }
};

export const getNaverAuthorizeUrl = async (req, res, next) => {
    try {
        const { mode, returnTo, origin } = req.query || {};
        const result = userService.createNaverAuthorizeUrl({ mode, returnTo, origin });
        return res.status(200).json({ success: true, ...result });
    } catch (e) {
        if (e.status) {
            return res.status(e.status).json({ success: false, code: e.code, message: e.message });
        }
        next(e);
    }
};

export const handleNaverLoginCallback = async (req, res, next) => {
    try {
        const { code, state } = req.body || {};
        const clientIp = req.headers['x-forwarded-for'] || req.socket.remoteAddress;
        const result = await userService.handleNaverLoginCallback({ code, state, clientIp });
        return res.status(200).json({ success: true, ...result });
    } catch (e) {
        if (e.status) {
            return res.status(e.status).json({ success: false, code: e.code, message: e.message });
        }
        next(e);
    }
};

export const handleNaverLinkCallback = async (req, res, next) => {
    try {
        const userId = req.user?.userId;
        if (!userId) {
            return res.status(401).json({ success: false, message: '로그인이 필요한 서비스입니다.' });
        }
        const { code, state } = req.body || {};
        const result = await userService.handleNaverLinkCallback({ userId, code, state });
        return res.status(200).json(result);
    } catch (e) {
        if (e.status) {
            return res.status(e.status).json({ success: false, code: e.code, message: e.message });
        }
        next(e);
    }
};

export const getGoogleAuthorizeUrl = async (req, res, next) => {
    try {
        const { mode, returnTo, origin } = req.query || {};
        const result = userService.createGoogleAuthorizeUrl({ mode, returnTo, origin });
        return res.status(200).json({ success: true, ...result });
    } catch (e) {
        if (e.status) {
            return res.status(e.status).json({ success: false, code: e.code, message: e.message });
        }
        next(e);
    }
};

export const handleGoogleLoginCallback = async (req, res, next) => {
    try {
        const { code, state } = req.body || {};
        const clientIp = req.headers['x-forwarded-for'] || req.socket.remoteAddress;
        const result = await userService.handleGoogleLoginCallback({ code, state, clientIp });
        return res.status(200).json({ success: true, ...result });
    } catch (e) {
        if (e.status) {
            return res.status(e.status).json({ success: false, code: e.code, message: e.message });
        }
        next(e);
    }
};

export const handleGoogleLinkCallback = async (req, res, next) => {
    try {
        const userId = req.user?.userId;
        if (!userId) {
            return res.status(401).json({ success: false, message: '로그인이 필요한 서비스입니다.' });
        }
        const { code, state } = req.body || {};
        const result = await userService.handleGoogleLinkCallback({ userId, code, state });
        return res.status(200).json(result);
    } catch (e) {
        if (e.status) {
            return res.status(e.status).json({ success: false, code: e.code, message: e.message });
        }
        next(e);
    }
};

export const sendPasswordResetOtp = async (req, res, next) => {
    try {
        const { email } = req.body || {};
        const result = await userService.sendPasswordResetOtp(email);
        return res.status(200).json(result);
    } catch (e) {
        if (e.status) {
            return res.status(e.status).json({
                success: false,
                code: e.code,
                message: e.message,
                ...(e.retryAfter !== undefined ? { retryAfter: e.retryAfter } : {}),
            });
        }
        next(e);
    }
};

export const verifyPasswordResetOtp = async (req, res, next) => {
    try {
        const { email, code } = req.body || {};
        const result = await userService.verifyPasswordResetOtp(email, code);
        return res.status(200).json(result);
    } catch (e) {
        if (e.status) {
            return res.status(e.status).json({
                success: false,
                code: e.code,
                message: e.message,
                ...(e.remainingAttempts !== undefined ? { remainingAttempts: e.remainingAttempts } : {}),
            });
        }
        next(e);
    }
};

export const confirmPasswordReset = async (req, res, next) => {
    try {
        const { email, resetToken, newPassword } = req.body || {};
        const result = await userService.confirmPasswordReset({ email, resetToken, newPassword });
        return res.status(200).json(result);
    } catch (e) {
        if (e.status) {
            return res.status(e.status).json({ success: false, code: e.code, message: e.message });
        }
        next(e);
    }
};
