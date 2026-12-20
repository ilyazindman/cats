# testPrj

## Cats of the World

A mobile-friendly map of cat sightings. Visitors can open photos and stories without signing in. Invited contributors publish and manage their own sightings, and the owner can remove sightings from Moderation.

### Run locally

Use Node.js 22.12+ and pnpm.

```sh
pnpm install
pnpm dev
```

Open the localhost URL printed in the terminal. With no environment file, the app shows three sample sightings on a bundled world overview. The two Istanbul photos share a numbered marker. `pnpm build` builds the static frontend.

On Windows, use `pnpm.cmd dev` if PowerShell blocks the `pnpm.ps1` script. If dependencies are already installed, `node scripts/dev.mjs` also starts the app.

### Current Supabase setup

The local Supabase settings and initial migration have been verified. The public key can read `sightings`, the server key is accepted, and both photo buckets have the expected visibility. `cat-staging` is private and `cat-photos` is public.

For a fresh Supabase project, copy `.env.example` to `.env.local` and set `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, and the server-only `SUPABASE_SECRET_KEY`. Apply [the initial migration](supabase/migrations/20261218000000_sightings.sql) once in the Supabase SQL Editor.

### Next steps for the local pilot

1. **Configure invite-only Auth.** Disable public sign-ups and anonymous sign-ins. Set the Supabase Auth Site URL to the local app origin, usually `http://127.0.0.1:5173`. Add `http://127.0.0.1:5173/upload` to the allowed redirect URLs. Match the exact host and port printed by `pnpm dev`. Set up [custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp) before sending invites to contributors outside the Supabase project team.
2. **Invite the site owner.** In Supabase, go to **Authentication → Users → Add user → Send invitation**. Copy the invited user's UUID into `OWNER_USER_ID` in `.env.local`. Invite a second contributor to test account permissions. Invitees can accept the invitation by email and request future sign-in links from the app.
3. **Restart and publish a test sighting.** Stop the dev server and run `pnpm dev` again so the app and API load the latest environment settings. Sign in using a magic link, publish a cat photo with a story, then open the map in a signed-out browser window and check that the marker, photo, and story appear. The configured app reads live sightings, so the three built-in samples are absent in this mode. Verify that the contributor can remove their own post from **My Sightings** and that the owner can remove someone else's test post from **Moderation**.

The public map queries only published sightings. The local preview switches from samples to live sightings as soon as Supabase is configured. The upload page accepts JPEG, PNG, and WebP. A phone using HEIC can export or share a JPEG first. If GPS data is unavailable, users can place a pin manually. Photos are re-encoded on the server. Staged originals stay private.

### Street map setup

MapTiler Streets is working in the local pilot. For a fresh setup, set `VITE_MAPTILER_KEY` in `.env.local`. To use a different hosted MapLibre-compatible style, set `VITE_MAP_STYLE_URL`, which takes precedence when both are set. Restrict the MapTiler key to your app's origins where supported and keep provider attribution visible.

If the map still says **World overview** after you add the key, stop the dev server with **Ctrl+C** and start it again to load the updated `.env.local`. Open the URL printed by the server and zoom into a city to check for streets and landmarks.

### Deploy the pilot

Import the repository into a Vercel Hobby project and set the same environment variables in the appropriate deployment environment. Set a random server-only `CRON_SECRET` to authorize the daily cleanup of abandoned staging uploads older than 24 hours. Add the deployed redirect URL to Supabase Auth. Prefer a separate Supabase project for test data if the public project already has contributors.

Before sharing the pilot, test with the site owner, an invited contributor, and a signed-out browser. Check phones as well as desktop. Test both a GPS-tagged image and a manual pin, a large original that goes directly to staging, and a cluster gallery with two overlapping pins. Confirm contributors can remove only their own sightings, and the owner can remove any. Photo URLs may keep serving cached copies briefly after deletion.

### Try the Codex workflows

- **Skill.** Use `skills/cats-smoke-check/SKILL.md` as a reusable review procedure. It can be installed in your Codex skills directory for discovery.
- **MCP.** Create `.env.mcp.local` with only `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. Add a stdio server with command `node` and arguments `--env-file=/absolute/path/to/.env.mcp.local` and `/absolute/path/to/scripts/sightings-mcp.mjs`. The tool `list_cat_sightings` accepts west, east, south, and north bounds. Compare the tool's results with published pins on the map.
- **Connector.** Use an available spreadsheet connector to bring in locations for sample sightings. Pair those locations with your own or licensed photos. The sample markers included here are built in.
- **Goal.** Ask Codex to verify the pilot end to end using the smoke-check skill. Pick a clear finish line, such as a photo with a story opening on the public map after publishing and reloading.
- **Memory.** Choose a development preference you want Codex to remember, then try it in a fresh chat.

### Demo assets

- World overview data from [Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/), public domain.
- [Istanbul cats](https://commons.wikimedia.org/wiki/File:Istanbul_cats.jpg) by Elgaard, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
- [Cat in Istanbul](https://commons.wikimedia.org/wiki/File:Cat_in_Istanbul.jpg) by BWV784, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- [Cat August 2010-4](https://commons.wikimedia.org/wiki/File:Cat_August_2010-4.jpg) by Alvesgaspar, [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/).

Sample photos are resized for the demo. Their pins are illustrative.
