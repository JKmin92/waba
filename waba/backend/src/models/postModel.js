import db from '../../config/db.js';
import { createNotificationSafe } from './notificationModel.js';
import { getPetCardById, getPetCardsByIds, getCardImageUrlsByPostId } from './petCardModel.js';
import { generateCommentId, generatePostId } from '../../utils/simpleUtils.js';
import { deletePostFolder } from '../../utils/imageUtils.js';

export const getMainPostList = async () => {
    const sql = `
        SELECT 
            -- 1) item.post : posts 테이블 기본 정보 상자 (DB 컬럼명 snake_case 그대로!)
            JSON_OBJECT(
                'id', p.id,
                'board_id', p.board_id,
                'user_id', p.user_id,
                'curation_grade', p.curation_grade,
                'curation_target_species', p.curation_target_species,
                'title', p.title,
                'content', p.content,
                'related_disease_id', p.related_disease_id,
                'is_vet_verified', (p.is_vet_verified = 1),
                'view_count', p.view_count,
                'like_count', p.like_count,
                'bookmark_count', p.bookmark_count,
                'comment_count', p.comment_count,
                'status', p.status,
                'promoted_at', p.promoted_at,
                'created_at', p.created_at
            ) AS post,

            -- 1-1) item.board : 게시판 마스터 정보
            JSON_OBJECT(
                'id', b.id,
                'name', b.name,
                'description', b.description,
                'allow_product_pins', (b.allow_product_pins = 1),
                'allow_vet_verify', (b.allow_vet_verify = 1)
            ) AS board,

            -- 2) item.user : users 테이블 작성자 정보 상자
            JSON_OBJECT(
                'id', u.id,
                'nickname', u.nickname,
                'profile_image_url', u.profile_image_url,
                'status', u.status,
                'withdrawn_purged_at', u.withdrawn_purged_at,
                'mentor_badge', u.mentor_badge,
                'vet_license_info', u.vet_license_info,
                'is_multi_species', (u.is_multi_species = 1)
            ) AS user,

            -- 3) item.post_images : post_images 테이블 사진 배열
            COALESCE((
                SELECT JSON_ARRAYAGG(
                    JSON_OBJECT(
                        'id', pi.id,
                        'post_id', pi.post_id,
                        'image_url', pi.image_url,
                        'is_thumbnail', (pi.is_thumbnail = 1),
                        'is_ai_generated', (pi.is_ai_generated = 1),
                        'is_sensitive', (pi.is_sensitive = 1),
                        'sort_order', pi.sort_order
                    )
                )
                FROM post_images pi
                WHERE pi.post_id = p.id
            ), JSON_ARRAY()) AS post_images,

            -- 4) item.post_pets : post_pets + pets 테이블 연결된 반려동물 배열 (이미지 핀 포함)
            COALESCE((
                SELECT JSON_ARRAYAGG(
                    JSON_OBJECT(
                        'pet_id', pt.id,
                        'name', pt.name,
                        'species', pt.species,
                        'custom_species', pt.custom_species,
                        'breed', pt.breed,
                        'weight_kg', COALESCE(pp.weight_at_post_kg, pt.latest_weight_kg),
                        'age_months', pp.age_months_at_post,
                        'avatar_url', pt.current_avatar_url
                    )
                )
                FROM pets pt
                LEFT JOIN post_pets pp ON pp.post_id = p.id AND pp.pet_id = pt.id
                WHERE pt.id IN (
                    SELECT pet_id FROM post_pets WHERE post_id = p.id
                    UNION
                    SELECT pin.pet_id 
                    FROM product_pins pin
                    JOIN post_images pi_pin ON pin.post_image_id = pi_pin.id
                    WHERE pi_pin.post_id = p.id 
                      AND pin.pin_type = 'PET' 
                      AND pin.pet_id IS NOT NULL
                )
            ), JSON_ARRAY()) AS post_pets,

            -- 5) item.product_pins : 사진 위 통합 핀(+) 배열 (자사몰 + 외부몰 + 펫 태그 자동 통합)
            COALESCE((
                SELECT JSON_ARRAYAGG(
                    JSON_OBJECT(
                        'pin_id', pin.id,
                        'post_image_id', pin.post_image_id,
                        'pin_type', pin.pin_type,
                        'pos_x', pin.pos_x,
                        'pos_y', pin.pos_y,
                        'is_official', (pin.product_id IS NOT NULL),
                        'product_id', pin.product_id,
                        'product_name', CASE
                            WHEN pin.pin_type = 'PET' THEN
                                CASE
                                    WHEN pt_pin.name IS NOT NULL THEN
                                        CASE
                                            WHEN pt_pin.breed IS NOT NULL AND pt_pin.breed != '' AND pt_pin.latest_weight_kg IS NOT NULL AND pt_pin.latest_weight_kg > 0
                                                THEN CONCAT(pt_pin.name, ' (', pt_pin.breed, ', ', pt_pin.latest_weight_kg, 'kg)')
                                            WHEN pt_pin.breed IS NOT NULL AND pt_pin.breed != ''
                                                THEN CONCAT(pt_pin.name, ' (', pt_pin.breed, ')')
                                            WHEN pt_pin.latest_weight_kg IS NOT NULL AND pt_pin.latest_weight_kg > 0
                                                THEN CONCAT(pt_pin.name, ' (', pt_pin.latest_weight_kg, 'kg)')
                                            ELSE pt_pin.name
                                        END
                                    ELSE COALESCE(pin.external_product_name, '반려동물')
                                END
                            ELSE COALESCE(prd.name, pin.external_product_name, pt_pin.name)
                        END,
                        'brand_name', CASE
                            WHEN pin.pin_type = 'PET' THEN
                                CASE
                                    WHEN pt_pin.breed IS NOT NULL AND pt_pin.breed != '' AND pt_pin.latest_weight_kg IS NOT NULL AND pt_pin.latest_weight_kg > 0
                                        THEN CONCAT(pt_pin.breed, ' · ', pt_pin.latest_weight_kg, 'kg')
                                    WHEN pt_pin.breed IS NOT NULL AND pt_pin.breed != ''
                                        THEN pt_pin.breed
                                    WHEN pt_pin.latest_weight_kg IS NOT NULL AND pt_pin.latest_weight_kg > 0
                                        THEN CONCAT(pt_pin.latest_weight_kg, 'kg')
                                    ELSE '반려동물 태그'
                                END
                            WHEN pin.product_id IS NOT NULL THEN 'WABAMI'
                            ELSE pin.external_brand_name
                        END,
                        'price', COALESCE(prd.sale_price, pin.external_price, 0),
                        'reward_rate', COALESCE(prd.reward_rate, 0),
                        'thumbnail_url', COALESCE(prd.thumbnail_url, pin.external_image_url, pt_pin.current_avatar_url),
                        'external_url', pin.external_url,
                        'pet_id', pin.pet_id,
                        'pin_option_memo', pin.pin_option_memo,
                        'used_pet_names', COALESCE((
                            SELECT JSON_ARRAYAGG(pt2.name)
                            FROM pin_pet_mappings ppm
                            JOIN pets pt2 ON ppm.pet_id = pt2.id
                            WHERE ppm.pin_id = pin.id
                        ), JSON_ARRAY())
                    )
                )
                FROM product_pins pin
                JOIN post_images pi2 ON pin.post_image_id = pi2.id
                LEFT JOIN products prd ON pin.product_id = prd.id
                LEFT JOIN pets pt_pin ON pin.pet_id = pt_pin.id
                WHERE pi2.post_id = p.id
            ), JSON_ARRAY()) AS product_pins,

            -- 6) item.tags : 해시태그 문자열 배열
            COALESCE((
                SELECT JSON_ARRAYAGG(ptg.tag_name)
                FROM post_tags ptg
                WHERE ptg.post_id = p.id
            ), JSON_ARRAY()) AS tags,

            -- 7) item.care_verification : 수의사 검증 및 질병 상태
            CASE 
                WHEN p.is_vet_verified = 1 OR p.related_disease_id IS NOT NULL THEN
                    JSON_OBJECT(
                        'vet_comment', cv.vet_comment,
                        'disease_name', pd.disease_name,
                        'disease_status', pd.status
                    )
                ELSE NULL
            END AS care_verification

        FROM posts p
        JOIN users u ON p.user_id = u.id
        JOIN boards b ON p.board_id = b.id
        LEFT JOIN care_verifications cv ON cv.post_id = p.id
        LEFT JOIN pet_diseases pd ON p.related_disease_id = pd.id
        WHERE p.status = 'PUBLISHED'
        ORDER BY 
            CASE WHEN p.curation_grade = 'MAIN_LOOKBOOK' THEN 0 ELSE 1 END,
            p.created_at DESC
    `;
    const [rows] = await db.query(sql);
    return rows;
};

