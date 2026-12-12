# UI_RULES.md

Read only for UI tasks. Every rule applies without exception.

## Colors

- Never hardcode hex/rgb/hsl/oklch values in component code.
- Use semantic tokens only: `bg-primary`, `text-secondary`, `border-border`, etc.
- Tokens are defined once in `app/globals.css`. Never duplicate or override them per component.

## Spacing

- Only even-numbered Tailwind spacing utilities (`p-2`, `p-4`, `p-6`, `p-8`, `gap-2`, `gap-4`...).
- Never odd values (`p-1`, `p-3`, `p-5`) or arbitrary values (`p-[13px]`).

## Typography

- h1–h4 use the heading font automatically via `globals.css`. Do not add `font-heading` to heading tags.
- Body/UI text uses `font-sans` by default. Do not override per component.
- Use only the existing Tailwind `text-{size}` scale. Do not introduce new font sizes.

## Components

- shadcn primitives live in `components/ui/`. Never hand-edit them except for token-level fixes. If one needs new behavior, wrap it in `components/shared/`.
- New interactive components with visual variants must use CVA (`class-variance-authority`), matching `components/ui/button.tsx`. No inline conditional className strings.
- Cross-role feature components go in `components/<feature>/`; admin feature components go in `components/admin/<feature>/`; member workspace components go in `components/member/`.
- Use a shadcn component wherever one exists. Don't hand-roll `<input>` or `<button>`.

## Dark mode

- Dark mode is handled only by the CSS variable swap in `globals.css`. Never write `dark:` utilities manually. If you want one, the base token choice is wrong.
- Toggle the `dark` class on `<html>` and check the component. Low-contrast or invisible text/icons means it is not done.

## Forms

- Use `useActionState` with native `<form action={...}>`. No manual `onSubmit` + `useState` for pending/error state.

## Before marking a UI task done

1. Zero hardcoded colors (grep the diff for `#` and `rgb(`).
2. Zero odd-numbered spacing values.
3. Dark mode actually toggled and checked, not assumed.
4. shadcn components used where one exists.
