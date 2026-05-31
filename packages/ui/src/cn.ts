import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

/**
 * tailwind-merge doesn't know our custom `fluid-*` font-size scale. Because the
 * `text-` prefix is shared between font-size and text-colour, it mis-classifies
 * `text-fluid-hero` as a COLOUR and drops it when the same element also gets a
 * real colour (e.g. `cn('text-fluid-hero …', 'text-fg')`) — silently collapsing
 * the font size to the inherited default. The headline temperature shipped at
 * 1rem instead of ~6rem because of this. Registering the scale under the
 * `font-size` group makes merges keep size + colour independently.
 */
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      'font-size': [
        {
          text: [
            'fluid-xs',
            'fluid-sm',
            'fluid-base',
            'fluid-lg',
            'fluid-xl',
            'fluid-2xl',
            'fluid-3xl',
            'fluid-hero',
          ],
        },
      ],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
