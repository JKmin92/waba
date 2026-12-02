import * as userModel from '../models/userModel.js';
import crypto from 'crypto';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { generateUserId, generateIdentityId, generatePetId } from '../../utils/simpleUtils.js';
import { processAndSaveProfileImage, deleteProfileImageFile, processAndSavePetAvatar } from '../../utils/imageUtils.js';
import { extractPetHealthEvent } from './geminiService.js';
import { validatePasswordPolicy } from '../../utils/passwordUtils.js';
import { sendSignupOtpEmail, sendPasswordResetOtpEmail } from '../../utils/emailUtils.js';
import { buildKakaoAuthorizeUrl, exchangeKakaoCodeForProfile, getKakaoConfig } from '../../utils/kakaoOAuth.js';
import { buildNaverAuthorizeUrl, exchangeNaverCodeForProfile, getNaverConfig } from '../../utils/naverOAuth.js';
import { buildGoogleAuthorizeUrl, exchangeGoogleCodeForProfile, getGoogleConfig } from '../../utils/googleOAuth.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const OTP_TTL_SECONDS = 300;
const OTP_COOLDOWN_SECONDS = 60;
const OTP_HOURLY_LIMIT = 10;
const OTP_MAX_ATTEMPTS = 5;
const OTP_VERIFY_TOKEN_TTL_MINUTES = 15;

const getOtpSecret = () => process.env.ACCESS_TOKEN_SECRET || 'wabalog_otp_secret';

const hashOtpCode = (email, code) =>
    crypto.createHmac('sha256', getOtpSecret()).update(`otp:${email}:${code}`).digest('hex');

const hashVerificationToken = (token) =>
    crypto.createHmac('sha256', getOtpSecret()).update(`verify:${token}`).digest('hex');

const safeHexEqual = (a, b) => {
    if (typeof a !== 'string' || typeof b !== 'string' || a.length === 0 || a.length !== b.length) {
        return false;
    }
    try {
        const bufA = Buffer.from(a, 'hex');
        const bufB = Buffer.from(b, 'hex');
        return bufA.length > 0 && bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
    } catch {
        return false;
    }
};

export const changeUserPassword = async (userId, { currentPassword, newPassword } = {}) => {
    const profile = await userModel.getUserProfile(userId);
    if (!profile) {
        const error = new Error('사용자를 찾을 수 없습니다.');
        error.status = 404;
        error.code = 'USER_NOT_FOUND';
        throw error;
    }

    const currentHash = await userModel.getUserPasswordHash(userId);
    if (!currentHash) {
        const error = new Error('소셜 로그인 전용 계정은 비밀번호를 변경할 수 없습니다.');
        error.status = 400;
        error.code = 'SOCIAL_ONLY_ACCOUNT';
        throw error;
    }

    if (!currentPassword) {
        const error = new Error('현재 비밀번호를 입력해주세요.');
        error.status = 400;
        error.code = 'CURRENT_PASSWORD_REQUIRED';
        throw error;
    }

    const matches = await bcrypt.compare(String(currentPassword), currentHash);
    if (!matches) {
        const error = new Error('현재 비밀번호가 일치하지 않습니다.');
        error.status = 400;
        error.code = 'INVALID_CURRENT_PASSWORD';
        throw error;
    }

    const pwValidation = validatePasswordPolicy(newPassword, profile.email);
    if (!pwValidation.valid) {
        const error = new Error(pwValidation.message);
        error.status = 400;
        error.code = pwValidation.code;
        throw error;
    }

    const isSame = await bcrypt.compare(String(newPassword), currentHash);
    if (isSame) {
        const error = new Error('새 비밀번호는 현재 비밀번호와 다르게 입력해주세요.');
        error.status = 400;
        error.code = 'SAME_AS_CURRENT_PASSWORD';
        throw error;
    }

    const newHash = await bcrypt.hash(String(newPassword), 12);
    await userModel.updateLocalPasswordHash(userId, newHash);

    return { message: '비밀번호가 성공적으로 변경되었습니다.' };
};

export const getNotificationSetting = async (userId) => {
    return await userModel.getNotificationSetting(userId);
};

export const updateNotificationSetting = async (userId, enabled) => {
    return await userModel.updateNotificationSetting(userId, Boolean(enabled));
};

export const withdrawUser = async (userId, { currentPassword, confirmText, deleteContent = false, reason = null } = {}) => {
    const user = await userModel.getUserForWithdraw(userId);
    if (!user) {
        const error = new Error('사용자를 찾을 수 없습니다.');
        error.status = 404;
        error.code = 'USER_NOT_FOUND';
        throw error;
    }
    if (String(user.role || '').toUpperCase() === 'ADMIN') {
        const error = new Error('관리자 계정은 직접 탈퇴할 수 없습니다.');
        error.status = 403;
        error.code = 'ADMIN_CANNOT_WITHDRAW';
        throw error;
    }
    if (user.status === 'WITHDRAWN') {
        const error = new Error('이미 탈퇴 처리된 계정입니다.');
        error.status = 400;
        error.code = 'ALREADY_WITHDRAWN';
        throw error;
    }

    if (user.has_local_password) {
        const currentHash = await userModel.getUserPasswordHash(userId);
        if (!currentPassword || !currentHash) {
            const error = new Error('현재 비밀번호가 일치하지 않습니다.');
            error.status = 400;
            error.code = 'INVALID_CURRENT_PASSWORD';
            throw error;
        }
        const matches = await bcrypt.compare(String(currentPassword), currentHash);
        if (!matches) {
            const error = new Error('현재 비밀번호가 일치하지 않습니다.');
            error.status = 400;
            error.code = 'INVALID_CURRENT_PASSWORD';
            throw error;
        }
    } else {
        if (String(confirmText || '').trim() !== '탈퇴합니다') {
            const error = new Error('"탈퇴합니다"를 정확히 입력해주세요.');
            error.status = 400;
            error.code = 'INVALID_CONFIRM_TEXT';
            throw error;
        }
    }

    const { withdrawn_at } = await userModel.markUserWithdrawn(userId, {
        deleteContent: Boolean(deleteContent),
        reason: reason ? String(reason).trim().slice(0, 255) : null
    });

    return {
        message: '회원 탈퇴가 완료되었습니다. 30일 이내 복구 신청이 가능합니다.',
        withdrawn_at
    };
};

export const checkNickname = async (nickname) => {
    return await userModel.checkNickname(nickname);
};

export const checkEmail = async (email) => {
    const normalizedEmail = String(email || '').toLowerCase().trim();
    return await userModel.checkEmail(normalizedEmail);
};

const issueAndSendEmailOtp = async (normalizedEmail, purpose, sendMailFn) => {
    const latest = await userModel.getLatestEmailOtp(normalizedEmail, purpose);
    if (latest && Number(latest.elapsed_seconds) < OTP_COOLDOWN_SECONDS) {
        const retryAfter = Math.max(1, OTP_COOLDOWN_SECONDS - Number(latest.elapsed_seconds));
        const error = new Error(`인증번호는 ${retryAfter}초 후에 다시 요청할 수 있습니다.`);
        error.status = 429;
        error.code = 'OTP_COOLDOWN';
        error.retryAfter = retryAfter;
        throw error;
    }

    const hourlyCount = await userModel.countRecentEmailOtps(normalizedEmail, purpose, 60);
    if (hourlyCount >= OTP_HOURLY_LIMIT) {
        const error = new Error('인증번호 요청 횟수가 너무 많습니다. 잠시 후 다시 시도해주세요.');
        error.status = 429;
        error.code = 'OTP_RATE_LIMITED';
        throw error;
    }

    userModel.cleanupOldEmailOtps().catch(() => {});

    const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
    const codeHash = hashOtpCode(normalizedEmail, code);
    const otpId = await userModel.createEmailOtp({
        email: normalizedEmail,
        purpose,
        codeHash,
        ttlSeconds: OTP_TTL_SECONDS,
    });

    try {
        await sendMailFn({
            to: normalizedEmail,
            code,
            expiresMinutes: Math.floor(OTP_TTL_SECONDS / 60),
        });
    } catch (mailError) {
        await userModel.deleteEmailOtpById(otpId).catch(() => {});
        console.error(`[Email OTP:${purpose}] 메일 발송 실패:`, mailError?.message || mailError);
        const error = new Error('인증 메일 발송에 실패했습니다. 잠시 후 다시 시도해주세요.');
        error.status = 500;
        error.code = 'EMAIL_SEND_FAILED';
        throw error;
    }

    return {
        expiresIn: OTP_TTL_SECONDS,
        cooldownSeconds: OTP_COOLDOWN_SECONDS,
    };
};