export const getPostDetail = async (postId, userId = null, shouldIncrement = false) => {
    if (shouldIncrement) {
        await db.query(`UPDATE posts SET view_count = view_count + 1 WHERE id = ?`, [postId]);
    }
    const sql = `
        SELECT 
            -- 1) post : 게시글 기본 테이블 (posts)
            JSON_OBJECT(
                'id', p.id,
                'board_id', p.board_id,
                'user_id', p.user_id,
                'curation_grade', p.curation_grade,
                'curation_target_species', p.curation_target_species,
                'title', p.title,
                'content', p.content, -- 블록 에디터 JSON 배열 ([{type:'text',...}, {type:'image', image_id:...}])
                'related_disease_id', p.related_disease_id,
                'is_vet_verified', (p.is_vet_verified = 1),
                'view_count', p.view_count,
                'like_count', p.like_count,
                'bookmark_count', p.bookmark_count,
                'comment_count', p.comment_count,
                'status', p.status,
                'promoted_at', p.promoted_at,
                'created_at', p.created_at,
                'updated_at', p.updated_at
            ) AS post,
            -- 1-1) board : 게시판 마스터 정보 (boards)
            JSON_OBJECT(
                'id', b.id,
                'name', b.name,
                'description', b.description,
                'allow_product_pins', (b.allow_product_pins = 1),
                'allow_vet_verify', (b.allow_vet_verify = 1)
            ) AS board,
            -- 2) user : 작성자 정보 (users)
            JSON_OBJECT(
                'id', u.id,
                'nickname', u.nickname,
                'profile_image_url', u.profile_image_url,
                'status', u.status,
                'withdrawn_purged_at', u.withdrawn_purged_at,
                'mentor_badge', u.mentor_badge,
                'vet_license_info', u.vet_license_info,
                'is_multi_species', (u.is_multi_species = 1)
            ) AS user,
            -- 3) post_images : 본문에 사용된 모든 사진 배열 (post_images)
            COALESCE((
                SELECT JSON_ARRAYAGG(
                    JSON_OBJECT(
                        'id', pi.id,
                        'post_id', pi.post_id,
                        'image_url', pi.image_url,
                        'is_thumbnail', (pi.is_thumbnail = 1),
                        'is_ai_generated', (pi.is_ai_generated = 1),
                        'is_sensitive', (pi.is_sensitive = 1),
                        'sort_order', pi.sort_order
                    )
                )
                FROM post_images pi
                WHERE pi.post_id = p.id
                ORDER BY pi.sort_order ASC
            ), JSON_ARRAY()) AS post_images,
            -- 4) product_pins : 본문 사진들에 찍힌 통합 핀 배열 (자사몰/외부몰/펫 태그)
            COALESCE((
                SELECT JSON_ARRAYAGG(
                    JSON_OBJECT(
                        'pin_id', pin.id,
                        'post_image_id', pin.post_image_id,
                        'pin_type', pin.pin_type,
                        'pos_x', pin.pos_x,
                        'pos_y', pin.pos_y,
                        'is_official', (pin.product_id IS NOT NULL),
                        'product_id', pin.product_id,
                        'product_name', CASE
                            WHEN pin.pin_type = 'PET' THEN
                                CASE
                                    WHEN pt_pin.name IS NOT NULL THEN
                                        CASE
                                            WHEN pt_pin.breed IS NOT NULL AND pt_pin.breed != '' AND pt_pin.latest_weight_kg IS NOT NULL AND pt_pin.latest_weight_kg > 0
                                                THEN CONCAT(pt_pin.name, ' (', pt_pin.breed, ', ', pt_pin.latest_weight_kg, 'kg)')
                                            WHEN pt_pin.breed IS NOT NULL AND pt_pin.breed != ''
                                                THEN CONCAT(pt_pin.name, ' (', pt_pin.breed, ')')
                                            WHEN pt_pin.latest_weight_kg IS NOT NULL AND pt_pin.latest_weight_kg > 0
                                                THEN CONCAT(pt_pin.name, ' (', pt_pin.latest_weight_kg, 'kg)')
                                            ELSE pt_pin.name
                                        END
                                    ELSE COALESCE(pin.external_product_name, '반려동물')
                                END
                            ELSE COALESCE(prd.name, pin.external_product_name, pt_pin.name)
                        END,
                        'brand_name', CASE
                            WHEN pin.pin_type = 'PET' THEN
                                CASE
                                    WHEN pt_pin.breed IS NOT NULL AND pt_pin.breed != '' AND pt_pin.latest_weight_kg IS NOT NULL AND pt_pin.latest_weight_kg > 0
                                        THEN CONCAT(pt_pin.breed, ' · ', pt_pin.latest_weight_kg, 'kg')
                                    WHEN pt_pin.breed IS NOT NULL AND pt_pin.breed != ''
                                        THEN pt_pin.breed
                                    WHEN pt_pin.latest_weight_kg IS NOT NULL AND pt_pin.latest_weight_kg > 0
                                        THEN CONCAT(pt_pin.latest_weight_kg, 'kg')
                                    ELSE '반려동물 태그'
                                END
                            WHEN pin.product_id IS NOT NULL THEN 'WABAMI'
                            ELSE pin.external_brand_name
                        END,
                        'price', COALESCE(prd.sale_price, pin.external_price, 0),
                        'reward_rate', COALESCE(prd.reward_rate, 0),
                        'thumbnail_url', COALESCE(prd.thumbnail_url, pin.external_image_url, pt_pin.current_avatar_url),
                        'external_url', pin.external_url,
                        'pet_id', pin.pet_id,
                        'pin_option_memo', pin.pin_option_memo
                    )
                )
                FROM product_pins pin
                JOIN post_images pi2 ON pin.post_image_id = pi2.id
                LEFT JOIN products prd ON pin.product_id = prd.id
                LEFT JOIN pets pt_pin ON pin.pet_id = pt_pin.id
                WHERE pi2.post_id = p.id
            ), JSON_ARRAY()) AS product_pins,
            -- 5) post_pets : 하단 '이 게시글에 태그된 반려동물' 요약용 펫 정보 (post_pets + pets + 이미지 핀 태그 반려동물 통합)
            COALESCE((
                SELECT JSON_ARRAYAGG(
                    JSON_OBJECT(
                        'pet_id', pt.id,
                        'name', pt.name,
                        'species', pt.species,
                        'custom_species', pt.custom_species,
                        'breed', pt.breed,
                        'weight_kg', COALESCE(pp.weight_at_post_kg, pt.latest_weight_kg),
                        'age_months', pp.age_months_at_post,
                        'avatar_url', pt.current_avatar_url
                    )
                )
                FROM pets pt
                LEFT JOIN post_pets pp ON pp.post_id = p.id AND pp.pet_id = pt.id
                WHERE pt.id IN (
                    SELECT pet_id FROM post_pets WHERE post_id = p.id
                    UNION
                    SELECT pin.pet_id 
                    FROM product_pins pin
                    JOIN post_images pi_pin ON pin.post_image_id = pi_pin.id
                    WHERE pi_pin.post_id = p.id 
                      AND pin.pin_type = 'PET' 
                      AND pin.pet_id IS NOT NULL
                )
            ), JSON_ARRAY()) AS post_pets,
            -- 6) tags : 해시태그 목록 (post_tags)
            COALESCE((
                SELECT JSON_ARRAYAGG(ptg.tag_name)
                FROM post_tags ptg
                WHERE ptg.post_id = p.id
            ), JSON_ARRAY()) AS tags,
            -- 7) comments : 하단 댓글 목록 (comments + users)
            COALESCE((
                SELECT JSON_ARRAYAGG(
                    JSON_OBJECT(
                        'id', c.id,
                        'user_id', c.user_id,
                        'content', c.content,
                        'like_count', c.like_count,
                        'is_liked', COALESCE((
                            SELECT 1
                            FROM comment_likes cl
                            WHERE cl.comment_id = c.id AND cl.user_id = ?
                            LIMIT 1
                        ), 0) = 1,
                        'is_anonymous', (c.is_anonymous = 1),
                        'is_pinned', (c.is_pinned = 1),
                        'pinned_at', c.pinned_at,
                        'created_at', c.created_at,
                        'author', JSON_OBJECT(
                            'id', cu.id,
                            'nickname', IF(c.is_anonymous = 1, '익명 집사', cu.nickname),
                            'profile_image_url', IF(c.is_anonymous = 1, NULL, cu.profile_image_url),
                            'status', cu.status,
                            'withdrawn_purged_at', cu.withdrawn_purged_at
                        )
                    )
                )
                FROM comments c
                JOIN users cu ON c.user_id = cu.id
                WHERE c.post_id = p.id AND c.status = 'ACTIVE'
                ORDER BY c.is_pinned DESC, c.pinned_at DESC, c.created_at ASC
            ), JSON_ARRAY()) AS comments,
            -- 9) 로그인 사용자의 인터랙션 여부
            COALESCE((
                SELECT 1 
                FROM post_interactions 
                WHERE post_id = p.id AND user_id = ? AND interaction_type = 'LIKE'
                LIMIT 1
            ), 0) = 1 AS is_liked,
            COALESCE((
                SELECT 1 
                FROM post_interactions 
                WHERE post_id = p.id AND user_id = ? AND interaction_type = 'BOOKMARK'
                LIMIT 1
            ), 0) = 1 AS is_bookmarked
        FROM posts p
        JOIN users u ON p.user_id = u.id
        JOIN boards b ON p.board_id = b.id
        WHERE p.id = ? AND p.status = 'PUBLISHED'
        LIMIT 1`;

    const [rows] = await db.query(sql, [userId || '', userId || '', userId || '', postId]);
    if (!rows[0]) return null;

    const sortedComments = Array.isArray(rows[0].comments)
        ? [...rows[0].comments]
            .map((c) => ({ ...c, is_liked: Boolean(c.is_liked) }))
            .sort((a, b) => {
            const pinDiff = (b.is_pinned ? 1 : 0) - (a.is_pinned ? 1 : 0);
            if (pinDiff !== 0) return pinDiff;
            if (a.is_pinned && b.is_pinned) {
                return new Date(b.pinned_at || 0).getTime() - new Date(a.pinned_at || 0).getTime();
            }
            return new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime();
        })
        : [];

    const [linkedJourneyRows] = await db.query(
        `SELECT DISTINCT pj.id, pj.note_code, pj.title
         FROM pet_history_posts php
         JOIN pet_histories ph ON ph.id = php.history_id
         JOIN pet_journeys pj ON pj.id = ph.journey_id
         WHERE php.post_id = ?
           AND ph.journey_id IS NOT NULL
           AND pj.share_scope = 'PUBLIC'
         ORDER BY pj.id DESC`,
        [postId]
    );

    let attached_cards = [];
    try {
        const rawContent = rows[0].post?.content ?? rows[0].content;
        const blocks = typeof rawContent === 'string'
            ? JSON.parse(rawContent)
            : rawContent;
        if (Array.isArray(blocks)) {
            const cardIds = blocks
                .filter((b) => b?.type === 'pet_card' && b?.card_id)
                .map((b) => Number(b.card_id))
                .filter((id) => Number.isInteger(id) && id > 0);
            if (cardIds.length > 0) {
                attached_cards = await getPetCardsByIds(cardIds);
            }
        }
    } catch {
        attached_cards = [];
    }

    return {
        ...rows[0],
        comments: sortedComments,
        is_liked: Boolean(rows[0].is_liked),
        is_bookmarked: Boolean(rows[0].is_bookmarked),
        linked_journeys: Array.isArray(linkedJourneyRows) ? linkedJourneyRows : [],
        attached_cards
    };
}

