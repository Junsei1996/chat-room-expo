# @chatflow/shared

Types and constants used by `apps/mobile`, `apps/admin` and `apps/api`, so the three never drift apart.

- `languages.ts`: supported languages (code, English and native name, RTL) and room levels
- `moderation.ts`: block categories, report reasons, review and account statuses
- `errors.ts`: every error `code` the api can return
- `api.ts`: request and response shapes of the REST api
- `socket.ts`: Socket.IO event types for both sides

How it's consumed:
- The mobile app (Metro) and the admin panel (Vite) read the TypeScript source in `src/` through the `react-native` and `import` export conditions.
- The api (Node, CommonJS) reads the compiled `dist/`, which `npm install` builds (root `postinstall`), as do the api's `dev` and `build` scripts.

Rules: keep it dependency-free, no React Native or Node-only imports, and run `npm run build -w @chatflow/shared` after changing it if the api is running.
