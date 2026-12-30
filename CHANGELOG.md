# Changelog

All notable changes to the Vedika JavaScript SDK will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [4.4.0] - 2026-12-30

### Security

- The example in the client's doc comment imports `@vedika-io/sdk`; it named a package we do not own.
- The file-saving sample writes into a new folder and never over a file already there.
- Needs axios 1.22.0 or newer.
- `tarot.cardOfTheDay()` and `tarot.draw()` fill the card and reading fields from the reply the API sends; they were left empty.
- `DailyBundle` types what the API sends; its panchang parts were typed as strings and are objects.
- The help for `vastuListingAssessment` names the input sources the API takes.

### Added

- `createVoiceCall()` takes `show`, so the AI can draw a chart or a card in a live call, `variables` for the `{{name}}` places of a saved agent, and `stability` and `volume` for the models that offer them.
- `stop` takes a list of as many strings as you need, 8,192 bytes together; it was four of 64 characters. The texts say that a question whose whole output budget goes before any text is always a 400 `OUTPUT_BUDGET_EXHAUSTED`.
- A question takes `container` (skills), sent as you write it, and `downloadFile(fileId)` returns the bytes of a file an answer made.
- The 26 Vastu calls that judge a home take `plan`: the home as an earlier call returned it, in place of its rooms and outline. `vastuJobSubmit()` sends each flat type of a building once, as `plans`, and each flat says how it stands.
- A room of a plan takes `fittings`: which way the bed, the cook, the toilet seat, the person at prayer and the desk face. The answer says in `fittings` what to keep and what to turn.
- `createChatPass()` makes a short-lived pass for the chat box of the AI agent, which one script tag puts on your site. Your API key stays on your server.
- `askVastuReport()` takes the home itself: `plan`, as a Vastu call returned it, or `propertyId`, a home you saved. It is checked before the answer, so your app makes no call of its own first.
- Vastu answers that name a fault carry `remedySteps`: what to do today, how to arrange the room, what custom adds, what an owner and a tenant can do, and when to leave it as it is. The same fault gets the same steps from every call.
- `runTools()` asks a question and runs your own tools for it: give each tool a `run` function, and the results go back until an answer asks for no tool. `maxIterations` limits the requests; set it when `toolChoice` is of type `any` or `tool`, or the loop does not end. A request that stops on your tools costs its tokens and no platform fee; the request that brings the answer carries the fee.
- `model: 'pro-ultra-max'` on a Pro Ultra question has the stronger of the two models answer it.
- `thinking: { type: 'disabled' }` on a Pro Ultra question answers without thinking first, and `effort` also takes `'xhigh'`.
- `webSearch.results` on an answer: every page the searches returned, also when the answer cites none.
- `QuestionFinishReason` has `'cancelled'`: you stopped the run of the answer, which is then the part already written.

### Changed

- `AnswerFile`, the type of `files` on an answer and of the `file` stream event, is now the finished file the API sends: `{ format: 'file', id, title, mimeType?, sizeBytes? }`. Read it with `downloadFile(file.id)`. The `excel` and `word` content shapes are gone, and files arrive whatever `show` says: `show: ['file']` changes nothing. `ChatPassFile` types the file a chat box page is sent, which has `download` in place of `id`.
- `ChatPass` no longer declares `maxQuestions`, which the reply never held. The option you send to `createChatPass()` stays.
- `maxTokens` covers thinking and the written answer together, as the API now counts it. It used to cover the answer alone. A small limit can end before any text is written: leave room for both, or send `thinking` as disabled.
- `detail: 'detailed'` now goes with any `maxTokens`. The API no longer sends `DETAIL_BUDGET_CONFLICT`; the constant stays so that older code still compiles.
- The guide and the help text name the two models, Vedika Pro Ultra and Vedika Pro Ultra Max, chosen with `model`. `speed`, `version` and `seed` belong to retired levels: older code keeps working, and Vedika Pro Ultra answers it, at its price.

### Fixed

- The help text of `RateLimitError` named old rate limits. It now points to the pricing page.
- `matrimony.unifiedMatch()` and `matrimony.doshaCancellation()` send the two people as `male` and `female`, the groom first. 4.3.1 sent `person1` and `person2`, so check the order you pass.

## [4.3.1] - 2026-12-28

### Fixed

- `getBirthChart()` without a `timezone` reads the birth time in the zone of the birth place. It was sent as UTC, so the chart was for another moment.

## [4.3.0] - 2026-12-25

### Changed

- A request now waits 120 seconds by default, not 60. A long Pro Ultra answer that is not streamed may take up to 110 seconds.

### Fixed

- The reading methods gave back `undefined` for their typed fields although the reply was complete and paid for. They now fill them from the reply the API sends: `getBirthChart()`, `getDashas()`, `checkCompatibility()`, `detectYogas()`, `analyzeDoshas()`, `getMuhurtha()`, `getNumerology()`, and the readings under `chinese`, `iching`, `crystals`, `humanDesign`, `matrimony`, `spiritual`, `health` and `career`. The reply's own names still read.
- `getBirthChart()` uses the `ayanamsa` you ask for. Every chart was drawn with `lahiri`.
- `crystals.byZodiac()` and `crystals.catalog()` return the list their type names.
- `meta` of `askVoice()` broke Hindi, Tamil and every other non-Latin text in browsers and Node.
- `sadeSati.present` is `null` on `analyzeDoshas()`, which does not check it. Use `getSadeSati()`.
- `detectYogas()` finds the Jaimini rajayogas of a chart. The text said "300+ yogas".
- Types: a field the API does not send is optional, and `verdict`, `severity`, `group`, `polarity` and `lines` have the values it sends.
- `finalAnswer()` throws when a stream ends with `billing_error`: the answer could not be paid for, so it is taken back. It used to come back as a cut stream.
- A question no longer carries `language: 'en'` when you never chose a language, so a Hindi, Hinglish or Tamil question was answered in English. `language` is now sent only when you set it on the client or on the call. Leave it out and the answer comes in the question's own language.

### Added

