/*
  CA2 — Personal Portfolio + Real-time Chat
  File: index.js
  Description:
    Express + Socket.io server. Serves the static portfolio site from /public
    and powers the real-time chat features:
      - active user list (Set keeps usernames unique)
      - chat messages (broadcast to everyone)
      - join / leave activity notifications
      - typing indicator
*/

// ----------------------------------------------------
// Module imports
// ----------------------------------------------------
const express = require("express");
const socket  = require("socket.io");

// ----------------------------------------------------
// App + HTTP server setup
// ----------------------------------------------------
const PORT = 5000;
const app  = express();

// Express serves every file inside /public at the site root.
// e.g. /index.html, /chat.html, /css/style.css, /js/client.js
app.use(express.static("public"));

// Start listening — the same HTTP server is handed to socket.io below
// so that WebSocket upgrade requests share the port.
const server = app.listen(PORT, function () {
  console.log(`Listening on port ${PORT}`);
});

// ----------------------------------------------------
// Socket.io setup
// ----------------------------------------------------
const io = socket(server);

// A Set is used to store active users:
//  - it ignores duplicate adds (every entry is unique)
//  - it gives O(1) add/delete which is plenty for a small chat
const activeUsers = new Set();

// ----------------------------------------------------
// Connection handler
// Runs once for each browser tab that opens the chat
// ----------------------------------------------------
io.on("connection", function (socket) {
  console.log("Made socket connection: " + socket.id);

  // ---- New user joining -----------------------------
  // Client sends "new user" with the chosen username
  // immediately after the page loads.
  socket.on("new user", function (userName) {
    socket.userId = userName;        // remember on the socket object
    activeUsers.add(userName);

    // 1. Push the refreshed user list to everyone (includes the new user)
    //    The spread operator turns the Set into a plain array for the wire.
    io.emit("user list", [...activeUsers]);

    // 2. Send a system "X joined the chat" notification to everyone except
    //    the new user (they don't need to be told they just joined).
    socket.broadcast.emit("user joined", userName);
  });

  // ---- User leaves (closes tab / navigates away) ----
  socket.on("disconnect", function () {
    if (!socket.userId) return;       // never finished joining – nothing to do

    activeUsers.delete(socket.userId);

    // Tell the remaining users which name left so they can remove it from
    // their sidebar list and append a "X left the chat" notification.
    io.emit("user left", socket.userId);
  });

  // ---- Chat message ---------------------------------
  // Re-broadcast the message (with author + raw text) to everyone,
  // including the sender — the client decides whether to render it as
  // outgoing (own) or incoming (other) based on the author field.
  socket.on("chat message", function (data) {
    io.emit("chat message", data);
  });

  // ---- Typing indicator -----------------------------
  // Client emits "typing" each time the user keys a character and
  // "stop typing" when the input is cleared / submitted / idle.
  // We forward to everyone EXCEPT the sender — they don't need to see
  // their own typing indicator.
  socket.on("typing", function (userName) {
    socket.broadcast.emit("typing", userName);
  });

  socket.on("stop typing", function (userName) {
    socket.broadcast.emit("stop typing", userName);
  });
});