const verifyEmailOtpForPurpose = async (email, code, purpose) => {
    const normalizedEmail = String(email || '').toLowerCase().trim();
    if (!EMAIL_REGEX.test(normalizedEmail)) {
        const error = new Error('올바른 이메일 주소를 입력해주세요.');
        error.status = 400;
        error.code = 'INVALID_EMAIL';
        throw error;
    }

    const cleanCode = String(code || '').trim();
    if (!/^\d{6}$/.test(cleanCode)) {
        const error = new Error('6자리 숫자 인증번호를 입력해주세요.');
        error.status = 400;
        error.code = 'INVALID_OTP_FORMAT';
        throw error;
    }

    const latest = await userModel.getLatestEmailOtp(normalizedEmail, purpose);
    if (!latest || latest.used_at) {
        const error = new Error('인증번호를 먼저 요청해주세요.');
        error.status = 400;
        error.code = 'OTP_NOT_FOUND';
        throw error;
    }

    if (latest.verified_at) {
        const error = new Error('이미 인증이 완료된 번호입니다.');
        error.status = 400;
        error.code = 'OTP_ALREADY_VERIFIED';
        throw error;
    }

    if (latest.is_expired) {
        const error = new Error('인증번호가 만료되었습니다. 재발송 후 다시 입력해주세요.');
        error.status = 400;
        error.code = 'OTP_EXPIRED';
        throw error;
    }

    if (Number(latest.attempts) >= OTP_MAX_ATTEMPTS) {
        const error = new Error('인증 시도 횟수를 초과했습니다. 인증번호를 다시 요청해주세요.');
        error.status = 400;
        error.code = 'OTP_MAX_ATTEMPTS';
        throw error;
    }

    const expectedHash = hashOtpCode(normalizedEmail, cleanCode);
    if (!safeHexEqual(expectedHash, latest.code_hash)) {
        await userModel.incrementEmailOtpAttempts(latest.id);
        const remainingAttempts = Math.max(0, OTP_MAX_ATTEMPTS - (Number(latest.attempts) + 1));
        const message =
            remainingAttempts > 0
                ? `인증번호가 일치하지 않습니다. (남은 시도 ${remainingAttempts}회)`
                : '인증 시도 횟수를 초과했습니다. 인증번호를 다시 요청해주세요.';
        const error = new Error(message);
        error.status = 400;
        error.code = 'OTP_MISMATCH';
        error.remainingAttempts = remainingAttempts;
        throw error;
    }

    const verificationToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = hashVerificationToken(verificationToken);
    await userModel.markEmailOtpVerified(latest.id, tokenHash, OTP_VERIFY_TOKEN_TTL_MINUTES);

    return {
        verificationToken,
        expiresIn: OTP_VERIFY_TOKEN_TTL_MINUTES * 60,
    };
};

export const sendSignupEmailOtp = async (email) => {
    const normalizedEmail = String(email || '').toLowerCase().trim();
    if (!EMAIL_REGEX.test(normalizedEmail)) {
        const error = new Error('올바른 이메일 주소를 입력해주세요.');
        error.status = 400;
        error.code = 'INVALID_EMAIL';
        throw error;
    }

    // 1. 일반(LOCAL) 계정 중복 및 탈퇴 유예 기간 확인 (소셜 계정은 독립 취급)
    let existingLocalUser = await userModel.findLocalUserByEmail(normalizedEmail);
    if (existingLocalUser && existingLocalUser.status === 'WITHDRAWN') {
        const withdrawnAtMs = existingLocalUser.withdrawn_at ? new Date(existingLocalUser.withdrawn_at).getTime() : 0;
        const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
        if (!existingLocalUser.withdrawn_purged_at && withdrawnAtMs && (Date.now() - withdrawnAtMs) < thirtyDaysMs) {
            const error = new Error('탈퇴 후 30일 이내에는 동일 이메일로 재가입할 수 없습니다.');
            error.status = 409;
            error.code = 'WITHDRAWN_REJOIN_BLOCKED';
            throw error;
        }
        if (!existingLocalUser.withdrawn_purged_at) {
            await userModel.purgeSingleWithdrawnUser(existingLocalUser.id);
        }
        existingLocalUser = null;
    }
    if (existingLocalUser) {
        const error = new Error('이미 가입된 이메일 주소입니다.');
        error.status = 409;
        error.code = 'ALREADY_EXIST_EMAIL';
        throw error;
    }

    const meta = await issueAndSendEmailOtp(normalizedEmail, 'SIGNUP', sendSignupOtpEmail);
    return {
        success: true,
        message: '인증번호가 이메일로 발송되었습니다.',
        ...meta,
    };
};

export const verifySignupEmailOtp = async (email, code) => {
    const result = await verifyEmailOtpForPurpose(email, code, 'SIGNUP');
    return {
        success: true,
        verified: true,
        ...result,
        message: '이메일 인증이 완료되었습니다.',
    };
};

export const sendPasswordResetOtp = async (email) => {
    const normalizedEmail = String(email || '').toLowerCase().trim();
    if (!EMAIL_REGEX.test(normalizedEmail)) {
        const error = new Error('올바른 이메일 주소를 입력해주세요.');
        error.status = 400;
        error.code = 'INVALID_EMAIL';
        throw error;
    }

    let localUser = await userModel.findLocalUserByEmail(normalizedEmail);
    if (localUser && localUser.status === 'WITHDRAWN') {
        const withdrawnAtMs = localUser.withdrawn_at ? new Date(localUser.withdrawn_at).getTime() : 0;
        const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
        if (!localUser.withdrawn_purged_at && withdrawnAtMs && (Date.now() - withdrawnAtMs) < thirtyDaysMs) {
            const error = new Error('탈퇴 처리된 계정입니다. 30일 이내 고객센터를 통해 복구 신청이 가능합니다.');
            error.status = 403;
            error.code = 'USER_WITHDRAWN';
            throw error;
        }
        if (!localUser.withdrawn_purged_at) {
            await userModel.purgeSingleWithdrawnUser(localUser.id);
        }
        localUser = null;
    }

    if (localUser) {
        if (localUser.status !== 'ACTIVE') {
            const error = new Error('정지되었거나 이용할 수 없는 계정입니다.');
            error.status = 403;
            error.code = 'ACCOUNT_SUSPENDED';
            throw error;
        }

        const meta = await issueAndSendEmailOtp(
            normalizedEmail,
            'PASSWORD_RESET',
            sendPasswordResetOtpEmail
        );
        return {
            success: true,
            status: 'OTP_SENT',
            email: normalizedEmail,
            ...meta,
            message: '비밀번호 재설정 인증번호가 이메일로 발송되었습니다.',
        };
    }

    // 일반 회원이 없는 경우 동일 이메일로 가입/연결된 소셜 계정 안내
    const providers = await userModel.findSocialProvidersByEmail(normalizedEmail);
    if (providers.length > 0) {
        return {
            success: true,
            status: 'SOCIAL_ONLY',
            email: normalizedEmail,
            providers,
            message: '간편 로그인으로 가입된 계정입니다. 아래 연결된 채널로 로그인해주세요.',
        };
    }

    const error = new Error('가입된 이메일을 찾을 수 없습니다. 이메일 주소를 다시 확인해주세요.');
    error.status = 404;
    error.code = 'ACCOUNT_NOT_FOUND';
    throw error;
};

export const verifyPasswordResetOtp = async (email, code) => {
    const result = await verifyEmailOtpForPurpose(email, code, 'PASSWORD_RESET');
    return {
        success: true,
        verified: true,
        resetToken: result.verificationToken,
        expiresIn: result.expiresIn,
        message: '이메일 인증이 완료되었습니다. 새 비밀번호를 입력해주세요.',
    };
};

export const confirmPasswordReset = async ({ email, resetToken, newPassword } = {}) => {
    const normalizedEmail = String(email || '').toLowerCase().trim();
    if (!EMAIL_REGEX.test(normalizedEmail)) {
        const error = new Error('올바른 이메일 주소를 입력해주세요.');
        error.status = 400;
        error.code = 'INVALID_EMAIL';
        throw error;
    }

    const cleanToken = String(resetToken || '').trim();
    const verifiedOtp = cleanToken
        ? await userModel.findValidVerifiedEmailOtp(
              normalizedEmail,
              hashVerificationToken(cleanToken),
              'PASSWORD_RESET'
          )
        : null;
    if (!verifiedOtp) {
        const error = new Error('이메일 인증이 만료되었거나 유효하지 않습니다. 다시 인증해주세요.');
        error.status = 400;
        error.code = 'RESET_TOKEN_INVALID';
        throw error;
    }

    const localUser = await userModel.findLocalUserByEmail(normalizedEmail);
    if (!localUser || localUser.status !== 'ACTIVE') {
        const error = new Error('비밀번호를 재설정할 수 있는 일반 회원 계정을 찾을 수 없습니다.');
        error.status = 404;
        error.code = 'ACCOUNT_NOT_FOUND';
        throw error;
    }

    const pwValidation = validatePasswordPolicy(newPassword, normalizedEmail);
    if (!pwValidation.valid) {
        const error = new Error(pwValidation.message);
        error.status = 400;
        error.code = pwValidation.code;
        throw error;
    }

    const currentHash = await userModel.getUserPasswordHash(localUser.id);
    if (currentHash && (await bcrypt.compare(String(newPassword), currentHash))) {
        const error = new Error('새 비밀번호는 현재 비밀번호와 다르게 입력해주세요.');
        error.status = 400;
        error.code = 'SAME_AS_CURRENT_PASSWORD';
        throw error;
    }

    const newHash = await bcrypt.hash(String(newPassword), 12);
    await userModel.updateLocalPasswordHash(localUser.id, newHash);
    await userModel.clearUserRefreshToken(localUser.id);
    await userModel.markEmailOtpUsed(verifiedOtp.id);

    return {
        success: true,
        message: '비밀번호가 성공적으로 재설정되었습니다. 새 비밀번호로 로그인해주세요.',
    };
};

