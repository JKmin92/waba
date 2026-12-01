'use client'

import React, { useRef, useState } from 'react';
import { Box, Button, Flex, HStack, Image, Text, VStack } from '@chakra-ui/react';
import { LuArrowUpRight, LuCalendar, LuCrown, LuMapPin, LuRefreshCw, LuSparkles, LuTrash2 } from 'react-icons/lu';
import { useRouter } from 'next/navigation';
import { PetCardItem } from '@/interface/community.interface';
import styles from './ParallaxPetCard.module.css';

interface ParallaxPetCardProps {
    card: PetCardItem;
    editable?: boolean;
    onChangePet?: (card: PetCardItem) => void;
    onDelete?: (card: PetCardItem) => void;
}

type CardEffectTier = 'MATTE' | 'SATIN' | 'LAVENDER' | 'CRYSTAL' | 'OPAL' | 'GOLD';

const TIER_LABEL: Partial<Record<CardEffectTier, string>> = {
    SATIN: 'SATIN',
    LAVENDER: 'BEAM',
    CRYSTAL: 'CRYSTAL',
    OPAL: 'OPAL',
    GOLD: 'CHAMPAGNE GOLD',
};

function getCardEffectTier(score: number): CardEffectTier {
    if (score >= 98) return 'GOLD';
    if (score >= 94) return 'OPAL';
    if (score >= 90) return 'CRYSTAL';
    if (score >= 86) return 'LAVENDER';
    if (score >= 80) return 'SATIN';
    return 'MATTE';
}

