'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
    Box,
    Button,
    Flex,
    HStack,
    Image,
    Skeleton,
    Text,
    VStack,
} from '@chakra-ui/react';
import {
    ArrowRight,
    Heart,
    MessageCircle,
    Plus,
    Sparkles,
    Stethoscope,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import axiosInstance from '@/utils/api';
import { isAuthenticated } from '@/utils/authUtils';
import { toaster } from '@/components/ui/toaster';
import { PetCardItem, PostDetail, PostImage } from '@/interface/community.interface';
import ParallaxPetCard from '../common/ParallaxPetCard';
import SensitiveImageOverlay from '../common/SensitiveImageOverlay';
import UserAvatar from '../common/UserAvatar';

const SPECIES_KO: Record<string, string> = {
    DOG: '강아지',
    CAT: '고양이',
    RABBIT: '토끼',
    HAMSTER: '햄스터',
    GUINEAPIG: '기니피그',
    CHINCHILA: '친칠라',
    OTHER: '소동물',
};

type MasonryTile =
    | { id: string; kind: 'photo'; post: PostDetail; aspectRatio: string }
    | { id: string; kind: 'qna'; post: PostDetail }
    | { id: string; kind: 'holo_card'; card: PetCardItem; accent: 'opal' | 'gold' }
    | { id: string; kind: 'notebook_tip' }
    | { id: string; kind: 'qna_invite' }
    | { id: string; kind: 'write_cta' };

function getPostThumbnail(item: PostDetail): { url: string | null; isSensitive: boolean } {
    const thumbObj =
        item.post_images?.find((img: PostImage) => img.is_thumbnail) || item.post_images?.[0];
    const firstImgBlock = item.post.content?.find(
        (c): c is { type: 'image'; image_id: number; is_sensitive?: boolean | number } =>
            c.type === 'image'
    );
    const isSensitive = Boolean(
        item.thumbnail_is_sensitive ||
            item.post.thumbnail_is_sensitive ||
            thumbObj?.is_sensitive ||
            firstImgBlock?.is_sensitive
    );
    return {
        url: thumbObj?.image_url || null,
        isSensitive,
    };
}

function getPostExcerpt(item: PostDetail): string {
    const textBlock = item.post.content?.find(
        (c): c is { type: 'text'; content: string } =>
            c.type === 'text' && Boolean(c.content?.trim())
    );
    return textBlock?.content?.replace(/\s+/g, ' ').trim() || '';
}

function pickAspectRatio(postId: string, index: number): string {
    const ratios = ['3 / 4', '4 / 5', '1 / 1', '4 / 5', '5 / 4', '3 / 4'];
    let hash = index;
    for (let i = 0; i < postId.length; i += 1) {
        hash = (hash * 31 + postId.charCodeAt(i)) % 997;
    }
    return ratios[Math.abs(hash) % ratios.length];
}

function buildShowcaseCardFromPost(post: PostDetail, idx: number): PetCardItem | null {
    const { url, isSensitive } = getPostThumbnail(post);
    if (!url || isSensitive) return null;
    const pet = post.post_pets?.[0];
    const isGold = idx % 2 === 1;
    return {
        id: 900000 + idx,
        card_number: `WABA-${String(idx + 1).padStart(3, '0')}`,
        user_id: post.user?.id || '',
        pet_id: pet?.pet_id || '',
        post_id: post.post.id,
        post_available: true,
        image_url: url,
        title: post.post.title,
        location_label: post.board?.name || 'WABALOG',
        story_summary:
            getPostExcerpt(post) || '게시글 사진 한 장으로 완성된 3D 홀로그램 포토카드입니다.',
        mood_tag: post.tags?.[0] ? `#${post.tags[0]}` : isGold ? '#로열에디션' : '#오팔에디션',
        event_date: post.post.created_at || new Date().toISOString(),
        grade: 'SPECIAL',
        art_score: isGold ? 98 : 96,
        created_at: post.post.created_at || new Date().toISOString(),
        pet: pet
            ? {
                  id: pet.pet_id,
                  name: pet.name,
                  species: pet.species,
                  breed: pet.breed,
                  current_avatar_url: pet.avatar_url || null,
              }
            : null,
        owner: post.user
            ? {
                  id: post.user.id,
                  nickname: post.user.nickname,
                  profile_image_url: post.user.profile_image_url,
              }
            : null,
    };
}

function useMasonryColumnCount(): number {
    const [cols, setCols] = useState(4);

    useEffect(() => {
        const update = () => {
            const w = window.innerWidth;
            if (w >= 1280) setCols(4);
            else if (w >= 900) setCols(3);
            else if (w >= 520) setCols(2);
            else setCols(1);
        };
        update();
        window.addEventListener('resize', update);
        return () => window.removeEventListener('resize', update);
    }, []);

    return cols;
}

export default function MasonryDiscoveryClient() {
    const router = useRouter();
    const columnCount = useMasonryColumnCount();

    const [postList, setPostList] = useState<PostDetail[]>([]);
    const [myCards, setMyCards] = useState<PetCardItem[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isLogin, setIsLogin] = useState(false);

    useEffect(() => {
        let mounted = true;

        const loadAll = async () => {
            setIsLoading(true);
            try {
                const res = await axiosInstance.get('/post/main');
                if (mounted && Array.isArray(res.data)) {
                    setPostList(res.data);
                }
            } catch {
                if (mounted) {
                    toaster.create({
                        title: '피드를 불러오는 중 오류가 발생했습니다.',
                        type: 'error',
                    });
                }
            } finally {
                if (mounted) setIsLoading(false);
            }
        };

        const syncAuthAndCards = async () => {
            const authed = isAuthenticated();
            if (!mounted) return;
            setIsLogin(authed);
            if (!authed) {
                setMyCards([]);
                return;
            }
            try {
                const cardRes = await axiosInstance.get('/pet-cards/my');
                const cards: PetCardItem[] = Array.isArray(cardRes.data)
                    ? cardRes.data
                    : cardRes.data?.cards || [];
                if (mounted) setMyCards(cards);
            } catch {
                if (mounted) setMyCards([]);
            }
        };

        loadAll();
        syncAuthAndCards();
        window.addEventListener('auth-change', syncAuthAndCards);
        return () => {
            mounted = false;
            window.removeEventListener('auth-change', syncAuthAndCards);
        };
    }, []);

    // Collect real 3D Pet Cards (user's own + attached on posts + showcase from top safe photo posts)
    const showcaseCards = useMemo<PetCardItem[]>(() => {
        const seen = new Set<string>();
        const result: PetCardItem[] = [];

        const pushCard = (card: PetCardItem) => {
            if (!card?.image_url) return;
            const key = card.card_number || `${card.post_id}-${card.id}`;
            if (seen.has(key)) return;
            seen.add(key);
            result.push(card);
        };

        for (const c of myCards) pushCard(c);
        for (const p of postList) {
            for (const c of p.attached_cards || []) pushCard(c);
        }

        if (result.length < 2) {
            const photoCandidates = postList.filter((p) => {
                const { url, isSensitive } = getPostThumbnail(p);
                return Boolean(url) && !isSensitive;
            });
            for (let i = 0; i < photoCandidates.length && result.length < 2; i += 1) {
                const generated = buildShowcaseCardFromPost(photoCandidates[i], result.length);
                if (generated) pushCard(generated);
            }
        }

        return result.slice(0, 4);
    }, [myCards, postList]);

    const sortedPosts = useMemo(() => {
        return [...postList].sort(
            (a, b) =>
                new Date(b.post.created_at || 0).getTime() -
                new Date(a.post.created_at || 0).getTime()
        );
    }, [postList]);

    // Interleave visual photo posts, Q&A lavender blocks, dark AI notebook tip, 3D Holo cards, and Write CTA
    const masonryTiles = useMemo<MasonryTile[]>(() => {
        const tiles: MasonryTile[] = [];
        const qnaPosts: PostDetail[] = [];
        const photoPosts: PostDetail[] = [];

        for (const item of sortedPosts) {
            const { url } = getPostThumbnail(item);
            const boardId = String(item.post.board_id || '').toUpperCase();
            if (boardId === 'QNA' || !url) {
                qnaPosts.push(item);
            } else {
                photoPosts.push(item);
            }
        }

        let photoIdx = 0;
        let qnaIdx = 0;

        // First row rhythm: [Photo 1] [Dark AI Tip] [Lavender Q&A] [Photo 2]
        if (photoPosts[photoIdx]) {
            const p = photoPosts[photoIdx++];
            tiles.push({
                id: `post-${p.post.id}`,
                kind: 'photo',
                post: p,
                aspectRatio: '3 / 4',
            });
        }

        tiles.push({ id: 'notebook-tip', kind: 'notebook_tip' });

        if (qnaPosts[qnaIdx]) {
            const q = qnaPosts[qnaIdx++];
            tiles.push({ id: `qna-${q.post.id}`, kind: 'qna', post: q });
        } else {
            tiles.push({ id: 'qna-invite', kind: 'qna_invite' });
        }

        if (photoPosts[photoIdx]) {
            const p = photoPosts[photoIdx++];
            tiles.push({
                id: `post-${p.post.id}`,
                kind: 'photo',
                post: p,
                aspectRatio: '3 / 4',
            });
        }

        // Second row rhythm: [3D Holo OPAL Card] [Photo 3] [3D Holo GOLD Card] [Next Photo/CTA]
        if (showcaseCards[0]) {
            tiles.push({
                id: `holo-0-${showcaseCards[0].id}`,
                kind: 'holo_card',
                card: showcaseCards[0],
                accent: 'opal',
            });
        }

        if (photoPosts[photoIdx]) {
            const p = photoPosts[photoIdx++];
            tiles.push({
                id: `post-${p.post.id}`,
                kind: 'photo',
                post: p,
                aspectRatio: '1 / 1',
            });
        }

        if (showcaseCards[1]) {
            tiles.push({
                id: `holo-1-${showcaseCards[1].id}`,
                kind: 'holo_card',
                card: showcaseCards[1],
                accent: 'gold',
            });
        }

        // Interleave remaining photo + Q&A posts cleanly
        while (photoIdx < photoPosts.length || qnaIdx < qnaPosts.length) {
            if (photoIdx < photoPosts.length) {
                const p = photoPosts[photoIdx++];
                tiles.push({
                    id: `post-${p.post.id}`,
                    kind: 'photo',
                    post: p,
                    aspectRatio: pickAspectRatio(p.post.id, photoIdx),
                });
            }
            if (qnaIdx < qnaPosts.length) {
                const q = qnaPosts[qnaIdx++];
                tiles.push({ id: `qna-${q.post.id}`, kind: 'qna', post: q });
            }
        }

        tiles.push({ id: 'write-cta', kind: 'write_cta' });

        return tiles;
    }, [sortedPosts, showcaseCards]);

    const distributedColumns = useMemo(() => {
        const cols: MasonryTile[][] = Array.from({ length: columnCount }, () => []);
        masonryTiles.forEach((tile, idx) => {
            cols[idx % columnCount].push(tile);
        });
        return cols;
    }, [masonryTiles, columnCount]);

    const handleWriteClick = () => {
        if (!isLogin) {
            toaster.create({
                title: '로그인이 필요한 서비스입니다.',
                description: '좌측 하단 로그인 버튼으로 간편하게 시작해 보세요!',
                type: 'info',
            });
            return;
        }
        router.push('/post/register');
    };

    const renderTile = (tile: MasonryTile) => {
        if (tile.kind === 'notebook_tip') {
            return (
                <Flex
                    key={tile.id}
                    direction="column"
                    justify="space-between"
                    bg="#14161D"
                    color="#FFFFFF"
                    border="1px solid"
                    borderColor="rgba(255, 255, 255, 0.08)"
                    borderRadius="22px"
                    p="22px"
                    minH="248px"
                    cursor="pointer"
                    onClick={() => router.push('/notebook')}
                    transition="transform 0.2s ease, box-shadow 0.2s ease"
                    _hover={{
                        transform: 'translateY(-3px)',
                        boxShadow: '0 14px 32px rgba(17, 17, 21, 0.22)',
                    }}
                >
                    <Box>
                        <HStack
                            display="inline-flex"
                            gap={1.5}
                            px={3}
                            py={1}
                            borderRadius="full"
                            bg="rgba(169, 132, 238, 0.16)"
                            border="1px solid rgba(169, 132, 238, 0.3)"
                            color="#D8C2FF"
                            fontSize="11px"
                            fontWeight="700"
                            mb={4}
                        >
                            <Sparkles size={12} />
                            <Text>AI 건강 수첩 팁</Text>
                        </HStack>

                        <Text
                            fontSize="18px"
                            fontWeight="800"
                            lineHeight="1.4"
                            letterSpacing="-0.02em"
                            color="#FFFFFF"
                            mb={3}
                        >
                            일상 기록에 몸무게와 예방접종만 적어두세요.
                        </Text>

                        <Text fontSize="12.5px" lineHeight="1.65" color="#A5A8B8">
                            와바 AI가 체중 변화, 병원 진료, 예방접종 일정을 캘린더에 자동으로 분류해
                            정리해 드려요.
                        </Text>
                    </Box>

                    <HStack
                        mt={6}
                        gap={1.5}
                        fontSize="12.5px"
                        fontWeight="700"
                        color="#D8C2FF"
                    >
                        <Text>내 아이 건강수첩 보기</Text>
                        <ArrowRight size={14} />
                    </HStack>
                </Flex>
            );
        }

        if (tile.kind === 'qna_invite') {
            return (
                <Flex
                    key={tile.id}
                    direction="column"
                    justify="space-between"
                    bg="var(--waba-purple-soft)"
                    border="1px solid"
                    borderColor="var(--waba-purple-border)"
                    borderRadius="22px"
                    p="22px"
                    minH="250px"
                    cursor="pointer"
                    onClick={() => router.push('/board/QNA')}
                    transition="transform 0.2s ease, border-color 0.2s ease"
                    _hover={{ transform: 'translateY(-3px)', borderColor: '#6338A9' }}
                >
                    <Box>
                        <HStack
                            display="inline-flex"
                            gap={1.5}
                            px={2.5}
                            py={1}
                            borderRadius="8px"
                            bg="#6338A9"
                            color="#FFFFFF"
                            fontSize="11px"
                            fontWeight="700"
                            mb={3.5}
                        >
                            <Stethoscope size={12} />
                            <Text>건강 Q&amp;A 라운지</Text>
                        </HStack>

                        <Text
                            fontSize="16px"
                            fontWeight="800"
                            lineHeight="1.45"
                            color="var(--waba-ink)"
                            mb={3}
                        >
                            사료, 행동, 병원 후기까지
                            <br />
                            집사들과 편하게 물어보세요.
                        </Text>

                        <Box
                            bg="var(--waba-card)"
                            borderRadius="14px"
                            p={3.5}
                            border="1px solid"
                            borderColor="var(--waba-line)"
                        >
                            <Text
                                fontSize="11px"
                                fontWeight="800"
                                color="var(--waba-purple-text)"
                                mb={1}
                            >
                                ✦ 이런 질문이 잘 올라와요
                            </Text>
                            <Text fontSize="12px" color="var(--waba-ink-2)" lineHeight="1.55">
                                &ldquo;슬개골 1기 판정 받았는데 거실 매트 두께 얼마나 쓰시나요?&rdquo;
                            </Text>
                        </Box>
                    </Box>

                    <Flex justify="space-between" align="center" mt={5}>
                        <HStack
                            gap={1}
                            fontSize="12px"
                            fontWeight="800"
                            color="var(--waba-purple-text)"
                        >
                            <Text>Q&amp;A 보러가기</Text>
                            <ArrowRight size={13} />
                        </HStack>
                        <Text fontSize="11px" color="var(--waba-ink-3)">
                            실시간 질문
                        </Text>
                    </Flex>
                </Flex>
            );
        }

        if (tile.kind === 'qna') {
            const { post } = tile;
            const excerpt = getPostExcerpt(post);
            const tagLabel = post.tags?.[0]
                ? `${post.board?.name || '건강 Q&A'} · ${post.tags[0]}`
                : post.board?.name || '건강 Q&A';

            return (
                <Flex
                    key={tile.id}
                    direction="column"
                    justify="space-between"
                    bg="var(--waba-purple-soft)"
                    border="1px solid"
                    borderColor="var(--waba-purple-border)"
                    borderRadius="22px"
                    p="20px"
                    cursor="pointer"
                    onClick={() => router.push(`/post/${post.post.id}`)}
                    transition="transform 0.2s ease, border-color 0.2s ease"
                    _hover={{ transform: 'translateY(-3px)', borderColor: '#6338A9' }}
                >
                    <Box>
                        <HStack
                            display="inline-flex"
                            gap={1.5}
                            px={2.5}
                            py={1}
                            borderRadius="8px"
                            bg="#6338A9"
                            color="#FFFFFF"
                            fontSize="11px"
                            fontWeight="700"
                            mb={3.5}
                            maxW="100%"
                        >
                            <Stethoscope size={12} style={{ flexShrink: 0 }} />
                            <Text truncate>{tagLabel}</Text>
                        </HStack>

                        <Text
                            fontSize="16px"
                            fontWeight="800"
                            lineHeight="1.45"
                            color="var(--waba-ink)"
                            lineClamp={3}
                            mb={3}
                        >
                            {post.post.title}
                        </Text>

                        {excerpt && (
                            <Box
                                bg="var(--waba-card)"
                                borderRadius="14px"
                                p={3.5}
                                border="1px solid"
                                borderColor="var(--waba-line)"
                            >
                                <Text
                                    fontSize="11px"
                                    fontWeight="800"
                                    color="var(--waba-purple-text)"
                                    mb={1}
                                >
                                    ✦ {post.user?.nickname || '집사'}의 이야기
                                </Text>
                                <Text
                                    fontSize="12.5px"
                                    color="var(--waba-ink-2)"
                                    lineHeight="1.55"
                                    lineClamp={3}
                                >
                                    &ldquo;{excerpt}&rdquo;
                                </Text>
                            </Box>
                        )}
                    </Box>

                    <Flex justify="space-between" align="center" mt={4.5} pt={1}>
                        <HStack
                            gap={1}
                            fontSize="12px"
                            fontWeight="800"
                            color="var(--waba-purple-text)"
                        >
                            <Text>
                                {(post.post.comment_count ?? 0) > 0
                                    ? `답변 ${post.post.comment_count}개 보기`
                                    : '첫 답변 남기기'}
                            </Text>
                            <ArrowRight size={13} />
                        </HStack>
                        <HStack gap={2} fontSize="11.5px" color="var(--waba-ink-3)">
                            <HStack gap={0.5}>
                                <Heart size={12} />
                                <Text>{post.post.like_count ?? 0}</Text>
                            </HStack>
                            <HStack gap={0.5}>
                                <MessageCircle size={12} />
                                <Text>{post.post.comment_count ?? 0}</Text>
                            </HStack>
                        </HStack>
                    </Flex>
                </Flex>
            );
        }

        if (tile.kind === 'holo_card') {
            const isGold = tile.accent === 'gold';
            const score = Number(tile.card.art_score || 96);
            return (
                <Box
                    key={tile.id}
                    bg="var(--waba-card)"
                    border="1.5px solid"
                    borderColor={
                        isGold ? 'rgba(217, 173, 74, 0.55)' : 'rgba(139, 92, 246, 0.45)'
                    }
                    borderRadius="24px"
                    p="14px"
                    boxShadow={
                        isGold
                            ? '0 10px 30px rgba(217, 173, 74, 0.12)'
                            : '0 10px 30px rgba(99, 56, 169, 0.12)'
                    }
                >
                    <Flex justify="space-between" align="center" mb={3} px={1}>
                        <Text
                            fontSize="11px"
                            fontWeight="800"
                            letterSpacing="0.04em"
                            color={isGold ? '#B47B1B' : 'var(--waba-purple-text)'}
                        >
                            {isGold ? '✦ GOLD EDITION' : '✦ 3D HOLO CARD'}
                        </Text>
                        <Box
                            px={2.5}
                            py="2px"
                            borderRadius="full"
                            bg={isGold ? 'rgba(245, 194, 73, 0.16)' : 'var(--waba-purple-soft)'}
                            color={isGold ? '#9A6712' : 'var(--waba-purple-text)'}
                            fontSize="10.5px"
                            fontWeight="800"
                        >
                            {isGold ? `점수 ${score} · GOLD` : `OPAL · ${score}`}
                        </Box>
                    </Flex>

                    <ParallaxPetCard card={tile.card} />

                    <Flex justify="space-between" align="center" mt={3} px={1}>
                        <Box minW={0} pr={2}>
                            <Text
                                fontSize="13px"
                                fontWeight="800"
                                color="var(--waba-ink)"
                                truncate
                            >
                                {tile.card.pet?.name || tile.card.title}
                            </Text>
                            <Text fontSize="11px" color="var(--waba-ink-3)" truncate>
                                {tile.card.mood_tag || '마우스를 올려 기울여보세요'}
                            </Text>
                        </Box>
                        <Button
                            size="xs"
                            borderRadius="full"
                            bg="var(--waba-purple-soft)"
                            color="var(--waba-purple-text)"
                            fontWeight="700"
                            px={3}
                            h="28px"
                            flexShrink={0}
                            _hover={{ bg: '#6338A9', color: '#FFFFFF' }}
                            onClick={() =>
                                tile.card.post_id
                                    ? router.push(`/post/${tile.card.post_id}`)
                                    : router.push('/member/mypage')
                            }
                        >
                            원본 보기
                        </Button>
                    </Flex>
                </Box>
            );
        }

        if (tile.kind === 'write_cta') {
            return (
                <Flex
                    key={tile.id}
                    direction="column"
                    align="center"
                    justify="center"
                    textAlign="center"
                    bg="var(--waba-purple-soft)"
                    border="1.5px dashed"
                    borderColor="var(--waba-purple-border)"
                    borderRadius="22px"
                    px="20px"
                    py="32px"
                    minH="240px"
                    gap={3.5}
                >
                    <Flex
                        w="44px"
                        h="44px"
                        borderRadius="full"
                        bg="var(--waba-card)"
                        color="var(--waba-purple-text)"
                        align="center"
                        justify="center"
                        boxShadow="0 4px 14px rgba(99, 56, 169, 0.14)"
                    >
                        <Plus size={22} />
                    </Flex>

                    <Box>
                        <Text
                            fontSize="15.5px"
                            fontWeight="800"
                            color="var(--waba-ink)"
                            lineHeight="1.4"
                            mb={1.5}
                        >
                            우리 아이 일상 기록하고
                            <br />
                            3D 포토카드 받기
                        </Text>
                        <Text fontSize="12px" color="var(--waba-ink-2)" lineHeight="1.55">
                            오늘의 사진 1장만 올려도
                            <br />
                            AI 건강 분석과 포토카드가 자동 생성돼요.
                        </Text>
                    </Box>

                    <Button
                        size="sm"
                        borderRadius="full"
                        bg="#6338A9"
                        color="#FFFFFF"
                        fontWeight="700"
                        px={5}
                        h="38px"
                        _hover={{ bg: '#522C90' }}
                        onClick={handleWriteClick}
                    >
                        지금 사진 올리기 +
                    </Button>
                </Flex>
            );
        }

        // Photo Snap Tile
        const { post, aspectRatio } = tile;
        const { url, isSensitive } = getPostThumbnail(post);
        const primaryPet = post.post_pets?.[0];
        const petTag = primaryPet
            ? `${primaryPet.name}${
                  primaryPet.breed
                      ? ` · ${primaryPet.breed}`
                      : SPECIES_KO[primaryPet.species]
                        ? ` · ${SPECIES_KO[primaryPet.species]}`
                        : ''
              }`
            : post.board?.name || '라이프 스냅';

        return (
            <Box
                key={tile.id}
                cursor="pointer"
                onClick={() => router.push(`/post/${post.post.id}`)}
                className="group"
            >
                <Box
                    position="relative"
                    w="100%"
                    borderRadius="20px"
                    overflow="hidden"
                    bg="var(--waba-surface)"
                    border="1px solid"
                    borderColor="var(--waba-line)"
                    style={{ aspectRatio }}
                >
                    {url && (
                        <Image
                            src={url}
                            alt={post.post.title}
                            w="100%"
                            h="100%"
                            objectFit="cover"
                            display="block"
                            transition="transform 0.45s cubic-bezier(0.22, 1, 0.36, 1)"
                            _groupHover={{ transform: 'scale(1.035)' }}
                        />
                    )}

                    <SensitiveImageOverlay isSensitive={isSensitive} />

                    <Box
                        position="absolute"
                        insetX={0}
                        bottom={0}
                        h="68px"
                        bg="linear-gradient(180deg, transparent 0%, rgba(12, 12, 16, 0.52) 100%)"
                        pointerEvents="none"
                    />

                    <Flex
                        position="absolute"
                        left="10px"
                        right="10px"
                        bottom="10px"
                        justify="space-between"
                        align="center"
                        gap={2}
                        zIndex={2}
                    >
                        <Box
                            px={2.5}
                            py="4px"
                            borderRadius="full"
                            bg="rgba(17, 17, 21, 0.64)"
                            backdropFilter="blur(8px)"
                            color="#FFFFFF"
                            fontSize="11px"
                            fontWeight="600"
                            maxW="72%"
                        >
                            <Text truncate>{petTag}</Text>
                        </Box>

                        <HStack
                            gap={1}
                            px={2.5}
                            py="4px"
                            borderRadius="full"
                            bg="rgba(17, 17, 21, 0.64)"
                            backdropFilter="blur(8px)"
                            color="#FFFFFF"
                            fontSize="11px"
                            fontWeight="700"
                            flexShrink={0}
                        >
                            <Heart size={11} fill="#FF6B81" color="#FF6B81" />
                            <Text>{post.post.like_count ?? 0}</Text>
                        </HStack>
                    </Flex>
                </Box>

                <Box px={1} pt={2.5} pb={1}>
                    <HStack gap={1.5} mb={1}>
                        <UserAvatar
                            src={post.user?.profile_image_url}
                            alt={post.user?.nickname || '프로필'}
                            size="2xs"
                        />
                        <Text
                            fontSize="12px"
                            fontWeight="700"
                            color="var(--waba-ink)"
                            truncate
                        >
                            {post.user?.nickname || '와바집사'}
                        </Text>
                        {(post.post.comment_count ?? 0) > 0 && (
                            <Text fontSize="11px" color="var(--waba-ink-3)" flexShrink={0}>
                                · 댓글 {post.post.comment_count}
                            </Text>
                        )}
                    </HStack>
                    <Text
                        fontSize="13px"
                        fontWeight="600"
                        color="var(--waba-ink-2)"
                        lineHeight="1.45"
                        lineClamp={2}
                    >
                        {post.post.title}
                    </Text>
                </Box>
            </Box>
        );
    };

    return (
        <Box
            w="100%"
            maxW="1320px"
            mx="auto"
            px={{ base: 4, md: 6, lg: '32px' }}
            pt={{ base: 4, md: 7 }}
            pb={{ base: 10, md: '56px' }}
            minW={0}
        >
            {isLoading ? (
                <Flex gap={{ base: 3.5, md: 5 }} align="flex-start">
                    {Array.from({ length: columnCount }).map((_, colIdx) => (
                        <VStack key={colIdx} flex="1" align="stretch" gap={5} minW={0}>
                            <Skeleton
                                borderRadius="20px"
                                h={colIdx % 2 === 0 ? '320px' : '240px'}
                            />
                            <Skeleton
                                borderRadius="20px"
                                h={colIdx % 2 === 0 ? '240px' : '300px'}
                            />
                        </VStack>
                    ))}
                </Flex>
            ) : (
                <Flex gap={{ base: '14px', md: '18px', xl: '20px' }} align="flex-start" minW={0}>
                    {distributedColumns.map((column, colIdx) => (
                        <VStack
                            key={colIdx}
                            flex="1"
                            align="stretch"
                            gap={{ base: '16px', md: '20px' }}
                            minW={0}
                        >
                            {column.map((tile) => renderTile(tile))}
                        </VStack>
                    ))}
                </Flex>
            )}
        </Box>
    );
}
