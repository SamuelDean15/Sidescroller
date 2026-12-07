# Graveyard Quest (React + Vite)

## Publish online with GitHub Pages (no local installation required)
1. Create a new GitHub repository (or use an empty existing one).
2. Upload the contents of this project folder to the repository root. Make sure `.github/workflows/deploy.yml` is included.
3. Use the `main` branch.
4. In the repository, open **Settings → Pages** and set the build/deployment source to **GitHub Actions**.
5. Open the **Actions** tab. The workflow will install dependencies, build the game, and publish it.
6. When the deployment finishes, GitHub will show the public game URL in the workflow and in **Settings → Pages**. Share that URL with friends.

You do not need to install Node.js locally to publish this version. GitHub runs the build for you.

## Run locally (optional)
1. Install Node.js (18+).
2. Run `npm install`.
3. Run `npm run dev`.
4. Open the local URL Vite prints.

## Controls
- Left / Right arrows: move
- Up arrow: jump
- Space: attack