export const joinUser = async (userData, clientIp = null) => {
    const { email, password, nickname, agreeMarketing, emailVerificationToken } = userData;
    const normalizedEmail = String(email || '').toLowerCase().trim();

    if (!EMAIL_REGEX.test(normalizedEmail)) {
        const error = new Error('올바른 이메일 주소를 입력해주세요.');
        error.status = 400;
        error.code = 'INVALID_EMAIL';
        throw error;
    }

    const cleanToken = String(emailVerificationToken || '').trim();
    const verifiedOtp = cleanToken
        ? await userModel.findValidVerifiedEmailOtp(
              normalizedEmail,
              hashVerificationToken(cleanToken),
              'SIGNUP'
          )
        : null;
    if (!verifiedOtp) {
        const error = new Error('이메일 인증을 완료한 후 가입을 진행해주세요.');
        error.status = 400;
        error.code = 'EMAIL_VERIFICATION_REQUIRED';
        throw error;
    }

    const pwValidation = validatePasswordPolicy(password, normalizedEmail);
    if (!pwValidation.valid) {
        const error = new Error(pwValidation.message);
        error.status = 400;
        error.code = pwValidation.code;
        throw error;
    }

    // 1. 일반(LOCAL) 이메일 중복 및 탈퇴 유예 검사 (소셜 계정은 독립 취급)
    let existingLocalUser = await userModel.findLocalUserByEmail(normalizedEmail);
    if (existingLocalUser && existingLocalUser.status === 'WITHDRAWN') {
        const withdrawnAtMs = existingLocalUser.withdrawn_at ? new Date(existingLocalUser.withdrawn_at).getTime() : 0;
        const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
        if (!existingLocalUser.withdrawn_purged_at && withdrawnAtMs && (Date.now() - withdrawnAtMs) < thirtyDaysMs) {
            const error = new Error('탈퇴 후 30일 이내에는 동일 이메일로 재가입할 수 없습니다.');
            error.status = 409;
            error.code = 'WITHDRAWN_REJOIN_BLOCKED';
            throw error;
        }
        if (!existingLocalUser.withdrawn_purged_at) {
            await userModel.purgeSingleWithdrawnUser(existingLocalUser.id);
        }
        existingLocalUser = null;
    }
    if (existingLocalUser) {
        const error = new Error('ALREADY_EXIST_EMAIL');
        error.status = 409;
        throw error;
    }

    // 2. 닉네임 중복 체크
    const nicknameCount = await userModel.checkNickname(nickname);
    if (nicknameCount > 0) {
        const error = new Error('ALREADY_EXIST_NICKNAME');
        error.status = 409;
        throw error;
    }

    // 3. 비밀번호 단방향 암호화
    const passwordHash = await bcrypt.hash(password, 12);

    // 4. 고유 ID 생성 규칙 적용
    const userId = generateUserId(normalizedEmail);
    const identityId = generateIdentityId();

    // 5. 가입 즉시 자동 로그인을 위한 JWT 토큰 발급
    const refreshToken = jwt.sign(
        { userId, email: normalizedEmail },
        process.env.REFRESH_TOKEN_SECRET || 'wabami_refresh_key',
        { expiresIn: process.env.REFRESH_TOKEN_EXPIRE || '7d' }
    );
    const accessToken = jwt.sign(
        { userId, email: normalizedEmail, nickname, role: 'USER' },
        process.env.ACCESS_TOKEN_SECRET || 'wabami_access_key',
        { expiresIn: process.env.ACCESS_TOKEN_EXPIRE || '15m' }
    );

    // 6. Model을 통한 순차 INSERT
    await userModel.insertUser({
        id: userId,
        email: normalizedEmail,
        nickname,
        role: 'USER',
        mentor_badge: 'NONE',
        reward_points: 0,
        refresh_token: refreshToken,
        last_ip: clientIp,
        terms_agreed: 1,
        marketing_agreed: agreeMarketing ? 1 : 0,
        status: 'ACTIVE'
    });

    await userModel.insertUserIdentity({
        id: identityId,
        user_id: userId,
        provider: 'LOCAL',
        provider_uid: normalizedEmail,
        password_hash: passwordHash,
        provider_email: normalizedEmail
    });

    await userModel.markEmailOtpUsed(verifiedOtp.id);

    return {
        user: { id: userId, email: normalizedEmail, nickname, role: 'USER', mentor_badge: 'NONE', reward_points: 0 },
        accessToken,
        refreshToken
    };
};

const LINKABLE_SOCIAL_PROVIDERS = ['KAKAO', 'NAVER', 'GOOGLE', 'APPLE'];

/**
 * 소셜 로그인 처리 (시나리오 3 & 4)
 * - (provider, provider_uid)가 연결되어 있으면 해당 가입 계정으로 로그인
 * - 연결되어 있지 않으면 이메일 중복 여부와 무관하게 별도 신규 회원가입
 */
export const handleSocialLoginOrLink = async ({
    provider,
    providerUid,
    email,
    nickname,
    profileImageUrl = null,
    clientIp = null
}) => {
    if (!provider || !providerUid || !email) {
        const error = new Error('INVALID_SOCIAL_PARAMS');
        error.status = 400;
        throw error;
    }

    const normalizedProvider = String(provider).toUpperCase().trim();
    if (!LINKABLE_SOCIAL_PROVIDERS.includes(normalizedProvider)) {
        const error = new Error('INVALID_SOCIAL_PROVIDER');
        error.status = 400;
        throw error;
    }
    const normalizedEmail = String(email).toLowerCase().trim();
    const trimmedProviderUid = String(providerUid).trim();

    // 1. (provider, provider_uid) 1순위 조회
    let existingIdentityUser = await userModel.findUserByIdentityProviderUid(normalizedProvider, trimmedProviderUid);

    if (existingIdentityUser && existingIdentityUser.status === 'WITHDRAWN') {
        const withdrawnAtMs = existingIdentityUser.withdrawn_at ? new Date(existingIdentityUser.withdrawn_at).getTime() : 0;
        const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
        if (!existingIdentityUser.withdrawn_purged_at && withdrawnAtMs && (Date.now() - withdrawnAtMs) < thirtyDaysMs) {
            const error = new Error('탈퇴 후 30일 이내에는 동일 계정으로 재가입할 수 없습니다.');
            error.status = 403;
            error.code = 'WITHDRAWN_REJOIN_BLOCKED';
            throw error;
        }
        if (!existingIdentityUser.withdrawn_purged_at) {
            await userModel.purgeSingleWithdrawnUser(existingIdentityUser.id);
        }
        existingIdentityUser = null;
    }

    let targetUser = null;
    let isNewUser = false;

    if (existingIdentityUser) {
        // 시나리오 3: 연결된 소셜 계정 -> 해당 부모 계정으로 로그인
        if (existingIdentityUser.status === 'SUSPENDED' || existingIdentityUser.status === 'BANNED') {
            const error = new Error('ACCOUNT_SUSPENDED');
            error.status = 403;
            throw error;
        }
        targetUser = existingIdentityUser;
    } else {
        // 시나리오 4: 연결되지 않은 소셜 계정 -> 이메일 일치 여부와 무관하게 신규 회원가입
        isNewUser = true;
        const userId = generateUserId(normalizedEmail);
        const identityId = generateIdentityId();

        let finalNickname = nickname ? String(nickname).trim() : '';
        if (!finalNickname) {
            finalNickname = `집사_${Math.floor(1000 + Math.random() * 9000)}`;
        }
        const nicknameCount = await userModel.checkNickname(finalNickname);
        if (nicknameCount > 0) {
            finalNickname = `${finalNickname.slice(0, 30)}_${Math.floor(1000 + Math.random() * 9000)}`;
        }

        await userModel.insertUser({
            id: userId,
            email: normalizedEmail,
            nickname: finalNickname,
            profile_image_url: profileImageUrl || null,
            role: 'USER',
            mentor_badge: 'NONE',
            reward_points: 0,
            refresh_token: null,
            last_ip: clientIp,
            terms_agreed: 1,
            marketing_agreed: 0,
            status: 'ACTIVE'
        });

        await userModel.insertUserIdentity({
            id: identityId,
            user_id: userId,
            provider: normalizedProvider,
            provider_uid: trimmedProviderUid,
            password_hash: null,
            provider_email: normalizedEmail
        });

        targetUser = await userModel.findUserById(userId);
    }

    // 2. JWT 토큰 발급
    const refreshToken = jwt.sign(
        { userId: targetUser.id, email: targetUser.email },
        process.env.REFRESH_TOKEN_SECRET || 'wabami_refresh_key',
        { expiresIn: process.env.REFRESH_TOKEN_EXPIRE || '7d' }
    );
    const accessToken = jwt.sign(
        { userId: targetUser.id, email: targetUser.email, nickname: targetUser.nickname, role: targetUser.role || 'USER' },
        process.env.ACCESS_TOKEN_SECRET || 'wabami_access_key',
        { expiresIn: process.env.ACCESS_TOKEN_EXPIRE || '15m' }
    );

    // 3. 최근 로그인 일시 및 리프레시 토큰 갱신
    await userModel.updateLastLogin(targetUser.id, refreshToken, clientIp);

    return {
        user: {
            id: targetUser.id,
            email: targetUser.email,
            nickname: targetUser.nickname,
            role: targetUser.role,
            profile_image_url: targetUser.profile_image_url
        },
        accessToken,
        refreshToken,
        isNewUser
    };
};

