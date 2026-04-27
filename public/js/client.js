/*
  CA2 — Personal Portfolio + Chat
  File: client.js
  Description:
    Browser-side socket.io client for the chat page. Responsibilities:
      1. Ask the user for a display name and connect to the server.
      2. Maintain the active-users sidebar.
      3. Send + render chat messages.
      4. Render activity notifications when other users join / leave.
      5. Send + render the "X is typing…" indicator.
*/

/* ==========================================================
   1. Open the socket connection
   ========================================================== */
const socket = io();

/* ==========================================================
   2. Cache DOM references once at the top so we don't
      query the DOM repeatedly inside event handlers.
   ========================================================== */
const inboxPeople    = document.querySelector(".inbox__people");
const usersCountEl   = document.querySelector(".users-count");
const selfLabel      = document.querySelector("#self-label");

const messageBox     = document.querySelector(".messages__history");
const inputField     = document.querySelector(".message_form__input");
const messageForm    = document.querySelector(".message_form");
const sendButton     = messageForm.querySelector("button[type='submit']");

const typingEl       = document.querySelector(".typing__indicator");
const typingTextEl   = typingEl.querySelector(".typing-text");

/* ==========================================================
   3. Pick a display name
      - Ask the user politely.
      - Fall back to a random "user-N" tag if they cancel
        or leave it blank, so the chat still works.
   ========================================================== */
function chooseUserName() {
  let chosen = window.prompt(
    "Pick a display name for the chat (max 20 characters):",
    ""
  );

  // Trim + cap length. If empty/cancelled, generate a random one.
  if (chosen) chosen = chosen.trim().slice(0, 20);
  if (!chosen) {
    const id = Math.floor(Math.random() * 100000);
    chosen = "user-" + id;
  }
  return chosen;
}

const userName = chooseUserName();
selfLabel.textContent = userName;

/* ==========================================================
   4. Tell the server we have arrived
   ========================================================== */
socket.emit("new user", userName);

/* ==========================================================
   5. Helpers
   ========================================================== */

