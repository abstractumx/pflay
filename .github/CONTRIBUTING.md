# Collaborating on PFLAY

Thanks for helping. This page explains how to get access, set up the project and send changes. For what PFLAY is, see the main [README](../README.md); for the technical details, see the [developer guide](../docs/developers/README.md).

## 1. Get access

The repository is **private**. To join:

1. Send your GitHub username to the project owner.
2. The owner invites you. Accept the invite from the email GitHub sends you, or from your GitHub notifications.
3. Keep the code, the docs and the product spec link inside the project. Don't copy them anywhere public.

## 2. Set up your computer

You need [Git](https://git-scm.com), a GitHub account, and Node.js 20.9 or newer for the web app (Next.js 16 needs it; CI uses Node 22). You only need Xcode (on a Mac) if you work on the iPhone app.

```sh
git clone https://github.com/abstractumx/masterpolo.git
cd masterpolo/apps/web
npm install
npm run dev        # open http://localhost:3000
```

To build the iPhone app, follow [docs/developers/README.md](../docs/developers/README.md).

Tip: if you don't want your personal email address in the project history, use your GitHub "noreply" address (GitHub → Settings → Emails) in `git config user.email`.

## 3. Make a change

Never push directly to `main`. Every change goes through a Pull Request.

```sh
git checkout main
git pull                                # get the latest version
git checkout -b feature/short-name      # or fix/short-name
# ...edit files...
git add -A
git commit -m "Describe what changed"
git push -u origin feature/short-name
```

Then open GitHub, click **Compare & pull request**, explain what you changed and why, and submit. The owner reviews it, may ask for changes, and merges it.

Keep Pull Requests small: one feature or one fix each.

## 4. Before you open a Pull Request

In `apps/web`, all three of these must pass (CI runs them on every PR, plus the Business checks `npm run check:ops` and `npm run check:wheel`, the agent check, the backend tests and the API contract check):

```sh
npm run lint
npm run typecheck
npm run build
```

If you changed the iPhone app, check that it builds and runs in the simulator.

## 5. Project rules

- **Sample data only.** Never commit real personal data, passwords, API keys, `.env` files or certificates.
- **Keep the docs current.** If you change what the app does, update `docs/` as described in [docs/README.md](../docs/README.md). In most cases that means the status page plus one line in `docs/CHANGELOG.md`.
- **Follow the spec.** Features come from the product spec. Code comments cite its sections, for example `Spec: §5.12`.
- **Match the existing style.** Reuse the shared components and design tokens. Don't add new colors or fonts.

## 6. Questions and ideas

Open an **Issue** on the GitHub repository: describe the problem or the idea, and include screenshots if they help.
