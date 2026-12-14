# How to Run This Project

This guide covers everything needed to install dependencies, run the app locally, execute unit tests, build for production, and share via GitHub or CodeSandbox.

---

## 1. Prerequisites

- **Node.js:** v18+ (tested with Node `v26.13.0` and npm `11.20.0`)
- **npm:** Comes bundled with Node.js

Verify your installation:

```bash
node -v
npm -v
```

---

## 2. Install Dependencies

From the project root (`Credit_Samadhan/`):

```bash
npm install
```

---

## 3. Available Scripts

### Start Development Server
Runs Vite with hot module replacement (HMR):

```bash
npm run dev
```

Open the local URL printed in the terminal (usually `http://localhost:5173`).

### Run Unit & Invariant Tests
Runs the Vitest test suite once and exits:

```bash
npm test
```

To run tests in watch mode while editing code:

```bash
npm run test:watch
```

### Build for Production
Generates an optimized static bundle in `dist/`:

```bash
npm run build
```

### Preview the Production Build Locally
Serves the built `dist/` folder locally so you can verify the production bundle:

```bash
npm run preview
```

---

## 4. Sharing for Submission (GitHub or CodeSandbox)

### Option A: Push to GitHub
```bash
git init
git add .
git commit -m "Implement Loan EMI Calculator component with domain tests"
git branch -M main
git remote add origin <your-github-repo-url>
git push -u origin main
```

Make sure the repository visibility is set to **Public** before submitting the link.

### Option B: Run on CodeSandbox
1. Push the repository to GitHub (Option A).
2. Open [CodeSandbox](https://codesandbox.io/) and choose **Import from GitHub**.
3. Paste your repository URL — Vite and React are detected automatically from `package.json`.
4. Ensure sharing permission is set to **"Anyone with the link can view"**.

---

## 5. Troubleshooting

- **Port `5173` already in use:** Vite automatically tries the next free port (e.g., `5174`) or you can pass `npm run dev -- --port 3000`.
- **Clean reinstall:** If dependencies ever get out of sync, delete `node_modules` and `package-lock.json`, then run `npm install` again.