/**
 * 로그인 상태의 기존 계정에 소셜 계정 수동 연결 (OAuth 콜백 검증 후 호출용)
 * - 시나리오 1: 일반/소셜 회원 이메일과 다른 이메일의 소셜 계정도 연결 가능
 * - 시나리오 2: LOCAL 일반 회원 계정은 소셜 계정에 추가 연결 불가
 * - 시나리오 5: 이미 타 계정에 연결/가입된 소셜 계정은 연결 불가
 */
export const linkSocialIdentity = async (userId, { provider, providerUid, providerEmail = null } = {}) => {
    const normalizedProvider = String(provider || '').toUpperCase().trim();
    if (normalizedProvider === 'LOCAL') {
        const error = new Error('소셜 가입 계정에 일반 이메일 계정을 연결할 수 없습니다.');
        error.status = 400;
        error.code = 'CANNOT_LINK_LOCAL_ACCOUNT';
        throw error;
    }
    if (!LINKABLE_SOCIAL_PROVIDERS.includes(normalizedProvider) || !providerUid) {
        const error = new Error('올바르지 않은 소셜 인증 정보입니다.');
        error.status = 400;
        error.code = 'INVALID_SOCIAL_PARAMS';
        throw error;
    }

    const trimmedProviderUid = String(providerUid).trim();
    const normalizedProviderEmail = providerEmail ? String(providerEmail).toLowerCase().trim() : null;

    const existingOwner = await userModel.findUserByIdentityProviderUid(normalizedProvider, trimmedProviderUid);
    if (existingOwner) {
        if (String(existingOwner.id) === String(userId)) {
            const error = new Error('이미 현재 계정에 연결된 소셜 계정입니다.');
            error.status = 409;
            error.code = 'SOCIAL_ALREADY_CONNECTED';
            throw error;
        }
        const error = new Error('이미 다른 계정에 연결되었거나 가입된 소셜 계정입니다.');
        error.status = 409;
        error.code = 'SOCIAL_ALREADY_LINKED_TO_OTHER_ACCOUNT';
        throw error;
    }

    const existingSameProvider = await userModel.findUserIdentity(userId, normalizedProvider);
    if (existingSameProvider) {
        const error = new Error(`이미 다른 ${normalizedProvider} 계정이 연결되어 있습니다. 기존 연결을 해제한 뒤 다시 시도해 주세요.`);
        error.status = 409;
        error.code = 'PROVIDER_ALREADY_CONNECTED';
        throw error;
    }

    const identityId = generateIdentityId();
    await userModel.insertUserIdentity({
        id: identityId,
        user_id: userId,
        provider: normalizedProvider,
        provider_uid: trimmedProviderUid,
        password_hash: null,
        provider_email: normalizedProviderEmail
    });

    return await userModel.getUserIdentitiesByUserId(userId);
};

/**
 * 로그인 상태의 계정에서 연결된 소셜 계정 해제
 * - 최초 가입 수단(LOCAL 또는 가장 먼저 연결된 수단) 및 마지막 남은 로그인 수단은 해제 불가
 */
export const disconnectSocialIdentity = async (userId, provider) => {
    const normalizedProvider = String(provider || '').toUpperCase().trim();
    if (normalizedProvider === 'LOCAL') {
        const error = new Error('일반 이메일 로그인 수단은 연결을 해제할 수 없습니다.');
        error.status = 400;
        error.code = 'CANNOT_DISCONNECT_PRIMARY';
        throw error;
    }
    if (!LINKABLE_SOCIAL_PROVIDERS.includes(normalizedProvider)) {
        const error = new Error('올바르지 않은 소셜 제공자입니다.');
        error.status = 400;
        error.code = 'INVALID_SOCIAL_PROVIDER';
        throw error;
    }

    const identities = await userModel.getUserIdentitiesByUserId(userId);
    const target = identities.find((i) => String(i.provider).toUpperCase() === normalizedProvider);
    if (!target) {
        const error = new Error('연결되어 있지 않은 소셜 계정입니다.');
        error.status = 404;
        error.code = 'IDENTITY_NOT_FOUND';
        throw error;
    }
    if (identities.length <= 1 || String(identities[0]?.provider).toUpperCase() === normalizedProvider) {
        const error = new Error('최초 가입 수단 또는 마지막 남은 로그인 수단은 연결을 해제할 수 없습니다.');
        error.status = 400;
        error.code = 'CANNOT_DISCONNECT_PRIMARY';
        throw error;
    }

    await userModel.deleteUserIdentity(userId, normalizedProvider);
    return await userModel.getUserIdentitiesByUserId(userId);
};

const getOAuthJwtSecret = () => process.env.ACCESS_TOKEN_SECRET || 'wabami_access_key';

const sanitizeReturnTo = (returnTo) => {
    const raw = String(returnTo || '').trim();
    if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/auth/')) {
        return '/';
    }
    return raw;
};

const createSignedOAuthState = ({ purpose, mode, returnTo, redirectUri }) =>
    jwt.sign(
        {
            purpose,
            mode,
            returnTo,
            redirectUri,
            nonce: crypto.randomBytes(8).toString('hex'),
        },
        getOAuthJwtSecret(),
        { expiresIn: '10m' }
    );

const verifySignedOAuthState = (state, { purpose, expectedMode = null, label = '소셜' }) => {
    const cleanState = String(state || '').trim();
    if (!cleanState) {
        const error = new Error(`유효하지 않은 ${label} 인증 상태입니다. 다시 시도해주세요.`);
        error.status = 400;
        error.code = 'INVALID_OAUTH_STATE';
        throw error;
    }
    let decoded;
    try {
        decoded = jwt.verify(cleanState, getOAuthJwtSecret());
    } catch {
        const error = new Error(`${label} 인증 세션이 만료되었습니다. 다시 시도해주세요.`);
        error.status = 400;
        error.code = 'INVALID_OAUTH_STATE';
        throw error;
    }
    if (!decoded || decoded.purpose !== purpose) {
        const error = new Error(`유효하지 않은 ${label} 인증 상태입니다.`);
        error.status = 400;
        error.code = 'INVALID_OAUTH_STATE';
        throw error;
    }
    if (expectedMode && decoded.mode !== expectedMode) {
        const error = new Error(`${label} 인증 요청 모드가 일치하지 않습니다.`);
        error.status = 400;
        error.code = 'INVALID_OAUTH_MODE';
        throw error;
    }
    return decoded;
};

const resolveSocialCallbackOutcome = async ({
    provider,
    providerUid,
    email = null,
    returnTo = '/',
    clientIp = null,
}) => {
    let existingIdentityUser = await userModel.findUserByIdentityProviderUid(provider, providerUid);
    if (existingIdentityUser && existingIdentityUser.status === 'WITHDRAWN') {
        const withdrawnAtMs = existingIdentityUser.withdrawn_at ? new Date(existingIdentityUser.withdrawn_at).getTime() : 0;
        const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
        if (!existingIdentityUser.withdrawn_purged_at && withdrawnAtMs && (Date.now() - withdrawnAtMs) < thirtyDaysMs) {
            const error = new Error('탈퇴 후 30일 이내에는 동일 계정으로 재가입할 수 없습니다.');
            error.status = 403;
            error.code = 'WITHDRAWN_REJOIN_BLOCKED';
            throw error;
        }
        if (!existingIdentityUser.withdrawn_purged_at) {
            await userModel.purgeSingleWithdrawnUser(existingIdentityUser.id);
        }
        existingIdentityUser = null;
    }

    if (existingIdentityUser) {
        if (existingIdentityUser.status === 'SUSPENDED' || existingIdentityUser.status === 'BANNED') {
            const error = new Error('정지되었거나 이용할 수 없는 계정입니다.');
            error.status = 403;
            error.code = 'ACCOUNT_SUSPENDED';
            throw error;
        }

        const refreshToken = jwt.sign(
            { userId: existingIdentityUser.id, email: existingIdentityUser.email },
            process.env.REFRESH_TOKEN_SECRET || 'wabami_refresh_key',
            { expiresIn: process.env.REFRESH_TOKEN_EXPIRE || '7d' }
        );
        const accessToken = jwt.sign(
            {
                userId: existingIdentityUser.id,
                email: existingIdentityUser.email,
                nickname: existingIdentityUser.nickname,
                role: existingIdentityUser.role || 'USER',
            },
            process.env.ACCESS_TOKEN_SECRET || 'wabami_access_key',
            { expiresIn: process.env.ACCESS_TOKEN_EXPIRE || '15m' }
        );

        await userModel.updateLastLogin(existingIdentityUser.id, refreshToken, clientIp);

        return {
            status: 'LOGGED_IN',
            user: {
                id: existingIdentityUser.id,
                email: existingIdentityUser.email,
                nickname: existingIdentityUser.nickname,
                role: existingIdentityUser.role,
                profile_image_url: existingIdentityUser.profile_image_url,
            },
            accessToken,
            refreshToken,
            returnTo: returnTo || '/',
        };
    }

    const signupToken = jwt.sign(
        {
            purpose: 'SOCIAL_SIGNUP',
            provider,
            providerUid,
            email: email || null,
            returnTo: returnTo || '/',
        },
        getOAuthJwtSecret(),
        { expiresIn: '15m' }
    );

    return {
        status: 'NEEDS_SIGNUP',
        provider,
        email: email || null,
        signupToken,
        returnTo: returnTo || '/',
    };
};

