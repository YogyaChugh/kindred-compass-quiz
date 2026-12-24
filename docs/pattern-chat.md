# Pattern chat

A chat about someone's own dating life. After 6 to 10 of its questions it tells them the pattern
it sees, backed by their own words. It uses the original project's rules and Claude Haiku 5.5.
The page at `/pattern` opens straight into the conversation. Other designs can use the same
server through `src/lib/patternApi.ts`.

Looks being compared: `/pattern?look=messages`, `letter`, `notes` or `big`. Once one is picked, the
others and the `look` option go.

## Try it on localhost

1. `npm install`
2. Copy `.env.example` to `.env.local` and put your Anthropic API key in it.
3. `npm run dev`, then open http://localhost:8080/pattern

The dev server only answers chat requests from the same computer.

## Caps

All in `api/_lib/pattern/limits.ts` and enforced by the server.

| Cap | Value |
| --- | --- |
| Questions before a read | 6 at least, 10 at most, counting the opener. Visitors never see the count |
| Different people they dated | 2 before question 10. At 10 the read is given anyway and the AI is told to call it an early read |
| Quotes behind a read | At least 2, checked word for word against their answers |
| After the read | They can send 4 more messages, and the read can be corrected once |
| Answer length | 500 characters |
| Chats per visitor | 3 a day (`PATTERN_CHATS_PER_DAY`) |
| Chats per internet address | 20 a day (`PATTERN_CHATS_PER_ADDRESS`), since phones on one network can share one |
| Requests per chat | 16 |
| AI calls, whole site | 2,000 a day (`PATTERN_AI_CALLS_PER_DAY`) |

The visitor limit uses a cookie, so clearing cookies gets around it. The address and whole-site
limits are the backstop.

## No made-up answers

If the AI breaks a rule it gets one more try. If it still can't back its read with real quotes,
or the AI can't be reached, the page says so. There is no canned result to fall back on.

If someone mentions suicide or self-harm the pattern check stops and they are pointed to help.
A word check on the server does this without relying on the AI.

## Going live

The chat stays off on Vercel until all of these are set in Settings, Environment Variables:

- `ANTHROPIC_API_KEY`
- `PATTERN_SECRET`: 32 or more random characters. Signs each chat so nobody can edit it.
- `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`: where the rate limits are counted.
  Vercel runs many copies of the server, so counts kept in memory would limit nobody.

Nothing a visitor types is stored by this site. Answers go to Anthropic to get a reply, so the
privacy notice should say so before launch.
