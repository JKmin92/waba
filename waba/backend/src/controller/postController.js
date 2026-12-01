import * as postService from '../service/postService.js';
import * as cheerio from 'cheerio';
import { processAndSavePostImages, cleanupUnusedPostImages } from '../../utils/imageUtils.js';
import { getCardImageUrlsByPostId } from '../models/petCardModel.js';
import { moderatePostUploadFiles, moderateImageBuffer } from '../service/moderationService.js';
import {
    validatePostPinUrls,
    getActiveAllowedDomains,
    isValidAffiliateUrl,
    verifyUrlRedirectWhitelist
} from '../service/affiliateWhitelistService.js';
import { generatePostId } from '../../utils/simpleUtils.js';
import { convertToCoupangPartnersUrl, isCoupangUrl } from '../../utils/coupangPartners.js';

// 동시/단시간 중복 요청(Strict Mode, 다중 클릭 등) 방지를 위한 인메모리 스로틀 캐시 (IP + PostId)
const recentViewCache = new Map();
setInterval(() => {
    const cutoff = Date.now() - 60 * 1000;
    for (const [key, timestamp] of recentViewCache.entries()) {
        if (timestamp < cutoff) {
            recentViewCache.delete(key);
        }
    }
}, 60 * 1000).unref();

export const getMainPostList = async (req, res, next) => {
    try {
        const rows = await postService.getMainPostList();
        return res.status(200).json(rows);
    } catch (e) {
        next(e);
    }
}

export const getPostDetail = async (req, res, next) => {
    try {
        const postId = req.params.id;
        const userId = req.user?.userId || null;

        // 1. 1시간 쿨타임 쿠키 기반 조회수 중복 증가 방지
        const cookieKey = `viewed_post_${postId}`;
        const hasViewedCookie = Boolean(req.cookies?.[cookieKey]);

        // 2. 브라우저 StrictMode/동시성 경합(Race Condition) 방지를 위한 메모리 스로틀 (10초)
        const clientIp = req.headers['x-forwarded-for']?.split(',')[0]?.trim() || req.socket.remoteAddress || 'unknown';
        const throttleKey = `${clientIp}_${postId}`;
        const now = Date.now();
        const lastViewedAt = recentViewCache.get(throttleKey);
        const isThrottled = Boolean(lastViewedAt && (now - lastViewedAt < 10000));

        let shouldIncrement = false;
        if (!hasViewedCookie && !isThrottled) {
            shouldIncrement = true;
            recentViewCache.set(throttleKey, now);

            // 1시간(3,600,000ms) 유효 쿠키 발급
            res.cookie(cookieKey, '1', {
                maxAge: 60 * 60 * 1000,
                httpOnly: true,
                sameSite: 'lax'
            });
        }

        const rows = await postService.getPostDetail(postId, userId, shouldIncrement);
        return res.status(200).json(rows);
    } catch (e) {
        next(e);
    }
}

export const togglePostLike = async (req, res, next) => {
    try {
        const postId = req.params.id;
        const userId = req.user?.userId;
        if (!userId) {
            return res.status(401).json({
                success: false,
                message: '로그인이 필요한 서비스입니다.'
            });
        }
        const result = await postService.togglePostLike(postId, userId);
        return res.status(200).json({
            success: true,
            ...result
        });
    } catch (e) {
        next(e);
    }
}

export const togglePostBookmark = async (req, res, next) => {
    try {
        const postId = req.params.id;
        const userId = req.user?.userId;
        if (!userId) {
            return res.status(401).json({
                success: false,
                message: '로그인이 필요한 서비스입니다.'
            });
        }
        const result = await postService.togglePostBookmark(postId, userId);
        return res.status(200).json({
            success: true,
            ...result
        });
    } catch (e) {
        next(e);
    }
}

export const createComment = async (req, res, next) => {
    try {
        const postId = req.params.id;
        const userId = req.user?.userId;
        const { content, parent_id, is_anonymous } = req.body;

        if (!userId) {
            return res.status(401).json({
                success: false,
                message: '로그인이 필요한 서비스입니다.'
            });
        }

        if (!content || !content.trim()) {
            return res.status(400).json({
                success: false,
                message: '댓글 내용을 입력해주세요.'
            });
        }

        const result = await postService.createComment(postId, userId, {
            content: content.trim(),
            parent_id,
            is_anonymous
        });

        return res.status(201).json({
            success: true,
            message: '댓글이 등록되었습니다.',
            ...result
        });
    } catch (e) {
        next(e);
    }
}