export const createKakaoAuthorizeUrl = ({ mode = 'login', returnTo = '/', origin = null } = {}) => {
    const normalizedMode = String(mode || '').toLowerCase().trim() === 'link' ? 'link' : 'login';
    const safeReturnTo = normalizedMode === 'link' ? '/member/mypage?tab=settings' : sanitizeReturnTo(returnTo);
    const { redirectUri } = getKakaoConfig({ origin });

    const state = createSignedOAuthState({
        purpose: 'KAKAO_OAUTH_STATE',
        mode: normalizedMode,
        returnTo: safeReturnTo,
        redirectUri,
    });

    const { authorizeUrl } = buildKakaoAuthorizeUrl({
        state,
        forceLogin: normalizedMode === 'link',
        origin,
    });

    return {
        authorizeUrl,
        redirectUri,
        mode: normalizedMode,
    };
};

export const verifyKakaoOAuthState = (state, expectedMode = null) =>
    verifySignedOAuthState(state, { purpose: 'KAKAO_OAUTH_STATE', expectedMode, label: '카카오' });

export const handleKakaoLoginCallback = async ({ code, state, clientIp = null } = {}) => {
    const stateData = verifyKakaoOAuthState(state, 'login');
    const { providerUid, email } = await exchangeKakaoCodeForProfile(code, stateData.redirectUri);
    return await resolveSocialCallbackOutcome({
        provider: 'KAKAO',
        providerUid,
        email,
        returnTo: stateData.returnTo || '/',
        clientIp,
    });
};

export const createNaverAuthorizeUrl = ({ mode = 'login', returnTo = '/', origin = null } = {}) => {
    const normalizedMode = String(mode || '').toLowerCase().trim() === 'link' ? 'link' : 'login';
    const safeReturnTo = normalizedMode === 'link' ? '/member/mypage?tab=settings' : sanitizeReturnTo(returnTo);
    const { redirectUri } = getNaverConfig({ origin });

    const state = createSignedOAuthState({
        purpose: 'NAVER_OAUTH_STATE',
        mode: normalizedMode,
        returnTo: safeReturnTo,
        redirectUri,
    });

    const { authorizeUrl } = buildNaverAuthorizeUrl({
        state,
        forceReauth: normalizedMode === 'link',
        origin,
    });

    return {
        authorizeUrl,
        redirectUri,
        mode: normalizedMode,
    };
};

export const verifyNaverOAuthState = (state, expectedMode = null) =>
    verifySignedOAuthState(state, { purpose: 'NAVER_OAUTH_STATE', expectedMode, label: '네이버' });

export const handleNaverLoginCallback = async ({ code, state, clientIp = null } = {}) => {
    const stateData = verifyNaverOAuthState(state, 'login');
    const { providerUid, email } = await exchangeNaverCodeForProfile(code, state);
    return await resolveSocialCallbackOutcome({
        provider: 'NAVER',
        providerUid,
        email,
        returnTo: stateData.returnTo || '/',
        clientIp,
    });
};

export const handleNaverLinkCallback = async ({ userId, code, state } = {}) => {
    verifyNaverOAuthState(state, 'link');
    const { providerUid, email } = await exchangeNaverCodeForProfile(code, state);
    const identities = await linkSocialIdentity(userId, {
        provider: 'NAVER',
        providerUid,
        providerEmail: email,
    });
    return {
        success: true,
        provider: 'NAVER',
        providerEmail: email,
        identities,
    };
};

export const createGoogleAuthorizeUrl = ({ mode = 'login', returnTo = '/', origin = null } = {}) => {
    const normalizedMode = String(mode || '').toLowerCase().trim() === 'link' ? 'link' : 'login';
    const safeReturnTo = normalizedMode === 'link' ? '/member/mypage?tab=settings' : sanitizeReturnTo(returnTo);
    const { redirectUri } = getGoogleConfig({ origin });

    const state = createSignedOAuthState({
        purpose: 'GOOGLE_OAUTH_STATE',
        mode: normalizedMode,
        returnTo: safeReturnTo,
        redirectUri,
    });

    const { authorizeUrl } = buildGoogleAuthorizeUrl({
        state,
        forceAccountSelect: normalizedMode === 'link',
        origin,
    });

    return {
        authorizeUrl,
        redirectUri,
        mode: normalizedMode,
    };
};

export const verifyGoogleOAuthState = (state, expectedMode = null) =>
    verifySignedOAuthState(state, { purpose: 'GOOGLE_OAUTH_STATE', expectedMode, label: 'Google' });

export const handleGoogleLoginCallback = async ({ code, state, clientIp = null } = {}) => {
    const stateData = verifyGoogleOAuthState(state, 'login');
    const { providerUid, email } = await exchangeGoogleCodeForProfile(code, stateData.redirectUri);
    return await resolveSocialCallbackOutcome({
        provider: 'GOOGLE',
        providerUid,
        email,
        returnTo: stateData.returnTo || '/',
        clientIp,
    });
};

export const handleGoogleLinkCallback = async ({ userId, code, state } = {}) => {
    const stateData = verifyGoogleOAuthState(state, 'link');
    const { providerUid, email } = await exchangeGoogleCodeForProfile(code, stateData.redirectUri);
    const identities = await linkSocialIdentity(userId, {
        provider: 'GOOGLE',
        providerUid,
        providerEmail: email,
    });
    return {
        success: true,
        provider: 'GOOGLE',
        providerEmail: email,
        identities,
    };
};

