import {
  useRef,
  type HTMLAttributes,
  type MouseEvent,
  type ReactNode,
} from 'react';
import {
  motion,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from 'framer-motion';
import { cn } from '@/lib/utilities';

export const LIQUID_EASE = [0.22, 1, 0.36, 1] as const;

export const LIQUID_SPRING = {
  type: 'spring' as const,
  stiffness: 360,
  damping: 28,
  mass: 0.78,
};

export function PageReveal({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const prefersReduced = useReducedMotion();
  return (
    <motion.div
      initial={prefersReduced ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.36, ease: LIQUID_EASE }}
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
  const prefersReduced = useReducedMotion();
  return (
    <motion.div
      initial={prefersReduced ? false : { opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.14 }}
      transition={{ duration: 0.44, delay, ease: LIQUID_EASE }}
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
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 240,
    damping: 32,
    restDelta: 0.001,
  });

  return (
    <motion.div
      aria-hidden="true"
      style={{ scaleX }}
      className={cn(
        'pointer-events-none h-[2px] w-full origin-left bg-gradient-to-r from-[#0062f5] via-[#38bdf8] to-[#0d8259]',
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
  const prefersReduced = useReducedMotion();
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const springX = useSpring(x, { stiffness: 320, damping: 22, mass: 0.5 });
  const springY = useSpring(y, { stiffness: 320, damping: 22, mass: 0.5 });

  const handleMove = (e: MouseEvent<HTMLDivElement>) => {
    if (prefersReduced || !ref.current) return;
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
      style={{ x: springX, y: springY }}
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
    const mx = ((e.clientX - rect.left) / rect.width) * 100;
    const my = ((e.clientY - rect.top) / rect.height) * 100;
    e.currentTarget.style.setProperty('--mx', `${mx.toFixed(1)}%`);
    e.currentTarget.style.setProperty('--my', `${my.toFixed(1)}%`);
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
  const prefersReduced = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ['start end', 'end start'],
  });
  const y = useTransform(scrollYProgress, [0, 1], prefersReduced ? ['0%', '0%'] : ['-5%', '5%']);

  return (
    <div ref={containerRef} className={cn('overflow-hidden', className)}>
      <motion.img
        src={src}
        alt={alt}
        loading={loading}
        fetchPriority={fetchPriority}
        style={{ y, scale: prefersReduced ? 1 : 1.09 }}
        className={cn('h-full w-full object-cover will-change-transform', imgClassName)}
      />
    </div>
  );
}
