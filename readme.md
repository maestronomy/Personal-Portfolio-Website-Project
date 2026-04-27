# CA2 — Personal Portfolio + Real-time Chat Application

**Programming Exercise 2** — a 3-page personal portfolio website with a real-time chat application built on Node.js and Socket.io.

---

## Project overview

A small website that combines two pieces:

1. A static, multi-page **personal portfolio** (introduction + about-me / hobbies)
2. A **real-time chat application** running on a Node.js + Express + Socket.io server

The portfolio pages are styled with Bootstrap 5 and a custom stylesheet; the chat page connects to the server via WebSockets and supports live messaging, an active-users list, join/leave activity notifications, and a typing indicator.

---

## Pages

| File | Purpose |
|---|---|
| `public/index.html` | Introduction page — hero banner, short bio, quick stats, three highlight cards. |
| `public/about.html` | Detail page — longer bio, skill bars, personal timeline, modules taken, hobbies, projects worked on. |
| `public/chat.html` | Real-time chat — sidebar of active users, message history, typing indicator, send form. |

Shared assets:

| File | Purpose |
|---|---|
| `public/css/style.css` | Site-wide stylesheet (palette, typography, navbar, banner, cards, footer, responsive overrides). |
| `public/css/demo.css` | Chat-specific stylesheet (sidebar, message bubbles, typing indicator, message form). |
| `public/js/client.js` | Browser-side socket.io client (handles all chat logic). |
| `index.js` | Node/Express server + socket.io event handlers. |

---

## How to run

You need Node.js installed (v16 or newer should be fine).

```bash
# 1. From inside the project directory:
npm install            # installs express + socket.io
node index.js          # starts the server on port 5000
```

Then open `http://localhost:5000` in your browser. To test the chat, open the same URL in a **second** tab (or another browser) and click *Chat* in each. Anything you send in one window appears in the other in real time.

To stop the server, press `Ctrl + C` in the terminal.

---

## Development approach

The work was broken into small chunks so each could be implemented and verified before moving on:

1. **Project scaffold** — `npm init`, install `express` + `socket.io`, create the file/folder layout from the assignment instructions.
2. **Static pages first** — write `index.html` and `about.html` with the navbar, banner, and footer copied across so design is consistent. Hook them up to a single shared `style.css`.
3. **Style system** — define the colour palette and typography as CSS custom properties at the top of `style.css` so changes ripple through the site by editing one place.
4. **Chat page UI** — write the empty containers in `chat.html` (sidebar, message history, typing indicator, form) and style them in `demo.css`.
5. **Server logic** — extend the provided sample `index.js` to add the events the marking criteria require: join/leave notifications and the typing indicator.
6. **Client logic** — write `client.js` to render the user list, send/receive messages, and drive the typing indicator with debounced events.
7. **Polish** — escape user input to avoid HTML injection, auto-scroll the message history, add ARIA attributes, run validation.

---

## Technical details — how the client and server talk

The chat is built on **Socket.io**, which provides a thin abstraction over WebSockets with automatic fallback to long-polling. The server listens on port 5000 and serves both the static files (Express) and the WebSocket connection (Socket.io) on the same HTTP server.

### Event reference

| Event | Direction | Payload | Purpose |
|---|---|---|---|
| `new user` | client → server | `userName` (string) | User has joined. Server adds to its `Set` of active users. |
| `user list` | server → all clients | `[userName, …]` | Canonical list, pushed whenever it changes. |
| `user joined` | server → other clients | `userName` | Triggers a "X joined" activity notice on existing clients. |
| `chat message` | client ↔ server | `{ user, message }` | A new chat message; server re-broadcasts to everyone. |
| `typing` | client → server → others | `userName` | Sender started typing. Re-broadcast to everyone *except* the sender. |
| `stop typing` | client → server → others | `userName` | Sender stopped typing (idle, sent, or cleared). |
| `user left` | server → all clients | `userName` | Triggered on `disconnect`; clients remove the user and show "X left". |