export const completeSocialSignup = async ({
    signupToken,
    nickname,
    email = null,
    agreeMarketing = false,
    clientIp = null,
} = {}) => {
    const cleanToken = String(signupToken || '').trim();
    if (!cleanToken) {
        const error = new Error('소셜 회원가입 인증 정보가 없습니다. 다시 로그인해주세요.');
        error.status = 400;
        error.code = 'SIGNUP_TOKEN_REQUIRED';
        throw error;
    }

    let decoded;
    try {
        decoded = jwt.verify(cleanToken, getOAuthJwtSecret());
    } catch {
        const error = new Error('회원가입 대기 시간이 만료되었습니다. 카카오 로그인을 다시 시도해주세요.');
        error.status = 400;
        error.code = 'SIGNUP_TOKEN_EXPIRED';
        throw error;
    }

    const provider = String(decoded?.provider || '').toUpperCase().trim();
    const providerUid = String(decoded?.providerUid || '').trim();
    if (decoded?.purpose !== 'SOCIAL_SIGNUP' || !LINKABLE_SOCIAL_PROVIDERS.includes(provider) || !providerUid) {
        const error = new Error('유효하지 않은 소셜 가입 토큰입니다.');
        error.status = 400;
        error.code = 'INVALID_SIGNUP_TOKEN';
        throw error;
    }

    const cleanNickname = String(nickname || '').trim();
    if (cleanNickname.length < 2 || cleanNickname.length > 20) {
        const error = new Error('닉네임은 2자 이상 20자 이하로 입력해주세요.');
        error.status = 400;
        error.code = 'INVALID_NICKNAME';
        throw error;
    }

    const rawFinalEmail = decoded.email || email;
    const normalizedEmail = rawFinalEmail ? String(rawFinalEmail).toLowerCase().trim() : '';
    if (!normalizedEmail) {
        const error = new Error('이메일 주소를 입력해주세요.');
        error.status = 400;
        error.code = 'EMAIL_REQUIRED';
        throw error;
    }
    if (!EMAIL_REGEX.test(normalizedEmail)) {
        const error = new Error('올바른 이메일 주소를 입력해주세요.');
        error.status = 400;
        error.code = 'INVALID_EMAIL';
        throw error;
    }

    let existingIdentityUser = await userModel.findUserByIdentityProviderUid(provider, providerUid);
    if (existingIdentityUser && existingIdentityUser.status === 'WITHDRAWN') {
        const withdrawnAtMs = existingIdentityUser.withdrawn_at ? new Date(existingIdentityUser.withdrawn_at).getTime() : 0;
        const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
        if (!existingIdentityUser.withdrawn_purged_at && withdrawnAtMs && (Date.now() - withdrawnAtMs) < thirtyDaysMs) {
            const error = new Error('탈퇴 후 30일 이내에는 동일 계정으로 재가입할 수 없습니다.');
            error.status = 403;
            error.code = 'WITHDRAWN_REJOIN_BLOCKED';
            throw error;
        }
        if (!existingIdentityUser.withdrawn_purged_at) {
            await userModel.purgeSingleWithdrawnUser(existingIdentityUser.id);
        }
        existingIdentityUser = null;
    }
    if (existingIdentityUser) {
        const error = new Error('이미 가입된 소셜 계정입니다. 다시 로그인해주세요.');
        error.status = 409;
        error.code = 'SOCIAL_ALREADY_REGISTERED';
        throw error;
    }

    const nicknameCount = await userModel.checkNickname(cleanNickname);
    if (nicknameCount > 0) {
        const error = new Error('이미 사용 중인 닉네임입니다.');
        error.status = 409;
        error.code = 'ALREADY_EXIST_NICKNAME';
        throw error;
    }

    const userId = generateUserId(normalizedEmail);
    const identityId = generateIdentityId();

    const refreshToken = jwt.sign(
        { userId, email: normalizedEmail },
        process.env.REFRESH_TOKEN_SECRET || 'wabami_refresh_key',
        { expiresIn: process.env.REFRESH_TOKEN_EXPIRE || '7d' }
    );
    const accessToken = jwt.sign(
        { userId, email: normalizedEmail, nickname: cleanNickname, role: 'USER' },
        process.env.ACCESS_TOKEN_SECRET || 'wabami_access_key',
        { expiresIn: process.env.ACCESS_TOKEN_EXPIRE || '15m' }
    );

    await userModel.insertUser({
        id: userId,
        email: normalizedEmail,
        nickname: cleanNickname,
        profile_image_url: null,
        role: 'USER',
        mentor_badge: 'NONE',
        reward_points: 0,
        refresh_token: refreshToken,
        last_ip: clientIp,
        terms_agreed: 1,
        marketing_agreed: agreeMarketing ? 1 : 0,
        status: 'ACTIVE',
    });

    await userModel.insertUserIdentity({
        id: identityId,
        user_id: userId,
        provider,
        provider_uid: providerUid,
        password_hash: null,
        provider_email: normalizedEmail,
    });

    await userModel.updateLastLogin(userId, refreshToken, clientIp);

    return {
        status: 'LOGGED_IN',
        user: {
            id: userId,
            email: normalizedEmail,
            nickname: cleanNickname,
            role: 'USER',
            profile_image_url: null,
        },
        accessToken,
        refreshToken,
        isNewUser: true,
        returnTo: decoded.returnTo || '/',
    };
};

export const handleKakaoLinkCallback = async ({ userId, code, state } = {}) => {
    const stateData = verifyKakaoOAuthState(state, 'link');
    const { providerUid, email } = await exchangeKakaoCodeForProfile(code, stateData.redirectUri);
    const identities = await linkSocialIdentity(userId, {
        provider: 'KAKAO',
        providerUid,
        providerEmail: email,
    });
    return {
        success: true,
        provider: 'KAKAO',
        providerEmail: email,
        identities,
    };
};

export const loginUser = async ({ email, password, keepLogin }, clientIp = null) => {
    // 1. 유저 계정 조회
    const user = await userModel.findUserByIdentity(email, 'LOCAL');
    if (!user) {
        const error = new Error('INVALID_CREDENTIALS');
        error.status = 401;
        throw error;
    }

    // 2. 비밀번호 검증 (단방향 해시 대조)
    const isPasswordValid = await bcrypt.compare(password, user.password_hash);
    if (!isPasswordValid) {
        const error = new Error('INVALID_CREDENTIALS');
        error.status = 401;
        throw error;
    }

    // 3. 계정 정지/탈퇴 여부 체크
    if (user.status === 'WITHDRAWN') {
        const error = new Error('탈퇴 처리된 계정입니다. 30일 이내 고객센터를 통해 복구 신청이 가능합니다.');
        error.status = 403;
        error.code = 'USER_WITHDRAWN';
        throw error;
    }
    if (user.status !== 'ACTIVE') {
        const error = new Error('ACCOUNT_SUSPENDED');
        error.status = 403;
        throw error;
    }

    // 4. JWT 토큰 발급 (로그인 상태 유지 체크 시 30일, 기본은 7일)
    const refreshExpire = keepLogin ? '30d' : (process.env.REFRESH_TOKEN_EXPIRE || '7d');
    const refreshToken = jwt.sign(
        { userId: user.id, email: user.email },
        process.env.REFRESH_TOKEN_SECRET || 'wabami_refresh_key',
        { expiresIn: refreshExpire }
    );
    const accessToken = jwt.sign(
        { userId: user.id, email: user.email, nickname: user.nickname, role: user.role },
        process.env.ACCESS_TOKEN_SECRET || 'wabami_access_key',
        { expiresIn: process.env.ACCESS_TOKEN_EXPIRE || '15m' }
    );

    // 5. DB에 로그인 일시 & refreshToken 갱신
    await userModel.updateLastLogin(user.id, refreshToken, clientIp);

    return {
        user: {
            id: user.id,
            email: user.email,
            nickname: user.nickname,
            role: user.role,
            mentor_badge: user.mentor_badge,
            profile_image_url: user.profile_image_url,
            reward_points: user.reward_points,
            // 하위 호환용 카멜케이스 병행
            mentorBadge: user.mentor_badge,
            profileImageUrl: user.profile_image_url,
            rewardPoints: user.reward_points
        },
        accessToken,
        refreshToken
    };
};

// Refresh Token 검증 후 새 Access Token 발급
export const refreshAccessToken = async (refreshToken) => {
    const invalid = () => {
        const error = new Error('INVALID_REFRESH_TOKEN');
        error.status = 401;
        return error;
    };

    if (!refreshToken || typeof refreshToken !== 'string') throw invalid();

    let decoded;
    try {
        decoded = jwt.verify(
            refreshToken,
            process.env.REFRESH_TOKEN_SECRET || 'wabami_refresh_key'
        );
    } catch {
        throw invalid();
    }

    const user = await userModel.findUserForRefresh(decoded.userId);
    // DB에 저장된 최신 refresh token과 일치해야 함 (다른 기기 로그인/로그아웃 시 무효화)
    if (!user || user.status !== 'ACTIVE' || user.refresh_token !== refreshToken) {
        throw invalid();
    }

    const accessToken = jwt.sign(
        { userId: user.id, email: user.email, nickname: user.nickname, role: user.role },
        process.env.ACCESS_TOKEN_SECRET || 'wabami_access_key',
        { expiresIn: process.env.ACCESS_TOKEN_EXPIRE || '15m' }
    );

    return { accessToken };
};

export const getUserPets = async (userId) => {
    return await userModel.getUserPets(userId);
};

export const getUserProfile = async (userId) => {
    return await userModel.getUserProfile(userId);
};

export const updateUserProfile = async (userId, data, file = null) => {
    const { nickname, bio, reset_profile_image, is_multi_species } = data;

    // 현재 사용자 정보 확인
    const currentProfile = await userModel.getUserProfile(userId);
    if (!currentProfile) {
        const error = new Error('USER_NOT_FOUND');
        error.status = 404;
        throw error;
    }

    const updates = {};

    // 닉네임 변경 시 중복 체크
    if (nickname && nickname.trim() !== currentProfile.nickname) {
        const trimmedNickname = nickname.trim();
        const count = await userModel.checkNickname(trimmedNickname);
        if (count > 0) {
            const error = new Error('ALREADY_EXIST_NICKNAME');
            error.status = 409;
            throw error;
        }
        updates.nickname = trimmedNickname;
    }

    if (bio !== undefined) {
        updates.bio = bio ? bio.trim() : '';
    }

    if (is_multi_species !== undefined) {
        updates.is_multi_species = is_multi_species === 'true' || is_multi_species === true || is_multi_species === 1;
    }

    // 프로필 이미지 처리 및 이전 파일 디스크 정리
    const oldImageUrl = currentProfile.profile_image_url;

    if (file) {
        const imageUrl = await processAndSaveProfileImage(userId, file);
        if (imageUrl) {
            updates.profile_image_url = imageUrl;
            // 새 프로필 이미지가 성공적으로 저장되었으면 기존 이미지 삭제
            if (oldImageUrl && oldImageUrl !== imageUrl) {
                await deleteProfileImageFile(oldImageUrl);
            }
        }
    } else if (reset_profile_image === 'true' || reset_profile_image === true) {
        updates.profile_image_url = null;
        // 기본 이미지로 리셋 시 기존 커스텀 이미지 파일 삭제
        if (oldImageUrl) {
            await deleteProfileImageFile(oldImageUrl);
        }
    }

    await userModel.updateUserProfile(userId, updates);

    // 갱신된 프로필 재조회
    const updatedProfile = await userModel.getUserProfile(userId);

    // 새 accessToken 발급 (닉네임 등 갱신)
    const accessToken = jwt.sign(
        {
            userId: updatedProfile.id,
            email: updatedProfile.email,
            nickname: updatedProfile.nickname,
            role: updatedProfile.role
        },
        process.env.ACCESS_TOKEN_SECRET || 'wabami_access_key',
        { expiresIn: process.env.ACCESS_TOKEN_EXPIRE || '15m' }
    );

    return {
        profile: updatedProfile,
        accessToken
    };
};


