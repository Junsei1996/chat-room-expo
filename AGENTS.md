# Agent Customization

This workspace uses `copilot-instructions.md` to provide guidance for GitHub Copilot and similar AI assistants.

## Agent Behavior

- Use the project context from `copilot-instructions.md`.
- Prefer small, safe, Expo-compatible code changes.
- Preserve the existing structure and style of the app.
- Prioritize TypeScript and React Native/Expo idioms.

## Purpose

Help contributors make changes to this Expo Router app in a consistent and compatible way.

## Notes

- This is an npm workspaces monorepo: `apps/mobile` (Expo app), `apps/api` (backend), `apps/admin` (admin panel) and `packages/shared` (shared types and constants). `CLAUDE.md` has the full layout and conventions.
- Put code that more than one app needs in `packages/shared` instead of copying it.