export const deleteComment = async (req, res, next) => {
    try {
        const { commentId } = req.params;
        const userId = req.user?.userId;

        if (!userId) {
            return res.status(401).json({
                success: false,
                message: '로그인이 필요한 서비스입니다.'
            });
        }

        const result = await postService.deleteComment(commentId, userId);
        return res.status(200).json({
            success: true,
            message: '댓글이 삭제되었습니다.',
            ...result
        });
    } catch (e) {
        if (e.message === 'COMMENT_NOT_FOUND') {
            return res.status(404).json({ success: false, message: '댓글을 찾을 수 없습니다.' });
        }
        if (e.message === 'FORBIDDEN') {
            return res.status(403).json({ success: false, message: '본인이 작성한 댓글만 삭제할 수 있습니다.' });
        }
        next(e);
    }
}

export const getBoardList = async (req, res, next) => {
    try {
        const rows = await postService.getBoardList();
        return res.status(200).json(rows);
    } catch (e) {
        next(e);
    }
}

export const getPostList = async (req, res, next) => {
    try {
        const { boardId } = req.params;
        const rows = await postService.getPostList(boardId);
        return res.status(200).json(rows);
    } catch (e) {
        next(e);
    }
}

const validateBoardIdForPublish = async (rawBoardId) => {
    const trimmed = typeof rawBoardId === 'string' ? rawBoardId.trim() : '';
    if (!trimmed) {
        return { valid: false, message: '카테고리를 선택해주세요.' };
    }
    const exists = await postService.isValidBoardId(trimmed);
    if (!exists) {
        return { valid: false, message: '유효하지 않은 카테고리입니다.' };
    }
    return { valid: true, boardId: trimmed };
};

export const createPost = async (req, res, next) => {
    try {
        const userId = req.user?.userId;
        if (!userId) {
            return res.status(401).json({
                success: false,
                message: '로그인이 필요한 서비스입니다.'
            });
        }
        // Support both application/json and multipart/form-data
        let {
            board_id,
            title = '',
            content,
            blocks,
            selected_pets,
            tags,
            postId,
            auto_journal,
            auto_journal_pet_id,
            auto_journal_journey_id
        } = req.body;

        const boardCheck = await validateBoardIdForPublish(board_id);
        if (!boardCheck.valid) {
            return res.status(400).json({
                success: false,
                message: boardCheck.message
            });
        }
        board_id = boardCheck.boardId;

        let parsedBlocks = [];
        try {
            const rawBlocks = blocks || content || '[]';
            parsedBlocks = typeof rawBlocks === 'string' ? JSON.parse(rawBlocks) : rawBlocks;
        } catch (e) {
            parsedBlocks = [];
        }

        let parsedPets = [];
        try {
            parsedPets = typeof selected_pets === 'string' ? JSON.parse(selected_pets) : (selected_pets || []);
        } catch (e) {
            parsedPets = [];
        }

        let parsedTags = [];
        try {
            parsedTags = typeof tags === 'string' ? JSON.parse(tags) : (tags || []);
        } catch (e) {
            parsedTags = [];
        }

        if (!title || !title.trim()) {
            return res.status(400).json({
                success: false,
                message: '게시글 제목을 입력해주세요.'
            });
        }

        const pinUrlCheck = await validatePostPinUrls(parsedBlocks);
        if (!pinUrlCheck.valid) {
            return res.status(400).json({
                success: false,
                message: '허용되지 않은 외부 쇼핑몰 링크입니다. 제휴 쇼핑몰(쿠팡, 네이버 등) URL만 등록할 수 있습니다.'
            });
        }

        const finalPostId = postId || generatePostId();

        // OpenAI Moderation API check on newly uploaded images
        let sensitivityByFileIndex = {};
        if (req.files && req.files.length > 0) {
            const modResult = await moderatePostUploadFiles({
                files: req.files,
                contentBlocks: parsedBlocks
            });
            if (modResult.blocked) {
                return res.status(400).json({
                    success: false,
                    message: '선정적이거나 부적절한 이미지는 업로드할 수 없습니다.'
                });
            }
            sensitivityByFileIndex = modResult.sensitivityByFileIndex || {};
        }

        // Process any uploaded images via Sharp: max 1500px, 72 DPI, WebP
        const resolvedBlocks = await processAndSavePostImages({
            postId: finalPostId,
            createdAt: new Date(),
            files: req.files || [],
            contentBlocks: parsedBlocks,
            sensitivityByFileIndex
        });

        const pinPetIds = [];
        for (const b of resolvedBlocks || []) {
            if (b?.type === 'image' && Array.isArray(b.pins)) {
                for (const pin of b.pins) {
                    if (pin?.pin_type === 'PET' && pin?.pet_id) {
                        pinPetIds.push(pin.pet_id);
                    }
                }
            }
        }
        const resolvedAutoPetId = auto_journal_pet_id || parsedPets[0] || pinPetIds[0] || null;

        const result = await postService.createPost(userId, {
            postId: finalPostId,
            board_id,
            title: title.trim(),
            content: resolvedBlocks,
            selected_pets: parsedPets,
            tags: parsedTags,
            status: 'PUBLISHED',
            enableAutoJournalHook: true,
            auto_journal,
            auto_journal_pet_id: resolvedAutoPetId,
            auto_journal_journey_id
        });

        return res.status(201).json({
            success: true,
            message: '게시글이 성공적으로 발행되었습니다.',
            postId: finalPostId,
            ...result
        });
    } catch (e) {
        next(e);
    }
};