export const createUserPet = async (userId, data, file = null) => {
    const {
        name,
        species = 'CAT',
        custom_species,
        breed,
        birth_date,
        is_birth_estimated,
        gender = 'UNKNOWN',
        is_neutered,
        latest_weight_kg,
        latest_body_length_cm,
        is_primary,
        ai_private_data_consent
    } = data;

    const trimmedName = String(name || '').trim();
    const trimmedBreed = String(breed || '').trim();
    const trimmedCustomSpecies = custom_species ? String(custom_species).trim() : null;

    if (!trimmedName) {
        const error = new Error('PET_NAME_REQUIRED');
        error.status = 400;
        throw error;
    }

    const allowedSpecies = ['DOG', 'CAT', 'RABBIT', 'HAMSTER', 'GUINEAPIG', 'CHINCHILA', 'OTHER'];
    const finalSpecies = allowedSpecies.includes(species) ? species : 'OTHER';

    const allowedGender = ['MALE', 'FEMALE', 'UNKNOWN'];
    const finalGender = allowedGender.includes(gender) ? gender : 'UNKNOWN';

    const petId = generatePetId();

    let avatarUrl = null;
    if (file) {
        avatarUrl = await processAndSavePetAvatar(userId, petId, file);
    }

    const parsedWeight = latest_weight_kg !== undefined && latest_weight_kg !== '' && !isNaN(Number(latest_weight_kg))
        ? Number(latest_weight_kg)
        : null;
    const parsedLength = latest_body_length_cm !== undefined && latest_body_length_cm !== '' && !isNaN(Number(latest_body_length_cm))
        ? Number(latest_body_length_cm)
        : null;

    return await userModel.createUserPet(userId, {
        id: petId,
        name: trimmedName,
        species: finalSpecies,
        custom_species: finalSpecies === 'OTHER' ? trimmedCustomSpecies : null,
        breed: trimmedBreed,
        birth_date: birth_date && String(birth_date).trim() ? String(birth_date).trim() : null,
        is_birth_estimated: is_birth_estimated === 'true' || is_birth_estimated === true || is_birth_estimated === 1 || is_birth_estimated === '1',
        gender: finalGender,
        is_neutered: is_neutered === 'true' || is_neutered === true || is_neutered === 1 || is_neutered === '1',
        latest_weight_kg: parsedWeight,
        latest_body_length_cm: parsedLength,
        current_avatar_url: avatarUrl,
        is_primary: is_primary === 'true' || is_primary === true || is_primary === 1 || is_primary === '1',
        ai_private_data_consent: ai_private_data_consent === 'true' || ai_private_data_consent === true || ai_private_data_consent === 1 || ai_private_data_consent === '1'
    });
};


export const updateUserPet = async (userId, petId, data, file = null) => {
    const existingPet = await userModel.getUserPetById(userId, petId);
    if (!existingPet) {
        const error = new Error('PET_NOT_FOUND');
        error.status = 404;
        throw error;
    }

    const {
        name,
        species = existingPet.species,
        custom_species,
        breed,
        birth_date,
        is_birth_estimated,
        gender = existingPet.gender,
        is_neutered,
        latest_weight_kg,
        latest_body_length_cm,
        is_primary,
        ai_private_data_consent,
        reset_avatar
    } = data;

    const trimmedName = String(name ?? existingPet.name ?? '').trim();
    const trimmedBreed = breed !== undefined ? String(breed || '').trim() : (existingPet.breed ?? '');

    if (!trimmedName) {
        const error = new Error('PET_NAME_REQUIRED');
        error.status = 400;
        throw error;
    }

    const allowedSpecies = ['DOG', 'CAT', 'RABBIT', 'HAMSTER', 'GUINEAPIG', 'CHINCHILA', 'OTHER'];
    const finalSpecies = allowedSpecies.includes(species) ? species : existingPet.species;

    const trimmedCustomSpecies = custom_species !== undefined
        ? (custom_species ? String(custom_species).trim() : null)
        : (existingPet.custom_species || null);

    const allowedGender = ['MALE', 'FEMALE', 'UNKNOWN'];
    const finalGender = allowedGender.includes(gender) ? gender : existingPet.gender;

    let currentAvatarUrl = undefined;
    if (file) {
        currentAvatarUrl = await processAndSavePetAvatar(userId, petId, file);
        if (existingPet.current_avatar_url) {
            await deleteProfileImageFile(existingPet.current_avatar_url);
        }
    } else if (reset_avatar === 'true' || reset_avatar === true) {
        currentAvatarUrl = null;
        if (existingPet.current_avatar_url) {
            await deleteProfileImageFile(existingPet.current_avatar_url);
        }
    }

    const parsedWeight = latest_weight_kg !== undefined && latest_weight_kg !== '' && !isNaN(Number(latest_weight_kg))
        ? Number(latest_weight_kg)
        : null;
    const parsedLength = latest_body_length_cm !== undefined && latest_body_length_cm !== '' && !isNaN(Number(latest_body_length_cm))
        ? Number(latest_body_length_cm)
        : null;

    const result = await userModel.updateUserPet(userId, petId, {
        name: trimmedName,
        species: finalSpecies,
        custom_species: finalSpecies === 'OTHER' ? trimmedCustomSpecies : null,
        breed: trimmedBreed,
        birth_date: birth_date && String(birth_date).trim() ? String(birth_date).trim() : null,
        is_birth_estimated: is_birth_estimated !== undefined
            ? (is_birth_estimated === 'true' || is_birth_estimated === true || is_birth_estimated === 1 || is_birth_estimated === '1')
            : Boolean(existingPet.is_birth_estimated),
        gender: finalGender,
        is_neutered: is_neutered === 'true' || is_neutered === true || is_neutered === 1 || is_neutered === '1',
        latest_weight_kg: parsedWeight,
        latest_body_length_cm: parsedLength,
        current_avatar_url: currentAvatarUrl,
        is_primary: is_primary === 'true' || is_primary === true || is_primary === 1 || is_primary === '1',
        ai_private_data_consent: ai_private_data_consent === 'true' || ai_private_data_consent === true || ai_private_data_consent === 1 || ai_private_data_consent === '1'
    });

    return {
        pet: result.pet,
        pets: result.pets,
        profile: result.profile
    };
};

export const deleteUserPet = async (userId, petId, authData = {}) => {
    const { password, confirm_name } = authData;

    // 1. 대상 펫 존재 여부 확인
    const pet = await userModel.getUserPetById(userId, petId);
    if (!pet) {
        const error = new Error('PET_NOT_FOUND');
        error.status = 404;
        throw error;
    }

    // 2. 본인 인증 검증
    const passwordHash = await userModel.getUserPasswordHash(userId);
    if (passwordHash) {
        // 로컬 가입 유저: 비밀번호 검증
        if (!password) {
            const error = new Error('INVALID_PASSWORD');
            error.status = 401;
            throw error;
        }
        const isValid = await bcrypt.compare(password, passwordHash);
        if (!isValid) {
            const error = new Error('INVALID_PASSWORD');
            error.status = 401;
            throw error;
        }
    } else {
        // 소셜 로그인 유저: confirm_name === pet.name 검증
        if (!confirm_name || String(confirm_name).trim() !== String(pet.name).trim()) {
            const error = new Error('INVALID_CONFIRM_NAME');
            error.status = 400;
            throw error;
        }
    }

    // 3. 소프트 삭제 수행 (이미지 파일 삭제 및 연관 자식 데이터 하드 삭제 중단, 6개월간 보존)
    const result = await userModel.softDeleteUserPet(userId, petId);

    return {
        message: '반려동물이 삭제되었습니다. 6개월(180일) 동안 데이터가 안전하게 보관되며 언제든지 복구할 수 있습니다.',
        retention_days: 180,
        deletedPetId: result.deletedPetId,
        pets: result.pets,
        profile: result.profile
    };
};

export const restoreUserPet = async (userId, petId) => {
    const result = await userModel.restoreUserPet(userId, petId);
    return {
        message: '반려동물이 성공적으로 복구되었습니다.',
        pet: result.pet,
        pets: result.pets,
        profile: result.profile
    };
};

export const getUserHistories = async (userId, options = {}) => {
    return await userModel.getUserHistories(userId, options);
};

