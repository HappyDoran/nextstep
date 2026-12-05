import type { Config } from 'tailwindcss';
import preset from './src/tailwind-preset';
const config = {
  presets: [preset],
  content: { relative: true, files: ['./src/**/*.{ts,tsx}', './.storybook/**/*.{ts,tsx}'] },
} satisfies Config;
export default config;