export const saveDraft = async (req, res, next) => {
    try {
        const userId = req.user?.userId;
        if (!userId) {
            return res.status(401).json({
                success: false,
                message: '로그인이 필요한 서비스입니다.'
            });
        }

        let { board_id, title = '', content, blocks, selected_pets, tags, postId } = req.body;
        const normalizedDraftBoardId = (typeof board_id === 'string' && board_id.trim()) ? board_id.trim() : null;
        if (normalizedDraftBoardId) {
            const exists = await postService.isValidBoardId(normalizedDraftBoardId);
            if (!exists) {
                return res.status(400).json({
                    success: false,
                    message: '유효하지 않은 카테고리입니다.'
                });
            }
        }
        board_id = normalizedDraftBoardId;

        let parsedBlocks = [];
        try {
            const rawBlocks = blocks || content || '[]';
            parsedBlocks = typeof rawBlocks === 'string' ? JSON.parse(rawBlocks) : rawBlocks;
        } catch (e) {
            parsedBlocks = [];
        }

        let parsedPets = [];
        try {
            parsedPets = typeof selected_pets === 'string' ? JSON.parse(selected_pets) : (selected_pets || []);
        } catch (e) {
            parsedPets = [];
        }

        let parsedTags = [];
        try {
            parsedTags = typeof tags === 'string' ? JSON.parse(tags) : (tags || []);
        } catch (e) {
            parsedTags = [];
        }

        const pinUrlCheck = await validatePostPinUrls(parsedBlocks);
        if (!pinUrlCheck.valid) {
            return res.status(400).json({
                success: false,
                message: '허용되지 않은 외부 쇼핑몰 링크입니다. 제휴 쇼핑몰(쿠팡, 네이버 등) URL만 등록할 수 있습니다.'
            });
        }

        const finalPostId = postId || generatePostId();

        // OpenAI Moderation API check on newly uploaded images
        let sensitivityByFileIndex = {};
        if (req.files && req.files.length > 0) {
            const modResult = await moderatePostUploadFiles({
                files: req.files,
                contentBlocks: parsedBlocks
            });
            if (modResult.blocked) {
                return res.status(400).json({
                    success: false,
                    message: '선정적이거나 부적절한 이미지는 업로드할 수 없습니다.'
                });
            }
            sensitivityByFileIndex = modResult.sensitivityByFileIndex || {};
        }

        // Process any uploaded images via Sharp: max 1500px, 72 DPI, WebP
        const resolvedBlocks = await processAndSavePostImages({
            postId: finalPostId,
            createdAt: new Date(),
            files: req.files || [],
            contentBlocks: parsedBlocks,
            sensitivityByFileIndex
        });

        const result = await postService.createPost(userId, {
            postId: finalPostId,
            board_id,
            title: (title || '').trim(),
            content: resolvedBlocks,
            selected_pets: parsedPets,
            tags: parsedTags,
            status: 'DRAFT'
        });

        return res.status(200).json({
            success: true,
            message: '임시 저장이 완료되었습니다.',
            postId: finalPostId,
            ...result
        });
    } catch (e) {
        next(e);
    }
};