// Escape HTML special characters so a malicious / accidental message
// cannot inject markup or scripts into the page.
function escapeHTML(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

// Format a Date as e.g. "9:47 PM"
function formatTime(date) {
  return date.toLocaleString("en-GB", {
    hour:   "numeric",
    minute: "numeric"
  });
}

// Scroll the message history to the latest message.
function scrollToBottom() {
  messageBox.scrollTop = messageBox.scrollHeight;
}

/* ==========================================================
   6. Active users sidebar
   ========================================================== */

// Render the full users list given an array from the server.
function renderUserList(users) {
  // Wipe everything inside the .inbox__people EXCEPT the heading + label.
  // We do that by removing only nodes with class "chat_id".
  inboxPeople.querySelectorAll(".chat_id").forEach((n) => n.remove());

  users.forEach((name) => addToUsersBox(name));
  usersCountEl.textContent = users.length;
}

// Append a single user to the sidebar (if not already there).
function addToUsersBox(name) {
  // De-duplicate: skip if already shown.
  if (inboxPeople.querySelector(`[data-user="${cssEscape(name)}"]`)) return;

  const isSelf = name === userName;
  const node = document.createElement("div");
  node.className = "chat_id" + (isSelf ? " is-self" : "");
  node.setAttribute("data-user", name);
  node.innerHTML = `
    <span class="dot" aria-hidden="true"></span>
    <h5>${escapeHTML(name)}</h5>
  `;
  inboxPeople.appendChild(node);
}

// Remove a user from the sidebar.
function removeFromUsersBox(name) {
  const el = inboxPeople.querySelector(`[data-user="${cssEscape(name)}"]`);
  if (el) el.remove();
  // Update the count chip too.
  const remaining = inboxPeople.querySelectorAll(".chat_id").length;
  usersCountEl.textContent = remaining;
}

// CSS.escape isn't supported on old browsers — fall back to a small
// custom version that handles the characters we actually care about.
function cssEscape(value) {
  if (window.CSS && CSS.escape) return CSS.escape(value);
  return String(value).replace(/"/g, '\\"');
}

/* ==========================================================
   7. Rendering helpers — chat messages + activity notices
   ========================================================== */

// Append a chat message bubble to the history.
function addNewMessage({ user, message }) {
  const time = formatTime(new Date());
  const safeMsg  = escapeHTML(message);
  const safeUser = escapeHTML(user);

  const isOwn = user === userName;
  const html = isOwn
    ? `
      <div class="outgoing__message">
        <div class="sent__message">
          <p>${safeMsg}</p>
          <div class="message__info">
            <span class="time_date">${time}</span>
          </div>
        </div>
      </div>`
    : `
      <div class="incoming__message">
        <div class="received__message">
          <p>${safeMsg}</p>
          <div class="message__info">
            <span class="message__author">${safeUser}</span>
            <span class="time_date">${time}</span>
          </div>
        </div>
      </div>`;

  messageBox.insertAdjacentHTML("beforeend", html);
  scrollToBottom();
}

// Append a centred system "X joined / left" notice to the history.
function addActivityNotice(text, kind /* "joined" | "left" */) {
  const html = `
    <div class="activity__notice ${kind}">
      ${escapeHTML(text)}
    </div>`;
  messageBox.insertAdjacentHTML("beforeend", html);
  scrollToBottom();
}

/* ==========================================================
   8. Typing indicator
   ========================================================== */

// We track every user currently typing in a Set so we can display
// e.g. "Alice and Bob are typing…" cleanly.
const typingUsers = new Set();

function refreshTypingIndicator() {
  // Don't show ourselves in the indicator (server already filters,
  // but defence in depth).
  typingUsers.delete(userName);

  if (typingUsers.size === 0) {
    typingEl.classList.remove("is-active");
    typingTextEl.textContent = "";
    return;
  }

  const names = [...typingUsers];
  let text;
  if (names.length === 1) {
    text = `${names[0]} is typing`;
  } else if (names.length === 2) {
    text = `${names[0]} and ${names[1]} are typing`;
  } else {
    text = `${names.length} people are typing`;
  }

  typingTextEl.textContent = text;
  typingEl.classList.add("is-active");
}

/* ----- Sending side -------------------------------------- */

// Track whether *we* are currently in the "typing" state on the
// server, so we don't spam an event on every keystroke.
let weAreTyping     = false;
let stopTypingTimer = null;

function startTyping() {
  if (!weAreTyping) {
    weAreTyping = true;
    socket.emit("typing", userName);
  }
  // Reset the idle timer — if the user stops typing for 1.5s,
  // we tell the server we've stopped.
  clearTimeout(stopTypingTimer);
  stopTypingTimer = setTimeout(stopTyping, 1500);
}

function stopTyping() {
  if (weAreTyping) {
    weAreTyping = false;
    socket.emit("stop typing", userName);
  }
  clearTimeout(stopTypingTimer);
  stopTypingTimer = null;
}

// Listen to keystrokes on the input.
inputField.addEventListener("input", () => {
  // If the field is empty, treat as "stopped".
  if (inputField.value.trim().length === 0) {
    stopTyping();
  } else {
    startTyping();
  }
});

/* ==========================================================
   9. Form submission — send a message
   ========================================================== */
messageForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const text = inputField.value.trim();
  if (!text) return;          // ignore empty submits

  socket.emit("chat message", {
    user:    userName,
    message: text
  });

  // Clear the field, stop the typing indicator immediately.
  inputField.value = "";
  stopTyping();
  inputField.focus();
});

/* ==========================================================
   10. Incoming socket events
   ========================================================== */

// Server pushes the canonical user list whenever it changes.
socket.on("user list", function (users) {
  renderUserList(users);
});

// Someone (other than us) joined — server only emits this to others.
socket.on("user joined", function (name) {
  addToUsersBox(name);
  usersCountEl.textContent = inboxPeople.querySelectorAll(".chat_id").length;
  addActivityNotice(`${name} joined the chat`, "joined");
});

// Someone left.
socket.on("user left", function (name) {
  removeFromUsersBox(name);
  // Also clear them from the typing set in case they were typing
  // when they disconnected.
  if (typingUsers.has(name)) {
    typingUsers.delete(name);
    refreshTypingIndicator();
  }
  addActivityNotice(`${name} left the chat`, "left");
});

// Someone sent a chat message.
socket.on("chat message", function (data) {
  addNewMessage(data);
});

// Typing events from other users.
socket.on("typing", function (name) {
  typingUsers.add(name);
  refreshTypingIndicator();
});

socket.on("stop typing", function (name) {
  typingUsers.delete(name);
  refreshTypingIndicator();
});
