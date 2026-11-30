'use client'

import React, { useId, useRef } from 'react';
import { flushSync } from 'react-dom';
import { IconButton } from '@chakra-ui/react';

interface ThemeSwitchButtonProps {
    themeMode: 'light' | 'dark';
    onToggle: () => void;
    compact?: boolean;
}

const RAYS = Array.from({ length: 8 }, (_, i) => {
    const angle = (i * 45 * Math.PI) / 180;
    const x1 = (12 + 7.5 * Math.cos(angle)).toFixed(2);
    const y1 = (12 + 7.5 * Math.sin(angle)).toFixed(2);
    const x2 = (12 + 10 * Math.cos(angle)).toFixed(2);
    const y2 = (12 + 10 * Math.sin(angle)).toFixed(2);
    return { i, x1, y1, x2, y2 };
});

export default function ThemeSwitchButton({
    themeMode,
    onToggle,
    compact = false,
}: ThemeSwitchButtonProps) {
    const buttonRef = useRef<HTMLButtonElement>(null);
    const maskId = useId();
    const isDark = themeMode === 'dark';

    const handleClick = () => {
        const btn = buttonRef.current;
        const toDark = !isDark;

        const parts = btn ? Array.from(btn.querySelectorAll<SVGElement>('[data-part]')) : [];
        const snapshot = new Map<SVGElement, { opacity: string; transform: string }>();

        parts.forEach((el) => {
            const cs = getComputedStyle(el);
            snapshot.set(el, {
                opacity: cs.opacity,
                transform: cs.transform === 'none' ? '' : cs.transform,
            });
            el.getAnimations().forEach((anim) => anim.cancel());
        });

        const morphSvgParts = (nextDark: boolean) => {
            parts.forEach((el) => {
                const prevFrame = snapshot.get(el);
                if (!prevFrame) return;
                const part = el.dataset.part;
                if (part === 'ray') {
                    const index = Number(el.dataset.index || 0);
                    el.animate([prevFrame, {}], {
                        duration: 260,
                        easing: 'cubic-bezier(0.23, 1, 0.32, 1)',
                        delay: nextDark ? index * 18 : 140 + index * 22,
                        fill: 'backwards',
                    });
                } else if (part === 'bite') {
                    el.animate([prevFrame, {}], {
                        duration: 380,
                        easing: 'cubic-bezier(0.65, 0, 0.35, 1)',
                        delay: nextDark ? 60 : 0,
                        fill: 'backwards',
                    });
                } else if (part === 'disc') {
                    el.animate([prevFrame, {}], {
                        duration: 380,
                        easing: 'cubic-bezier(0.23, 1, 0.32, 1)',
                        delay: nextDark ? 40 : 0,
                        fill: 'backwards',
                    });
                }
            });
        };

        const prefersReduced =
            typeof window !== 'undefined' &&
            window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

        const doc = document as Document & {
            startViewTransition?: (cb: () => void) => {
                ready: Promise<void>;
                finished: Promise<void>;
            };
        };

        if (!prefersReduced && typeof doc.startViewTransition === 'function' && btn) {
            const rect = btn.getBoundingClientRect();
            const x = rect.left + rect.width / 2;
            const y = rect.top + rect.height / 2;
            const maxRadius = Math.hypot(
                Math.max(x, window.innerWidth - x),
                Math.max(y, window.innerHeight - y)
            );

            document.documentElement.setAttribute('data-theme-reveal', 'true');
            const transition = doc.startViewTransition(() => {
                flushSync(() => {
                    onToggle();
                });
            });

            transition.ready
                .then(() => {
                    document.documentElement.animate(
                        {
                            clipPath: [
                                `circle(0px at ${x}px ${y}px)`,
                                `circle(${maxRadius}px at ${x}px ${y}px)`,
                            ],
                        },
                        {
                            duration: 500,
                            easing: 'cubic-bezier(0.4, 0, 0.2, 1)',
                            pseudoElement: '::view-transition-new(root)',
                        }
                    );
                    morphSvgParts(toDark);
                })
                .catch(() => {});

            transition.finished.finally(() => {
                document.documentElement.removeAttribute('data-theme-reveal');
            });
        } else {
            onToggle();
            if (!prefersReduced) {
                requestAnimationFrame(() => morphSvgParts(toDark));
            }
        }
    };

    return (
        <IconButton
            ref={buttonRef}
            aria-label={themeMode === 'light' ? '다크 모드로 전환' : '라이트 모드로 전환'}
            onClick={handleClick}
            {...(compact
                ? {
                      size: 'sm',
                      borderRadius: 'full',
                      variant: 'ghost',
                      color: 'var(--waba-ink-2)',
                  }
                : {
                      w: '36px',
                      h: '36px',
                      borderRadius: 'full',
                      variant: 'outline',
                      borderColor: 'var(--waba-line)',
                      bg: 'var(--waba-surface)',
                      color: 'var(--waba-ink-2)',
                      _hover: {
                          bg: 'var(--waba-card)',
                          color: 'var(--waba-ink)',
                          borderColor: 'var(--waba-purple-border)',
                      },
                  })}
        >
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <mask id={maskId}>
                    <rect x="0" y="0" width="24" height="24" fill="white" />
                    <circle
                        data-part="bite"
                        cx="17"
                        cy="7"
                        r="7.5"
                        fill="black"
                        style={{
                            transform: isDark ? 'translate(0px, 0px)' : 'translate(10px, -10px)',
                            transformBox: 'view-box',
                        }}
                    />
                </mask>
                <circle
                    data-part="disc"
                    cx="12"
                    cy="12"
                    r="4.75"
                    fill="currentColor"
                    mask={`url(#${maskId})`}
                    style={{
                        transformOrigin: '12px 12px',
                        transform: isDark ? 'scale(1.8)' : 'scale(1)',
                    }}
                />
                {RAYS.map(({ i, x1, y1, x2, y2 }) => (
                    <line
                        key={i}
                        data-part="ray"
                        data-index={i}
                        x1={x1}
                        y1={y1}
                        x2={x2}
                        y2={y2}
                        stroke="currentColor"
                        strokeWidth={2}
                        strokeLinecap="round"
                        style={{
                            transformOrigin: '12px 12px',
                            transform: isDark ? 'scale(0.5)' : 'scale(1)',
                            opacity: isDark ? 0 : 1,
                        }}
                    />
                ))}
            </svg>
        </IconButton>
    );
}