export const getUserDraft = async (req, res, next) => {
    try {
        const userId = req.user?.userId;
        if (!userId) {
            return res.status(401).json({ success: false, message: '로그인이 필요합니다.' });
        }
        const draftId = typeof req.query?.draftId === 'string' ? req.query.draftId.trim() : null;
        const [draft, drafts] = await Promise.all([
            postService.getUserDraft(userId, draftId),
            postService.getUserDrafts(userId)
        ]);
        return res.status(200).json({
            success: true,
            draft,
            drafts
        });
    } catch (e) {
        next(e);
    }
};

export const deleteDraft = async (req, res, next) => {
    try {
        const userId = req.user?.userId;
        if (!userId) {
            return res.status(401).json({ success: false, message: '로그인이 필요합니다.' });
        }
        const postId = req.params.postId;
        const result = await postService.deleteDraft(userId, postId);
        return res.status(200).json(result);
    } catch (e) {
        next(e);
    }
};

export const deletePost = async (req, res, next) => {
    try {
        const userId = req.user?.userId;
        if (!userId) {
            return res.status(401).json({ success: false, message: '로그인이 필요합니다.' });
        }
        const postId = req.params.id;
        const result = await postService.deletePost(userId, postId, req.user?.role);
        return res.status(200).json(result);
    } catch (e) {
        next(e);
    }
};

export const parseUrlMetadata = async (req, res, next) => {
    try {
        const { url } = req.body || {};
        const trimmedUrl = typeof url === 'string' ? url.trim() : '';
        if (!trimmedUrl) {
            return res.status(400).json({
                success: false,
                message: '허용되지 않은 외부 쇼핑몰 링크입니다. 제휴 쇼핑몰(쿠팡, 네이버 등) URL만 등록할 수 있습니다.'
            });
        }

        const allowedDomains = await getActiveAllowedDomains();
        if (!isValidAffiliateUrl(trimmedUrl, allowedDomains) || !(await verifyUrlRedirectWhitelist(trimmedUrl, allowedDomains))) {
            return res.status(400).json({
                success: false,
                message: '허용되지 않은 외부 쇼핑몰 링크입니다. 제휴 쇼핑몰(쿠팡, 네이버 등) URL만 등록할 수 있습니다.'
            });
        }

        let targetUrl = trimmedUrl;
        let partnersShortenUrl = null;

        // 1. 쿠팡 URL인 경우 먼저 내 쿠팡 파트너스 변환 API를 통해 파트너스 단축 URL 생성
        if (isCoupangUrl(trimmedUrl)) {
            try {
                partnersShortenUrl = await convertToCoupangPartnersUrl(trimmedUrl);
                if (partnersShortenUrl) {
                    targetUrl = partnersShortenUrl;
                }
            } catch (cpErr) {
                console.log('[Coupang Partners] URL 변환 건너뜀 (키 미입력 또는 오류):', cpErr.message);
                // 키 미입력 시에는 원본 URL로 스크래핑 진행
            }
        }

        // 2. 파트너스 URL(또는 원본 URL)로 메타데이터 스크래핑 진행
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 7000);

        try {
            let response = await fetch(targetUrl, {
                signal: controller.signal,
                redirect: 'follow',
                headers: {
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
                    'Accept-Language': 'ko-KR,ko;q=0.9,en-US;q=0.8,en;q=0.7',
                }
            });

            // 만약 파트너스 링크 리다이렉트 응답이 원활하지 않을 경우 원본 URL로 안전하게 폴백
            if (!response.ok && targetUrl !== url) {
                response = await fetch(url, {
                    signal: controller.signal,
                    redirect: 'follow',
                    headers: {
                        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
                        'Accept-Language': 'ko-KR,ko;q=0.9,en-US;q=0.8,en;q=0.7',
                    }
                });
            }

            clearTimeout(timeout);

            if (!response.ok) {
                return res.status(200).json({
                    success: false,
                    message: '해당 쇼핑몰 웹페이지에서 메타데이터를 직접 읽을 수 없습니다.',
                    url: targetUrl,
                    partners_url: partnersShortenUrl
                });
            }

            const html = await response.text();
            const $ = cheerio.load(html);

            const title = $('meta[property="og:title"]').attr('content') ||
                          $('meta[name="twitter:title"]').attr('content') ||
                          $('title').text().trim() || '';

            let siteName = $('meta[property="og:site_name"]').attr('content') ||
                           $('meta[name="twitter:site"]').attr('content') || '';

            const image = $('meta[property="og:image"]').attr('content') ||
                          $('meta[name="twitter:image"]').attr('content') || '';

            let price = $('meta[property="product:price:amount"]').attr('content') ||
                        $('meta[property="og:price:amount"]').attr('content') ||
                        $('meta[name="twitter:data1"]').attr('content') || 0;

            if (!siteName) {
                try {
                    const parsedUrl = new URL(url);
                    if (parsedUrl.hostname.includes('naver')) siteName = '네이버 스마트스토어';
                    else if (parsedUrl.hostname.includes('coupang')) siteName = '쿠팡';
                    else if (parsedUrl.hostname.includes('ohou')) siteName = '오늘의집';
                    else if (parsedUrl.hostname.includes('kurly')) siteName = '마켓컬리';
                    else siteName = parsedUrl.hostname.replace('www.', '');
                } catch (_) {}
            }

            const cleanPrice = typeof price === 'string' ? Number(price.replace(/[^0-9]/g, '')) : Number(price) || 0;

            if (!title) {
                return res.status(200).json({
                    success: false,
                    message: '상품명을 메타태그에서 자동으로 찾을 수 없습니다.',
                    url: targetUrl,
                    partners_url: partnersShortenUrl
                });
            }

            return res.status(200).json({
                success: true,
                product_name: title.replace(/ : 네이버 쇼핑| : 네이버 스마트스토어| : 쿠팡| - 오늘의집/g, '').trim(),
                brand_name: siteName,
                thumbnail_url: image,
                price: cleanPrice,
                url: targetUrl,
                partners_url: partnersShortenUrl
            });
        } catch (fetchErr) {
            clearTimeout(timeout);
            return res.status(200).json({
                success: false,
                message: 'URL 메타데이터를 자동으로 추출할 수 없습니다. 수동으로 상품명과 가격을 입력해주세요.',
                url: targetUrl,
                partners_url: partnersShortenUrl
            });
        }
    } catch (e) {
        next(e);
    }
};

