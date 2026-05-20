'use client';

import { motion, type MotionProps } from 'framer-motion';
import type { ComponentType, HTMLAttributes, RefAttributes, SVGAttributes } from 'react';

/**
 * Typed `motion.<tag>` components.
 *
 * framer-motion 11 + React 19 widens its element generics to `unknown`, which
 * drops className / style / aria / event handlers from the inferred prop shape.
 * We retype the imports here so every call site stays type-safe.  When we
 * upgrade past framer-motion@11.13 we can revisit and drop this file.
 */

type Of<T> = ComponentType<HTMLAttributes<T> & MotionProps & RefAttributes<T>>;
type SvgOf<T extends SVGElement> = ComponentType<SVGAttributes<T> & MotionProps & RefAttributes<T>>;

export const MotionDiv    = motion.div    as unknown as Of<HTMLDivElement>;
export const MotionSpan   = motion.span   as unknown as Of<HTMLSpanElement>;
export const MotionUl     = motion.ul     as unknown as Of<HTMLUListElement>;
export const MotionLi     = motion.li     as unknown as Of<HTMLLIElement>;
export const MotionButton = motion.button as unknown as Of<HTMLButtonElement>;
export const MotionA      = motion.a      as unknown as Of<HTMLAnchorElement>;
export const MotionHeader = motion.header as unknown as Of<HTMLElement>;
export const MotionSection = motion.section as unknown as Of<HTMLElement>;
export const MotionImg    = motion.img    as unknown as Of<HTMLImageElement>;
export const MotionPath   = motion.path   as unknown as SvgOf<SVGPathElement>;
export const MotionCircle = motion.circle as unknown as SvgOf<SVGCircleElement>;