export const togglePostLike = async (postId, userId) => {
    // 1. 기존 좋아요 여부 확인
    const checkSql = `
        SELECT id FROM post_interactions 
        WHERE post_id = ? AND user_id = ? AND interaction_type = 'LIKE'
    `;
    const [existing] = await db.query(checkSql, [postId, userId]);

    let isLiked = false;

    if (existing.length > 0) {
        // 이미 좋아요 한 상태 -> 취소
        await db.query(
            `DELETE FROM post_interactions WHERE id = ?`,
            [existing[0].id]
        );
        await db.query(
            `UPDATE posts SET like_count = GREATEST(like_count - 1, 0) WHERE id = ?`,
            [postId]
        );
        isLiked = false;
    } else {
        // 좋아요 등록
        await db.query(
            `INSERT INTO post_interactions (post_id, user_id, interaction_type, created_at) VALUES (?, ?, 'LIKE', NOW())`,
            [postId, userId]
        );
        await db.query(
            `UPDATE posts SET like_count = like_count + 1 WHERE id = ?`,
            [postId]
        );
        isLiked = true;
    }

    // 최신 like_count 조회
    const [postRows] = await db.query(
        `SELECT like_count, user_id, title FROM posts WHERE id = ?`,
        [postId]
    );

    if (isLiked && postRows[0]?.user_id) {
        const [[actor]] = await db.query(`SELECT nickname FROM users WHERE id = ? LIMIT 1`, [userId]);
        const actorName = actor?.nickname || '집사';
        await createNotificationSafe({
            recipientUserId: postRows[0].user_id,
            actorUserId: userId,
            type: 'POST_LIKE',
            title: `${actorName}님이 내 게시글을 좋아해요`,
            targetTitle: postRows[0].title || null,
            linkUrl: `/post/${postId}`,
            referenceType: 'POST',
            referenceId: String(postId),
            deduplicateWindowHours: 24
        });
    }

    return {
        is_liked: isLiked,
        like_count: postRows[0]?.like_count ?? 0
    };
}

export const togglePostBookmark = async (postId, userId) => {
    // 1. 기존 북마크 여부 확인
    const checkSql = `
        SELECT id FROM post_interactions 
        WHERE post_id = ? AND user_id = ? AND interaction_type = 'BOOKMARK'
    `;
    const [existing] = await db.query(checkSql, [postId, userId]);

    let isBookmarked = false;

    if (existing.length > 0) {
        // 이미 북마크 한 상태 -> 취소
        await db.query(
            `DELETE FROM post_interactions WHERE id = ?`,
            [existing[0].id]
        );
        await db.query(
            `UPDATE posts SET bookmark_count = GREATEST(bookmark_count - 1, 0) WHERE id = ?`,
            [postId]
        );
        isBookmarked = false;
    } else {
        // 북마크 등록
        await db.query(
            `INSERT INTO post_interactions (post_id, user_id, interaction_type, created_at) VALUES (?, ?, 'BOOKMARK', NOW())`,
            [postId, userId]
        );
        await db.query(
            `UPDATE posts SET bookmark_count = bookmark_count + 1 WHERE id = ?`,
            [postId]
        );
        isBookmarked = true;
    }

    // 최신 bookmark_count 조회
    const [postRows] = await db.query(
        `SELECT bookmark_count FROM posts WHERE id = ?`,
        [postId]
    );

    return {
        is_bookmarked: isBookmarked,
        bookmark_count: postRows[0]?.bookmark_count ?? 0
    };
}

export const createComment = async (postId, userId, { content, parent_id = null, is_anonymous = false }) => {
    const commentId = generateCommentId();
    const isAnon = is_anonymous ? 1 : 0;

    // 1. 댓글 INSERT
    const insertSql = `
        INSERT INTO comments (
            id, post_id, user_id, parent_id, content, is_anonymous, status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, 'ACTIVE', NOW(), NOW())
    `;
    await db.query(insertSql, [commentId, postId, userId, parent_id || null, content, isAnon]);

    // 2. 게시글 comment_count + 1
    await db.query(
        `UPDATE posts SET comment_count = comment_count + 1 WHERE id = ?`,
        [postId]
    );

    // 3. 작성된 댓글 상세 & 작성자 정보 조회
    const [rows] = await db.query(`
        SELECT 
            c.id, c.content, c.like_count, c.created_at, (c.is_anonymous = 1) AS is_anonymous,
            cu.id AS author_id, cu.nickname, cu.profile_image_url
        FROM comments c
        JOIN users cu ON c.user_id = cu.id
        WHERE c.id = ?
    `, [commentId]);

    const created = rows[0];

    // 4. 최신 게시글 comment_count 조회
    const [postRows] = await db.query(
        `SELECT comment_count FROM posts WHERE id = ?`,
        [postId]
    );

    // 알림 생성 (대댓글 / 일반 댓글)
    const [[postMeta]] = await db.query(`SELECT user_id, title FROM posts WHERE id = ? LIMIT 1`, [postId]);
    const actorName = created?.is_anonymous ? '익명 집사' : (created?.nickname || '집사');
    const bodyPreview = String(content || '').trim().slice(0, 120);

    if (parent_id) {
        const [[parentComment]] = await db.query(`SELECT user_id FROM comments WHERE id = ? LIMIT 1`, [parent_id]);
        if (parentComment?.user_id) {
            await createNotificationSafe({
                recipientUserId: parentComment.user_id,
                actorUserId: userId,
                type: 'COMMENT_REPLY',
                title: `${actorName}님이 내 댓글에 답글을 남겼어요`,
                body: bodyPreview,
                targetTitle: postMeta?.title || null,
                linkUrl: `/post/${postId}`,
                referenceType: 'COMMENT',
                referenceId: String(commentId)
            });
        }
        if (postMeta?.user_id && String(postMeta.user_id) !== String(parentComment?.user_id || '')) {
            await createNotificationSafe({
                recipientUserId: postMeta.user_id,
                actorUserId: userId,
                type: 'POST_COMMENT',
                title: `${actorName}님이 댓글을 남겼어요`,
                body: bodyPreview,
                targetTitle: postMeta.title || null,
                linkUrl: `/post/${postId}`,
                referenceType: 'POST',
                referenceId: String(postId)
            });
        }
    } else if (postMeta?.user_id) {
        await createNotificationSafe({
            recipientUserId: postMeta.user_id,
            actorUserId: userId,
            type: 'POST_COMMENT',
            title: `${actorName}님이 댓글을 남겼어요`,
            body: bodyPreview,
            targetTitle: postMeta.title || null,
            linkUrl: `/post/${postId}`,
            referenceType: 'POST',
            referenceId: String(postId)
        });
    }

    return {
        comment: {
            id: created.id,
            user_id: userId,
            content: created.content,
            like_count: created.like_count || 0,
            is_liked: false,
            created_at: created.created_at,
            is_anonymous: Boolean(created.is_anonymous),
            author: {
                id: created.is_anonymous ? null : created.author_id,
                nickname: created.is_anonymous ? '익명 집사' : created.nickname,
                profile_image_url: created.is_anonymous ? null : created.profile_image_url
            }
        },
        comment_count: postRows[0]?.comment_count ?? 0
    };
};