export default function ParallaxPetCard({
    card,
    editable = false,
    onChangePet,
    onDelete,
}: ParallaxPetCardProps) {
    const router = useRouter();
    const cardRef = useRef<HTMLDivElement>(null);

    const [isFlipped, setIsFlipped] = useState(false);
    const [tilt, setTilt] = useState({ rotateX: 0, rotateY: 0, glareX: 50, glareY: 50, hovered: false });

    const score = Number(card.art_score || 0);
    const tier = getCardEffectTier(score);

    const isMatte = tier === 'MATTE';
    const isSatin = tier === 'SATIN';
    const isLavender = tier === 'LAVENDER';
    const isCrystal = tier === 'CRYSTAL';
    const isOpal = tier === 'OPAL';
    const isGold = tier === 'GOLD';

    const hasBeamFrame = isLavender || isCrystal || isOpal || isGold;
    const isSpecialBadge = isOpal || (isCrystal && (score >= 92 || card.grade === 'SPECIAL'));
    const showPetAboveTitle = isSpecialBadge || isGold;
    const isFrontHovered = tilt.hovered && !isFlipped;

    const frameClassName = isGold
        ? styles.goldBeamFrame
        : isOpal
          ? styles.opalBeamFrame
          : isCrystal
            ? styles.crystalBeamFrame
            : isLavender
              ? styles.lavenderBeamFrame
              : undefined;

    const innerBezelBorder = isGold
        ? '1px solid rgba(230, 207, 160, 0.34)'
        : isOpal
          ? '1px solid rgba(235, 225, 255, 0.24)'
          : isCrystal
            ? '1px solid rgba(255, 255, 255, 0.16)'
            : undefined;

    const frontShadow = isGold
        ? tilt.hovered
            ? '0 20px 42px rgba(0, 0, 0, 0.28), 0 0 22px rgba(212, 175, 106, 0.18)'
            : '0 14px 34px rgba(0, 0, 0, 0.22), 0 0 14px rgba(212, 175, 106, 0.12)'
        : isOpal
          ? tilt.hovered
              ? '0 18px 38px rgba(0, 0, 0, 0.24), 0 0 18px rgba(196, 181, 253, 0.16)'
              : '0 14px 32px rgba(0, 0, 0, 0.2), 0 0 12px rgba(196, 181, 253, 0.1)'
          : isCrystal || isLavender
            ? tilt.hovered
                ? '0 18px 36px rgba(0, 0, 0, 0.24), 0 0 14px rgba(169, 132, 238, 0.14)'
                : '0 14px 30px rgba(0, 0, 0, 0.2)'
            : tilt.hovered
              ? '0 16px 32px rgba(0, 0, 0, 0.2)'
              : '0 12px 28px rgba(0, 0, 0, 0.16)';

    const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
        if (!cardRef.current) return;
        const rect = cardRef.current.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        const px = Math.min(1, Math.max(0, x / rect.width));
        const py = Math.min(1, Math.max(0, y / rect.height));
        const rotateY = (px - 0.5) * 14;
        const rotateX = (0.5 - py) * 14;
        setTilt({
            rotateX,
            rotateY,
            glareX: px * 100,
            glareY: py * 100,
            hovered: true,
        });
    };

    const handleMouseLeave = () => {
        setTilt({ rotateX: 0, rotateY: 0, glareX: 50, glareY: 50, hovered: false });
    };

    const formattedDate = card.event_date ? card.event_date.slice(0, 10).replace(/-/g, '.') : '';

    const surfaceCssVars = {
        '--px': `${tilt.glareX}%`,
        '--py': `${tilt.glareY}%`,
        '--bg-x': `${25 + tilt.glareX * 0.5}%`,
        '--bg-y': `${25 + tilt.glareY * 0.5}%`,
    } as React.CSSProperties;

    const frontMedia = (
        <Box
            className={styles.cardSurface}
            data-hovered={isFrontHovered ? 'true' : 'false'}
            style={surfaceCssVars}
        >
            <Image
                src={card.image_url}
                alt={card.title}
                w="100%"
                h="100%"
                objectFit="cover"
                style={{
                    transform: isFrontHovered
                        ? `scale(${isGold ? 1.06 : 1.05}) translate(${
                              tilt.rotateY * (isGold ? -0.5 : -0.4)
                          }px, ${tilt.rotateX * (isGold ? 0.5 : 0.4)}px)`
                        : 'scale(1.01)',
                    transition: tilt.hovered ? 'transform 0.12s ease-out' : 'transform 0.45s cubic-bezier(0.22, 1, 0.36, 1)',
                }}
            />

            {/* 70~79+ 정지 시 은은한 갤러리 유리 반사 + 호버 시 광학 스포트라이트 */}
            <Box
                position="absolute"
                inset={0}
                pointerEvents="none"
                opacity={isFrontHovered ? 0.38 : 0.12}
                transition="opacity 0.25s ease"
                style={{
                    background: isFrontHovered
                        ? `radial-gradient(circle at ${tilt.glareX}% ${tilt.glareY}%, rgba(255,255,255,0.42), transparent 58%)`
                        : 'linear-gradient(135deg, rgba(255,255,255,0.28) 0%, rgba(255,255,255,0.04) 34%, transparent 60%)',
                }}
            />

            {/* 80~85: Satin — 초미세 브러시드 메탈 결 + 7.5s 갤러리 실크 스윕 */}
            {isSatin && (
                <>
                    <Box className={styles.brushedSatin} opacity={isFrontHovered ? 0.26 : 0.16} />
                    <Box
                        className={styles.silkSweep}
                        style={{ '--sweep-duration': '7.5s' } as React.CSSProperties}
                    />
                </>
            )}

            {/* 86~89: Lavender — 6.8s 은은한 실크 스윕 */}
            {isLavender && (
                <Box
                    className={styles.silkSweep}
                    style={{ '--sweep-duration': '6.8s' } as React.CSSProperties}
                />
            )}

            {/* 90~93: Crystal — 미세 프리즘 굴절선 + 6.4s 실크 스윕 */}
            {isCrystal && (
                <>
                    <Box
                        className={styles.crystalRefract}
                        opacity={isFrontHovered ? 0.34 : 0.18}
                        transition="opacity 0.25s ease"
                    />
                    <Box
                        className={styles.silkSweep}
                        style={{ '--sweep-duration': '6.4s' } as React.CSSProperties}
                    />
                </>
            )}

            {/* 94~97: Opal — 밀키 진주광택 오팔 광택 + 6s 실크 스윕 */}
            {isOpal && (
                <>
                    <Box
                        className={styles.opalSheen}
                        opacity={isFrontHovered ? 0.42 : 0.22}
                        transition="opacity 0.25s ease"
                    />
                    <Box
                        className={styles.silkSweep}
                        style={{ '--sweep-duration': '6s' } as React.CSSProperties}
                    />
                </>
            )}

            {/* 98~100: Champagne Gold — 브러시드 새틴 결 + 샴페인 골드 광택 + 5.2s 골드 실크 스윕 */}
            {isGold && (
                <>
                    <Box className={styles.brushedSatin} opacity={isFrontHovered ? 0.24 : 0.14} />
                    <Box
                        className={styles.champagneSheen}
                        opacity={isFrontHovered ? 0.44 : 0.24}
                        transition="opacity 0.25s ease"
                    />
                    <Box className={styles.goldSilkSweep} />
                </>
            )}

            {/* 86~100 호버 커서 연동 광학 틴트 */}
            {hasBeamFrame && (
                <Box
                    position="absolute"
                    inset={0}
                    pointerEvents="none"
                    opacity={isFrontHovered ? (isGold || isOpal ? 0.36 : 0.26) : 0}
                    transition="opacity 0.25s ease"
                    style={{
                        mixBlendMode: 'screen',
                        background: isGold
                            ? `radial-gradient(circle at ${tilt.glareX}% ${tilt.glareY}%, rgba(239, 224, 188, 0.36), rgba(197, 160, 89, 0.16) 40%, transparent 72%)`
                            : isOpal
                              ? `radial-gradient(circle at ${tilt.glareX}% ${tilt.glareY}%, rgba(255, 255, 255, 0.32), rgba(226, 212, 255, 0.2) 38%, rgba(214, 238, 255, 0.14) 58%, transparent 76%)`
                              : `radial-gradient(circle at ${tilt.glareX}% ${tilt.glareY}%, rgba(255, 255, 255, 0.3), rgba(216, 194, 255, 0.18) 40%, transparent 74%)`,
                    }}
                />
            )}

            {/* 90~100 내부 1px 갤러리 헤어라인 베젤 */}
            {innerBezelBorder && (
                <Box
                    position="absolute"
                    inset="8px"
                    borderRadius="18px"
                    border={innerBezelBorder}
                    pointerEvents="none"
                />
            )}

            {/* 하단 그라데이션 스크림 */}
            <Box
                position="absolute"
                inset={0}
                pointerEvents="none"
                background="linear-gradient(180deg, rgba(0,0,0,0.26) 0%, rgba(0,0,0,0) 36%, rgba(0,0,0,0.82) 100%)"
            />

            {/* 상단 칩 */}
            <Flex
                position="absolute"
                top={3.5}
                left={3.5}
                right={3.5}
                justify="space-between"
                align="center"
                gap={2}
                style={{
                    transform:
                        isGold && isFrontHovered
                            ? `translate(${tilt.rotateY * 0.22}px, ${tilt.rotateX * -0.22}px)`
                            : 'none',
                    transition: tilt.hovered ? 'transform 0.12s ease-out' : 'transform 0.45s cubic-bezier(0.22, 1, 0.36, 1)',
                }}
            >
                <Box
                    px={2.5}
                    py="3px"
                    borderRadius="full"
                    bg={isGold ? 'rgba(18, 15, 10, 0.72)' : 'rgba(17, 17, 21, 0.62)'}
                    border={
                        isGold
                            ? '1px solid rgba(230, 207, 160, 0.42)'
                            : '1px solid rgba(255, 255, 255, 0.14)'
                    }
                    backdropFilter="blur(10px)"
                    color={isGold ? '#F0DFB8' : '#FFFFFF'}
                    fontSize="10.5px"
                    fontWeight="800"
                    letterSpacing="0.04em"
                >
                    No. {card.card_number}
                </Box>

                {isGold ? (
                    <HStack
                        gap={1}
                        px={2.5}
                        py="3px"
                        borderRadius="full"
                        bg="rgba(18, 15, 10, 0.74)"
                        backdropFilter="blur(10px)"
                        border="1px solid rgba(230, 207, 160, 0.52)"
                        color="#F0DFB8"
                        fontSize="10px"
                        fontWeight="800"
                        letterSpacing="0.06em"
                    >
                        <LuCrown size={11} />
                        <Text>MASTERPIECE</Text>
                    </HStack>
                ) : isSpecialBadge ? (
                    <HStack
                        gap={1}
                        px={2.5}
                        py="3px"
                        borderRadius="full"
                        bg="rgba(17, 17, 21, 0.64)"
                        backdropFilter="blur(10px)"
                        border="1px solid rgba(216, 194, 255, 0.45)"
                        color="#E9D5FF"
                        fontSize="10px"
                        fontWeight="800"
                        letterSpacing="0.06em"
                    >
                        <LuSparkles size={11} />
                        <Text>SPECIAL</Text>
                    </HStack>
                ) : card.pet?.name ? (
                    <Box
                        px={2.5}
                        py="3px"
                        borderRadius="full"
                        bg="rgba(17, 17, 21, 0.62)"
                        border="1px solid rgba(255, 255, 255, 0.14)"
                        backdropFilter="blur(10px)"
                        color="#FFFFFF"
                        fontSize="10.5px"
                        fontWeight="700"
                    >
                        {card.pet.name}
                    </Box>
                ) : null}
            </Flex>

            {/* 하단 타이틀 & 메타 */}
            <Box
                position="absolute"
                bottom={4}
                left={4}
                right={4}
                style={{
                    transform: isFrontHovered
                        ? `translate(${tilt.rotateY * (isGold ? 0.4 : 0.28)}px, ${
                              tilt.rotateX * (isGold ? -0.4 : -0.28)
                          }px)`
                        : 'none',
                    transition: tilt.hovered ? 'transform 0.12s ease-out' : 'transform 0.45s cubic-bezier(0.22, 1, 0.36, 1)',
                }}
            >
                {showPetAboveTitle && card.pet?.name && (
                    <Text
                        fontSize="11px"
                        fontWeight="700"
                        color={isGold ? '#E6CFA0' : '#DDD6FE'}
                        mb={1}
                        letterSpacing="0.01em"
                    >
                        {card.pet.name}
                    </Text>
                )}
                <Text
                    fontSize="2xl"
                    fontWeight="800"
                    color="#FFFFFF"
                    lineHeight="1.25"
                    lineClamp={2}
                    style={{
                        wordBreak: 'keep-all',
                        textShadow: '0 2px 12px rgba(0, 0, 0, 0.45)',
                    }}
                >
                    {card.title}
                </Text>
                <Text fontSize="11.5px" color="rgba(255,255,255,0.78)" mt={1.5} fontWeight="600">
                    {formattedDate}
                    {card.location_label ? ` · ${card.location_label}` : ''}
                </Text>
            </Box>

            {/* 외곽 테두리 링 (단일 클리핑 컨테이너 내부 zIndex=5 오버레이로 hover 3D 기울기 시 테두리 깨짐 방지) */}
            {hasBeamFrame && frameClassName ? (
                <Box className={`${styles.beamRing} ${frameClassName}`} />
            ) : (
                <Box
                    position="absolute"
                    inset={0}
                    borderRadius="26px"
                    pointerEvents="none"
                    zIndex={5}
                    border={
                        isSatin
                            ? '1px solid rgba(226, 232, 240, 0.42)'
                            : '1px solid rgba(255, 255, 255, 0.14)'
                    }
                />
            )}
        </Box>
    );

    const tierBadgeLabel = TIER_LABEL[tier];
    const isPostAvailable = card.post_available !== false && Boolean(card.post_id);

    return (
        <Box
            ref={cardRef}
            position="relative"
            w="100%"
            maxW="264px"
            mx="auto"
            style={{ aspectRatio: '3 / 4', perspective: '900px' }}
            onMouseMove={handleMouseMove}
            onMouseLeave={handleMouseLeave}
            onClick={() => setIsFlipped((prev) => !prev)}
            cursor="pointer"
            userSelect="none"
        >
            <Box
                position="relative"
                zIndex={1}
                w="100%"
                h="100%"
                style={{
                    transformStyle: 'preserve-3d',
                    transform: `rotateX(${isFlipped ? 0 : tilt.rotateX}deg) rotateY(${
                        isFlipped ? 180 : tilt.rotateY
                    }deg)`,
                    transition: tilt.hovered
                        ? 'transform 0.12s ease-out'
                        : 'transform 0.55s cubic-bezier(0.22, 1, 0.36, 1)',
                }}
            >
                {/* 앞면 */}
                <Box
                    position="absolute"
                    inset={0}
                    borderRadius="26px"
                    bg="#111115"
                    boxShadow={frontShadow}
                    transition="box-shadow 0.28s ease"
                    style={{
                        backfaceVisibility: 'hidden',
                        WebkitBackfaceVisibility: 'hidden',
                    }}
                >
                    {frontMedia}
                </Box>

                {/* 뒷면 */}
                <Flex
                    position="absolute"
                    inset={0}
                    borderRadius="26px"
                    bg={
                        isGold
                            ? 'linear-gradient(160deg, #16151C 0%, #101014 60%, #1B1711 100%)'
                            : 'var(--waba-card)'
                    }
                    border={
                        isGold
                            ? '1.5px solid rgba(212, 175, 106, 0.48)'
                            : hasBeamFrame
                              ? '1px solid var(--waba-purple-border)'
                              : isSatin
                                ? '1px solid rgba(148, 163, 184, 0.45)'
                                : '1px solid var(--waba-line)'
                    }
                    boxShadow={
                        isGold
                            ? '0 14px 34px rgba(0, 0, 0, 0.24), 0 0 14px rgba(212, 175, 106, 0.12)'
                            : '0 12px 28px rgba(0, 0, 0, 0.16)'
                    }
                    p={4}
                    direction="column"
                    justify="space-between"
                    style={{
                        backfaceVisibility: 'hidden',
                        WebkitBackfaceVisibility: 'hidden',
                        transform: 'rotateY(180deg)',
                    }}
                >
                    <Box>
                        <Flex justify="space-between" align="center" mb={3}>
                            <HStack gap={1.5}>
                                <Text
                                    fontSize="11px"
                                    fontWeight="800"
                                    color={isGold ? '#E6CFA0' : 'var(--waba-purple-text)'}
                                >
                                    No. {card.card_number}
                                </Text>
                                {tierBadgeLabel && (
                                    <HStack
                                        gap={0.5}
                                        px={1.5}
                                        py="1px"
                                        borderRadius="full"
                                        bg={
                                            isGold
                                                ? 'rgba(212, 175, 106, 0.12)'
                                                : isSatin || isMatte
                                                  ? 'var(--waba-surface)'
                                                  : 'var(--waba-purple-soft)'
                                        }
                                        border={
                                            isGold
                                                ? '1px solid rgba(212, 175, 106, 0.34)'
                                                : isSatin || isMatte
                                                  ? '1px solid var(--waba-line)'
                                                  : '1px solid var(--waba-purple-border)'
                                        }
                                        color={
                                            isGold
                                                ? '#E6CFA0'
                                                : isSatin || isMatte
                                                  ? 'var(--waba-ink-2)'
                                                  : 'var(--waba-purple-text)'
                                        }
                                        fontSize="9px"
                                        fontWeight="800"
                                        letterSpacing="0.04em"
                                    >
                                        {isGold && <LuCrown size={9} />}
                                        <Text>{tierBadgeLabel}</Text>
                                    </HStack>
                                )}
                            </HStack>
                            {card.pet?.name && (
                                <Box
                                    px={2.5}
                                    py="2px"
                                    borderRadius="full"
                                    bg={isGold ? 'rgba(255, 255, 255, 0.06)' : 'var(--waba-purple-soft)'}
                                    border={isGold ? '1px solid rgba(212, 175, 106, 0.24)' : 'none'}
                                    color={isGold ? '#F0DFB8' : 'var(--waba-purple-text)'}
                                    fontSize="11px"
                                    fontWeight="700"
                                >
                                    {card.pet.name}
                                </Box>
                            )}
                        </Flex>

                        {editable && (
                            <HStack gap={1.5} mb={3} onClick={(e) => e.stopPropagation()}>
                                <Button
                                    size="2xs"
                                    variant="outline"
                                    borderRadius="full"
                                    borderColor={isGold ? 'rgba(255,255,255,0.18)' : 'var(--waba-line)'}
                                    color={isGold ? '#F4F5F8' : 'var(--waba-ink-2)'}
                                    _hover={isGold ? { bg: 'rgba(255,255,255,0.08)' } : undefined}
                                    gap={1}
                                    onClick={() => onChangePet?.(card)}
                                >
                                    <LuRefreshCw size={11} />
                                    반려동물 변경
                                </Button>
                                <Button
                                    size="2xs"
                                    variant="outline"
                                    borderRadius="full"
                                    borderColor="red.300"
                                    color={isGold ? '#FCA5A5' : 'red.500'}
                                    _hover={isGold ? { bg: 'rgba(248,113,113,0.12)' } : undefined}
                                    gap={1}
                                    onClick={() => onDelete?.(card)}
                                >
                                    <LuTrash2 size={11} />
                                    삭제
                                </Button>
                            </HStack>
                        )}

                        <Box
                            p={3}
                            borderRadius="14px"
                            bg={isGold ? 'rgba(255, 255, 255, 0.04)' : 'var(--waba-surface)'}
                            border="1px solid"
                            borderColor={isGold ? 'rgba(212, 175, 106, 0.2)' : 'var(--waba-line)'}
                        >
                            <Text
                                fontSize="12.5px"
                                color={isGold ? 'rgba(248, 250, 252, 0.88)' : 'var(--waba-ink-2)'}
                                lineHeight="1.6"
                                lineClamp={4}
                                style={{ wordBreak: 'keep-all' }}
                            >
                                {card.story_summary || card.title}
                            </Text>
                        </Box>
                    </Box>

                    <VStack align="stretch" gap={2.5}>
                        <HStack
                            justify="space-between"
                            px={2}
                            py={2}
                            borderRadius="12px"
                            bg={isGold ? 'rgba(255, 255, 255, 0.04)' : 'var(--waba-surface)'}
                            border={isGold ? '1px solid rgba(212, 175, 106, 0.16)' : 'none'}
                            fontSize="11px"
                            color={isGold ? 'rgba(248, 250, 252, 0.7)' : 'var(--waba-ink-3)'}
                        >
                            <HStack gap={1}>
                                <LuCalendar size={12} />
                                <Text>{formattedDate}</Text>
                            </HStack>
                            <HStack gap={1} maxW="90px">
                                <LuMapPin size={12} />
                                <Text truncate>{card.location_label || '일상'}</Text>
                            </HStack>
                            <Text fontWeight="700" color={isGold ? '#E6CFA0' : 'var(--waba-purple-text)'}>
                                {card.art_score}pt
                            </Text>
                        </HStack>

                        {isPostAvailable ? (
                            <Button
                                size="xs"
                                h="34px"
                                borderRadius="full"
                                bg={
                                    isGold
                                        ? 'linear-gradient(135deg, #27221A 0%, #3A3122 100%)'
                                        : '#6338A9'
                                }
                                border={isGold ? '1px solid rgba(212, 175, 106, 0.45)' : 'none'}
                                color={isGold ? '#F0DFB8' : '#FFFFFF'}
                                _hover={isGold ? { opacity: 0.92 } : { bg: '#522B8F' }}
                                gap={1}
                                onClick={(e) => {
                                    e.stopPropagation();
                                    router.push(`/post/${card.post_id}`);
                                }}
                            >
                                원본 게시글 보기
                                <LuArrowUpRight size={14} />
                            </Button>
                        ) : (
                            <Button
                                size="xs"
                                h="34px"
                                borderRadius="full"
                                disabled
                                bg={isGold ? 'rgba(255, 255, 255, 0.05)' : 'var(--waba-surface)'}
                                border="1px solid"
                                borderColor={isGold ? 'rgba(212, 175, 106, 0.2)' : 'var(--waba-line)'}
                                color={isGold ? 'rgba(248, 250, 252, 0.55)' : 'var(--waba-ink-3)'}
                                fontWeight="600"
                                cursor="default"
                                onClick={(e) => e.stopPropagation()}
                            >
                                원본 게시글이 삭제되었어요
                            </Button>
                        )}
                    </VStack>
                </Flex>
            </Box>
        </Box>
    );
}