- `askQuestion()`, `streamQuestion()` and `askQuestionStream()` take `{ idempotencyKey }`, your own retry key.
- The computer and browser toolsets go in `tools` with no `name`, and each of their calls carries `toolsetName`.
- A tool in `tools` may carry any other key the model API takes, and `QuestionErrorCode` holds `INVALID_TOOLS` and `INVALID_TOOL_RESULTS`.
- `show` on a question also takes `file`. The files come back as `files` on the answer and on `finalAnswer()`.
- `show` also takes `questions`: up to three next questions for the person to tap, in the answer's language, as `followUps`.
- A stream names two more events: `file` (the content of a file your app builds) and `tool_use_delta` (a tool's input as it is written).
- `attachments` on a question: up to 5 files for a Pro Ultra answer to read, such as an old reading as a PDF. Pass each as `{ data, mediaType, title }`. `encodeQuestionFile()` and `AttachmentInputErrorCode` are exported.
- `show` on a question names what your app can show beside a Pro Ultra answer: `chart`, `art` and `card`. The cards come back as `cards` on the answer and on `finalAnswer()`.
- `memoryUserId` on a question, and `getMemory()`, `replaceMemory()` and `deleteMemory()` for what is saved for one of your end users.
- `askUser` and `answerLimited` on the answer of `askQuestion()`, and `answerLimited` on `finalAnswer()`.
- `getConversation()` reads one conversation back with its messages.
- `QuestionErrorCode.ANSWER_DECLINED` and `QuestionErrorCode.INVALID_SHOW`.
- `vastuPlanInstantReport()` reads a floor plan and makes the Vastu report from it in one call (`POST /v2/vastu/plan/instant-report`). It needs an idempotency key you keep, and `report` is empty with the reason beside it when the plan needs a person first.
- `depth: 'deep'` on a palm reading (`palmistry.read()`) reads the palm more closely, at its own price. With it, `question` is what the person wants to know, and the reading answers it in `answer`, with `basedOn`. Add `birthDetails` and the answer uses the person's birth chart too; the reading then carries `chart` and `timing`.

### API

- Your own tools (`tools`, `toolTurnId`, `toolResults`) work on every Pro Ultra question. They were a preview for some keys. A chart is drawn only when the question names it in `show`.
- A palm follow-up question (`palmistry.ask()`) on illness, death or danger is now answered. `status` is `answered`, `not_shown` or `safety`; `declined` is no longer sent.

## [4.2.0] - 2026-12-22

### Added
- `text` on a `streamQuestion()` event: what to print for it. Printing it for every event prints the whole answer, also when a short answer comes in one piece with no `clause` event.
- `webSearch: true` on a question lets a Pro Ultra answer search the web. The pages it used and the price come back as `webSearch` on the answer, as a `web_search` event on a stream, and as `webSearch` on `finalAnswer()`.
- `systemPrompt` (your own instructions, Enterprise), `promptSystem` (the answer style) and `responseFormat: 'json_schema'` with `responseSchema` on a question.
- `thinkingSummary: true` on a streamed question: a short note on how the model reasoned, as a `thinking_summary` event and on `finalAnswer()`.
- `getModels()` lists the models with their prices, limits and settings, and `countTokens()` counts the tokens of a question without asking it. Both are free.

### Changed
- `streamQuestion()` now names every event the API documents: `step`, `stage_started`, `safety`, `thinking_progress`, `thinking_summary`, `card`, `answer_limited` and `web_search` used to arrive as `unknown`. If you read one of them through `event.event`, read `event.type` instead.

### Fixed
- The text so far (`partialAnswer`) of a stream that broke had no space between its sentences.
- `streamQuestion()` and `askQuestionStream()` dropped `system`, `partnerBirthDetails`, `includeRemedies`, `category` and `responseFormat`. They now send every field that `askQuestion()` sends.

## [4.1.1] - 2026-12-19

### API
- The answer stream now sends `step` events (`tool`, `count`, `status`) on ordinary turns, and the final `data_sources` event lists `sources`. `streamQuestion()` reports `step` as `unknown` for now.

### Fixed
- The README printed a typed price table that was higher than what is charged. It now links to https://vedika.io/pricing.

### Security
- Security update.

## [4.1.0] - 2026-12-16

### Added
- `effort` on a question (`askQuestion`, `streamQuestion`, `askQuestionStream`) sets reasoning depth to `'low'`, `'medium'`, `'high'` or `'max'`. Pro Ultra and Standard on the unified engine accept it, including Standard with `version: '2.5'`. Omit it to keep the tier's rule. `fast` and `eco` return 400 `CONTROL_UNSUPPORTED_FOR_TIER` for a valid setting. Unknown values return 400 `INVALID_EFFORT`.
- Agent mode preview (Vedika switches it on per API key): `tools`, `toolTurnId` and `toolResults` on a question let the model call your own tools. The `tool_use` and `chart` stream events are typed, and `finalAnswer()` returns them as `toolCalls` and `charts`; `askQuestion` types `charts`, `stopReason`, `toolTurnId` and `toolUses`. On any other key the API ignores the fields.

### Fixed
- The `User-Agent` header names this release. It said `3.3.1` in 4.0.0 and 4.0.1.

## [4.0.1] - 2026-11-24

### Security
- The `axios` floor moves from `^1.16.0` to `^1.21.1`. Older 1.x releases carry published advisories (proxy bypass, HTTP/2 denial of service, prototype pollution); consumers on an old lockfile pick up the fix on their next install.

### Changed
- Mistakes the SDK finds before sending (a missing photo, a bad argument) now throw `InvalidInputError`, still a `ValidationError`, with code `INVALID_INPUT`, `raisedBeforeSend` set to true, and `statusCode` undefined. They carried status 422 before, but nothing was sent to the server. Check `error.code` instead of the status.
- `PalmErrorCode.INVALID_BIRTH_DETAILS` is the code the server sends for bad birth details; `BIRTH_DETAILS_INVALID` stays as a deprecated alias with the same value.
- The palm result types declare `__envelope` (the raw response envelope and billing), so strict TypeScript compiles.

### Added
- `images` on a question (`askQuestion`, `streamQuestion`, `askQuestionStream`): up to 5 photos as bytes, `{ base64 }`, a data URI or an https URL, with `speed: 'pro-ultra'`. `encodeQuestionImage()`, `ImageInputErrorCode` and `MAX_QUESTION_IMAGES` are exported.
- Answer streams now work outside Node: in a browser through `fetch`, and in React Native, where the whole answer arrives at once. `finalAnswer()` takes an optional per-event callback.
- `streamQuestion()` opens the answer stream as typed, named events (`started`, `stage_completed`, `progress`, `clause`, `ask_user`, `completed`, `billing_completed`, `billing_error`, `data_sources`, `error`; anything else is `unknown`, never an error), with `requestId` and `rateLimit` from the response headers, `conversationId` once `completed` arrives, and `finalAnswer()` to read it to the end. `askQuestionStream()` and `streamQuestion()` take `conversationId` and `{ signal }` (an `AbortSignal` that really stops the request).
- `ask_user`: the model's question to the user arrives as a typed `AskUser` (`AskQuestion`, `AskOption`). `replyToAskUser(picks, { conversationId, birthDetails })` sends the pick as the next question on the same conversation.
- Every `VedikaAPIError` carries `requestId` and `rateLimit` when the server answered.
- A stream that closes without a `completed` event makes `finalAnswer()` throw a `NetworkError` (the answer is not complete and the call may have been charged; the text so far is on `error.partialAnswer`). Cancelling with the `signal`, before or during the answer, throws a clean `NetworkError` that holds no request, headers or body.
- A shared wire fixture (`tests/fixtures/ask-user-stream.sse`) read by the JavaScript and Python tests, and an "Upgrading from 3.x to 4.x" section in the README.
- `createVoiceCall()` makes a live voice call link (`url`, `token`, `room`, `expiresAt`, `tier`), with the `VoiceCallOptions` and `VoiceCallLink` types. `VoiceQuery` takes `persona`, sent by `askVoice()` as `x-vedika-voice-persona`.

## [4.0.0] - 2026-11-10

### Changed
- **Breaking:** the minimum supported Node.js is now 22 (`engines.node` is `>=22.0.0`); Node.js 14 to 20 are end-of-life. CI tests the SDK on Node.js 22 and 24 and checks that `npm pack` installs on 22 and is refused on 18.

## [3.3.1] - 2026-11-10

### Fixed
- Streamed answers yield complete SSE event data across network chunks, preserving UTF-8 text and line endings. Multiline and empty data are handled correctly; incomplete events at EOF are discarded.
- `vastuJobResultItems` rejects repeated pagination cursors with `ValidationError` before a duplicate request, including longer cycles; empty pages with new cursors continue normally.

## [3.3.0] - 2026-11-03

### Added
- Palm reading, on `client.palmistry`: `read` (one photo, or two photos for both hands, with optional `overlay`), `ask` (follow-up question about a stored reading, in English, Hindi or Hinglish, with `history`), `compatibility`, `withChart`, `reportPdf`, `reportPdfBytes` (the PDF as bytes) and `deleteReading` (free).
- Photos can be passed as a `Buffer` or `Uint8Array`, an `ArrayBuffer`, a file path (Node), a `data:` URI or `{ base64 }`; the SDK does the base64 encoding. `encodePalmImage` and `decodePalmPdf` are exported.
- Typed requests and responses (`PalmReadRequest`, `PalmReading`, `PalmAnswer`, `PalmCompatibility`, `PalmWithChart`, `PalmReportPdf`, `PalmDeleteResult` and the rest), `PalmErrorCode` and `palmRetakeTips(error)` for the tips that come with a photo that cannot be read.
- Palm calls wait up to 180 seconds by default (or your client `timeout`, if longer); pass `{ timeout }` to change it for one call. Other methods keep their 60 second default.
- The paid palm calls carry a retry key, made for you or passed as `{ idempotencyKey }`, and are retried after a dropped connection or a 5xx under that one key, so a resend is not charged twice. `deleteReading` is never resent automatically.
- Example: `examples/palmistry.js`.
- `PalmErrorCode` lists every code the palm routes send, including `SANDBOX_KEY_SCOPE` (a sandbox key on a live palm route), `PALM_ASK_UNAVAILABLE`, `ANSWER_CHECK_UNAVAILABLE`, `PALM_READING_INCOMPLETE`, `PALM_COMPARISON_NOT_POSSIBLE`, `CHART_UNAVAILABLE` and the PDF report codes (`NAME_INVALID`, `BRANDING_*`, `BIRTH_DETAILS_INVALID`).
- The README and the palm example show how to try palm free in the sandbox with `client.request`, because the typed methods call the live routes.

### Fixed
- `encodePalmImage` takes a long base64 string passed as plain text for the photo itself, not for a file path, and its error for an unreadable path no longer repeats the text it was given, so a photo cannot end up in a log through a `ValidationError` message.

## [3.2.2] - 2026-10-29

### Changed
- Package descriptions and usage documentation describe supported capabilities without claims about other providers.
- Language guidance points to operation and plan coverage in the API reference.
- Response-time guidance describes request and tier dependence rather than promising fixed duration ranges.

## [3.2.1] - 2026-10-24

### Added
- `QuestionErrorCode.STOP_MATCHED_BEFORE_ANSWER`: the 400 the API returns when a `stop` sequence matches before any answer text is written. It is not charged and not retried; compare `error.code` with it. On a stream it arrives as an `error` event.
- Vastu delete responses: optional receipt fields (`receiptId`, `receiptStatus`, `readReceipt`, and `deletionReceipt` on a scan delete) are typed.

### Changed
- Documentation and types: `metadata.finishReason` and `metadata.truncated` are on every answer, whatever you sent. On Vedika Pro Ultra a `stop` match reads `stopSequence`; no follow-up text is added after your stop. `detail` on Pro Ultra also sets how much reasoning the model applies before it writes.
- Documentation: a cut-off stream is not charged, the same as a cut-off JSON answer. Its `completed` frame carries `degraded` and `degradedReason` as well as `finishReason` and `truncated`. The 3.2.0 text said a stream that had already delivered text could be billed; the API no longer does that, so the docs now say so.

## [3.2.0] - 2026-10-23

### Behaviour change
- Vastu room-placement judgments change in the API with the release that carries rules snapshot `vastu-rules-2026-10-18`. `rulesVersion` then accepts `vastu-rules-2026-10-18` (current), `vastu-rules-2026-10-04` and `vastu-rules-2026-09-23`. `vastu-rules-2026-09-23` is deprecated but stays accepted, with its frozen placement judgments, until its sunset on 2027-01-31; move to `vastu-rules-2026-10-18`. A response that applied it (for a batch, one in which an item was evaluated under it, even if that item was then rejected) carries `Deprecation: @1792281600` (an RFC 9745 date, 2026-10-18), `Sunset: Sun, 31 Jan 2027 00:00:00 GMT` and `Link: <https://vedika.io/changelog>; rel="deprecation"`; other versions carry none. Async job results carry no HTTP headers; read `rulesVersion` in each item result. Unknown version strings still return 400 `Unsupported rulesVersion` before billing. Receipts issued under any of the three stay verifiable. Requests with no `rulesVersion` use `vastu-rules-2026-10-18`.
- Table changes in `vastu-rules-2026-10-18`, all labelled convention (no verse grades these rooms): a living room in the centre is acceptable (the advice to keep the centre clear stays in `guidance`); a dining room has no forbidden zone, and SW, SE and centre are acceptable with advisory notes in `guidance`; a study in the N is ideal. Zones that were defects return no `defect` and no `remedy`. The per-zone `prescribedRooms` and `forbiddenRooms` lists change to match. Update any code or stored expectation that treats those placements as defects, or pins the earlier snapshot ids.
- Table change in `vastu-rules-2026-10-20` (one placement, labelled convention): a staircase in the East is acceptable instead of a moderate defect, with the advice to keep the East open to light as a note in `guidance`; the other eight staircase zones and every other room are unchanged from `vastu-rules-2026-10-18`. Pin `vastu-rules-2026-10-18` to keep the earlier East judgment; no version is deprecated by this change.

### Fixed
- A 429 with body `code` `MONTHLY_SPEND_LIMIT_REACHED` (the account's monthly spend limit) is never retried. It surfaces at once as a `RateLimitError` with `code` set, since it clears only in the new month or when the owner raises or removes the limit under Billing.

### Added
- `speed: 'pro-ultra'` selects the Pro Ultra tier. `EnhancedQuestionQuery.speed` and `VastuReportQuestion.speed` were typed `'standard' | 'fast' | 'eco'`, so TypeScript callers could not pass it; both now use the exported `QuestionSpeed` type.
- Answer controls on the AI question routes, typed by the new exported `QuestionGenerationControls` and available on `askQuestion`, `askVastuReport` and `askQuestionStream`: `version` (`'2.5'` default or `'2'`, retiring; standard speed only), `detail` (`'brief'`, `'standard'` or `'detailed'`), `maxTokens` (integer output-token limit), `stop` (one string, or 1 to 4 strings of 1 to 64 characters) and `seed` (integer, best effort). Before, `askQuestion` and `askVastuReport` dropped these fields silently. Each is sent only when you set it, and the API refuses an unsupported control before billing with a coded 400, such as `CONTROL_UNSUPPORTED_FOR_TIER`.
- `askQuestionStream` now sends `speed` and the controls above. It sent only the question, birth details and language before.
  ```typescript
  const answer = await client.askQuestion({
    question: 'What are my career prospects this year?',
    birthDetails,
    speed: 'pro-ultra',
    detail: 'brief',
    maxTokens: 600,
  });
  ```
- Vastu response types now follow the published OpenAPI: `VastuPlanGenerateData` types `floors[]` and `warnings[]`, `VastuPlanExportIfcData` types `storeyCount` and `storeys[]`, and each assessments-batch result's `response.data` declares `rulesVersion`. Types only; no request or behaviour change.
- `ProUltraUnavailableError`, raised for HTTP 503 `PRO_ULTRA_UNAVAILABLE`: Pro Ultra cannot serve right now. The API refuses before billing, so nothing is charged and no other tier answers in its place. It extends `ServerError` and carries `retryAfter`.
- `OutputBudgetExhaustedError`, raised for HTTP 400 `OUTPUT_BUDGET_EXHAUSTED`: a Pro Ultra question used its whole output budget before any text was written and had no birth chart to answer from. Not charged. It extends `VedikaAPIError`. The SDK does not raise `maxTokens` for you; do it yourself, or set `detail: 'brief'`.
- `QuestionErrorCode` holds the `code` strings of the answer controls and tiers (`CONTROL_UNSUPPORTED_FOR_TIER`, `INVALID_DETAIL`, `INVALID_STOP`, `DETAIL_BUDGET_CONFLICT`, `OUTPUT_BUDGET_EXHAUSTED`, `PRO_ULTRA_UNAVAILABLE`, `ECO_UNAVAILABLE`, `VERSION_UNAVAILABLE`), so `error.code` can be compared without retyping them.
- `QuestionResponse.metadata` is typed as `QuestionResponseMetadata`, with `finishReason` (`QuestionFinishReason`), `truncated`, `degraded` and `degradedReason` (`QuestionDegradedReason`). An answer that reaches its output limit is a normal response with `finishReason: 'length'`, `truncated: true` and `degradedReason: 'budget_truncated'`; it is not charged, and the text may be cut off. The runtime already returned these fields; before, they were not in the types. The `completed` frame of a stream carries `finishReason` and `truncated`; a cut-off stream that had already delivered text can be billed, and it does not set the `degraded` fields on every route.
  ```typescript
  const answer = await client.askQuestion({ question, birthDetails, speed: 'pro-ultra', maxTokens: 300 });
  if (answer.metadata?.truncated) {
    // Not charged. Ask again with a higher maxTokens, or detail: 'brief'.
  }
  ```

### Changed
- Documentation: the README and the examples README now list `room-scan.js`.
- Documentation: the type docs and README now state what the API does with each answer control. `maxTokens` runs from 1 to 4000 (1 to 8192 on `eco`), defaults to 2500 (2000 on `fast`, 8192 on `eco`) when neither `maxTokens` nor `detail` is set, and a whole number outside the range is clamped, not refused. `finishReason` is set on every cut-off answer, and otherwise only when the request used `detail`, `stop` or `seed`; a stop-sequence ending reads `'complete'`. `stop` and `seed` are taken by `fast`, `eco` and standard speed (with no `version` the request is served on version `'2'`) and refused with an explicit `version: '2.5'`; `pro-ultra` takes `stop` and refuses `seed`. `detail: 'detailed'` with a `maxTokens` below 384 is a 400 `DETAIL_BUDGET_CONFLICT`. A `version` sent with a speed other than standard is a 400 `VALIDATION_ERROR`, not `CONTROL_UNSUPPORTED_FOR_TIER`. The README no longer says fast mode is unavailable on streaming.

## [3.1.4] - 2026-10-16

### Changed
- The client now sends the API key only as `Authorization: Bearer`. It no longer sends the legacy `X-API-Key` header alongside it. The API accepts both, so no change is needed on your side.

## [3.1.3] - 2026-10-15

### Changed
- Code comments, type documentation and this changelog describe server behaviour without naming the technology behind it. No code or API change.

## [3.1.2] - 2026-10-14

3.1.1 was never published to npm; the last npm release is 3.1.0. This release also carries everything listed under 3.1.1 below.

### Added
- `uploadRoomCapture(client, capture, options)` and `mergeRoomCaptures(client, request, { idempotencyKey })`, exported from the package root. `uploadRoomCapture` sends a `vedika.roomCapture/1` capture to `POST /v2/astrology/vastu/ar/room-capture` and refuses, before anything is sent, a capture of another schema or with no tagged room. `mergeRoomCaptures` sends `ar/capture-merge`; the merge is billed, so it requires a caller-retained `idempotencyKey` and refuses a missing or malformed one. Both go through `vastuOperation`, so auth, retries and error mapping are unchanged.
- Exported types for those helpers: `UploadRoomCaptureOptions`, `VastuRoomCaptureResult`, `VastuCaptureMergeResult`, `VastuRoomScanClient`, `VastuRoomCapture` and `VastuArCaptureMergeRequest`.
- Response fields the API now returns on Vastu results: `auditStatus` (`accepted` or `provisional`, with `reasons`) on `ar/room-capture` and stored scans; `gradeStatus` and `gradeReasons` on `ar/scan-quality`, the detailed floor-plan audit and the plan audit; `directionalScoreStatus` and `directionalScoreMessage` on the plan audit; and `facing` on the plot of a DXF import plan.

### Changed
- Documentation: the installation and chart quick-start examples in the README are corrected, and the quick start prints fields the API returns.

## [3.1.1] - 2026-10-06

### Fixed
- The client no longer attaches an `Idempotency-Key` to every POST. The API accepts a key only on certified operations and on the Vastu family; on any other `/v2` route a key (or a custom `X-Request-Id`) is answered `422 IDEMPOTENCY_NOT_SUPPORTED`. The key is now added only where the OpenAPI document lists it, plus Vastu, and a key you pass yourself is always sent as given. `/api/v1/astrology/query` sends both `X-Idempotency-Key` and `Idempotency-Key`.
- A billed POST without a key is no longer retried on a timeout, dropped connection or 502/503/504, because a repeat could charge twice. GETs and keyed requests are retried as before.
- `422 IDEMPOTENCY_NOT_SUPPORTED` is handled: the request is resent once without the key (the API states that no charge was attempted) and that route is not keyed again.
- 429 is judged by the JSON body `code`, never by rate-limit headers. `DAILY_LIMIT_EXCEEDED` and `PLAN_LIMIT_EXCEEDED` are not retried. `RATE_LIMIT_EXCEEDED` waits the body `retryAfter` (the `Retry-After` header is the fallback), up to 30 seconds; a longer wait is raised to the caller instead of slept on. Before, every 429 on a safe request was retried on a fixed 1, 2, 4 second schedule, including a spent daily allowance.
- Error responses delivered as an arraybuffer (`askVoice`) or a stream (`askQuestionStream`) are decoded. A 402 or 429 on those calls used to lose its message and code.
- The error message falls back to the body `error` field when `message` is absent.

### Added
- `InsufficientCreditsError` carries `required`, `available`, `deficit` (USD) and `purchaseUrl` from the 402 body. It is never retried.
- `DailyLimitExceededError` (extends `RateLimitError`) with `upgradeUrl` and `usage`; `RateLimitError` carries `retryAfter` and `limits`.
- Every `VedikaAPIError` exposes the API's machine-readable `code` and the parsed error `body`.
- `client.request(method, path, { body, query, idempotencyKey })`, with `get` and `post` shortcuts, for any operation without a named method. A full URL or protocol-relative path is refused, so the key cannot leave the API origin.

### Changed
- Documentation: `baseUrl` accepts only `https://api.vedika.io` or loopback, as the code has always enforced. The README no longer says `*.vedika.io` subdomains work, no longer lists an environment variable the SDK never read, and states the real key prefixes.

## [3.1.0] - 2026-10-01

### Added
- Async Vastu jobs: `vastuJobSubmit`, `vastuJobStatus`, `vastuJobResults` (cursor pagination), `vastuJobResultItems` and `vastuJobCancel`, with request and response types. Submit requires a caller-retained `idempotencyKey`; status and results are GET, cancel is POST. The generic `vastu()` now sends GET for `jobs/{id}` and `jobs/{id}/results`. The operation inventory is 98 logical paths.
- `uploadVastuReport` sends a report PDF to `POST /api/v1/vastu/chat/uploads` as multipart under a required caller-retained key, and `askVastuReport` accepts `reportRef` (`{ type: 'upload', id }`) alone.
- The named Vastu helpers (`vastuListingAssessment`, `vastuScore`, `vastuAudit`, `vastuRoom`, `vastuPlacement`, `vastuMandalaProject`, `vastuEntrancePada`, `vastuEntranceRecommend`, `vastuArScanQuality`, `vastuArTrueNorthCalibrate`, `vastuPlanGenerate`, `vastuPlanFromRequirements`, `vastuDeclination`) accept `{ idempotencyKey }`, so a new call after a lost response can reuse the key and never pays twice.
- Vastu `ar/attestation/challenge` operation and the optional `deviceAttestation` request field on `ar/room-capture`, `ar/scan-quality` and `scans/save`, with the `deviceAttestation` status now returned by those operations. The API reports `not_configured` until device attestation is enabled for a platform.

### Changed
- `vastuListingAssessment` is typed: it takes `VastuAssessmentsRequest` and returns `VastuAssessmentData`. Callers that passed an untyped object need a type that includes `inputSource`.

### Fixed
- Redirects are no longer followed on the Node transport. A 307 or 308 used to resend the private request body and the retained `Idempotency-Key` to the redirect target (only the auth headers were stripped). A 3xx now raises `VedikaAPIError` and no second request is sent, matching the Android and Swift SDKs. Browser callers should still keep keys behind a server-side proxy.

## [3.0.11] - 2026-09-24

### Fixed
- Vastu scan calls (`scans/save`, `scans/retrieve`, `scans/list`, `scans/delete`, `scans/timelapse`) no longer send a retry header. The API identifies a scan retry by `scanId` or the body's `requestId` and rejected every scan call that carried an `Idempotency-Key` with `422 IDEMPOTENCY_CONTRACT_UNSUPPORTED`. Passing an idempotency key to a scan call now raises a clear error before anything is sent, and scan calls are still retried on transient failures.

## [3.0.10] - 2026-09-17

### Fixed
- The README no longer describes how the platform is built. Removed an
  internal routing description, an internal build number, an agent count
  (also from the `QuestionResponse.answer` doc comment) and a pipeline stage
  name from the documented streaming events.
- The documented streaming event list now matches what the API emits:
  `started`, `progress`, `stage_completed`, `data_sources`,
  `billing_completed`, `billing_error`, `completed`, `error`. The previously
  listed `synthesis` event is not emitted.
- The language section listed 22 languages and omitted six the API serves. It
  now lists all 29 with their codes. An unrecognised code is not rejected, so
  the README says to validate it client-side.
- Replaced a stale feature count in the feature list.

## [3.0.9] - 2026-09-17

### Changed
- Vastu mandala responses changed in the API on 2026-09-17: heatmap and
  64-pada devatas follow the numbered squares of Brihat Samhita 53.43-48,
  and 81-pada cells carry `verseSquare`, with `null` devata fields on the
  28 squares the verse leaves unnamed.
- `VastuEntrancePadaData.pada` types the devata labels the API now returns:
  `deityRosterName`, `deityNameClassification`,
  `deityPlacementClassification` and `deityPlacementSource` (all optional).

### Fixed
- The README lists only example scripts that exist in the repository's
  `examples/` folder, and every example loads `@vedika-io/sdk`.
- `SECURITY.md` lists the key types the API issues: `vk_live_`, `vk_ent_`
  and the sandbox-only `vk_sandbox_`. `vk_test_` keys are not issued and are
  rejected.
- Removed internal tracking references from this changelog.

## [3.0.8] - 2026-09-16

### Added
- `ar/room-capture` Vastu operation with typed `VastuRoomCapture` requests,
  `pointCloudDensityBasis` on scan-quality requests, and an optional `capture`
  on saved-scan snapshots.
- `askVastuReport` and the `VastuReportQuestion` / `VastuReportContext` types:
  ask questions about a Vastu report without sending birth details. A
  `conversationId` alone reuses the report saved on that conversation.
- Multi-floor plan types (`floors[]`, shared `core`, `verticalChecks`) and
  bounded conversation continuation.
- Complete typed contracts for every Vastu operation, validated against the
  recorded server response fixtures.

### Changed
- Vastu provenance labels. These API responses changed on 2026-09-17:
  - Score `verdict` strings now describe agreement with the scored placement
    rules instead of giving building advice.
  - The top-level `verified` field is now `false` on `room/*`,
    `placement/borewell`, `placement/well`, placement and specialized results
    when the guidance is later convention. Use `placementVerified` and the
    per-field source labels to find the parts backed by a classical verse.
  - `reference/mandala/9-zone` labels every row `convention` and lists the
    verse-backed rooms, deity and element sources separately.
  - Remedies carry `remedyClassification` and `remedySource`.
  If your code shows `verdict` text or checks `verified`, review it for this
  change.

### Fixed
- The published packages no longer carry internal names.
- Declination sandbox and executable examples match the live contract.

## [3.0.7] - 2026-09-07

### Security
- **The API key now only ever goes to a Vedika origin.** `baseUrl` previously
  accepted any host, so a misconfigured deployment — or an attacker-controlled
  value arriving through an environment variable or a compromised config —
  received a live `vk_live_*` key in the `Authorization` and `X-API-Key` headers
  of the first request. `baseUrl` is now restricted to `vedika.io` and its
  subdomains over HTTPS, plus loopback for local development; anything else
  throws `AuthenticationError` at construction. **Everyone on 3.0.5 or earlier
  should upgrade.**
- **Every request is re-checked against that origin.** axios ignores `baseURL`
  when a request URL is absolute or protocol-relative, and a per-request
  `baseURL` overrides the instance default — so the construction-time check was
  not by itself the guarantee. A request interceptor now resolves each outgoing
  URL against the approved origin and refuses anything that lands elsewhere.
- **A routing refusal is no longer retried or retyped.** The response-error
  handler treated the interceptor's throw as a transport failure: it re-dialled
  the refusal up to three times and then reported it as a generic
  `VedikaAPIError`. Typed SDK errors now surface unchanged.

### Removed (breaking, but no published consumer)
- **`allowInsecureHttp`.** This 3.0.6-only option opted in to sending the key
  over remote cleartext HTTP. 3.0.6 was never published to npm — the option is
  absent from the released 3.0.5 artifact — so no published version ever exposed
  it and no consumer can be relying on it. Sending a live key in the clear is not
  a supported mode.

## [3.0.6] - 2026-06-15 — NEVER PUBLISHED TO NPM

> This version was built but never released; npm went 3.0.5 → 3.0.7. Its
> `baseUrl` policy below is superseded by 3.0.7: the HTTPS-only rule it describes
> still allowed *any* HTTPS host, including an attacker's, and its
> `allowInsecureHttp` opt-in was removed before release.

### Added (2026-08-11)
- **Full Vastu Shastra surface** — 76 operations across 17 families (mandala projection, entrance, rooms, site placements, compliance audits, scoring, floor-plan generation, reference tables, direction/declination), all under `/v2/astrology/vastu/`. Generic `vastu(op, params)` escape hatch plus named helpers: `vastuReference()`, `vastuMandalaProject()`, `vastuEntrancePada()`/`vastuEntranceRecommend()`, `vastuRoom()`, `vastuPlacement()`, `vastuAudit()`, `vastuScore()`, `vastuPlanGenerate()`/`vastuPlanFromRequirements()`, `vastuDeclination()`. Verb selection is automatic: `reference/*` and `direction/declination` dispatch GET, everything else POST. Vastu takes a building (plot polygon, rooms, compass zone) — never a birth chart.

### Security (2026-08-11)
- **Fixed cross-origin redirect credential forwarding.** The legacy `X-API-Key` header was still forwarded to a redirect destination even when axios correctly stripped `Authorization` on a cross-origin or HTTPS→HTTP-downgrade redirect, leaking the key off-origin. Both headers are now stripped together on any such redirect. Node transport only — the browser XHR/fetch adapter follows redirects opaquely and can't be intercepted; browser callers should use a server proxy or an origin-restricted browser-safe credential.
- **Added a `baseUrl` origin policy.** The API key is now attached only to HTTPS origins by default; a non-loopback `http://` `baseUrl` is rejected unless the new `allowInsecureHttp: true` client option opts in. Loopback (`localhost`, `127.0.0.1`, `::1`) is always allowed for local dev.

### Changed (transition-compat — no breaking changes)
- **Resilient v2-envelope unwrapping for the platform transition.** The central response interceptor previously required a top-level `billing` block to recognise the `{ success, data, ... }` envelope. Some response families now send the envelope without `billing` (it can move into `meta` or be omitted on free/idempotent paths), which left those payloads wrapped — callers on the direct-return methods (`matrimony`, `getWesternRelationship`, `spiritual.*`, `humanDesign.*`, `iching.*`) received the raw envelope instead of the reading. Unwrapping is now keyed on the `success === true && data` signature shared by all responses; v1 shapes (`askQuestion`, `getBirthChart`) are still never touched.
- **`getWesternRelationship()` is now transition-tolerant.** Synastry/composite interpretive prose (`interpretation`, per-aspect `orbQuality`/`signifies`) may be absent on some responses while the computed geometry stays parity-exact. The result is normalized so those keys are always at least present, and a new optional `WesternRelationshipResult` type makes every prose field optional so typed consumers never break on a missing block. The full raw payload is preserved via an index signature.

### Added
- `normalizeWesternRelationship()` helper + `WesternRelationshipResult` / `SynastryAspect` types (all prose fields optional).

### Notes
- Fully backward-compatible. No request shape, method signature widening only (return types broadened to supersets), or pricing changes. Existing consumers upgrade transparently.

## [2.3.0] - 2026-04-17

### Added
- `responseFormat: 'json'` option on `askQuestion()` — server returns a `structuredResponse` object with parsed sections (title, preamble, sections with paragraphs/bullets/numbered). Original markdown `response` still present. No pricing change.
- New types exported: `ResponseFormat`, `StructuredResponse`, `StructuredResponseSection`.

## [2.2.2] - 2026-04-17

### Fixed
- **`getBirthChart()` and `checkCompatibility()` were calling 404 endpoints.** Wrong paths shipped in v2.2.0 + v2.2.1. Both methods now hit the correct `/api/v1/chart` and `/api/v1/compatibility` endpoints. **Anyone on v2.2.0 or v2.2.1 should upgrade immediately.**

### Changed
- README cleaned up — removed internal architecture descriptions and provider-name mentions for clearer enterprise positioning.

## [2.2.1] - 2026-04-16 [DEPRECATED — use 2.2.2+]

### Fixed
- Added missing `tslib` dependency.

## [2.2.0] - 2026-04-16 [DEPRECATED — use 2.2.2+]

### Added
- **Voice AI** — `askVoice()` with three voice tiers. Tier ids and prices are in the current API catalog. Business + Enterprise plans only.
- **Speed modes** — `speed: 'fast'` (1.5–3s, English only, ~700-word cap) or `speed: 'standard'` (12–18s, all 30 languages, default).
- **Multi-turn conversations** — pass back `conversationId` from any 200 response to continue the conversation. Default 10 messages per conversation.
- **Voice rate limits documented** — Business: 30 calls/min, 2,000/day. Enterprise: 100/min, 10,000/day.

### Known Issues (fixed in 2.2.2)
- `getBirthChart()` and `checkCompatibility()` call wrong endpoint paths → 404. Fixed in 2.2.2.

## [2.0.0] - 2026-03-13

### Added
- **V2 Computation Endpoints** — 20+ new methods for direct access to V2 API (faster, cheaper)
  - `getBirthChartV2()` — Kundli, planet positions, house cusps, ascendant via V2
  - `getDashaV2()` — Vimshottari, Mahadasha, Antardasha, Yogini Dasha via V2
  - `getDoshasV2()` — Mangal, Kaal Sarp, Sade Sati, all doshas via V2
  - `getCompatibilityV2()` — Guna Milan, Kundali matching, Ashtakoot via V2
  - `getPanchang()` — Hindu calendar (Tithi, Nakshatra, Yoga, Karana)
  - `getMuhurtaV2()` — Choghadiya, Hora, Rahu Kaal, Abhijit Muhurta via V2
  - `getDivisionalChart()` — All 16 divisional charts (D2-D60)
  - `getPrediction()` — Daily, weekly, monthly, quarterly, yearly predictions
  - `getAshtakavarga()` — Ashtakavarga and Sarvashtakavarga
  - `getVarshaphal()` — Annual horoscope (Solar return)
  - `getStrength()` — Shadbala, Chandra Bala, Tara Bala
  - `getNumerologyV2()` — Life path, destiny, personality, soul urge, complete, compatibility
- **Western Astrology** — 4 new methods for tropical/Western calculations
  - `getWesternTransits()` — Transit chart, positions, and aspects
  - `getWesternProgressions()` — Secondary progressions
  - `getWesternSolarReturn()` — Solar return chart
  - `getWesternRelationship()` — Synastry and composite charts
- **Horoscope** — `getHoroscope()` for daily/weekly/monthly, Vedic and Western
- **Conversations** — `getConversations()`, `deleteConversation()` for multi-turn chat management
- **Usage** — `getUsage()` for wallet balance and usage history
- **Enhanced AI Chat** — `askQuestion()` now supports `system` (vedic/western/kp), `speed`, `conversationId`, `partnerBirthDetails`, `includeRemedies`, `category`, `responseFormat`

### Changed
- Updated User-Agent to `vedika-javascript-sdk/2.0.0`
- 30 language support (was 22)
- Updated pricing: Starter $12, Pro $60, Business $120, Enterprise $240

---

## [1.3.0] - 2026-01-02

### Added

#### Free Sandbox Environment
- **New sandbox endpoints** - Test all API features without an API key
- `getSandboxHoroscope()` - Daily/weekly/monthly horoscopes (mock data)
- `getSandboxPanchang()` - Today's panchang (mock data)
- `sandboxChat()` - AI chat testing (mock responses)
- `getSandboxBirthChart()` - Birth chart generation (mock data)
- Zero cost testing for development and integration

#### New Computational Endpoints (15 new features)
- `getSadeSati()` - Saturn 7.5 year transit analysis with phases
- `getChandrashtama()` - Moon 8th house transit detection
- `getRitu()` - 6 Hindu seasons calculation
- `getSolstice()` - Equinoxes and solstices
- `getAnanadiYoga()` - Weekday + Nakshatra yoga combinations
- `getAuspiciousYoga()` - 27 yoga classifications
- `getAuspiciousPeriod()` - Good timing recommendations
- `getInauspiciousPeriod()` - Bad periods to avoid
- `getGowriNallaNeram()` - South Indian Choghadiya
- `getDishaShool()` - Inauspicious direction by weekday
- `getChandraBala()` - Moon strength analysis
- `getTaraBala()` - Nakshatra compatibility scoring
- `getUpagrahaPositions()` - Sub-planet positions (Dhuma, Vyatipata, etc.)
- `getPlanetRelationships()` - Naisargika Maitri (natural friendships)

#### Enhanced Compatibility Matching
- `getGunaMilan()` - Full 36 Guna (Ashtakoota) matching
  - All 8 Kootas: Varna, Vasya, Tara, Yoni, Graha Maitri, Gana, Bhakoot, Nadi
  - Individual scores + total + recommendation
  - Dosha detection with remedies

### Changed
- **5x faster response times** - Optimized parallel processing (12s vs 60s)
- Improved error messages with actionable suggestions
- Better rate limit handling with automatic retry

### Fixed
- Timezone handling for edge cases
- Connection pooling for high-volume usage

---

## [1.2.0] - 2025-12-26

### Added

#### GraphQL Support
- `graphqlQuery()` - Execute GraphQL queries against Vedika API
- Full schema introspection support
- Nested query optimization

#### Webhook Integration
- `registerWebhook()` - Subscribe to real-time events
- `verifyWebhookSignature()` - Validate webhook authenticity
- Supported events: `chart.generated`, `ai.response.complete`, `billing.threshold`

#### Postman Collection
- Official Postman collection published to API Network
- Pre-configured environments (Sandbox/Production)
- One-click import: https://www.postman.com/vedikaai/intelligence-platform

### Changed
- Updated base URL routing for better latency (geo-aware)
- Improved streaming response handling

---

## [1.1.0] - 2025-12-15

### Added

#### Enhanced Muhurta Features
- `getChoghadiya()` - Day/night Choghadiya periods
- `getHora()` - Planetary hour calculations
- `getRahuKaal()` - Rahu Kaal timing
- `getGulikaKaal()` - Gulika Kaal timing
- `getYamaghanta()` - Yamaghanta periods
- `getAbhijitMuhurta()` - Most auspicious muhurta
- `getBrahmaMuhurta()` - Pre-dawn auspicious time
- `getDurmuhurta()` - Inauspicious muhurta periods

#### Enhanced Dosha Analysis
- `getMangalDosha()` - Mars dosha with intensity levels
- `getKaalSarpDosha()` - Kaal Sarp with type classification
- `getPitruDosha()` - Ancestral karma indicators
- `getNadiDosha()` - Nadi compatibility issues

### Changed
- Improved accuracy for planetary calculations (Vedika Ephemeris precision)
- Better handling of DST transitions

---

## [1.0.0] - 2025-11-08

### Added

#### Core Features
- Initial release of Vedika JavaScript/Node.js SDK
- `VedikaClient` class for interacting with Vedika Astrology API
- Support for AI-powered conversational astrology queries
- Advanced AI-powered query processing
- Full TypeScript support with type definitions

#### API Methods
- `askQuestion()` - Ask conversational astrology questions
- `askQuestionStream()` - Stream responses in real-time
- `getBirthChart()` - Generate complete birth charts (Kundali)
- `getDashas()` - Calculate Vimshottari Dasha periods
- `checkCompatibility()` - Ashtakoota marriage compatibility matching
- `detectYogas()` - Detect 300+ astrological yogas
- `analyzeDoshas()` - Comprehensive dosha analysis
- `getMuhurtha()` - Find auspicious times for events
- `getNumerology()` - 37 numerology calculations
- `batchProcess()` - Process multiple queries efficiently

#### TypeScript Types
- `QuestionResponse` - AI chatbot response interface
- `BirthChart` - Complete birth chart with planets and houses
- `DashaResponse` - Mahadasha, Antardasha, and Pratyantardasha periods
- `CompatibilityResponse` - Ashtakoota matching results
- `YogaResponse` - Detected yogas with descriptions
- `DoshaResponse` - Kaal Sarp, Mangal, Sade Sati, Pitra dosha analysis
- `MuhurthaResponse` - Auspicious timing analysis
- `NumerologyResponse` - Numerology calculation results

#### Exception Handling
- `VedikaAPIError` - Base exception for all API errors
- `AuthenticationError` - Invalid API key errors
- `RateLimitError` - Rate limit exceeded errors
- `InsufficientCreditsError` - Insufficient credits errors
- `ValidationError` - Input validation errors
- `TimeoutError` - Request timeout errors
- `ServerError` - Internal server errors
- `NetworkError` - Network connectivity errors

#### Features
- Automatic retry logic with exponential backoff
- Request timeout configuration
- HTTPS-only communication
- Environment variable support for API keys
- 22 language support (including 11 Indian languages)
- Prompt caching for cost savings on repeated queries
- ES6 module and CommonJS support
- Promise-based async API
- Async generator for streaming

#### Documentation
- Comprehensive README with examples
- Detailed API reference documentation
- JSDoc comments for all public APIs
- Security best practices guide
- Contributing guidelines

#### Development Tools
- TypeScript 5.0+ support
- Node.js 14+ support
- ESLint for linting
- Prettier for code formatting
- Jest testing framework

---

# Version History

### Version Numbering

We follow [Semantic Versioning](https://semver.org/):
- **Major version** (1.x.x): Breaking changes
- **Minor version** (x.1.x): New features, backward compatible
- **Patch version** (x.x.1): Bug fixes, backward compatible

### Support Policy

- **Latest major version**: Full support, security updates, bug fixes, new features
- **Previous major version**: Security updates and critical bug fixes for 6 months
- **Older versions**: No support

---

For the complete version history, see: https://github.com/vedika-io/vedika-sdk-javascript/releases

[1.0.0]: https://github.com/vedika-io/vedika-sdk-javascript/releases/tag/v1.0.0
