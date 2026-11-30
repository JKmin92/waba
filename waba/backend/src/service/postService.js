import * as postModel from '../models/postModel.js';
import * as userModel from '../models/userModel.js';
import * as petCardModel from '../models/petCardModel.js';
import { isTextHardBlockedForCard } from './petCardService.js';
import { createNotificationSafe } from '../models/notificationModel.js';
import {
    extractPetHealthEvents,
    decidePostAiTargets,
    readResizedImagesForVision,
    extractHealthAndCardFromPost
} from './geminiService.js';

export const getEditablePost = async (userId, postId) => {
    return await postModel.getEditablePost(userId, postId);
}

export const getOwnedPublishedPostMeta = async (userId, postId) => {
    return await postModel.getOwnedPublishedPostMeta(userId, postId);
}

export const getMainPostList = async () => {
    return await postModel.getMainPostList();
}

export const getPostDetail = async (postId, userId = null, shouldIncrement = false) => {
    return await postModel.getPostDetail(postId, userId, shouldIncrement);
}

export const togglePostLike = async (postId, userId) => {
    return await postModel.togglePostLike(postId, userId);
}

export const togglePostBookmark = async (postId, userId) => {
    return await postModel.togglePostBookmark(postId, userId);
}

export const createComment = async (postId, userId, data) => {
    return await postModel.createComment(postId, userId, data);
}

export const deleteComment = async (commentId, userId) => {
    return await postModel.deleteComment(commentId, userId);
}

export const updateComment = async (commentId, userId, content) => {
    return await postModel.updateComment(commentId, userId, content);
}

export const togglePinComment = async (postId, commentId, userId) => {
    return await postModel.togglePinComment(postId, commentId, userId);
}

export const getBoardList = async () => {
    return await postModel.getBoardList();
}

export const isValidBoardId = async (boardId) => {
    return await postModel.isValidBoardId(boardId);
}

export const getPostList = async (boardId) => {
    return await postModel.getPostList(boardId);
}

const parseAutoJournalFlag = (val) => {
    if (val === true || val === 'true' || val === 1 || val === '1') return true;
    if (val === false || val === 'false' || val === 0 || val === '0') return false;
    return undefined;
};

