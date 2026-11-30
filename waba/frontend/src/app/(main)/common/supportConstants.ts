export type SupportCategory = 'ACCOUNT' | 'COMMUNITY' | 'NOTEBOOK' | 'GENERAL';
export type QnaStatus = 'WAITING' | 'IN_REVIEW' | 'ANSWERED';

export const SUPPORT_CATEGORY_LABELS: Record<SupportCategory, string> = {
    ACCOUNT: '계정·회원',
    COMMUNITY: '커뮤니티',
    NOTEBOOK: '건강 수첩',
    GENERAL: '서비스 이용',
};

export const SUPPORT_CATEGORY_OPTIONS: { value: SupportCategory; label: string }[] = [
    { value: 'ACCOUNT', label: '계정·회원' },
    { value: 'COMMUNITY', label: '커뮤니티' },
    { value: 'NOTEBOOK', label: '건강 수첩' },
    { value: 'GENERAL', label: '서비스 이용' },
];

export const QNA_STATUS_META: Record<
    QnaStatus,
    { label: string; bg: string; color: string; borderColor: string }
> = {
    WAITING: {
        label: '답변 대기',
        bg: 'var(--waba-surface)',
        color: 'var(--waba-ink-2)',
        borderColor: 'var(--waba-line)',
    },
    IN_REVIEW: {
        label: '확인중',
        bg: 'rgba(245, 158, 11, 0.14)',
        color: '#D97706',
        borderColor: 'rgba(245, 158, 11, 0.35)',
    },
    ANSWERED: {
        label: '답변완료',
        bg: 'var(--waba-purple-soft)',
        color: 'var(--waba-purple-text)',
        borderColor: 'var(--waba-purple-border)',
    },
};

export interface FaqItem {
    id: number;
    category: SupportCategory;
    question: string;
    answer: string;
    sort_order: number;
    is_published?: boolean | number;
    created_at?: string;
    updated_at?: string;
}

export interface QnaItem {
    id: number;
    user_id?: string;
    category: SupportCategory;
    title: string;
    content: string;
    status: QnaStatus;
    answer_content?: string | null;
    answered_by?: string | null;
    answered_at?: string | null;
    created_at: string;
    updated_at?: string;
    user?: {
        id?: string;
        nickname?: string;
        email?: string;
    } | null;
    author_nickname?: string;
    author_email?: string;
}
