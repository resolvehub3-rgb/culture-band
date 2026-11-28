import React, { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import conciergePortrait from '../../assets/images/ai_concierge_character_1795844827027.jpg';

/**
 * Refined 3D human-like cultural hospitality concierge avatar with subtle idle float,
 * periodic welcoming wave gesture, outer turquoise halo pulse, and SVG fallback.
 */
export const ConciergeAvatar3D: React.FC<{ size?: number; interactive?: boolean }> = ({
  size = 76,
  interactive = true,
}) => {
  const prefersReduced = useReducedMotion();
  const [imgFailed, setImgFailed] = useState(false);

  const floatAnim =
    prefersReduced || !interactive
      ? undefined
      : {
          y: [0, -5, 0],
        };

  const waveAnim =
    prefersReduced || !interactive
      ? undefined
      : {
          rotate: [0, 5, -3.5, 4.5, -1.5, 0],
        };

  return (
    <motion.div
      initial={prefersReduced || !interactive ? false : { opacity: 0, scale: 0.78, y: 14 }}
      animate={{
        opacity: 1,
        scale: 1,
        ...(floatAnim || { y: 0 }),
      }}
      transition={
        floatAnim
          ? {
              opacity: { duration: 0.4 },
              scale: { duration: 0.45, ease: [0.16, 1, 0.3, 1] },
              y: { duration: 3.6, repeat: Infinity, ease: 'easeInOut' },
            }
          : { duration: 0.25 }
      }
      style={{ width: size, height: size }}
      className="relative select-none"
      aria-hidden="true"
    >
      {/* Subtle Turquoise rhythmic halo pulse */}
      {!prefersReduced && interactive && (
        <span className="animate-ring-pulse pointer-events-none absolute -inset-1.5 rounded-full border-2 border-[#00B894]/50" />
      )}

      <motion.div
        animate={waveAnim}
        transition={{ duration: 2.2, repeat: Infinity, repeatDelay: 3.2, ease: 'easeInOut' }}
        className="relative h-full w-full overflow-hidden rounded-full border-[3px] border-white bg-[#F1F8F7] shadow-[0_12px_30px_rgba(0,109,119,0.34)] ring-2 ring-[#00B894]/75"
      >
        {!imgFailed ? (
          <img
            src={conciergePortrait}
            alt="Amenuveve Cultural Concierge"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover object-top scale-105"
          />
        ) : (
          <svg viewBox="0 0 120 120" fill="none" className="h-full w-full bg-[#006D77]">
            <circle cx="60" cy="46" r="20" fill="#8C5430" />
            <path d="M28 108C32 86 44 77 60 77C76 77 88 86 92 108H28Z" fill="#FFFFFF" />
            <path d="M44 79L58 108H66L52 77L44 79Z" fill="#00B894" />
          </svg>
        )}
      </motion.div>
    </motion.div>
  );
};