export const createUserHistory = async (userId, data) => {
    const rawDate = data?.event_date || data?.date;
    const rawDescription = data?.description !== undefined ? data?.description : data?.notes;
    const { title, category, hospital_name, weight_kg, journey_id, post_ids, pet_ids, pet_id } = data || {};

    const resolvedPetIds = Array.isArray(pet_ids) && pet_ids.length > 0
        ? pet_ids
        : (pet_id ? [pet_id] : []);
    if (resolvedPetIds.length === 0) {
        const error = new Error('PET_IDS_REQUIRED');
        error.status = 400;
        throw error;
    }
    if (!rawDate || !String(rawDate).trim()) {
        const error = new Error('EVENT_DATE_REQUIRED');
        error.status = 400;
        throw error;
    }
    if (!title || !String(title).trim()) {
        const error = new Error('TITLE_REQUIRED');
        error.status = 400;
        throw error;
    }

    return await userModel.createUserHistory(userId, {
        event_date: String(rawDate).trim(),
        title: String(title).trim(),
        category,
        description: rawDescription ? String(rawDescription).trim() : null,
        hospital_name: hospital_name ? String(hospital_name).trim() : null,
        weight_kg,
        journey_id,
        post_ids,
        pet_ids: resolvedPetIds,
        is_ai_generated: 0
    });
};

export const updateUserHistory = async (userId, historyId, data) => {
    const rawDate = data?.event_date !== undefined ? data.event_date : data?.date;
    const rawDescription = data?.description !== undefined ? data.description : data?.notes;
    const { title, category, hospital_name, weight_kg, journey_id, post_ids, pet_ids, pet_id } = data || {};

    if (rawDate !== undefined && (!rawDate || !String(rawDate).trim())) {
        const error = new Error('EVENT_DATE_REQUIRED');
        error.status = 400;
        throw error;
    }
    if (title !== undefined && (!title || !String(title).trim())) {
        const error = new Error('TITLE_REQUIRED');
        error.status = 400;
        throw error;
    }
    const resolvedPetIds = pet_ids !== undefined
        ? (Array.isArray(pet_ids) ? pet_ids : (pet_ids ? [pet_ids] : []))
        : (pet_id ? [pet_id] : undefined);

    return await userModel.updateUserHistory(userId, historyId, {
        event_date: rawDate ? String(rawDate).trim() : undefined,
        title: title ? String(title).trim() : undefined,
        category,
        description: rawDescription !== undefined ? (rawDescription ? String(rawDescription).trim() : null) : undefined,
        hospital_name: hospital_name !== undefined ? (hospital_name ? String(hospital_name).trim() : null) : undefined,
        weight_kg,
        journey_id,
        post_ids,
        pet_ids: resolvedPetIds,
        is_ai_generated: 0
    });
};

export const deleteUserHistory = async (userId, historyId) => {
    return await userModel.deleteUserHistory(userId, historyId);
};

export const getPetHistories = async (userId, petId) => {
    return await userModel.getPetHistories(userId, petId);
};

export const createPetHistory = async (userId, petId, data) => {
    const rawDate = data?.event_date || data?.date;
    const rawDescription = data?.description !== undefined ? data?.description : data?.notes;
    const { title, category, hospital_name, weight_kg, journey_id, post_ids } = data || {};
    
    if (!rawDate || !String(rawDate).trim()) {
        const error = new Error('EVENT_DATE_REQUIRED');
        error.status = 400;
        throw error;
    }

    if (!title || !String(title).trim()) {
        const error = new Error('TITLE_REQUIRED');
        error.status = 400;
        throw error;
    }

    return await userModel.createPetHistory(userId, petId, {
        event_date: String(rawDate).trim(),
        title: String(title).trim(),
        category,
        description: rawDescription ? String(rawDescription).trim() : null,
        hospital_name: hospital_name ? String(hospital_name).trim() : null,
        weight_kg,
        journey_id,
        post_ids,
        is_ai_generated: 0
    });
};

export const updatePetHistory = async (userId, petId, historyId, data) => {
    const rawDate = data?.event_date !== undefined ? data.event_date : data?.date;
    const rawDescription = data?.description !== undefined ? data.description : data?.notes;
    const { title, category, hospital_name, weight_kg, journey_id, post_ids } = data || {};
    
    if (rawDate !== undefined && (!rawDate || !String(rawDate).trim())) {
        const error = new Error('EVENT_DATE_REQUIRED');
        error.status = 400;
        throw error;
    }

    if (title !== undefined && (!title || !String(title).trim())) {
        const error = new Error('TITLE_REQUIRED');
        error.status = 400;
        throw error;
    }

    return await userModel.updatePetHistory(userId, petId, historyId, {
        event_date: rawDate ? String(rawDate).trim() : undefined,
        title: title ? String(title).trim() : undefined,
        category,
        description: rawDescription !== undefined ? (rawDescription ? String(rawDescription).trim() : null) : undefined,
        hospital_name: hospital_name !== undefined ? (hospital_name ? String(hospital_name).trim() : null) : undefined,
        weight_kg,
        journey_id,
        post_ids,
        is_ai_generated: 0
    });
};

export const deletePetHistory = async (userId, petId, historyId) => {
    return await userModel.deletePetHistory(userId, petId, historyId);
};

export const getPetJourneys = async (userId, petId) => {
    return await userModel.getPetJourneys(userId, petId);
};

export const createPetJourney = async (userId, petId, data) => {
    const { title, description, start_date, end_date, is_ongoing, share_scope, category, goal_summary, status } = data || {};
    if (!title || !String(title).trim()) {
        const error = new Error('TITLE_REQUIRED');
        error.status = 400;
        throw error;
    }
    // share_scope는 'LINK_ONLY', 'PUBLIC', 'PRIVATE' 지원 (기본값: 'LINK_ONLY')
    const validScope = ['LINK_ONLY', 'PUBLIC', 'PRIVATE'].includes(share_scope) ? share_scope : 'LINK_ONLY';
    return await userModel.createPetJourney(userId, petId, {
        title: String(title).trim(),
        description: description ? String(description).trim() : null,
        start_date: start_date ? String(start_date).trim() : null,
        end_date: end_date ? String(end_date).trim() : null,
        is_ongoing: is_ongoing === undefined ? true : (is_ongoing === 'true' || is_ongoing === true || is_ongoing === 1 || is_ongoing === '1'),
        share_scope: validScope,
        category: category ? String(category).trim() : null,
        goal_summary: goal_summary ? String(goal_summary).trim() : null,
        status: status ? String(status).trim().toUpperCase() : undefined,
        pet_ids: data?.pet_ids
    });
};

export const updatePetJourney = async (userId, petId, journeyId, data) => {
    const { title, description, start_date, end_date, is_ongoing, share_scope, category, goal_summary, status } = data || {};
    if (title !== undefined && (!title || !String(title).trim())) {
        const error = new Error('TITLE_REQUIRED');
        error.status = 400;
        throw error;
    }
    const validScope = share_scope !== undefined
        ? (['LINK_ONLY', 'PUBLIC', 'PRIVATE'].includes(share_scope) ? share_scope : 'LINK_ONLY')
        : undefined;

    return await userModel.updatePetJourney(userId, petId, journeyId, {
        title: title ? String(title).trim() : undefined,
        description: description !== undefined ? (description ? String(description).trim() : null) : undefined,
        start_date: start_date !== undefined ? (start_date ? String(start_date).trim() : null) : undefined,
        end_date: end_date !== undefined ? (end_date ? String(end_date).trim() : null) : undefined,
        is_ongoing: is_ongoing !== undefined ? (is_ongoing === 'true' || is_ongoing === true || is_ongoing === 1 || is_ongoing === '1') : undefined,
        share_scope: validScope,
        category: category !== undefined ? (category ? String(category).trim() : null) : undefined,
        goal_summary: goal_summary !== undefined ? (goal_summary ? String(goal_summary).trim() : null) : undefined,
        status: status !== undefined ? (status ? String(status).trim().toUpperCase() : undefined) : undefined,
        pet_ids: data?.pet_ids
    });
};

export const deletePetJourney = async (userId, petId, journeyId) => {
    return await userModel.deletePetJourney(userId, petId, journeyId);
};

export const getUserSimplePosts = async (userId, options = {}) => {
    return await userModel.getUserSimplePosts(userId, options);
};

export const getPublicJourneyBySlug = async (slug) => {
    if (!slug || !String(slug).trim()) {
        const error = new Error('SLUG_REQUIRED');
        error.status = 400;
        throw error;
    }
    const data = await userModel.getPublicJourneyBySlug(String(slug).trim());
    if (!data) {
        const error = new Error('JOURNEY_NOT_FOUND');
        error.status = 404;
        throw error;
    }
    return data;
};

export const extractHealthEvent = async (userId, { title, content, pet_id } = {}) => {
    let pet = null;
    if (pet_id) {
        pet = await userModel.getUserPetById(userId, pet_id);
    }
    const todayDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(new Date());

    return await extractPetHealthEvent({
        title,
        content,
        petName: pet?.name || '',
        species: pet?.custom_species || pet?.species || '',
        todayDate
    });
};

export const getAutoJournalSetting = async (userId) => {
    return await userModel.getAutoJournalSetting(userId);
};

export const updateAutoJournalSetting = async (userId, enabled) => {
    return await userModel.updateAutoJournalSetting(userId, enabled);
};
