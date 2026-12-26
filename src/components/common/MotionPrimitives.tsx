import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type HTMLAttributes,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  type TouchEvent,
} from 'react';
import {
  AnimatePresence,
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from 'framer-motion';
import { ArrowDown, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utilities';

export const LIQUID_EASE = [0.22, 1, 0.36, 1] as const;

export const LIQUID_SPRING = {
  type: 'spring' as const,
  stiffness: 360,
  damping: 28,
  mass: 0.78,
};

/**
 * Honors both OS `@media (prefers-reduced-motion: reduce)` and app-level
 * `<html data-reduced-motion="true">`.
 */
function useAppReducedMotion(): boolean {
  const osReduced = useReducedMotion();
  const [attrReduced, setAttrReduced] = useState<boolean>(() => {
    if (typeof document === 'undefined') return false;
    return document.documentElement.getAttribute('data-reduced-motion') === 'true';
  });

  useEffect(() => {
    if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;
    const root = document.documentElement;
    const sync = () => setAttrReduced(root.getAttribute('data-reduced-motion') === 'true');
    sync();

    const observer = new MutationObserver(sync);
    observer.observe(root, { attributes: true, attributeFilter: ['data-reduced-motion'] });
    return () => observer.disconnect();
  }, []);

  return Boolean(osReduced || attrReduced);
}

export function PageReveal({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const reduced = useAppReducedMotion();
  return (
    <motion.div
      initial={reduced ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={reduced ? { duration: 0 } : { duration: 0.36, ease: LIQUID_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function ScrollReveal({
  children,
  className,
  delay = 0,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
}) {
  const reduced = useAppReducedMotion();
  return (
    <motion.div
      initial={reduced ? false : { opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.14 }}
      transition={reduced ? { duration: 0 } : { duration: 0.44, delay, ease: LIQUID_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/**
 * Ultra-thin scroll progress bar anchored beneath the sticky navigation bar.
 */
export function ScrollProgressBar({ className }: { className?: string }) {
  const reduced = useAppReducedMotion();
  const { scrollYProgress } = useScroll();
  const smoothScale = useSpring(scrollYProgress, {
    stiffness: 240,
    damping: 32,
    restDelta: 0.001,
  });

  return (
    <motion.div
      aria-hidden="true"
      style={{ scaleX: reduced ? scrollYProgress : smoothScale }}
      className={cn(
        'pointer-events-none h-[2px] w-full origin-left bg-gradient-to-r from-[var(--color-progress-start)] via-[var(--color-progress-mid)] to-[var(--color-progress-end)]',
        className,
      )}
    />
  );
}

/**
 * Subtle desktop cursor-magnetic wrapper for primary interactive buttons/links.
 * Automatically inert when reduced motion is preferred or on touch pointers.
 */
export function MagneticWrap({
  children,
  strength = 0.22,
  className,
}: {
  children: ReactNode;
  strength?: number;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useAppReducedMotion();
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const springX = useSpring(x, { stiffness: 320, damping: 22, mass: 0.5 });
  const springY = useSpring(y, { stiffness: 320, damping: 22, mass: 0.5 });

  const handleMove = (e: MouseEvent<HTMLDivElement>) => {
    if (reduced || !ref.current || typeof window === 'undefined') return;
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    const rect = ref.current.getBoundingClientRect();
    const dx = e.clientX - (rect.left + rect.width / 2);
    const dy = e.clientY - (rect.top + rect.height / 2);
    x.set(dx * strength);
    y.set(dy * strength);
  };

  const handleLeave = () => {
    x.set(0);
    y.set(0);
  };

  return (
    <motion.div
      ref={ref}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      style={reduced ? undefined : { x: springX, y: springY }}
      className={cn('inline-flex', className)}
    >
      {children}
    </motion.div>
  );
}

/**
 * Cursor-following radial glass specular highlight container.
 * Updates CSS custom properties directly with zero React state re-renders.
 */
export function SpotlightCard({
  className,
  children,
  onMouseMove,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  const handleMove = (e: MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      const mx = ((e.clientX - rect.left) / rect.width) * 100;
      const my = ((e.clientY - rect.top) / rect.height) * 100;
      e.currentTarget.style.setProperty('--mx', `${mx.toFixed(1)}%`);
      e.currentTarget.style.setProperty('--my', `${my.toFixed(1)}%`);
    }
    onMouseMove?.(e);
  };

  return (
    <div
      onMouseMove={handleMove}
      className={cn('cs-spotlight cs-surface rounded-[var(--radius-lg)]', className)}
      {...props}
    >
      {children}
    </div>
  );
}

/**
 * Smooth scroll-linked parallax image frame for editorial photography.
 */
export function ParallaxImage({
  src,
  alt,
  className,
  imgClassName,
  fetchPriority,
  loading = 'lazy',
}: {
  src: string;
  alt: string;
  className?: string;
  imgClassName?: string;
  fetchPriority?: 'high' | 'low';
  loading?: 'eager' | 'lazy';
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const reduced = useAppReducedMotion();
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ['start end', 'end start'],
  });
  const y = useTransform(scrollYProgress, [0, 1], reduced ? ['0%', '0%'] : ['-5%', '5%']);

  return (
    <div ref={containerRef} className={cn('overflow-hidden', className)}>
      <motion.img
        src={src}
        alt={alt}
        loading={loading}
        fetchPriority={fetchPriority}
        style={{ y, scale: reduced ? 1 : 1.09 }}
        className={cn('h-full w-full object-cover will-change-transform', imgClassName)}
      />
    </div>
  );
}

interface RippleWave {
  id: number;
  x: number;
  y: number;
  size: number;
}

export interface RippleSurfaceProps extends HTMLAttributes<HTMLDivElement> {
  disabled?: boolean;
  rippleColor?: string;
}

/**
 * Compositor-only radial ripple feedback surface for pointer and keyboard presses.
 * Clips ripples inside an inner overlay so focus rings on the host remain unclipped.
 */
export function RippleSurface({
  disabled = false,
  rippleColor,
  className,
  style,
  children,
  onPointerDown,
  onKeyDown,
  ...props
}: RippleSurfaceProps) {
  const reduced = useAppReducedMotion();
  const nextIdRef = useRef(0);
  const timersRef = useRef<Map<number, number>>(new Map());
  const [ripples, setRipples] = useState<RippleWave[]>([]);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const timer of timers.values()) {
        window.clearTimeout(timer);
      }
      timers.clear();
    };
  }, []);

  const removeRipple = useCallback((id: number) => {
    const timer = timersRef.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setRipples((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const spawnRipple = useCallback(
    (host: HTMLDivElement, clientX?: number, clientY?: number) => {
      if (reduced || disabled) return;
      const rect = host.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const localX = clientX !== undefined ? clientX - rect.left : rect.width / 2;
      const localY = clientY !== undefined ? clientY - rect.top : rect.height / 2;
      const maxDx = Math.max(localX, rect.width - localX);
      const maxDy = Math.max(localY, rect.height - localY);
      const size = Math.ceil(Math.hypot(maxDx, maxDy) * 2);

      const id = ++nextIdRef.current;
      setRipples((prev) => [...prev.slice(-4), { id, x: localX, y: localY, size }]);

      const timer = window.setTimeout(() => removeRipple(id), 620);
      timersRef.current.set(id, timer);
    },
    [disabled, reduced, removeRipple],
  );

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button === 0 || e.pointerType !== 'mouse') {
      spawnRipple(e.currentTarget, e.clientX, e.clientY);
    }
    onPointerDown?.(e);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) {
      spawnRipple(e.currentTarget);
    }
    onKeyDown?.(e);
  };

  const mergedStyle: CSSProperties | undefined = rippleColor
    ? ({ ...style, '--cs-ripple-color': rippleColor } as CSSProperties)
    : style;

  return (
    <div
      onPointerDown={handlePointerDown}
      onKeyDown={handleKeyDown}
      style={mergedStyle}
      className={cn('cs-ripple-host', className)}
      {...props}
    >
      {children}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]"
      >
        {ripples.map((wave) => (
          <span
            key={wave.id}
            onAnimationEnd={() => removeRipple(wave.id)}
            style={{
              width: wave.size,
              height: wave.size,
              left: wave.x - wave.size / 2,
              top: wave.y - wave.size / 2,
            }}
            className="cs-ripple-wave"
          />
        ))}
      </span>
    </div>
  );
}

export interface TiltCardProps extends HTMLAttributes<HTMLDivElement> {
  maxTilt?: number;
  spotlight?: boolean;
  disabled?: boolean;
}

/**
 * Subtle selective 3D perspective tilt card active exclusively on desktop fine pointers.
 * Completely inert on touch devices and when reduced motion is enabled.
 */
export function TiltCard({
  maxTilt = 5,
  spotlight = true,
  disabled = false,
  className,
  children,
  onMouseMove,
  onMouseLeave,
  onBlur,
  ...props
}: TiltCardProps) {
  const reduced = useAppReducedMotion();
  const rotateX = useMotionValue(0);
  const rotateY = useMotionValue(0);
  const smoothRotateX = useSpring(rotateX, { stiffness: 280, damping: 24, mass: 0.6 });
  const smoothRotateY = useSpring(rotateY, { stiffness: 280, damping: 24, mass: 0.6 });

  const resetTilt = () => {
    rotateX.set(0);
    rotateY.set(0);
  };

  const handleMove = (e: MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      const px = (e.clientX - rect.left) / rect.width;
      const py = (e.clientY - rect.top) / rect.height;

      if (spotlight) {
        e.currentTarget.style.setProperty('--mx', `${(px * 100).toFixed(1)}%`);
        e.currentTarget.style.setProperty('--my', `${(py * 100).toFixed(1)}%`);
      }

      if (!reduced && !disabled && typeof window !== 'undefined') {
        if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
          rotateY.set((px - 0.5) * maxTilt * 2);
          rotateX.set((0.5 - py) * maxTilt * 2);
        }
      }
    }
    onMouseMove?.(e);
  };

  const handleLeave = (e: MouseEvent<HTMLDivElement>) => {
    resetTilt();
    onMouseLeave?.(e);
  };

  const handleBlur = (e: React.FocusEvent<HTMLDivElement>) => {
    resetTilt();
    onBlur?.(e);
  };

  return (
    <div style={{ perspective: '960px' }}>
      <div
        onMouseMove={handleMove}
        onMouseLeave={handleLeave}
        onBlur={handleBlur}
        className="w-full"
        {...props}
      >
        <motion.div
          style={
            reduced || disabled
              ? undefined
              : {
                  rotateX: smoothRotateX,
                  rotateY: smoothRotateY,
                  transformStyle: 'preserve-3d',
                }
          }
          className={cn(
            'cs-surface rounded-[var(--radius-lg)]',
            spotlight && 'cs-spotlight',
            className,
          )}
        >
          {children}
        </motion.div>
      </div>
    </div>
  );
}

const motionBadgeTones = {
  blue: 'bg-[var(--color-btn-primary-end)] text-[var(--color-text-inverse)]',
  rose: 'bg-[#dc2626] text-white',
  green: 'bg-[var(--color-accent-green-solid)] text-[var(--color-text-inverse)]',
  amber: 'bg-[var(--color-accent-amber)] text-[var(--color-text-inverse)]',
  neutral: 'bg-[var(--color-text-secondary)] text-[var(--color-bg-surface)]',
} as const;

export interface MotionBadgeProps {
  count: number;
  max?: number;
  tone?: keyof typeof motionBadgeTones;
  size?: 'sm' | 'md';
  label?: string;
  className?: string;
}

/**
 * Spring-pop unread counter badge displaying real counts only (caps at `99+`, hidden when `<= 0`).
 */
export function MotionBadge({
  count,
  max = 99,
  tone = 'rose',
  size = 'sm',
  label,
  className,
}: MotionBadgeProps) {
  const reduced = useAppReducedMotion();
  const safeCount = Number.isFinite(count) ? Math.floor(count) : 0;
  const display = safeCount > max ? `${max}+` : String(safeCount);

  return (
    <AnimatePresence initial={false}>
      {safeCount > 0 && (
        <motion.span
          key={display}
          initial={reduced ? false : { scale: 0.6, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={reduced ? { opacity: 0 } : { scale: 0.6, opacity: 0 }}
          transition={reduced ? { duration: 0 } : LIQUID_SPRING}
          aria-label={label ?? `${display} unread`}
          className={cn(
            'inline-flex items-center justify-center rounded-full font-semibold leading-none tabular-nums ring-2 ring-[var(--color-bg-surface)]',
            size === 'sm' ? 'min-w-[1.125rem] h-[1.125rem] px-1 text-[0.625rem]' : 'min-w-[1.375rem] h-[1.375rem] px-1.5 text-[0.6875rem]',
            motionBadgeTones[tone],
            className,
          )}
        >
          {display}
        </motion.span>
      )}
    </AnimatePresence>
  );
}

export interface PullToRefreshProps {
  onRefresh: () => Promise<void>;
  children: ReactNode;
  className?: string;
  threshold?: number;
  disabled?: boolean;
  pullLabel?: string;
  releaseLabel?: string;
  refreshingLabel?: string;
}

/**
 * Mobile touch pull-down-to-refresh wrapper using `overscroll-behavior-y: contain`
 * and a compositor-friendly spring indicator invoking `onRefresh`.
 */
export function PullToRefresh({
  onRefresh,
  children,
  className,
  threshold = 68,
  disabled = false,
  pullLabel = 'Pull down to refresh',
  releaseLabel = 'Release to refresh',
  refreshingLabel = 'Refreshing...',
}: PullToRefreshProps) {
  const reduced = useAppReducedMotion();
  const containerRef = useRef<HTMLDivElement>(null);
  const startYRef = useRef<number | null>(null);
  const pullRef = useRef(0);
  const mountedRef = useRef(true);

  const [refreshing, setRefreshing] = useState(false);
  const [readyToRelease, setReadyToRelease] = useState(false);

  const pullY = useMotionValue(0);
  const springY = useSpring(pullY, { stiffness: 340, damping: 32, mass: 0.7 });
  const indicatorOpacity = useTransform(springY, [0, threshold * 0.45, threshold], [0, 0.75, 1]);
  const indicatorScale = useTransform(springY, [0, threshold], reduced ? [1, 1] : [0.72, 1]);
  const indicatorRotate = useTransform(springY, [0, threshold], reduced ? [0, 0] : [0, 180]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const isAtTop = (): boolean => {
    if (typeof window === 'undefined') return false;
    if (window.scrollY > 0) return false;
    const node = containerRef.current;
    if (!node) return true;
    if (node.scrollTop > 0) return false;
    let parent = node.parentElement;
    while (parent && parent !== document.body && parent !== document.documentElement) {
      const style = window.getComputedStyle(parent);
      const scrollable =
        (style.overflowY === 'auto' || style.overflowY === 'scroll') &&
        parent.scrollHeight > parent.clientHeight;
      if (scrollable && parent.scrollTop > 0) return false;
      parent = parent.parentElement;
    }
    return true;
  };

  const resetPull = () => {
    startYRef.current = null;
    pullRef.current = 0;
    setReadyToRelease(false);
    pullY.set(0);
  };

  const handleTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    if (disabled || refreshing || e.touches.length !== 1) return;
    if (!isAtTop()) {
      startYRef.current = null;
      return;
    }
    startYRef.current = e.touches[0]?.clientY ?? null;
  };

  const handleTouchMove = (e: TouchEvent<HTMLDivElement>) => {
    if (disabled || refreshing || startYRef.current === null || e.touches.length !== 1) return;
    const currentY = e.touches[0]?.clientY;
    if (currentY === undefined) return;
    const rawDelta = currentY - startYRef.current;
    if (rawDelta <= 0) {
      pullRef.current = 0;
      pullY.set(0);
      setReadyToRelease(false);
      return;
    }
    if (!isAtTop()) {
      resetPull();
      return;
    }
    const damped = Math.min(112, rawDelta * 0.48);
    pullRef.current = damped;
    pullY.set(damped);
    const shouldRelease = damped >= threshold;
    if (shouldRelease !== readyToRelease) {
      setReadyToRelease(shouldRelease);
    }
  };

  const handleTouchEnd = async () => {
    if (disabled || refreshing || startYRef.current === null) {
      resetPull();
      return;
    }
    const shouldRefresh = pullRef.current >= threshold;
    startYRef.current = null;
    pullRef.current = 0;
    setReadyToRelease(false);

    if (!shouldRefresh) {
      pullY.set(0);
      return;
    }

    setRefreshing(true);
    pullY.set(52);
    try {
      await onRefresh();
    } finally {
      if (mountedRef.current) {
        setRefreshing(false);
        pullY.set(0);
      }
    }
  };

  const statusText = refreshing
    ? refreshingLabel
    : readyToRelease
      ? releaseLabel
      : pullLabel;

  return (
    <div
      ref={containerRef}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={() => void handleTouchEnd()}
      onTouchCancel={resetPull}
      className={cn('cs-pull-container', className)}
    >
      <div
        aria-live="polite"
        aria-atomic="true"
        className="pointer-events-none sticky top-0 z-20 flex h-0 justify-center overflow-visible"
      >
        <motion.div
          style={{
            y: reduced ? 0 : springY,
            opacity: refreshing ? 1 : indicatorOpacity,
            scale: indicatorScale,
          }}
          className={cn(
            'cs-floating-glass -mt-11 inline-flex h-9 items-center gap-2 rounded-full px-3.5 text-xs font-medium text-[var(--color-text-secondary)]',
            !refreshing && 'will-change-transform',
          )}
        >
          {refreshing ? (
            <Loader2
              aria-hidden="true"
              className={cn(
                'h-3.5 w-3.5 text-[var(--color-accent-blue)]',
                reduced ? 'opacity-80' : 'animate-spin',
              )}
            />
          ) : (
            <motion.span
              aria-hidden="true"
              style={{ rotate: indicatorRotate }}
              className="inline-flex"
            >
              <ArrowDown className="h-3.5 w-3.5 text-[var(--color-accent-blue)]" />
            </motion.span>
          )}
          <span>{statusText}</span>
        </motion.div>
      </div>
      <motion.div style={reduced ? undefined : { y: springY }}>{children}</motion.div>
    </div>
  );
}

export interface PageTransitionProps {
  transitionKey?: string | number;
  children: ReactNode;
  className?: string;
  mode?: 'wait' | 'popLayout' | 'sync';
}

/**
 * Smooth route/tab cross-fade with micro-translate, honoring reduced-motion preferences.
 */
export function PageTransition({
  transitionKey,
  children,
  className,
  mode = 'wait',
}: PageTransitionProps) {
  const reduced = useAppReducedMotion();

  if (transitionKey === undefined) {
    return (
      <motion.div
        initial={reduced ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={reduced ? { duration: 0.08 } : { duration: 0.22, ease: LIQUID_EASE }}
        className={className}
      >
        {children}
      </motion.div>
    );
  }

  return (
    <AnimatePresence mode={mode} initial={false}>
      <motion.div
        key={transitionKey}
        initial={reduced ? { opacity: 0 } : { opacity: 0, y: 8 }}
        animate={reduced ? { opacity: 1 } : { opacity: 1, y: 0 }}
        exit={reduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
        transition={reduced ? { duration: 0.08 } : { duration: 0.22, ease: LIQUID_EASE }}
        className={className}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
}

export interface AnimatedCounterProps {
  value: number;
  duration?: number;
  format?: (value: number) => string;
  className?: string;
  'aria-label'?: string;
}

const defaultCounterFormat = (value: number) => value.toLocaleString();

/**
 * Smoothly interpolates between real integer database values on change.
 * Renders the exact initial value immediately and never generates fake increments.
 */
export function AnimatedCounter({
  value,
  duration = 0.45,
  format = defaultCounterFormat,
  className,
  'aria-label': ariaLabel,
}: AnimatedCounterProps) {
  const reduced = useAppReducedMotion();
  const safeTarget = Number.isFinite(value) ? Math.round(value) : 0;
  const spanRef = useRef<HTMLSpanElement>(null);
  const currentRef = useRef<number>(safeTarget);
  const formatRef = useRef(format);

  useEffect(() => {
    formatRef.current = format;
  }, [format]);

  useEffect(() => {
    const node = spanRef.current;
    if (!node) return;

    const from = currentRef.current;
    if (reduced || from === safeTarget) {
      currentRef.current = safeTarget;
      node.textContent = formatRef.current(safeTarget);
      return;
    }

    const controls = animate(from, safeTarget, {
      duration,
      ease: LIQUID_EASE,
      onUpdate: (latest) => {
        const rounded = Math.round(latest);
        currentRef.current = rounded;
        node.textContent = formatRef.current(rounded);
      },
      onComplete: () => {
        currentRef.current = safeTarget;
        node.textContent = formatRef.current(safeTarget);
      },
    });

    return () => {
      controls.stop();
    };
  }, [duration, reduced, safeTarget]);

  return (
    <span
      ref={spanRef}
      aria-label={ariaLabel}
      className={cn('tabular-nums', className)}
    >
      {format(safeTarget)}
    </span>
  );
}
