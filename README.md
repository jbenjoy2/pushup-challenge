# Pushup Challenge (My Awesome Life 30)

A tiny React Native (Expo) app to track the **My Awesome Life 30-Day Push-Up Challenge**.  
Local-only storage (AsyncStorage), no backend.

## Features (v1)
- First launch shows intro → **Start** sets **Day 1** (using today's date).
- Top shows `Day N` and target reps or `REST`.
- Log **sets** as numbers. Each row has **Edit → Save**.
- Remaining reps decrease and **never below 0**.
- Once remaining hits **0**, inputs disable and a **Congrats** message shows.
- **Rest days** disable inputs with a rest message.
- **Add set** to add more rows; list scrolls if needed.

## Getting Started

```bash
npm i           # or: yarn
npm start       # choose iOS/Android/Web
# or
npm run ios
npm run android
```

> Requires Node 18+. For iOS/Android native builds, install platform tooling (Xcode / Android Studio).

## Structure

```
.
├─ App.tsx                # Intro + Challenge screens
├─ src/
│  ├─ challenge.ts        # Exact 30-day plan
│  ├─ storage.ts          # AsyncStorage helpers
│  └─ date.ts             # Day index calculation
├─ assets/                # Placeholder icons/splash
├─ app.json
├─ package.json
├─ tsconfig.json
├─ babel.config.js
└─ README.md
```

## Data Model

```ts
type SavedData = {
  startDateISO: string;                // when Start was tapped
  setsByDay: Record<number, number[]>; // dayIndex (0..29) -> list of set counts
};
```

## Notes
- Day index is computed at midnight boundaries to avoid timezone drift.
- Use **Reset** at the bottom to clear everything and start again.
