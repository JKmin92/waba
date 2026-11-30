'use client'

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    Box,
    Button,
    CloseButton,
    Dialog,
    Flex,
    Grid,
    HStack,
    Portal,
    Spinner,
    Text,
    VStack,
} from '@chakra-ui/react';
import { LuSparkles } from 'react-icons/lu';
import axiosInstance from '@/utils/api';
import { Pet } from '@/interface';
import { PetCardItem } from '@/interface/community.interface';
import { toaster } from '@/components/ui/toaster';
import ParallaxPetCard from '../../common/ParallaxPetCard';

interface MypageCardsTabProps {
    pets: Pet[];
}

export default function MypageCardsTab({ pets }: MypageCardsTabProps) {
    const [cards, setCards] = useState<PetCardItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [petFilter, setPetFilter] = useState<string>('ALL');
    const [onlySpecial, setOnlySpecial] = useState(false);

    const [editingCard, setEditingCard] = useState<PetCardItem | null>(null);
    const [selectedPetId, setSelectedPetId] = useState<string>('');
    const [savingPet, setSavingPet] = useState(false);

    const fetchMyCards = useCallback(async () => {
        setLoading(true);
        try {
            const res = await axiosInstance.get('/pet-cards/my');
            const list: PetCardItem[] = Array.isArray(res.data)
                ? res.data
                : Array.isArray(res.data?.cards)
                    ? res.data.cards
                    : Array.isArray(res.data?.items)
                        ? res.data.items
                        : [];
            setCards(list);
        } catch {
            setCards([]);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchMyCards();
    }, [fetchMyCards]);

    const specialCount = useMemo(
        () => cards.filter((c) => c.grade === 'SPECIAL').length,
        [cards]
    );

    const filteredCards = useMemo(() => {
        return cards.filter((c) => {
            if (petFilter !== 'ALL' && String(c.pet_id) !== petFilter) return false;
            if (onlySpecial && c.grade !== 'SPECIAL') return false;
            return true;
        });
    }, [cards, petFilter, onlySpecial]);

    const handleOpenChangePet = (card: PetCardItem) => {
        setEditingCard(card);
        setSelectedPetId(String(card.pet_id || ''));
    };

    const handleSavePetChange = async () => {
        if (!editingCard || !selectedPetId) return;
        setSavingPet(true);
        try {
            await axiosInstance.patch(`/pet-cards/${editingCard.id}/pet`, {
                pet_id: selectedPetId,
            });
            toaster.create({ title: '연결된 반려동물이 변경되었습니다.', type: 'success' });
            setEditingCard(null);
            fetchMyCards();
        } catch {
            toaster.create({ title: '반려동물 변경에 실패했습니다.', type: 'error' });
        } finally {
            setSavingPet(false);
        }
    };

    const handleDeleteCard = async (card: PetCardItem) => {
        if (!window.confirm(`'${card.title}' 포토카드를 삭제하시겠습니까?`)) return;
        try {
            await axiosInstance.delete(`/pet-cards/${card.id}`);
            setCards((prev) => prev.filter((c) => c.id !== card.id));
            toaster.create({ title: '포토카드가 삭제되었습니다.', type: 'success' });
        } catch {
            toaster.create({ title: '포토카드 삭제에 실패했습니다.', type: 'error' });
        }
    };

    return (
        <VStack align="stretch" gap={5} minW={0}>
            {/* 상단 요약 헤더 */}
            <Flex
                bg="var(--waba-card)"
                border="1px solid"
                borderColor="var(--waba-line)"
                borderRadius="20px"
                p={{ base: 4, md: 5 }}
                justify="space-between"
                align={{ base: 'flex-start', sm: 'center' }}
                direction={{ base: 'column', sm: 'row' }}
                gap={3}
            >
                <Box>
                    <HStack gap={2}>
                        <Text fontSize="16px" fontWeight="800" color="var(--waba-ink)">
                            수집한 포토카드
                        </Text>
                        <Box
                            px={2.5}
                            py="2px"
                            borderRadius="full"
                            bg="var(--waba-purple-soft)"
                            color="var(--waba-purple-text)"
                            fontSize="12px"
                            fontWeight="800"
                        >
                            총 {cards.length}장
                        </Box>
                        {specialCount > 0 && (
                            <HStack
                                gap={1}
                                px={2.5}
                                py="2px"
                                borderRadius="full"
                                bg="linear-gradient(135deg, #6338A9 0%, #A984EE 100%)"
                                color="#FFFFFF"
                                fontSize="11px"
                                fontWeight="800"
                            >
                                <LuSparkles size={11} />
                                <Text>SPECIAL {specialCount}</Text>
                            </HStack>
                        )}
                    </HStack>
                    <Text fontSize="12.5px" color="var(--waba-ink-3)" mt={1}>
                        게시글을 작성하면 AI가 멋진 순간을 포착해 하루 최대 1장의 포토카드를 자동으로 발급합니다.
                    </Text>
                </Box>
            </Flex>

            {/* 필터 칩 */}
            <HStack gap={2} flexWrap="wrap">
                <Button
                    size="xs"
                    h="32px"
                    px={3.5}
                    borderRadius="full"
                    bg={petFilter === 'ALL' ? '#6338A9' : 'var(--waba-card)'}
                    color={petFilter === 'ALL' ? '#FFFFFF' : 'var(--waba-ink-2)'}
                    border="1px solid"
                    borderColor={petFilter === 'ALL' ? '#6338A9' : 'var(--waba-line)'}
                    onClick={() => setPetFilter('ALL')}
                >
                    전체
                </Button>
                {pets.map((p) => {
                    const active = petFilter === String(p.id);
                    return (
                        <Button
                            key={p.id}
                            size="xs"
                            h="32px"
                            px={3.5}
                            borderRadius="full"
                            bg={active ? '#6338A9' : 'var(--waba-card)'}
                            color={active ? '#FFFFFF' : 'var(--waba-ink-2)'}
                            border="1px solid"
                            borderColor={active ? '#6338A9' : 'var(--waba-line)'}
                            onClick={() => setPetFilter(String(p.id))}
                        >
                            {p.name}
                        </Button>
                    );
                })}
                <Button
                    size="xs"
                    h="32px"
                    px={3.5}
                    borderRadius="full"
                    gap={1}
                    bg={onlySpecial ? 'var(--waba-purple-soft)' : 'var(--waba-card)'}
                    color={onlySpecial ? 'var(--waba-purple-text)' : 'var(--waba-ink-2)'}
                    border="1px solid"
                    borderColor={onlySpecial ? 'var(--waba-purple-border)' : 'var(--waba-line)'}
                    onClick={() => setOnlySpecial((prev) => !prev)}
                >
                    <LuSparkles size={12} />
                    SPECIAL만 보기
                </Button>
            </HStack>

            {/* 카드 그리드 */}
            {loading ? (
                <Flex py={16} justify="center">
                    <Spinner size="md" color="#6338A9" />
                </Flex>
            ) : filteredCards.length === 0 ? (
                <VStack
                    py={16}
                    gap={2.5}
                    borderRadius="20px"
                    bg="var(--waba-card)"
                    border="1px solid"
                    borderColor="var(--waba-line)"
                    color="var(--waba-ink-3)"
                    textAlign="center"
                    px={4}
                >
                    <LuSparkles size={30} />
                    <Text fontSize="15px" fontWeight="700" color="var(--waba-ink-2)">
                        아직 수집된 포토카드가 없습니다.
                    </Text>
                    <Text fontSize="13px">
                        AI 자동 기록 · 카드 수집을 켜고 사진이 포함된 게시글을 작성해 보세요!
                    </Text>
                </VStack>
            ) : (
                <Grid
                    templateColumns={{
                        base: 'repeat(1, 1fr)',
                        sm: 'repeat(2, 1fr)',
                        md: 'repeat(3, 1fr)',
                        xl: 'repeat(4, 1fr)',
                    }}
                    gap={5}
                >
                    {filteredCards.map((card) => (
                        <ParallaxPetCard
                            key={card.id}
                            card={card}
                            editable
                            onChangePet={handleOpenChangePet}
                            onDelete={handleDeleteCard}
                        />
                    ))}
                </Grid>
            )}

            {/* 반려동물 변경 모달 */}
            <Dialog.Root open={Boolean(editingCard)} onOpenChange={(e) => { if (!e.open) setEditingCard(null); }}>
                <Portal>
                    <Dialog.Backdrop bg="blackAlpha.500" backdropFilter="blur(4px)" />
                    <Dialog.Positioner p={4}>
                        <Dialog.Content
                            borderRadius="24px"
                            p={6}
                            maxW="400px"
                            w="100%"
                            bg="var(--waba-card)"
                            color="var(--waba-ink)"
                            border="1px solid"
                            borderColor="var(--waba-line)"
                        >
                            <Flex justify="space-between" align="center" mb={4}>
                                <Text fontSize="17px" fontWeight="800">
                                    연결된 반려동물 변경
                                </Text>
                                <Dialog.CloseTrigger asChild>
                                    <CloseButton size="sm" borderRadius="full" />
                                </Dialog.CloseTrigger>
                            </Flex>

                            <VStack align="stretch" gap={2.5} mb={5}>
                                {pets.map((p) => {
                                    const active = selectedPetId === String(p.id);
                                    return (
                                        <Button
                                            key={p.id}
                                            variant="outline"
                                            justifyContent="space-between"
                                            borderRadius="14px"
                                            h="44px"
                                            bg={active ? 'var(--waba-purple-soft)' : 'var(--waba-surface)'}
                                            borderColor={active ? '#6338A9' : 'var(--waba-line)'}
                                            color={active ? 'var(--waba-purple-text)' : 'var(--waba-ink)'}
                                            onClick={() => setSelectedPetId(String(p.id))}
                                        >
                                            <Text fontWeight="700">{p.name}</Text>
                                            <Text fontSize="12px" color="var(--waba-ink-3)">
                                                {p.species}
                                            </Text>
                                        </Button>
                                    );
                                })}
                            </VStack>

                            <HStack justify="flex-end" gap={2}>
                                <Button
                                    variant="outline"
                                    borderRadius="full"
                                    borderColor="var(--waba-line)"
                                    onClick={() => setEditingCard(null)}
                                >
                                    취소
                                </Button>
                                <Button
                                    borderRadius="full"
                                    bg="#6338A9"
                                    color="#FFFFFF"
                                    _hover={{ bg: '#522B8F' }}
                                    loading={savingPet}
                                    onClick={handleSavePetChange}
                                >
                                    저장
                                </Button>
                            </HStack>
                        </Dialog.Content>
                    </Dialog.Positioner>
                </Portal>
            </Dialog.Root>
        </VStack>
    );
}