const tryAutoJournalForPost = async (userId, {
    postId,
    title,
    content,
    selected_pets = [],
    auto_journal,
    auto_journal_pet_id,
    auto_journal_journey_id,
    isPostUpdate = false
}) => {
    try {
        const explicitFlag = parseAutoJournalFlag(auto_journal);
        const shouldRun = explicitFlag !== undefined
            ? explicitFlag
            : await userModel.getAutoJournalSetting(userId);

        if (!shouldRun) {
            return { attempted: false, created: false, updated: false, reason: 'AUTO_JOURNAL_DISABLED' };
        }

        let existingAiHistories = [];
        if (isPostUpdate && postId) {
            const linkedHistories = await userModel.getPetHistoriesByPostId(userId, postId);
            if (linkedHistories.some((h) => !h.is_ai_generated)) {
                return { attempted: false, created: false, updated: false, reason: 'MANUAL_HISTORY_EXISTS' };
            }
            existingAiHistories = linkedHistories.filter((h) => h.is_ai_generated === 1);
        }

        const userPets = await userModel.getUserPets(userId);
        const fallbackPetId = auto_journal_pet_id
            || (Array.isArray(selected_pets) ? selected_pets[0] : null)
            || existingAiHistories[0]?.pet_id
            || userPets[0]?.id
            || null;
        if (userPets.length === 0 && !fallbackPetId) {
            return { attempted: false, created: false, updated: false, reason: 'NO_TARGET_PET' };
        }

        const todayDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(new Date());
        const aiTimeoutMs = Number(process.env.AUTO_JOURNAL_TIMEOUT_MS) || 25000;

        // Stage 1 (0원): 포토카드 후보 이미지 & 일일 쿼터 확인
        let candidateImageUrls = [];
        let canEvaluateCard = false;
        let quota = { normalCount: 0, specialCount: 0, totalCount: 0, evalCount: 0 };

        if (!isPostUpdate && postId) {
            const [imgRows] = await postModel.getPostImagesForCard?.(postId).catch(() => [[]]) || [[]];
            if (Array.isArray(imgRows)) {
                candidateImageUrls = imgRows
                    .filter((img) => !img.is_sensitive && img.image_url)
                    .map((img) => img.image_url);
            }
            if (candidateImageUrls.length > 0 && !isTextHardBlockedForCard(title, typeof content === 'string' ? content : JSON.stringify(content || ''))) {
                quota = await petCardModel.getTodayCardQuota(userId, todayDate);
                if (quota.evalCount < 3 && quota.totalCount < 3) {
                    canEvaluateCard = true;
                }
            }
        }

        const targets = await decidePostAiTargets({
            title,
            content,
            pets: userPets,
            checkHealth: true,
            checkCard: canEvaluateCard
        });

        if (!targets.extractHealth && !targets.extractCard) {
            return { attempted: true, created: false, updated: false, reason: 'NO_HEALTH_OR_CARD_TARGET', pet_card: null };
        }

        let visionImages = [];
        if (targets.extractCard && candidateImageUrls.length > 0) {
            visionImages = await readResizedImagesForVision(candidateImageUrls);
            if (visionImages.length > 0) {
                await petCardModel.logCardEvaluation(userId, todayDate);
            } else {
                targets.extractCard = false;
            }
        }

        const extracted = await Promise.race([
            extractHealthAndCardFromPost({
                title,
                content,
                pets: userPets,
                todayDate,
                extractHealth: targets.extractHealth,
                extractCard: targets.extractCard,
                visionImages
            }),
            new Promise((_, reject) =>
                setTimeout(() => reject(new Error('AUTO_JOURNAL_TIMEOUT')), aiTimeoutMs)
            )
        ]);

        // 포토카드 발급 처리
        let issuedCard = null;
        const card = extracted?.card;
        if (targets.extractCard && card && card.should_issue && !card.has_graphic_visual) {
            const totalScore =
                Math.min(25, Math.max(0, Number(card.score_focus || 0))) +
                Math.min(25, Math.max(0, Number(card.score_composition || 0))) +
                Math.min(25, Math.max(0, Number(card.score_cuteness || 0))) +
                Math.min(25, Math.max(0, Number(card.score_mood || 0)));

            const qualifies = quota.totalCount === 0 ? totalScore >= 70 : totalScore >= 92;
            if (qualifies) {
                const matchedPet = card.matched_pet_name
                    ? userPets.find((p) => String(p.name || '').trim().toLowerCase() === String(card.matched_pet_name).trim().toLowerCase())
                    : null;
                const targetPet = matchedPet || userPets.find((p) => p.id === fallbackPetId) || userPets[0];
                const detectedSpecies = Array.isArray(card.detected_species)
                    ? card.detected_species.map((s) => String(s || '').toUpperCase())
                    : [];
                const petSpecies = String(targetPet?.species || 'OTHER').toUpperCase();
                const speciesOk = detectedSpecies.length === 0 || detectedSpecies.includes(petSpecies) || (petSpecies !== 'CAT' && petSpecies !== 'DOG' && detectedSpecies.includes('OTHER'));

                if (targetPet && speciesOk) {
                    const imgIdx = Math.min(candidateImageUrls.length - 1, Math.max(0, Number(card.best_image_index || 0)));
                    const grade = totalScore >= 92 ? 'SPECIAL' : 'NORMAL';
                    const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(String(card.event_date || '')) ? String(card.event_date) : todayDate;

                    try {
                        issuedCard = await petCardModel.createPetCard({
                            user_id: userId,
                            pet_id: targetPet.id,
                            post_id: postId,
                            image_url: candidateImageUrls[imgIdx],
                            title: card.card_title || title || '소중한 순간',
                            location_label: card.location_label || '',
                            story_summary: card.story_summary || '',
                            mood_tag: card.mood_tag || null,
                            event_date: safeDate,
                            grade,
                            art_score: totalScore
                        });

                        await createNotificationSafe({
                            recipientUserId: userId,
                            actorUserId: null,
                            type: 'SYSTEM',
                            title: `${grade === 'SPECIAL' ? '✨ 스페셜 ' : ''}포토카드 #${issuedCard.card_number}가 발급되었어요!`,
                            body: issuedCard.title,
                            targetTitle: targetPet.name,
                            linkUrl: '/member/mypage?tab=cards',
                            referenceType: 'PET_CARD',
                            referenceId: String(issuedCard.id)
                        });
                    } catch (cardErr) {
                        console.warn('⚠️ [PetCard] 카드 저장 실패:', cardErr.message);
                    }
                }
            }
        }

        const events = Array.isArray(extracted?.events) ? extracted.events : [];
        if (events.length === 0) {
            return { attempted: true, created: false, updated: false, reason: 'NO_HEALTH_EVENT_DETECTED', pet_card: issuedCard };
        }

        const resolveEventPetIds = (ev) => {
            const matched = [];
            for (const rawName of ev.pet_names || []) {
                const targetName = String(rawName || '').trim().toLowerCase();
                if (!targetName) continue;
                const found = userPets.find((p) => String(p.name || '').trim().toLowerCase() === targetName)
                    || userPets.find((p) => String(p.name || '').trim().toLowerCase().includes(targetName) || targetName.includes(String(p.name || '').trim().toLowerCase()));
                if (found && !matched.includes(found.id)) {
                    matched.push(found.id);
                }
            }
            if (matched.length > 0) return matched;
            return fallbackPetId ? [fallbackPetId] : [];
        };

        if (existingAiHistories.length > 0) {
            const usedExistingIds = new Set();
            const updatedHistories = [];
            const createdHistories = [];

            for (const ev of events) {
                const evPetIds = resolveEventPetIds(ev);
                if (evPetIds.length === 0) continue;

                // 펫 ID가 겹치는 기존 AI 기록 우선 매칭, 단건끼리면 1:1 매칭
                let targetExisting = existingAiHistories.find((h) => !usedExistingIds.has(h.id) && evPetIds.includes(h.pet_id));
                if (!targetExisting && existingAiHistories.length === 1 && events.length === 1 && !usedExistingIds.has(existingAiHistories[0].id)) {
                    targetExisting = existingAiHistories[0];
                }

                if (targetExisting) {
                    usedExistingIds.add(targetExisting.id);
                    const newStep = (ev.notes || ev.title || '').trim();
                    const baseText = (targetExisting.description || targetExisting.title || '').trim();
                    const steps = baseText ? baseText.split('->').map((s) => s.trim()).filter(Boolean) : [];
                    const lastStep = steps[steps.length - 1] || '';

                    const nextDescription = newStep && lastStep !== newStep
                        ? (baseText ? `${baseText} -> ${newStep}` : newStep)
                        : (baseText || newStep || null);
                    const nextTitle = ev.title || targetExisting.title;

                    const history = await userModel.updateUserHistory(userId, targetExisting.id, {
                        event_date: targetExisting.event_date,
                        title: nextTitle,
                        category: ev.category || targetExisting.category,
                        description: nextDescription,
                        hospital_name: ev.hospital_name ?? targetExisting.hospital_name,
                        weight_kg: ev.weight_kg ?? targetExisting.weight_kg,
                        journey_id: targetExisting.journey_id,
                        pet_ids: evPetIds,
                        is_ai_generated: 1
                    });
                    updatedHistories.push(history);
                } else {
                    const history = await userModel.createUserHistory(userId, {
                        pet_ids: evPetIds,
                        event_date: ev.event_date || todayDate,
                        title: ev.title || String(title || '').trim().slice(0, 20),
                        category: ev.category || 'NOTE',
                        description: ev.notes || null,
                        hospital_name: ev.hospital_name || null,
                        weight_kg: ev.weight_kg ?? null,
                        journey_id: null,
                        post_ids: postId ? [postId] : [],
                        is_ai_generated: 1
                    });
                    createdHistories.push(history);
                }
            }

            const allHistories = [...updatedHistories, ...createdHistories];
            return {
                attempted: true,
                created: createdHistories.length > 0,
                updated: updatedHistories.length > 0,
                created_count: createdHistories.length,
                updated_count: updatedHistories.length,
                histories: allHistories,
                history: allHistories[0] || null,
                pet_card: issuedCard
            };
        }

        // 최초 작성 시: 기본 미분류(journey_id: null)로 분리된 이벤트 각각 생성
        const createdHistories = [];
        for (const ev of events) {
            const evPetIds = resolveEventPetIds(ev);
            if (evPetIds.length === 0) continue;

            const history = await userModel.createUserHistory(userId, {
                pet_ids: evPetIds,
                event_date: ev.event_date || todayDate,
                title: ev.title || String(title || '').trim().slice(0, 20),
                category: ev.category || 'NOTE',
                description: ev.notes || null,
                hospital_name: ev.hospital_name || null,
                weight_kg: ev.weight_kg ?? null,
                journey_id: null,
                post_ids: postId ? [postId] : [],
                is_ai_generated: 1
            });
            createdHistories.push(history);
        }

        return {
            attempted: true,
            created: createdHistories.length > 0,
            updated: false,
            created_count: createdHistories.length,
            histories: createdHistories,
            history: createdHistories[0] || null,
            pet_card: issuedCard
        };
    } catch (err) {
        console.warn('⚠️ Auto-Journal failed safely without blocking post creation:', err?.message || err);
        return {
            attempted: true,
            created: false,
            updated: false,
            reason: err?.message || 'AUTO_JOURNAL_ERROR'
        };
    }
};

