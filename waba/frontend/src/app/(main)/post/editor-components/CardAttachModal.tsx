'use client'

import React, { useEffect, useState } from 'react';
import {
    Box,
    Button,
    CloseButton,
    Dialog,
    Flex,
    Grid,
    HStack,
    Image,
    Portal,
    Spinner,
    Text,
    VStack,
} from '@chakra-ui/react';
import { LuSparkles } from 'react-icons/lu';
import axiosInstance from '@/utils/api';
import { PetCardItem } from '@/interface/community.interface';

interface CardAttachModalProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onSelectCard: (card: PetCardItem) => void;
}

export default function CardAttachModal({
    open,
    onOpenChange,
    onSelectCard,
}: CardAttachModalProps) {
    const [cards, setCards] = useState<PetCardItem[]>([]);
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        if (!open) return;
        const fetchCards = async () => {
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
        };
        fetchCards();
    }, [open]);

    return (
        <Dialog.Root open={open} onOpenChange={(e) => onOpenChange(e.open)}>
            <Portal>
                <Dialog.Backdrop bg="blackAlpha.500" backdropFilter="blur(4px)" />
                <Dialog.Positioner p={4}>
                    <Dialog.Content
                        borderRadius="24px"
                        p={6}
                        maxW="680px"
                        w="100%"
                        maxH="80vh"
                        overflowY="auto"
                        bg="var(--waba-card)"
                        color="var(--waba-ink)"
                        border="1px solid"
                        borderColor="var(--waba-line)"
                    >
                        <Flex justify="space-between" align="center" mb={4}>
                            <HStack gap={2}>
                                <LuSparkles size={18} color="#6338A9" />
                                <Text fontSize="18px" fontWeight="800">
                                    내 포토카드 첨부
                                </Text>
                            </HStack>
                            <Dialog.CloseTrigger asChild>
                                <CloseButton size="sm" borderRadius="full" color="var(--waba-ink)" _hover={{ bg: 'var(--waba-surface)' }} />
                            </Dialog.CloseTrigger>
                        </Flex>

                        {loading ? (
                            <Flex py={14} justify="center">
                                <Spinner size="md" color="#6338A9" />
                            </Flex>
                        ) : cards.length === 0 ? (
                            <VStack py={14} gap={2} color="var(--waba-ink-3)">
                                <LuSparkles size={28} />
                                <Text fontSize="14px" fontWeight="600">
                                    첨부할 수 있는 포토카드가 없습니다.
                                </Text>
                            </VStack>
                        ) : (
                            <Grid templateColumns={{ base: 'repeat(2, 1fr)', sm: 'repeat(3, 1fr)' }} gap={3.5}>
                                {cards.map((card) => (
                                    <Box
                                        key={card.id}
                                        borderRadius="16px"
                                        overflow="hidden"
                                        bg="var(--waba-surface)"
                                        border="1px solid"
                                        borderColor="var(--waba-line)"
                                        cursor="pointer"
                                        _hover={{ borderColor: '#6338A9', transform: 'translateY(-2px)' }}
                                        transition="all 0.15s ease"
                                        onClick={() => {
                                            onSelectCard(card);
                                            onOpenChange(false);
                                        }}
                                    >
                                        <Box position="relative" style={{ aspectRatio: '3 / 4' }}>
                                            <Image
                                                src={card.image_url}
                                                alt={card.title}
                                                w="100%"
                                                h="100%"
                                                objectFit="cover"
                                            />
                                            <Box
                                                position="absolute"
                                                inset={0}
                                                background="linear-gradient(180deg, rgba(0,0,0,0) 45%, rgba(0,0,0,0.82) 100%)"
                                            />
                                            <Box position="absolute" bottom={2.5} left={2.5} right={2.5}>
                                                <Text fontSize="10px" fontWeight="700" color="#D8C2FF">
                                                    No. {card.card_number}
                                                </Text>
                                                <Text fontSize="12.5px" fontWeight="700" color="#FFFFFF" lineClamp={2}>
                                                    {card.title}
                                                </Text>
                                            </Box>
                                        </Box>
                                    </Box>
                                ))}
                            </Grid>
                        )}
                    </Dialog.Content>
                </Dialog.Positioner>
            </Portal>
        </Dialog.Root>
    );
}