export const getUserPosts = async (req, res, next) => {
    try {
        const userId = req.user?.userId;
        if (!userId) {
            return res.status(401).json({ success: false, message: '로그인이 필요한 서비스입니다.' });
        }
        const rows = await postService.getUserPosts(userId);
        return res.status(200).json(rows);
    } catch (e) {
        next(e);
    }
};

export const getUserBookmarks = async (req, res, next) => {
    try {
        const userId = req.user?.userId;
        if (!userId) {
            return res.status(401).json({ success: false, message: '로그인이 필요한 서비스입니다.' });
        }
        const rows = await postService.getUserBookmarks(userId);
        return res.status(200).json(rows);
    } catch (e) {
        next(e);
    }
};

export const getUserLikes = async (req, res, next) => {
    try {
        const userId = req.user?.userId;
        if (!userId) {
            return res.status(401).json({ success: false, message: '로그인이 필요한 서비스입니다.' });
        }
        const rows = await postService.getUserLikes(userId);
        return res.status(200).json(rows);
    } catch (e) {
        next(e);
    }
};


// 수정용 게시글 조회 (본인의 발행 글만)
export const getEditablePost = async (req, res, next) => {
    try {
        const userId = req.user?.userId;
        if (!userId) {
            return res.status(401).json({ success: false, message: '로그인이 필요합니다.' });
        }
        const post = await postService.getEditablePost(userId, req.params.id);
        return res.status(200).json({ success: true, post });
    } catch (e) {
        if (e.status) {
            return res.status(e.status).json({ success: false, message: e.message });
        }
        next(e);
    }
};