### Why a `Set` for active users?

The server stores active users in a JavaScript `Set` (`const activeUsers = new Set()`). A `Set` ignores duplicates automatically, which keeps the list clean if a user reconnects, and gives O(1) `add`/`delete`/`has` — plenty for a small chat. The spread operator `[...activeUsers]` turns it into a plain array before sending it to clients.

### Typing indicator logic

A naive implementation would emit a `typing` event on every keystroke — that's chatty and fragile. The client instead:

- Emits `typing` **once**, the first time a non-empty value appears in the input.
- Resets a 1.5-second idle timer on each keystroke. If the user stops typing for 1.5 s the client emits `stop typing`.
- Emits `stop typing` immediately when the form is submitted or the input is cleared.

The server forwards both events to every other socket via `socket.broadcast.emit(…)`. Clients keep a `Set` of currently-typing users so the indicator can show "Alice is typing", "Alice and Bob are typing", or "3 people are typing".

### Why escape user input?

`addNewMessage` runs the message and the username through an `escapeHTML` helper before injecting them into the DOM. Without that, a message like `<script>alert(1)</script>` would actually execute when rendered. Sanitising on the client side is defence-in-depth — the server doesn't validate either, so this is the only line of defence.

---

## Challenges I ran into (and how I solved them)

1. **Spreading the user list to *new* arrivals only.** The original sample emits the full list to *all* sockets every time someone joins, which works but is noisy. I kept that approach because it's simpler and the marking criteria need everyone to see the up-to-date list anyway, but I added a separate `user joined` event so the activity notification is only shown to people who were already in the room. This keeps the join notice from triggering on the person who just joined.

2. **Usernames with special characters.** The sample uses the username directly as a CSS class, which breaks if the user picks anything with a space, slash or punctuation. I switched to a `data-user="…"` attribute and used `CSS.escape()` (with a small fallback) when querying for it.

3. **Typing indicator flicker.** First attempts emitted on every keystroke, which made the indicator flash on/off. The fix was the 1.5-second idle timer plus a "we're already typing — don't re-emit" flag (`weAreTyping`).

4. **Multiple people typing at once.** The natural data structure is a `Set` of names. Rendering it as readable English (one / two / many) needed a tiny helper but keeps the UI feeling alive.

5. **HTML/CSS validation.** Custom CSS variables and some Bootstrap class combinations initially tripped the W3C validator. Fixing involved tightening the markup (closing tags, proper `aria-*` values) and sticking to documented CSS properties.

---

## Marking criteria coverage

| Criterion | Where it's met |
|---|---|
| **A. Web structure (9)** — semantic HTML5, content with images + external links, consistent design, navigation | All pages use `<main>`, `<section>`, `<article>`, `<nav>`, `<aside>`, `<header>`, `<footer>`. Images on home + about. External links to Node.js, Socket.io, Bootstrap, Wikipedia, Unsplash, the university website. Same navbar and footer across all 3 pages. |
| **B. Git (1)** — descriptive commits + log PDF | Commit per stage; export `git log` to a PDF before submission. |
| **C. Responsive (1)** — mobile / tablet | Bootstrap grid + custom media queries at 992 / 768 / 480 px in `style.css`; chat layout collapses on mobile in `demo.css`. |
| **D. Chat application (7)** — messages, join/exit notices, user list, typing indicator | All four implemented in `index.js` / `client.js`. |
| **E. Documentation (4)** — README + comments | This file + comment headers in every source file. |

---

## Tech stack

- **HTML5** — semantic markup with ARIA labels for accessibility
- **CSS3** — custom properties, flexbox, grid, `clamp()`, media queries
- **Bootstrap 5.3.3** — responsive grid, navbar collapse, utility classes
- **Bootstrap Icons 1.11.3** — icon set used in cards and footer
- **Google Fonts** — Playfair Display (headings), Source Sans 3 (body)
- **Node.js + Express 4** — static file serving + HTTP server
- **Socket.io 4** — real-time client/server messaging
