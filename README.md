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

### Connect hosted Supabase and the street map

1. Copy `.env.example` to `.env.local`. Set `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, and the server-only `SUPABASE_SECRET_KEY`. Restart the dev server after editing the file.
2. Apply `supabase/migrations/20261218000000_sightings.sql` to a fresh Supabase project, for example in the Supabase SQL Editor. It creates the sightings table, private staging bucket, public processed-photo bucket, and access policies.
3. Disable public sign-ups and anonymous sign-ins in Supabase Auth. Set the Auth Site URL and allow the local and eventual deployed `/upload` URLs as email redirect destinations. Configure custom SMTP for real invitations and magic links. Invite the owner's email from the Auth dashboard and put that user's UUID into `OWNER_USER_ID`. Invite any additional test contributors separately.
4. Set `VITE_MAPTILER_KEY` for MapTiler Streets, or set `VITE_MAP_STYLE_URL` to a hosted MapLibre-compatible style. A custom vector style can use the colors from `DESIGN.md`. Keep provider attribution visible. Restrict the tile key to the local and deployed site origins where the provider supports it.

The public map queries only published sightings. The local preview switches from samples to live sightings as soon as Supabase is configured. The upload page accepts JPEG, PNG, and WebP. A phone using HEIC can export or share a JPEG first. If GPS data is unavailable, users can place a pin manually. Photos are re-encoded on the server. Staged originals stay private.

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