// 게시글 수정 (본인 글만) - 기존 이미지는 유지, 신규 이미지는 고유 파일명으로 저장
export const updatePost = async (req, res, next) => {
    try {
        const userId = req.user?.userId;
        if (!userId) {
            return res.status(401).json({ success: false, message: '로그인이 필요한 서비스입니다.' });
        }
        const postId = req.params.id;

        let meta;
        try {
            meta = await postService.getOwnedPublishedPostMeta(userId, postId);
        } catch (e) {
            if (e.status) {
                return res.status(e.status).json({ success: false, message: e.message });
            }
            throw e;
        }

        const {
            board_id: rawBoardId,
            title = '',
            content,
            blocks,
            selected_pets,
            tags,
            auto_journal,
            auto_journal_pet_id,
            auto_journal_journey_id
        } = req.body;

        const boardCheck = await validateBoardIdForPublish(rawBoardId);
        if (!boardCheck.valid) {
            return res.status(400).json({ success: false, message: boardCheck.message });
        }
        const board_id = boardCheck.boardId;

        const parseJson = (raw, fallback) => {
            try {
                return typeof raw === 'string' ? JSON.parse(raw) : (raw || fallback);
            } catch (e) {
                return fallback;
            }
        };
        const parsedBlocks = parseJson(blocks || content, []);
        const parsedPets = parseJson(selected_pets, []);
        const parsedTags = parseJson(tags, []);

        if (!title || !title.trim()) {
            return res.status(400).json({ success: false, message: '게시글 제목을 입력해주세요.' });
        }

        const pinUrlCheck = await validatePostPinUrls(parsedBlocks);
        if (!pinUrlCheck.valid) {
            return res.status(400).json({
                success: false,
                message: '허용되지 않은 외부 쇼핑몰 링크입니다. 제휴 쇼핑몰(쿠팡, 네이버 등) URL만 등록할 수 있습니다.'
            });
        }

        // OpenAI Moderation API check on newly uploaded images
        let sensitivityByFileIndex = {};
        if (req.files && req.files.length > 0) {
            const modResult = await moderatePostUploadFiles({
                files: req.files,
                contentBlocks: parsedBlocks
            });
            if (modResult.blocked) {
                return res.status(400).json({
                    success: false,
                    message: '선정적이거나 부적절한 이미지는 업로드할 수 없습니다.'
                });
            }
            sensitivityByFileIndex = modResult.sensitivityByFileIndex || {};
        }

        // 기존 게시글 생성일 기준 폴더에 저장 (삭제 시 폴더 단위 정리 규칙 유지)
        const resolvedBlocks = await processAndSavePostImages({
            postId,
            createdAt: meta.created_at,
            files: req.files || [],
            contentBlocks: parsedBlocks,
            uniqueNames: true,
            sensitivityByFileIndex
        });

        const pinPetIds = [];
        for (const b of resolvedBlocks || []) {
            if (b?.type === 'image' && Array.isArray(b.pins)) {
                for (const pin of b.pins) {
                    if (pin?.pin_type === 'PET' && pin?.pet_id) {
                        pinPetIds.push(pin.pet_id);
                    }
                }
            }
        }
        const resolvedAutoPetId = auto_journal_pet_id || parsedPets[0] || pinPetIds[0] || null;

        const result = await postService.createPost(userId, {
            postId,
            board_id,
            title: title.trim(),
            content: resolvedBlocks,
            selected_pets: parsedPets,
            tags: parsedTags,
            status: 'PUBLISHED',
            enableAutoJournalHook: true,
            isPostUpdate: true,
            auto_journal,
            auto_journal_pet_id: resolvedAutoPetId,
            auto_journal_journey_id
        });

        // 본문에서 제거된 이미지 파일 정리 (해당 게시글에 연결된 포토카드 이미지는 보존)
        const cardKeepUrls = await getCardImageUrlsByPostId(postId);
        await cleanupUnusedPostImages(
            postId,
            meta.created_at,
            [
                ...resolvedBlocks.filter((b) => b.type === 'image').map((b) => b.image_url),
                ...cardKeepUrls
            ]
        );

        return res.status(200).json({
            success: true,
            message: '게시글이 수정되었습니다.',
            postId,
            ...result
        });
    } catch (e) {
        next(e);
    }
};


// 댓글 수정 (본인 댓글만)
export const updateComment = async (req, res, next) => {
    try {
        const { commentId } = req.params;
        const userId = req.user?.userId;
        const content = (req.body?.content || '').trim();

        if (!userId) {
            return res.status(401).json({ success: false, message: '로그인이 필요한 서비스입니다.' });
        }
        if (!content) {
            return res.status(400).json({ success: false, message: '댓글 내용을 입력해주세요.' });
        }
        if (content.length > 500) {
            return res.status(400).json({ success: false, message: '댓글은 500자 이내로 입력해주세요.' });
        }

        const result = await postService.updateComment(commentId, userId, content);
        return res.status(200).json({ success: true, message: '댓글이 수정되었습니다.', ...result });
    } catch (e) {
        if (e.message === 'COMMENT_NOT_FOUND') {
            return res.status(404).json({ success: false, message: '댓글을 찾을 수 없습니다.' });
        }
        if (e.message === 'FORBIDDEN') {
            return res.status(403).json({ success: false, message: '본인이 작성한 댓글만 수정할 수 있습니다.' });
        }
        next(e);
    }
};