export const createPost = async (userId, data) => {
    const result = await postModel.createPost(userId, data);

    if (data.status === 'PUBLISHED' && data.enableAutoJournalHook && data.isPostUpdate !== true) {
        const autoJournalResult = await tryAutoJournalForPost(userId, {
            postId: data.postId || result?.postId,
            title: data.title,
            content: data.content,
            selected_pets: data.selected_pets,
            auto_journal: data.auto_journal,
            auto_journal_pet_id: data.auto_journal_pet_id,
            auto_journal_journey_id: data.auto_journal_journey_id,
            isPostUpdate: data.isPostUpdate === true
        });
        return {
            ...result,
            auto_journal_result: autoJournalResult,
            pet_card: autoJournalResult?.pet_card || null
        };
    }

    return result;
};

export const getUserDraft = async (userId, draftId = null) => {
    return await postModel.getUserDraft(userId, draftId);
};

export const getUserDrafts = async (userId) => {
    return await postModel.getUserDrafts(userId);
};

export const deleteDraft = async (userId, postId) => {
    return await postModel.deleteDraft(userId, postId);
};

export const deletePost = async (userId, postId, userRole) => {
    return await postModel.deletePost(userId, postId, userRole);
};

export const getUserPosts = async (userId) => {
    return await postModel.getUserPosts(userId);
};

export const getUserBookmarks = async (userId) => {
    return await postModel.getUserBookmarks(userId);
};

export const getUserLikes = async (userId) => {
    return await postModel.getUserLikes(userId);
};

export const getUserReportedDeletedPosts = async (userId) => {
    return await postModel.getUserReportedDeletedPosts(userId);
};

export const submitPostAppeal = async (userId, postId, reason) => {
    return await postModel.submitPostAppeal(userId, postId, reason);
};

export const createPostReport = async (reporterUserId, postId, data) => {
    return await postModel.createPostReport(reporterUserId, postId, data);
};

export const toggleCommentLike = async (commentId, userId) => {
    return await postModel.toggleCommentLike(commentId, userId);
};