export const deleteComment = async (commentId, userId) => {
    const [rows] = await db.query(
        `SELECT id, post_id, user_id FROM comments WHERE id = ? AND status = 'ACTIVE'`,
        [commentId]
    );

    if (rows.length === 0) {
        const error = new Error('COMMENT_NOT_FOUND');
        error.status = 404;
        throw error;
    }

    const comment = rows[0];
    if (comment.user_id !== userId) {
        const error = new Error('FORBIDDEN');
        error.status = 403;
        throw error;
    }

    // 소프트 삭제
    await db.query(`UPDATE comments SET status = 'DELETED' WHERE id = ?`, [commentId]);
    await db.query(`UPDATE posts SET comment_count = GREATEST(comment_count - 1, 0) WHERE id = ?`, [comment.post_id]);

    const [postRows] = await db.query(
        `SELECT comment_count FROM posts WHERE id = ?`,
        [comment.post_id]
    );

    return {
        comment_id: commentId,
        post_id: comment.post_id,
        comment_count: postRows[0]?.comment_count ?? 0
    };
}

export const updateComment = async (commentId, userId, content) => {
    const [rows] = await db.query(
        `SELECT id, post_id, user_id FROM comments WHERE id = ? AND status = 'ACTIVE'`,
        [commentId]
    );

    if (rows.length === 0) {
        const error = new Error('COMMENT_NOT_FOUND');
        error.status = 404;
        throw error;
    }
    if (rows[0].user_id !== userId) {
        const error = new Error('FORBIDDEN');
        error.status = 403;
        throw error;
    }

    await db.query(
        `UPDATE comments SET content = ?, updated_at = NOW() WHERE id = ?`,
        [content, commentId]
    );

    return { comment_id: commentId, post_id: rows[0].post_id, content };
}

export const togglePinComment = async (postId, commentId, userId) => {
    const [postRows] = await db.query(
        `SELECT id, user_id FROM posts WHERE id = ?`,
        [postId]
    );
    if (postRows.length === 0) {
        const error = new Error('POST_NOT_FOUND');
        error.status = 404;
        throw error;
    }
    if (postRows[0].user_id !== userId) {
        const error = new Error('FORBIDDEN');
        error.status = 403;
        throw error;
    }

    const [commentRows] = await db.query(
        `SELECT id, is_pinned FROM comments WHERE id = ? AND post_id = ? AND status = 'ACTIVE'`,
        [commentId, postId]
    );
    if (commentRows.length === 0) {
        const error = new Error('COMMENT_NOT_FOUND');
        error.status = 404;
        throw error;
    }

    const currentlyPinned = Number(commentRows[0].is_pinned) === 1;
    let nextPinned = 0;

    if (currentlyPinned) {
        await db.query(
            `UPDATE comments SET is_pinned = 0, pinned_at = NULL WHERE id = ?`,
            [commentId]
        );
        nextPinned = 0;
    } else {
        const [countRows] = await db.query(
            `SELECT COUNT(*) AS cnt FROM comments WHERE post_id = ? AND is_pinned = 1 AND status = 'ACTIVE'`,
            [postId]
        );
        if (Number(countRows[0]?.cnt || 0) >= 2) {
            const error = new Error('PIN_LIMIT_EXCEEDED');
            error.status = 400;
            throw error;
        }
        await db.query(
            `UPDATE comments SET is_pinned = 1, pinned_at = NOW() WHERE id = ?`,
            [commentId]
        );
        nextPinned = 1;
    }

    const [latestCountRows] = await db.query(
        `SELECT COUNT(*) AS cnt FROM comments WHERE post_id = ? AND is_pinned = 1 AND status = 'ACTIVE'`,
        [postId]
    );

    return {
        is_pinned: nextPinned,
        pinned_count: Number(latestCountRows[0]?.cnt || 0)
    };
}

export const getBoardList = async () => {
    const sql = `SELECT * FROM boards WHERE is_active = 1 ORDER BY sort_order ASC`;
    const [rows] = await db.query(sql);
    return rows;
}

export const isValidBoardId = async (boardId) => {
    if (!boardId || typeof boardId !== 'string' || !boardId.trim()) return false;
    const [rows] = await db.query(
        `SELECT id FROM boards WHERE id = ? AND is_active = 1 LIMIT 1`,
        [boardId.trim()]
    );
    return rows.length > 0;
}

export const getPostList = async (boardId) => {
    const isAll = !boardId || String(boardId).toUpperCase() === 'ALL';
    const whereClause = isAll ? `WHERE p.status = 'PUBLISHED'` : `WHERE p.board_id = UPPER(?) AND p.status = 'PUBLISHED'`;
    const params = isAll ? [] : [boardId];

    const sql = `
        SELECT 
            JSON_OBJECT(
                'id', p.id,
                'board_id', p.board_id,
                'user_id', p.user_id,
                'curation_grade', p.curation_grade,
                'curation_target_species', p.curation_target_species,
                'title', p.title,
                'content', p.content,
                'related_disease_id', p.related_disease_id,
                'is_vet_verified', (p.is_vet_verified = 1),
                'view_count', p.view_count,
                'like_count', p.like_count,
                'bookmark_count', p.bookmark_count,
                'comment_count', p.comment_count,
                'status', p.status,
                'promoted_at', p.promoted_at,
                'created_at', p.created_at
            ) AS post,
            JSON_OBJECT(
                'id', b.id,
                'name', b.name,
                'description', b.description,
                'allow_product_pins', (b.allow_product_pins = 1),
                'allow_vet_verify', (b.allow_vet_verify = 1)
            ) AS board,
            JSON_OBJECT(
                'id', u.id,
                'nickname', u.nickname,
                'profile_image_url', u.profile_image_url,
                'status', u.status,
                'withdrawn_purged_at', u.withdrawn_purged_at,
                'mentor_badge', u.mentor_badge,
                'vet_license_info', u.vet_license_info,
                'is_multi_species', (u.is_multi_species = 1)
            ) AS user,
            COALESCE((
                SELECT JSON_ARRAYAGG(
                    JSON_OBJECT(
                        'id', pi.id,
                        'post_id', pi.post_id,
                        'image_url', pi.image_url,
                        'is_thumbnail', (pi.is_thumbnail = 1),
                        'is_ai_generated', (pi.is_ai_generated = 1),
                        'is_sensitive', (pi.is_sensitive = 1),
                        'sort_order', pi.sort_order
                    )
                )
                FROM post_images pi
                WHERE pi.post_id = p.id
                ORDER BY pi.sort_order ASC
            ), JSON_ARRAY()) AS post_images,
            COALESCE((
                SELECT JSON_ARRAYAGG(
                    JSON_OBJECT(
                        'pet_id', pt.id,
                        'name', pt.name,
                        'species', pt.species,
                        'custom_species', pt.custom_species,
                        'breed', pt.breed,
                        'weight_kg', COALESCE(pp.weight_at_post_kg, pt.latest_weight_kg),
                        'age_months', pp.age_months_at_post,
                        'avatar_url', pt.current_avatar_url
                    )
                )
                FROM pets pt
                LEFT JOIN post_pets pp ON pp.post_id = p.id AND pp.pet_id = pt.id
                WHERE pt.id IN (
                    SELECT pet_id FROM post_pets WHERE post_id = p.id
                    UNION
                    SELECT pin.pet_id 
                    FROM product_pins pin 
                    JOIN post_images pi_pin ON pin.post_image_id = pi_pin.id 
                    WHERE pi_pin.post_id = p.id AND pin.pin_type = 'PET' AND pin.pet_id IS NOT NULL
                )
            ), JSON_ARRAY()) AS post_pets,
            COALESCE((
                SELECT JSON_ARRAYAGG(
                    JSON_OBJECT(
                        'pin_id', pin.id,
                        'post_image_id', pin.post_image_id,
                        'pin_type', pin.pin_type,
                        'pos_x', pin.pos_x,
                        'pos_y', pin.pos_y,
                        'is_official', (pin.product_id IS NOT NULL),
                        'product_id', pin.product_id,
                        'product_name', CASE
                            WHEN pin.pin_type = 'PET' THEN
                                CASE
                                    WHEN pt_pin.name IS NOT NULL THEN
                                        CASE
                                            WHEN pt_pin.breed IS NOT NULL AND pt_pin.breed != '' AND pt_pin.latest_weight_kg IS NOT NULL AND pt_pin.latest_weight_kg > 0
                                                THEN CONCAT(pt_pin.name, ' (', pt_pin.breed, ', ', pt_pin.latest_weight_kg, 'kg)')
                                            WHEN pt_pin.breed IS NOT NULL AND pt_pin.breed != ''
                                                THEN CONCAT(pt_pin.name, ' (', pt_pin.breed, ')')
                                            WHEN pt_pin.latest_weight_kg IS NOT NULL AND pt_pin.latest_weight_kg > 0
                                                THEN CONCAT(pt_pin.name, ' (', pt_pin.latest_weight_kg, 'kg)')
                                            ELSE pt_pin.name
                                        END
                                    ELSE COALESCE(pin.external_product_name, '반려동물')
                                END
                            ELSE COALESCE(prd.name, pin.external_product_name, pt_pin.name)
                        END,
                        'brand_name', CASE
                            WHEN pin.pin_type = 'PET' THEN
                                CASE
                                    WHEN pt_pin.breed IS NOT NULL AND pt_pin.breed != '' AND pt_pin.latest_weight_kg IS NOT NULL AND pt_pin.latest_weight_kg > 0
                                        THEN CONCAT(pt_pin.breed, ' · ', pt_pin.latest_weight_kg, 'kg')
                                    WHEN pt_pin.breed IS NOT NULL AND pt_pin.breed != ''
                                        THEN pt_pin.breed
                                    WHEN pt_pin.latest_weight_kg IS NOT NULL AND pt_pin.latest_weight_kg > 0
                                        THEN CONCAT(pt_pin.latest_weight_kg, 'kg')
                                    ELSE '반려동물 태그'
                                END
                            WHEN pin.product_id IS NOT NULL THEN 'WABAMI'
                            ELSE pin.external_brand_name
                        END,
                        'price', COALESCE(prd.sale_price, pin.external_price, 0),
                        'reward_rate', COALESCE(prd.reward_rate, 0),
                        'thumbnail_url', COALESCE(prd.thumbnail_url, pin.external_image_url, pt_pin.current_avatar_url),
                        'external_url', pin.external_url,
                        'pet_id', pin.pet_id,
                        'pin_option_memo', pin.pin_option_memo
                    )
                )
                FROM product_pins pin
                LEFT JOIN products prd ON pin.product_id = prd.id
                LEFT JOIN pets pt_pin ON pin.pet_id = pt_pin.id
                WHERE pin.post_image_id IN (SELECT id FROM post_images WHERE post_id = p.id)
            ), JSON_ARRAY()) AS product_pins
        FROM posts p
        JOIN users u ON p.user_id = u.id
        JOIN boards b ON p.board_id = b.id
        ${whereClause}
        ORDER BY p.created_at DESC
    `;
    const [rows] = await db.query(sql, params);
    return rows;
};