// 에디터 이미지 선택 시 즉시 사전 모더레이션 검사
export const moderateImage = async (req, res, next) => {
    try {
        const userId = req.user?.userId;
        if (!userId) {
            return res.status(401).json({ success: false, message: '로그인이 필요한 서비스입니다.' });
        }

        const files = req.files || [];
        if (!Array.isArray(files) || files.length === 0) {
            return res.status(400).json({
                success: false,
                message: '검사할 이미지 파일이 없습니다.'
            });
        }

        const results = await Promise.all(
            files.map(async (file, index) => {
                const verdict = await moderateImageBuffer(file.buffer);
                return {
                    index,
                    blocked: Boolean(verdict.blocked),
                    is_sensitive: Boolean(verdict.isSensitive),
                    reason: verdict.reason || null
                };
            })
        );

        return res.status(200).json({
            success: true,
            results
        });
    } catch (e) {
        next(e);
    }
};

// 작성자 댓글 고정/해제 토글 (최대 2개)
export const togglePinComment = async (req, res, next) => {
    try {
        const userId = req.user?.userId;
        if (!userId) {
            return res.status(401).json({ success: false, message: '로그인이 필요한 서비스입니다.' });
        }

        const { id: postId, commentId } = req.params;
        const result = await postService.togglePinComment(postId, commentId, userId);
        return res.status(200).json({
            success: true,
            ...result
        });
    } catch (e) {
        if (e.message === 'POST_NOT_FOUND') {
            return res.status(404).json({ success: false, message: '게시글을 찾을 수 없습니다.' });
        }
        if (e.message === 'COMMENT_NOT_FOUND') {
            return res.status(404).json({ success: false, message: '댓글을 찾을 수 없습니다.' });
        }
        if (e.message === 'FORBIDDEN') {
            return res.status(403).json({ success: false, message: '게시글 작성자만 댓글을 고정할 수 있습니다.' });
        }
        if (e.message === 'PIN_LIMIT_EXCEEDED') {
            return res.status(400).json({ success: false, message: '댓글은 최대 2개까지만 고정할 수 있습니다.' });
        }
        next(e);
    }
};

export const getUserReportedDeletedPosts = async (req, res, next) => {
    try {
        const userId = req.user?.userId;
        if (!userId) return res.status(401).json({ success: false, message: '로그인이 필요합니다.' });
        const posts = await postService.getUserReportedDeletedPosts(userId);
        return res.status(200).json({ success: true, posts });
    } catch (e) {
        next(e);
    }
};

export const submitPostAppeal = async (req, res, next) => {
    try {
        const userId = req.user?.userId;
        if (!userId) return res.status(401).json({ success: false, message: '로그인이 필요합니다.' });
        const { id } = req.params;
        const { reason } = req.body || {};
        const result = await postService.submitPostAppeal(userId, id, reason);
        return res.status(200).json(result);
    } catch (e) {
        if (e.status) {
            return res.status(e.status).json({ success: false, message: e.message });
        }
        next(e);
    }
};

export const createPostReport = async (req, res, next) => {
    try {
        const userId = req.user?.userId;
        if (!userId) return res.status(401).json({ success: false, message: '로그인이 필요합니다.' });
        const { id } = req.params;
        const { reason, detail } = req.body || {};
        const result = await postService.createPostReport(userId, id, { reason, detail });
        return res.status(201).json(result);
    } catch (e) {
        if (e.status) {
            return res.status(e.status).json({ success: false, message: e.message });
        }
        next(e);
    }
};

export const toggleCommentLike = async (req, res, next) => {
    try {
        const { commentId } = req.params;
        const userId = req.user?.userId;
        if (!userId) {
            return res.status(401).json({ success: false, message: '로그인이 필요한 서비스입니다.' });
        }
        const result = await postService.toggleCommentLike(commentId, userId);
        return res.status(200).json({ success: true, ...result });
    } catch (e) {
        if (e.message === 'COMMENT_NOT_FOUND') {
            return res.status(404).json({ success: false, message: '댓글을 찾을 수 없습니다.' });
        }
        next(e);
    }
};
