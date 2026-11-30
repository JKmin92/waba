import db from '../../config/db.js';

export const formatCardRow = (row) => {
    if (!row) return null;
    const eventDate = row.event_date instanceof Date
        ? row.event_date.toISOString().slice(0, 10)
        : String(row.event_date || '').slice(0, 10);

    return {
        id: row.id,
        card_number: String(row.id).padStart(4, '0'),
        user_id: row.user_id,
        pet_id: row.pet_id,
        post_id: row.post_id,
        image_url: row.image_url,
        title: row.title,
        location_label: row.location_label || '',
        story_summary: row.story_summary || '',
        mood_tag: row.mood_tag || null,
        event_date: eventDate,
        grade: row.grade || 'NORMAL',
        art_score: Number(row.art_score || 0),
        created_at: row.created_at,
        updated_at: row.updated_at,
        pet: {
            id: row.pet_id,
            name: row.pet_name || null,
            species: row.pet_species || null,
            breed: row.pet_breed || null,
            current_avatar_url: row.pet_avatar_url || null
        },
        owner: {
            id: row.user_id,
            nickname: row.owner_nickname || null,
            profile_image_url: row.owner_profile_image_url || null
        }
    };
};

const CARD_SELECT_SQL = `
    SELECT
        pc.id, pc.user_id, pc.pet_id, pc.post_id, pc.image_url, pc.title,
        pc.location_label, pc.story_summary, pc.mood_tag,
        DATE_FORMAT(pc.event_date, '%Y-%m-%d') AS event_date,
        pc.grade, pc.art_score, pc.created_at, pc.updated_at,
        pt.name AS pet_name, pt.species AS pet_species, pt.breed AS pet_breed, pt.current_avatar_url AS pet_avatar_url,
        u.nickname AS owner_nickname, u.profile_image_url AS owner_profile_image_url
    FROM pet_cards pc
    LEFT JOIN pets pt ON pc.pet_id = pt.id
    LEFT JOIN users u ON pc.user_id = u.id
`;

export const getTodayCardQuota = async (userId, todayDate) => {
    const [[cardRow]] = await db.query(
        `SELECT
            SUM(CASE WHEN grade = 'NORMAL' THEN 1 ELSE 0 END) AS normalCount,
            SUM(CASE WHEN grade = 'SPECIAL' THEN 1 ELSE 0 END) AS specialCount,
            COUNT(*) AS totalCount
         FROM pet_cards
         WHERE user_id = ? AND DATE(created_at) = ?`,
        [userId, todayDate]
    );
    const [[evalRow]] = await db.query(
        `SELECT COUNT(*) AS evalCount
         FROM pet_card_eval_logs
         WHERE user_id = ? AND eval_date = ?`,
        [userId, todayDate]
    );
    return {
        normalCount: Number(cardRow?.normalCount || 0),
        specialCount: Number(cardRow?.specialCount || 0),
        totalCount: Number(cardRow?.totalCount || 0),
        evalCount: Number(evalRow?.evalCount || 0)
    };
};

export const logCardEvaluation = async (userId, todayDate) => {
    await db.query(
        `INSERT INTO pet_card_eval_logs (user_id, eval_date) VALUES (?, ?)`,
        [userId, todayDate]
    );
};