const getPostListBaseQuery = (whereClause, orderBy = 'p.created_at DESC') => `
    SELECT 
        JSON_OBJECT(
            'id', p.id,
            'board_id', p.board_id,
            'user_id', p.user_id,
            'curation_grade', p.curation_grade,
            'title', p.title,
            'content', p.content,
            'related_disease_id', p.related_disease_id,
            'is_vet_verified', (p.is_vet_verified = 1),
            'view_count', p.view_count,
            'like_count', p.like_count,
            'bookmark_count', p.bookmark_count,
            'comment_count', p.comment_count,
            'status', p.status,
            'promoted_at', p.promoted_at,
            'created_at', p.created_at
        ) AS post,
        JSON_OBJECT(
            'id', b.id,
            'name', b.name,
            'description', b.description,
            'allow_product_pins', (b.allow_product_pins = 1),
            'allow_vet_verify', (b.allow_vet_verify = 1)
        ) AS board,
        JSON_OBJECT(
            'id', u.id,
            'nickname', u.nickname,
            'profile_image_url', u.profile_image_url,
            'mentor_badge', u.mentor_badge,
            'vet_license_info', u.vet_license_info,
            'is_multi_species', (u.is_multi_species = 1)
        ) AS user,
        COALESCE((
            SELECT JSON_ARRAYAGG(
                JSON_OBJECT(
                    'id', pi.id,
                    'post_id', pi.post_id,
                    'image_url', pi.image_url,
                    'is_thumbnail', (pi.is_thumbnail = 1),
                    'is_ai_generated', (pi.is_ai_generated = 1),
                    'is_sensitive', (pi.is_sensitive = 1),
                    'sort_order', pi.sort_order
                )
            )
            FROM post_images pi
            WHERE pi.post_id = p.id
        ), JSON_ARRAY()) AS post_images,
        COALESCE((
            SELECT JSON_ARRAYAGG(
                JSON_OBJECT(
                    'pet_id', pt.id,
                    'name', pt.name,
                    'species', pt.species,
                    'custom_species', pt.custom_species,
                    'breed', pt.breed,
                    'weight_kg', COALESCE(pp.weight_at_post_kg, pt.latest_weight_kg),
                    'age_months', pp.age_months_at_post,
                    'avatar_url', pt.current_avatar_url
                )
            )
            FROM pets pt
            LEFT JOIN post_pets pp ON pp.post_id = p.id AND pp.pet_id = pt.id
            WHERE pt.id IN (
                SELECT pet_id FROM post_pets WHERE post_id = p.id
                UNION
                SELECT pin.pet_id 
                FROM product_pins pin
                JOIN post_images pi_pin ON pin.post_image_id = pi_pin.id
                WHERE pi_pin.post_id = p.id 
                  AND pin.pin_type = 'PET' 
                  AND pin.pet_id IS NOT NULL
            )
        ), JSON_ARRAY()) AS post_pets,
        COALESCE((
            SELECT JSON_ARRAYAGG(
                JSON_OBJECT(
                    'pin_id', pin.id,
                    'post_image_id', pin.post_image_id,
                    'pin_type', pin.pin_type,
                    'pos_x', pin.pos_x,
                    'pos_y', pin.pos_y,
                    'is_official', (pin.product_id IS NOT NULL),
                    'product_id', pin.product_id,
                    'product_name', CASE
                        WHEN pin.pin_type = 'PET' THEN
                            CASE
                                WHEN pt_pin.name IS NOT NULL THEN
                                    CASE
                                        WHEN pt_pin.breed IS NOT NULL AND pt_pin.breed != '' AND pt_pin.latest_weight_kg IS NOT NULL AND pt_pin.latest_weight_kg > 0
                                            THEN CONCAT(pt_pin.name, ' (', pt_pin.breed, ', ', pt_pin.latest_weight_kg, 'kg)')
                                        WHEN pt_pin.breed IS NOT NULL AND pt_pin.breed != ''
                                            THEN CONCAT(pt_pin.name, ' (', pt_pin.breed, ')')
                                        WHEN pt_pin.latest_weight_kg IS NOT NULL AND pt_pin.latest_weight_kg > 0
                                            THEN CONCAT(pt_pin.name, ' (', pt_pin.latest_weight_kg, 'kg)')
                                        ELSE pt_pin.name
                                    END
                                ELSE COALESCE(pin.external_product_name, '반려동물')
                            END
                        ELSE COALESCE(prd.name, pin.external_product_name, pt_pin.name)
                    END,
                    'brand_name', CASE
                        WHEN pin.pin_type = 'PET' THEN
                            CASE
                                WHEN pt_pin.breed IS NOT NULL AND pt_pin.breed != '' AND pt_pin.latest_weight_kg IS NOT NULL AND pt_pin.latest_weight_kg > 0
                                    THEN CONCAT(pt_pin.breed, ' · ', pt_pin.latest_weight_kg, 'kg')
                                WHEN pt_pin.breed IS NOT NULL AND pt_pin.breed != ''
                                    THEN pt_pin.breed
                                WHEN pt_pin.latest_weight_kg IS NOT NULL AND pt_pin.latest_weight_kg > 0
                                    THEN CONCAT(pt_pin.latest_weight_kg, 'kg')
                                ELSE '반려동물 태그'
                            END
                        WHEN pin.product_id IS NOT NULL THEN 'WABAMI'
                        ELSE pin.external_brand_name
                    END,
                    'price', COALESCE(prd.sale_price, pin.external_price, 0),
                    'reward_rate', COALESCE(prd.reward_rate, 0),
                    'thumbnail_url', COALESCE(prd.thumbnail_url, pin.external_image_url, pt_pin.current_avatar_url),
                    'external_url', pin.external_url,
                    'pet_id', pin.pet_id,
                    'pin_option_memo', pin.pin_option_memo
                )
            )
            FROM product_pins pin
            LEFT JOIN products prd ON pin.product_id = prd.id
            LEFT JOIN pets pt_pin ON pin.pet_id = pt_pin.id
            WHERE pin.post_image_id IN (SELECT id FROM post_images WHERE post_id = p.id)
        ), JSON_ARRAY()) AS product_pins
    FROM posts p
    JOIN users u ON p.user_id = u.id
    JOIN boards b ON p.board_id = b.id
    ${whereClause}
    ORDER BY ${orderBy}
`;

export const getUserPosts = async (userId) => {
    const sql = getPostListBaseQuery("WHERE p.user_id = ? AND p.status = 'PUBLISHED'");
    const [rows] = await db.query(sql, [userId]);
    return rows;
};

export const getUserBookmarks = async (userId) => {
    const sql = getPostListBaseQuery(
        "JOIN post_interactions pi_inter ON pi_inter.post_id = p.id AND pi_inter.interaction_type = 'BOOKMARK' AND pi_inter.user_id = ? WHERE p.status = 'PUBLISHED'",
        'pi_inter.created_at DESC'
    );
    const [rows] = await db.query(sql, [userId]);
    return rows;
};

export const getUserLikes = async (userId) => {
    const sql = getPostListBaseQuery(
        "JOIN post_interactions pi_inter ON pi_inter.post_id = p.id AND pi_inter.interaction_type = 'LIKE' AND pi_inter.user_id = ? WHERE p.status = 'PUBLISHED'",
        'pi_inter.created_at DESC'
    );
    const [rows] = await db.query(sql, [userId]);
    return rows;
};

