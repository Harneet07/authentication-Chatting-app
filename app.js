// app.js
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const session = require('express-session');
const bcrypt = require('bcrypt');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use(session({
  secret: 'mysecretkey',
  resave: false,
  saveUninitialized: false,
}));

app.use(express.static(path.join(__dirname, 'public')));

const users = {}; // username -> socketId
const credentials = {}; // username -> hashed password

// Signup
app.post('/signup', async (req, res) => {
  const { username, password } = req.body;
  if (credentials[username]) return res.status(400).send('Username already exists');
  const hashed = await bcrypt.hash(password, 10);
  credentials[username] = hashed;
  res.status(200).send('Signup successful');
});

// Login
app.post('/login', async (req, res) => {
  const { username, password } = req.body;
  const hashed = credentials[username];
  if (!hashed) return res.status(400).send('User not found');

  const match = await bcrypt.compare(password, hashed);
  if (!match) return res.status(400).send('Invalid password');

  req.session.username = username;
  res.status(200).send('Login successful');
});

// Auth check
app.get('/check-auth', (req, res) => {
  if (req.session.username) res.json({ username: req.session.username });
  else res.status(401).send('Not logged in');
});

// Socket.io
io.on('connection', (socket) => {
  console.log('✅ User connected');

  socket.on('add user', (username) => {
    socket.username = username;
    users[username] = socket.id;
    io.emit('update users', Object.keys(users));
  });

  socket.on('private message', ({ recipient, message }) => {
    const recipientId = users[recipient];
    const sender = socket.username;
    const timestamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    if (recipientId && sender) {
      io.to(recipientId).emit('private message', { sender, message, timestamp });
      socket.emit('private message', { sender, message, timestamp, to: recipient });
    }
  });

  socket.on('disconnect', () => {
    if (socket.username) {
      delete users[socket.username];
      io.emit('update users', Object.keys(users));
    }
  });
});

server.listen(3000, () => {
  console.log('🚀 Server running at http://localhost:3000');
});