export const createPetCard = async ({
    user_id,
    pet_id,
    post_id,
    image_url,
    title,
    location_label = '',
    story_summary,
    mood_tag = null,
    event_date,
    grade = 'NORMAL',
    art_score = 0
}) => {
    const [res] = await db.query(
        `INSERT INTO pet_cards (
            user_id, pet_id, post_id, image_url, title, location_label,
            story_summary, mood_tag, event_date, grade, art_score
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
            user_id,
            pet_id,
            post_id,
            image_url,
            String(title || '').slice(0, 100),
            String(location_label || '').slice(0, 60),
            String(story_summary || ''),
            mood_tag ? String(mood_tag).slice(0, 40) : null,
            event_date,
            grade === 'SPECIAL' ? 'SPECIAL' : 'NORMAL',
            Math.min(100, Math.max(0, Number(art_score || 0)))
        ]
    );
    return await getPetCardById(res.insertId);
};

export const getMyPetCards = async (userId, { petId = '', grade = 'ALL' } = {}) => {
    const [[cntRow]] = await db.query(
        `SELECT
            COUNT(*) AS total,
            SUM(CASE WHEN grade = 'SPECIAL' THEN 1 ELSE 0 END) AS specialCount
         FROM pet_cards
         WHERE user_id = ?`,
        [userId]
    );

    const whereClauses = ['pc.user_id = ?'];
    const params = [userId];

    const trimmedPetId = String(petId || '').trim();
    if (trimmedPetId && trimmedPetId.toUpperCase() !== 'ALL') {
        whereClauses.push('pc.pet_id = ?');
        params.push(trimmedPetId);
    }

    const upperGrade = String(grade || 'ALL').trim().toUpperCase();
    if (['NORMAL', 'SPECIAL'].includes(upperGrade)) {
        whereClauses.push('pc.grade = ?');
        params.push(upperGrade);
    }

    const [rows] = await db.query(
        `${CARD_SELECT_SQL}
         WHERE ${whereClauses.join(' AND ')}
         ORDER BY pc.created_at DESC, pc.id DESC`,
        params
    );

    return {
        cards: rows.map(formatCardRow),
        total: Number(cntRow?.total || 0),
        specialCount: Number(cntRow?.specialCount || 0)
    };
};

export const getPetCardById = async (cardId) => {
    const [rows] = await db.query(
        `${CARD_SELECT_SQL}
         WHERE pc.id = ?
         LIMIT 1`,
        [cardId]
    );
    return formatCardRow(rows[0]);
};

export const getPetCardsByIds = async (cardIds = []) => {
    const uniqueIds = [...new Set((cardIds || []).map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0))];
    if (uniqueIds.length === 0) return [];

    const placeholders = uniqueIds.map(() => '?').join(', ');
    const [rows] = await db.query(
        `${CARD_SELECT_SQL}
         WHERE pc.id IN (${placeholders})`,
        uniqueIds
    );
    return rows.map(formatCardRow);
};

export const updatePetCardPet = async (cardId, userId, newPetId) => {
    const existing = await getPetCardById(cardId);
    if (!existing) {
        const err = new Error('CARD_NOT_FOUND');
        err.status = 404;
        throw err;
    }
    if (String(existing.user_id) !== String(userId)) {
        const err = new Error('CARD_FORBIDDEN');
        err.status = 403;
        throw err;
    }

    const [petRows] = await db.query(
        `SELECT id FROM pets WHERE id = ? AND user_id = ? AND is_deleted = 0 LIMIT 1`,
        [newPetId, userId]
    );
    if (petRows.length === 0) {
        const err = new Error('PET_NOT_FOUND');
        err.status = 404;
        throw err;
    }

    await db.query(
        `UPDATE pet_cards SET pet_id = ?, updated_at = NOW() WHERE id = ? AND user_id = ?`,
        [newPetId, cardId, userId]
    );

    return await getPetCardById(cardId);
};

export const deletePetCard = async (cardId, userId) => {
    const existing = await getPetCardById(cardId);
    if (!existing) {
        const err = new Error('CARD_NOT_FOUND');
        err.status = 404;
        throw err;
    }
    if (String(existing.user_id) !== String(userId)) {
        const err = new Error('CARD_FORBIDDEN');
        err.status = 403;
        throw err;
    }

    await db.query(`DELETE FROM pet_cards WHERE id = ? AND user_id = ?`, [cardId, userId]);
    return { deletedId: Number(cardId) };
};

export const deletePetCardsByPostId = async (postId) => {
    await db.query(`DELETE FROM pet_cards WHERE post_id = ?`, [postId]);
};