export const createOrUpdatePost = async (userId, {
    postId: inputPostId,
    board_id = null,
    title = '',
    content = [],
    selected_pets = [],
    tags = [],
    status = 'PUBLISHED'
}) => {
    const normalizedBoardId = (typeof board_id === 'string' && board_id.trim()) ? board_id.trim() : null;
    let postId = inputPostId;
    let isExisting = false;
    let existingStatus = null;

    if (postId) {
        const [existing] = await db.query(
            `SELECT id, status, created_at FROM posts WHERE id = ? AND user_id = ?`,
            [postId, userId]
        );
        if (existing.length > 0) {
            isExisting = true;
            existingStatus = existing[0].status;
        }
    }

    if (!postId || !isExisting) {
        postId = postId || generatePostId();
    }

    // 1. 부모 테이블(posts) 선등록 또는 기존 자식 데이터 초기화
    if (!isExisting) {
        await db.query(
            `INSERT INTO posts (
                id, board_id, user_id, curation_grade, title, content, 
                is_anonymous, related_disease_id, is_vet_verified, 
                view_count, like_count, bookmark_count, comment_count, 
                status, created_at, updated_at
            ) VALUES (?, ?, ?, 'NORMAL_FEED', ?, '[]', 0, NULL, 0, 0, 0, 0, 0, ?, NOW(), NOW())`,
            [postId, normalizedBoardId, userId, title, status]
        );
    } else {
        await db.query(`DELETE FROM post_images WHERE post_id = ?`, [postId]);
        await db.query(`DELETE FROM post_pets WHERE post_id = ?`, [postId]);
        await db.query(`DELETE FROM post_tags WHERE post_id = ?`, [postId]);
    }

    // 2. 본문 블록(텍스트, 이미지, 핀) 처리 및 저장
    const finalContent = [];
    let imageOrder = 1;

    for (const block of content) {
        if (block.type === 'text') {
            finalContent.push({
                type: 'text',
                content: block.content || '',
                format: block.format || 'p'
            });
        } else if (block.type === 'image') {
            const imageUrl = block.image_url || block.previewUrl || '';
            const isThumbnail = imageOrder === 1 ? 1 : 0;
            const isSensitive = block.is_sensitive ? 1 : 0;

            const [imgResult] = await db.query(
                `INSERT INTO post_images (post_id, image_url, is_thumbnail, is_ai_generated, is_sensitive, sort_order, created_at)
                 VALUES (?, ?, ?, 0, ?, ?, NOW())`,
                [postId, imageUrl, isThumbnail, isSensitive, imageOrder]
            );
            const postImageId = imgResult.insertId;
            imageOrder++;

            finalContent.push({
                type: 'image',
                image_id: postImageId,
                caption: block.caption || '',
                image_url: imageUrl,
                is_sensitive: Boolean(block.is_sensitive)
            });

            // 이미지 내 핀(Pin) 저장
            if (Array.isArray(block.pins)) {
                for (const pin of block.pins) {
                    const pinId = `PIN${Math.floor(100 + Math.random() * 900)}${Date.now()}`.slice(0, 25);
                    await db.query(
                        `INSERT INTO product_pins (
                            id, post_image_id, pin_type, pos_x, pos_y, 
                            product_id, external_url, external_product_name, 
                            external_brand_name, external_price, pet_id, pin_option_memo, created_at
                         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
                        [
                            pinId,
                            postImageId,
                            pin.pin_type || 'INTERNAL_PRODUCT',
                            pin.pos_x || 50,
                            pin.pos_y || 50,
                            pin.is_official && pin.product_id ? pin.product_id : null,
                            pin.product_url || null,
                            pin.product_name || null,
                            pin.brand_name || null,
                            pin.price || null,
                            pin.pet_id || null,
                            pin.pin_option_memo || null
                        ]
                    );

                    // 핀 타입이 PET이고 pet_id가 있는 경우 post_pets에도 함께 자동 동기화
                    if (pin.pin_type === 'PET' && pin.pet_id) {
                        await db.query(
                            `INSERT IGNORE INTO post_pets (post_id, pet_id) VALUES (?, ?)`,
                            [postId, pin.pet_id]
                        );
                    }
                }
            }
        } else if (block.type === 'pet_card' && block.card_id) {
            const numericCardId = Number(block.card_id);
            if (Number.isInteger(numericCardId) && numericCardId > 0) {
                const existingCard = await getPetCardById(numericCardId);
                if (existingCard && String(existingCard.user_id) === String(userId)) {
                    finalContent.push({
                        type: 'pet_card',
                        card_id: numericCardId
                    });
                }
            }
        }
    }

    // 3. 동반 반려동물(post_pets) 저장
    if (Array.isArray(selected_pets)) {
        for (const petId of selected_pets) {
            if (petId) {
                await db.query(
                    `INSERT IGNORE INTO post_pets (post_id, pet_id) VALUES (?, ?)`,
                    [postId, petId]
                );
            }
        }
    }

    // 4. 해시태그(post_tags) 저장
    if (Array.isArray(tags)) {
        for (const tag of tags) {
            const cleanedTag = String(tag).replace(/^#/, '').trim();
            if (cleanedTag) {
                await db.query(
                    `INSERT IGNORE INTO post_tags (post_id, tag_name) VALUES (?, ?)`,
                    [postId, cleanedTag]
                );
            }
        }
    }

    // 5. 최종 본문 JSON 및 메타데이터 posts 테이블 업데이트
    await db.query(
        `UPDATE posts 
         SET board_id = ?, title = ?, content = ?, status = ?, updated_at = NOW()
         WHERE id = ?`,
        [normalizedBoardId, title, JSON.stringify(finalContent), status, postId]
    );

    // 6. 최초 발행 시 리워드 포인트 지급
    if (status === 'PUBLISHED' && existingStatus !== 'PUBLISHED') {
        await db.query(
            `UPDATE users SET reward_points = reward_points + 500 WHERE id = ?`,
            [userId]
        );
    }

    return { postId, success: true, status };
};

export const createPost = createOrUpdatePost;
export const getPostDetailById = getPostDetail;

export const getUserDraft = async (userId, draftId = null) => {
    if (draftId) {
        const [targetedRows] = await db.query(
            `SELECT p.id, p.board_id, p.title, p.content, p.created_at, p.updated_at
             FROM posts p
             WHERE p.user_id = ? AND p.status = 'DRAFT' AND p.id = ?
             LIMIT 1`,
            [userId, draftId]
        );
        if (targetedRows.length > 0) {
            return await buildEditablePost(targetedRows[0]);
        }
    }

    const [rows] = await db.query(
        `SELECT p.id, p.board_id, p.title, p.content, p.created_at, p.updated_at
         FROM posts p
         WHERE p.user_id = ? AND p.status = 'DRAFT'
         ORDER BY p.updated_at DESC
         LIMIT 1`,
        [userId]
    );
    if (rows.length === 0) return null;
    return await buildEditablePost(rows[0]);
};

export const getUserDrafts = async (userId) => {
    const [rows] = await db.query(
        `SELECT p.id, p.board_id, p.title, p.content, p.created_at, p.updated_at
         FROM posts p
         WHERE p.user_id = ? AND p.status = 'DRAFT'
         ORDER BY p.updated_at DESC`,
        [userId]
    );
    return await Promise.all(rows.map(buildEditablePost));
};

// 수정용: 본인의 발행된 게시글을 에디터 형식으로 반환
export const getEditablePost = async (userId, postId) => {
    const [rows] = await db.query(
        `SELECT p.id, p.board_id, p.title, p.content, p.created_at, p.updated_at, p.user_id, p.status
         FROM posts p
         WHERE p.id = ? AND p.status = 'PUBLISHED'`,
        [postId]
    );
    if (rows.length === 0) {
        const error = new Error('게시글을 찾을 수 없습니다.');
        error.status = 404;
        throw error;
    }
    if (rows[0].user_id !== userId) {
        const error = new Error('게시글 수정 권한이 없습니다.');
        error.status = 403;
        throw error;
    }
    return await buildEditablePost(rows[0]);
};

// 수정용: 게시글 소유/상태 검증 후 created_at 반환
export const getOwnedPublishedPostMeta = async (userId, postId) => {
    const [rows] = await db.query(
        `SELECT id, user_id, status, created_at FROM posts WHERE id = ?`,
        [postId]
    );
    if (rows.length === 0 || rows[0].status !== 'PUBLISHED') {
        const error = new Error('게시글을 찾을 수 없습니다.');
        error.status = 404;
        throw error;
    }
    if (rows[0].user_id !== userId) {
        const error = new Error('게시글 수정 권한이 없습니다.');
        error.status = 403;
        throw error;
    }
    return rows[0];
};

const buildEditablePost = async (draft) => {
    // Parse content blocks
    let blocks = [];
    try {
        blocks = typeof draft.content === 'string' ? JSON.parse(draft.content) : draft.content;
    } catch (e) {
        blocks = [];
    }

    // Fetch images and pins for the draft
    const [images] = await db.query(
        `SELECT id, image_url, is_thumbnail, sort_order FROM post_images WHERE post_id = ? ORDER BY sort_order ASC`,
        [draft.id]
    );

    const [pins] = await db.query(
        `SELECT pp.* FROM product_pins pp
         JOIN post_images pi ON pp.post_image_id = pi.id
         WHERE pi.post_id = ?`,
        [draft.id]
    );

    // Fetch selected pets (동반 반려동물 + 이미지 핀 등록 반려동물 통합)
    const [pets] = await db.query(
        `SELECT DISTINCT pet_id FROM (
            SELECT pet_id FROM post_pets WHERE post_id = ?
            UNION
            SELECT pp.pet_id 
            FROM product_pins pp
            JOIN post_images pi ON pp.post_image_id = pi.id
            WHERE pi.post_id = ? AND pp.pin_type = 'PET' AND pp.pet_id IS NOT NULL
        ) all_pets`,
        [draft.id, draft.id]
    );

    // Fetch tags
    const [tags] = await db.query(
        `SELECT tag_name FROM post_tags WHERE post_id = ?`,
        [draft.id]
    );

    // Fetch attached pet cards if any pet_card blocks exist
    const attachedCardIds = Array.isArray(blocks)
        ? blocks.filter((b) => b?.type === 'pet_card' && b?.card_id).map((b) => Number(b.card_id))
        : [];
    const attachedCardRows = attachedCardIds.length > 0 ? await getPetCardsByIds(attachedCardIds) : [];
    const attachedCardMap = new Map(attachedCardRows.map((c) => [Number(c.id), c]));

    // Reconstruct blocks with full image previewUrl and pins
    const resolvedBlocks = blocks.map(block => {
        if (block.type === 'pet_card' && block.card_id) {
            const cardId = Number(block.card_id);
            return {
                id: `block-card-${cardId}-${Math.random().toString(36).slice(2, 7)}`,
                type: 'pet_card',
                card_id: cardId,
                card: attachedCardMap.get(cardId) || undefined
            };
        }
        if (block.type === 'image') {
            const matchedImg = images.find(img => img.id === block.image_id);
            const blockPins = pins
                .filter(pin => pin.post_image_id === block.image_id)
                .map(pin => ({
                    pin_id: pin.id,
                    pin_type: pin.pin_type,
                    product_id: pin.product_id,
                    is_official: Boolean(pin.product_id),
                    product_url: pin.external_url,
                    product_name: pin.external_product_name,
                    brand_name: pin.external_brand_name,
                    price: pin.external_price,
                    pet_id: pin.pet_id,
                    pos_x: Number(pin.pos_x),
                    pos_y: Number(pin.pos_y),
                    pin_option_memo: pin.pin_option_memo
                }));

            return {
                id: `block-image-${block.image_id || Date.now()}`,
                type: 'image',
                image_id: block.image_id,
                previewUrl: matchedImg?.image_url || block.image_url || block.previewUrl || '',
                image_url: matchedImg?.image_url || block.image_url || '',
                caption: block.caption || '',
                pins: blockPins
            };
        }
        return {
            id: `block-text-${Math.random()}`,
            type: 'text',
            content: block.content || '',
            format: block.format || 'p'
        };
    });

    const baseTime = new Date(draft.updated_at || draft.created_at || Date.now()).getTime();
    const expiresAtMs = baseTime + 30 * 24 * 60 * 60 * 1000;
    const daysRemaining = Math.max(0, Math.ceil((expiresAtMs - Date.now()) / (24 * 60 * 60 * 1000)));

    return {
        id: draft.id,
        postId: draft.id,
        board_id: draft.board_id,
        title: draft.title,
        blocks: resolvedBlocks,
        selectedPets: pets.map(p => p.pet_id),
        tags: tags.map(t => t.tag_name),
        createdAt: draft.created_at,
        updatedAt: draft.updated_at,
        created_at: draft.created_at,
        updated_at: draft.updated_at,
        expires_at: new Date(expiresAtMs).toISOString(),
        days_remaining: daysRemaining
    };
};

export const deleteDraft = async (userId, postId) => {
    let targetPostId = postId;
    let createdAt = null;

    if (targetPostId) {
        const [rows] = await db.query(
            `SELECT id, created_at FROM posts WHERE id = ? AND user_id = ? AND status = 'DRAFT'`,
            [targetPostId, userId]
        );
        if (rows.length === 0) {
            throw new Error('삭제할 임시 저장본을 찾을 수 없습니다.');
        }
        createdAt = rows[0].created_at;
    } else {
        const [rows] = await db.query(
            `SELECT id, created_at FROM posts WHERE user_id = ? AND status = 'DRAFT' ORDER BY updated_at DESC LIMIT 1`,
            [userId]
        );
        if (rows.length === 0) {
            return { success: true, message: '삭제할 임시저장이 없습니다.' };
        }
        targetPostId = rows[0].id;
        createdAt = rows[0].created_at;
    }

    // Delete post row (cascades to post_images, product_pins, post_pets, post_tags)
    await db.query(`DELETE FROM posts WHERE id = ?`, [targetPostId]);

    // Clean up folder from disk using created_at
    await deletePostFolder(targetPostId, createdAt);

    return { success: true, deletedPostId: targetPostId };
};

export const deletePost = async (userId, postId, userRole = 'USER') => {

    const [rows] = await db.query(
        `SELECT id, user_id, created_at, status FROM posts WHERE id = ?`,
        [postId]
    );

    if (rows.length === 0) {
        throw new Error('게시글을 찾을 수 없습니다.');
    }

    const post = rows[0];
    if (post.user_id !== userId && userRole !== 'ADMIN') {
        const error = new Error('게시글 삭제 권한이 없습니다.');
        error.status = 403;
        throw error;
    }

    const deleteType = (userRole === 'ADMIN' && post.user_id !== userId) ? 'ADMIN_REPORT' : 'USER';

    await db.query(
        `UPDATE posts
         SET status = 'DELETED',
             deleted_at = NOW(),
             delete_type = ?,
             deleted_by = ?,
             purge_scheduled_at = DATE_ADD(NOW(), INTERVAL 30 DAY),
             admin_extended_days = 0,
             updated_at = NOW()
         WHERE id = ?`,
        [deleteType, userId, postId]
    );

    return { success: true, deletedPostId: postId };
};

const APPROVED_USER_NOTICE = '승인되어 게시글이 다시 오픈되었습니다. 다만 추가로 신고가 있을 시 다시 삭제될 수 있는 점 유의 바랍니다.';

export const getUserReportedDeletedPosts = async (userId) => {
    const [rows] = await db.query(
        `SELECT
            p.id, p.board_id, b.name AS board_name, p.title, p.status,
            p.deleted_at, p.delete_reason, p.purge_scheduled_at,
            p.admin_extended_days, p.appeal_blocked, p.created_at
         FROM posts p
         LEFT JOIN boards b ON p.board_id = b.id
         WHERE p.user_id = ?
           AND (
             (p.status = 'DELETED' AND p.delete_type = 'ADMIN_REPORT' AND p.purge_scheduled_at IS NOT NULL AND p.purge_scheduled_at > NOW())
             OR
             (p.status = 'PUBLISHED' AND EXISTS (
               SELECT 1 FROM post_appeals pa WHERE pa.post_id = p.id AND pa.status = 'APPROVED'
             ))
           )
         ORDER BY CASE WHEN p.status = 'DELETED' THEN 0 ELSE 1 END, COALESCE(p.deleted_at, p.updated_at) DESC, p.id DESC`,
        [userId]
    );

    if (rows.length === 0) return [];

    const postIds = rows.map((r) => r.id);
    const placeholders = postIds.map(() => '?').join(', ');
    const [appealRows] = await db.query(
        `SELECT id, post_id, attempt_no, reason, status, extended_by_appeal, blocked_reappeal, admin_note, handled_at, created_at
         FROM post_appeals
         WHERE post_id IN (${placeholders})
         ORDER BY attempt_no ASC, id ASC`,
        postIds
    );

    const appealsByPost = new Map();
    for (const a of appealRows) {
        if (!appealsByPost.has(a.post_id)) appealsByPost.set(a.post_id, []);
        let mappedAppeal;
        if (a.status === 'APPROVED') {
            mappedAppeal = { ...a, admin_note: null, user_notice: APPROVED_USER_NOTICE };
        } else if (a.status === 'REJECTED') {
            mappedAppeal = { ...a, admin_note: a.admin_note || null, user_notice: null };
        } else {
            mappedAppeal = { ...a, admin_note: null, user_notice: null };
        }
        appealsByPost.get(a.post_id).push(mappedAppeal);
    }

    return rows.map((r) => {
        const appeals = appealsByPost.get(r.id) || [];
        const latest = appeals.length > 0 ? appeals[appeals.length - 1] : null;
        return {
            ...r,
            appeal_blocked: Boolean(Number(r.appeal_blocked || 0)),
            appeals,
            appeal_id: latest?.id || null,
            appeal_status: latest?.status || null,
            appeal_reason: latest?.reason || null,
            appeal_attempt_no: latest?.attempt_no || 0,
            extended_by_appeal: latest ? Number(latest.extended_by_appeal || 0) : 0,
            blocked_reappeal: latest ? Number(latest.blocked_reappeal || 0) : 0,
            admin_note: latest?.status === 'REJECTED' ? (latest.admin_note || null) : null,
            approval_notice: latest?.status === 'APPROVED' ? APPROVED_USER_NOTICE : null,
            appeal_created_at: latest?.created_at || null
        };
    });
};

export const submitPostAppeal = async (userId, postId, reason) => {
    const trimmedReason = String(reason || '').trim();
    if (!trimmedReason) {
        const err = new Error('이의 제기 사유를 입력해주세요.');
        err.status = 400;
        throw err;
    }
    if (trimmedReason.length > 1000) {
        const err = new Error('이의 제기 사유는 1000자 이내로 입력해주세요.');
        err.status = 400;
        throw err;
    }

    const [postRows] = await db.query(
        `SELECT id, user_id, status, delete_type, purge_scheduled_at, appeal_blocked FROM posts WHERE id = ? LIMIT 1`,
        [postId]
    );
    const post = postRows[0];
    if (!post) {
        const err = new Error('게시글을 찾을 수 없습니다.');
        err.status = 404;
        throw err;
    }
    if (post.user_id !== userId) {
        const err = new Error('본인의 게시글에만 이의 제기를 할 수 있습니다.');
        err.status = 403;
        throw err;
    }
    if (post.status !== 'DELETED' || post.delete_type !== 'ADMIN_REPORT') {
        const err = new Error('신고 삭제된 게시글만 이의 제기가 가능합니다.');
        err.status = 400;
        throw err;
    }
    if (Number(post.appeal_blocked) === 1) {
        const err = new Error('관리자에 의해 해당 게시글의 추가 이의 제기가 제한되었습니다.');
        err.status = 403;
        throw err;
    }
    if (!post.purge_scheduled_at || new Date(post.purge_scheduled_at).getTime() <= Date.now()) {
        const err = new Error('이의 제기 가능 기간(30일)이 만료되었습니다.');
        err.status = 400;
        throw err;
    }

    const [priorAppeals] = await db.query(
        `SELECT id, attempt_no, status, extended_by_appeal FROM post_appeals WHERE post_id = ? ORDER BY attempt_no DESC, id DESC`,
        [postId]
    );
    if (priorAppeals.length > 0 && priorAppeals[0].status === 'PENDING') {
        const err = new Error('현재 심사 중인 이의 제기가 있습니다.');
        err.status = 409;
        throw err;
    }

    const attemptNo = (priorAppeals[0]?.attempt_no || priorAppeals.length || 0) + 1;
    const alreadyExtended = priorAppeals.some((a) => Number(a.extended_by_appeal) === 1);

    const remainingMs = new Date(post.purge_scheduled_at).getTime() - Date.now();
    let extendedByAppeal = 0;
    if (!alreadyExtended && remainingMs < 10 * 24 * 60 * 60 * 1000) {
        await db.query(
            `UPDATE posts SET purge_scheduled_at = DATE_ADD(purge_scheduled_at, INTERVAL 10 DAY), updated_at = NOW() WHERE id = ?`,
            [postId]
        );
        extendedByAppeal = 1;
    }

    await db.query(
        `INSERT INTO post_appeals (post_id, user_id, attempt_no, reason, status, extended_by_appeal) VALUES (?, ?, ?, ?, 'PENDING', ?)`,
        [postId, userId, attemptNo, trimmedReason, extendedByAppeal]
    );

    const [[updatedPost]] = await db.query(
        `SELECT purge_scheduled_at FROM posts WHERE id = ? LIMIT 1`,
        [postId]
    );

    return {
        success: true,
        attemptNo,
        extendedByAppeal: Boolean(extendedByAppeal),
        purge_scheduled_at: updatedPost?.purge_scheduled_at || post.purge_scheduled_at
    };
};

export const cleanupExpiredPostsAndDrafts = async () => {
    const [expiredDrafts] = await db.query(
        `SELECT id, created_at FROM posts WHERE status = 'DRAFT' AND updated_at < DATE_SUB(NOW(), INTERVAL 30 DAY)`
    );
    const [expiredDeleted] = await db.query(
        `SELECT id, created_at FROM posts WHERE status = 'DELETED' AND purge_scheduled_at IS NOT NULL AND purge_scheduled_at <= NOW()`
    );

    const purgeSinglePost = async (row) => {
        for (const sql of [
            `DELETE FROM pet_history_posts WHERE post_id = ?`,
            `DELETE FROM product_pins WHERE post_id = ?`,
            `DELETE FROM post_appeals WHERE post_id = ?`
        ]) {
            try {
                await db.query(sql, [row.id]);
            } catch {
                // 테이블/컬럼 미존재 시 무시
            }
        }
        const keepCardImages = await getCardImageUrlsByPostId(row.id);
        await db.query(`DELETE FROM posts WHERE id = ?`, [row.id]);
        await deletePostFolder(row.id, row.created_at, keepCardImages);
    };

    for (const row of expiredDrafts) {
        await purgeSinglePost(row);
    }
    for (const row of expiredDeleted) {
        await purgeSinglePost(row);
    }

    return {
        purgedDrafts: expiredDrafts.length,
        purgedDeletedPosts: expiredDeleted.length
    };
};

export const createPostReport = async (reporterUserId, postId, { reason, detail = '' } = {}) => {
    const [reporterRows] = await db.query(
        `SELECT role, status FROM users WHERE id = ? LIMIT 1`,
        [reporterUserId]
    );
    const reporter = reporterRows[0];
    if (!reporter || reporter.status !== 'ACTIVE') {
        const err = new Error('활성 상태의 로그인 회원만 게시글을 신고할 수 있습니다.');
        err.status = 403;
        throw err;
    }

    const trimmedReason = String(reason || '').trim();
    if (!trimmedReason) {
        const err = new Error('신고 사유를 입력해주세요.');
        err.status = 400;
        throw err;
    }
    if (trimmedReason.length > 100) {
        const err = new Error('신고 사유는 100자 이내로 입력해주세요.');
        err.status = 400;
        throw err;
    }

    const trimmedDetail = String(detail || '').trim();
    if (!trimmedDetail) {
        const err = new Error('신고 상세 내용을 입력해주세요.');
        err.status = 400;
        throw err;
    }
    if (trimmedDetail.length > 2000) {
        const err = new Error('신고 상세 내용은 2000자 이내로 입력해주세요.');
        err.status = 400;
        throw err;
    }

    const [postRows] = await db.query(
        `SELECT id, user_id, status FROM posts WHERE id = ? LIMIT 1`,
        [postId]
    );
    const post = postRows[0];
    if (!post || post.status !== 'PUBLISHED') {
        const err = new Error('신고할 수 있는 게시글을 찾을 수 없습니다.');
        err.status = 404;
        throw err;
    }
    if (post.user_id === reporterUserId) {
        const err = new Error('본인이 작성한 게시글은 신고할 수 없습니다.');
        err.status = 400;
        throw err;
    }

    const [existing] = await db.query(
        `SELECT id FROM reports WHERE reporter_user_id = ? AND target_type = 'POST' AND target_id = ? AND status = 'PENDING' LIMIT 1`,
        [reporterUserId, postId]
    );
    if (existing.length > 0) {
        const err = new Error('이미 신고가 접수되어 검토 중인 게시글입니다.');
        err.status = 409;
        throw err;
    }

    const [result] = await db.query(
        `INSERT INTO reports (reporter_user_id, target_type, target_id, reason, detail, status)
         VALUES (?, 'POST', ?, ?, ?, 'PENDING')`,
        [reporterUserId, postId, trimmedReason, trimmedDetail]
    );

    return { success: true, reportId: result.insertId };
};

export const toggleCommentLike = async (commentId, userId) => {
    const [commentCheck] = await db.query(
        `SELECT id FROM comments WHERE id = ? AND status = 'ACTIVE' LIMIT 1`,
        [commentId]
    );
    if (commentCheck.length === 0) {
        const error = new Error('COMMENT_NOT_FOUND');
        error.status = 404;
        throw error;
    }

    const [existing] = await db.query(
        `SELECT id FROM comment_likes WHERE comment_id = ? AND user_id = ? LIMIT 1`,
        [commentId, userId]
    );

    let isLiked = false;
    if (existing.length > 0) {
        await db.query(`DELETE FROM comment_likes WHERE id = ?`, [existing[0].id]);
        await db.query(
            `UPDATE comments SET like_count = GREATEST(like_count - 1, 0) WHERE id = ?`,
            [commentId]
        );
        isLiked = false;
    } else {
        const [insertResult] = await db.query(
            `INSERT IGNORE INTO comment_likes (comment_id, user_id, created_at) VALUES (?, ?, NOW())`,
            [commentId, userId]
        );
        if (insertResult.affectedRows > 0) {
            await db.query(
                `UPDATE comments SET like_count = like_count + 1 WHERE id = ?`,
                [commentId]
            );
        }
        isLiked = true;
    }

    const [commentRows] = await db.query(
        `SELECT c.like_count, c.user_id, c.content, c.post_id, p.title AS post_title
         FROM comments c
         LEFT JOIN posts p ON c.post_id = p.id
         WHERE c.id = ?`,
        [commentId]
    );

    if (isLiked && commentRows[0]?.user_id) {
        const [[actor]] = await db.query(`SELECT nickname FROM users WHERE id = ? LIMIT 1`, [userId]);
        const actorName = actor?.nickname || '집사';
        await createNotificationSafe({
            recipientUserId: commentRows[0].user_id,
            actorUserId: userId,
            type: 'COMMENT_LIKE',
            title: `${actorName}님이 내 댓글을 좋아해요`,
            body: String(commentRows[0].content || '').trim().slice(0, 80),
            targetTitle: commentRows[0].post_title || null,
            linkUrl: `/post/${commentRows[0].post_id}`,
            referenceType: 'COMMENT',
            referenceId: String(commentId),
            deduplicateWindowHours: 24
        });
    }

    return {
        comment_id: commentId,
        is_liked: isLiked,
        like_count: commentRows[0]?.like_count ?? 0
    };
};

export const getPostImagesForCard = async (postId) => {
    return await db.query(
        `SELECT image_url, is_sensitive FROM post_images WHERE post_id = ? ORDER BY sort_order ASC, id ASC`,
        [postId]
    );
};
