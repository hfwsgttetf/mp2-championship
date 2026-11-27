# The MP2 Championship — self-hosted

The grade leaderboard, running on your own Vercel project instead of inside Claude.
Same app: weighted Rigor Score, Monte Carlo odds, Edison GPA, subject rankings,
head-to-head, what-if sliders, superlatives and the shareable standings card.

## What changed from the Claude version

| | Claude artifact | This |
|---|---|---|
| Shared board | Claude's database | Upstash Redis via `/api/board` |
| Screenshot reading | Claude built in | Anthropic API via `/api/scan` |
| Who can use it | signed-in Claude users | anyone with the URL |
| Live updates | instant push | polls every 20s and on focus |

## Deploy

1. Put this folder in a GitHub repo.
2. vercel.com -> **Add New -> Project** -> import the repo. No build command, no
   framework preset — it is static files plus two functions.
3. **Storage -> Create Database -> Upstash Redis**, connect it to the project.
   Vercel writes `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` for you.
   Skip this and the board still runs, but it empties when the server sleeps.
4. **Settings -> Environment Variables -> `ANTHROPIC_API_KEY`** for screenshot
   reading. Skip it and the upload button stays off; typing grades in still works.
5. Redeploy after adding variables — Vercel only picks them up on a fresh build.

## Seeding the board

Open the deployed site, go to **Manual -> Backup**, paste a board JSON and hit
Restore. Or from a terminal:

```bash
curl -X POST https://YOUR-APP.vercel.app/api/board \
  -H 'content-type: application/json' \
  --data-binary @board.json
```

where `board.json` is `{"players":[...]}`. The **Copy all data as JSON** button in
the Claude version gives you exactly that, so you can move the board across.

## Cost

Vercel Hobby and Upstash both have free tiers that cover a 7-person leaderboard
comfortably. The only real cost is the Anthropic API: each screenshot read is one
small vision call, fractions of a cent. Set `SCAN_MODEL=claude-haiku-5-5` to make
it cheaper still, at some accuracy cost on blurry screenshots.

## Worth knowing

`/api/board` is open by default — anyone with the URL can post a new board, which
is fine for a group of friends with an unlisted URL and wrong for anything public.
Set `WRITE_TOKEN` to lock writes behind a header if that matters.

Each POST replaces the whole board, so if two people save at the same moment the
later one wins. With seven people updating a few times a week, that will not come up.
