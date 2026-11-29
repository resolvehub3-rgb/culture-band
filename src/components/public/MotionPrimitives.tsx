import React, { useRef } from 'react';
import { motion, useReducedMotion, useScroll, useSpring, useTransform } from 'motion/react';

export const CULTURAL_EASE = [0.16, 1, 0.3, 1] as const;

/**
 * Hairline scroll-progress indicator anchored to the sticky header bottom.
 */
export const ScrollProgressThread: React.FC = () => {
  const prefersReduced = useReducedMotion();
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 180,
    damping: 30,
    restDelta: 0.001,
  });

  if (prefersReduced) return null;

  return (
    <motion.div
      aria-hidden="true"
      style={{ scaleX }}
      className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] origin-left bg-gradient-to-r from-[#006D77] via-[#00B894] to-[#006D77]"
    />
  );
};

interface StaggerHeadlineProps {
  text: string;
  className?: string;
  as?: 'h1' | 'h2' | 'h3';
  delayOffset?: number;
}

/**
 * Staggers word/phrase emergence inside overflow-clipped masks for editorial rhythm.
 * Immediately readable for screen readers via aria-label while animating words visually.
 */
export const StaggerHeadline: React.FC<StaggerHeadlineProps> = ({
  text,
  className = '',
  as = 'h1',
  delayOffset = 0.08,
}) => {
  const prefersReduced = useReducedMotion();
  const words = text.trim().split(/\s+/);
  const Tag = as;

  if (prefersReduced) {
    return <Tag className={className}>{text}</Tag>;
  }

  return (
    <Tag className={className} aria-label={text}>
      {words.map((word, idx) => (
        <span
          key={`${word}-${idx}`}
          aria-hidden="true"
          className="inline-block overflow-hidden align-bottom pb-[0.06em] mr-[0.26em] last:mr-0"
        >
          <motion.span
            className="inline-block"
            initial={{ y: '108%', opacity: 0 }}
            animate={{ y: '0%', opacity: 1 }}
            transition={{
              duration: 0.68,
              delay: delayOffset + Math.min(idx * 0.042, 0.52),
              ease: CULTURAL_EASE,
            }}
          >
            {word}
          </motion.span>
        </span>
      ))}
    </Tag>
  );
};

interface EditorialRevealProps {
  children: React.ReactNode;
  className?: string;
  direction?: 'up' | 'left' | 'right' | 'none';
  delay?: number;
  distance?: number;
}

/**
 * Reusable scroll-triggered reveal container with consistent cultural easing.
 */
export const EditorialReveal: React.FC<EditorialRevealProps> = ({
  children,
  className = '',
  direction = 'up',
  delay = 0,
  distance = 22,
}) => {
  const prefersReduced = useReducedMotion();

  if (prefersReduced) {
    return <div className={className}>{children}</div>;
  }

  const initialOffset =
    direction === 'up'
      ? { y: distance, x: 0 }
      : direction === 'left'
        ? { x: -distance, y: 0 }
        : direction === 'right'
          ? { x: distance, y: 0 }
          : { x: 0, y: 0 };

  return (
    <motion.div
      initial={{ opacity: 0, ...initialOffset }}
      whileInView={{ opacity: 1, x: 0, y: 0 }}
      viewport={{ once: true, amount: 'some' }}
      transition={{ duration: 0.62, delay, ease: CULTURAL_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
};

interface ImageMaskRevealProps {
  children: React.ReactNode;
  className?: string;
  delay?: number;
}

/**
 * Architectural clip-path reveal mask for editorial cultural photography.
 */
export const ImageMaskReveal: React.FC<ImageMaskRevealProps> = ({
  children,
  className = '',
  delay = 0,
}) => {
  const prefersReduced = useReducedMotion();

  if (prefersReduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial={{ clipPath: 'inset(12% 0% 12% 0% round 16px)', opacity: 0.4, scale: 1.03 }}
      whileInView={{ clipPath: 'inset(0% 0% 0% 0% round 16px)', opacity: 1, scale: 1 }}
      viewport={{ once: true, amount: 'some' }}
      transition={{ duration: 0.85, delay, ease: CULTURAL_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
};

interface ParallaxLayerProps {
  children: React.ReactNode;
  className?: string;
  offsetPx?: number;
}

/**
 * Scroll-linked vertical parallax layer using transform only.
 */
export const ParallaxLayer: React.FC<ParallaxLayerProps> = ({
  children,
  className = '',
  offsetPx = 28,
}) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const prefersReduced = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ['start end', 'end start'],
  });
  const y = useTransform(scrollYProgress, [0, 1], [-offsetPx, offsetPx]);

  if (prefersReduced) {
    return (
      <div ref={ref} className={className}>
        {children}
      </div>
    );
  }

  return (
    <div ref={ref} className={className}>
      <motion.div style={{ y }} className="h-full w-full">
        {children}
      </motion.div>
    </div>
  );
};

interface StaggeredRevealProps {
  children: React.ReactNode;
  className?: string;
  staggerDelay?: number;
  delayOffset?: number;
  layout?: boolean;
}

/**
 * Orchestrates staggered viewport entrances across child StaggeredRevealItem nodes.
 */
export const StaggeredReveal: React.FC<StaggeredRevealProps> = ({
  children,
  className = '',
  staggerDelay = 0.065,
  delayOffset = 0.04,
  layout = false,
}) => {
  const prefersReduced = useReducedMotion();

  if (prefersReduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      layout={layout}
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, amount: 'some' }}
      variants={{
        hidden: {},
        visible: {
          transition: {
            staggerChildren: staggerDelay,
            delayChildren: delayOffset,
          },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
};

interface StaggeredRevealItemProps {
  children: React.ReactNode;
  className?: string;
  distance?: number;
  layout?: boolean;
}

/**
 * Individual staggered child block paired with StaggeredReveal.
 */
export const StaggeredRevealItem: React.FC<StaggeredRevealItemProps> = ({
  children,
  className = '',
  distance = 22,
  layout = false,
}) => {
  const prefersReduced = useReducedMotion();

  if (prefersReduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      layout={layout}
      variants={{
        hidden: { opacity: 0, y: distance, scale: 0.985 },
        visible: {
          opacity: 1,
          y: 0,
          scale: 1,
          transition: { duration: 0.56, ease: CULTURAL_EASE },
        },
      }}
      exit={{ opacity: 0, scale: 0.95 }}
      className={className}
    >
      {children}
    </motion.div>
  );
};
