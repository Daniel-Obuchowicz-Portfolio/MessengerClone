# Messenger Clone

A production-like real-time messaging application with 1:1 and group chat, audio/video calling, file sharing, and read receipts.

## Screenshots

| Desktop | Mobile |
|---|---|
| ![Desktop](desktop.png) | ![Mobile](mobile.png) |

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 14 (App Router), TypeScript, Tailwind CSS |
| Backend | Node.js, Express, Socket.io |
| Database | PostgreSQL + Prisma ORM |
| Calling | WebRTC (RTCPeerConnection, STUN) |
| Auth | JWT (jsonwebtoken) + bcrypt |
| File uploads | Multer (local disk storage) |

## Features

### Messaging
- **Real-time chat** — Socket.io, messages persisted in PostgreSQL
- **Group chats** — create groups, manage members, admin roles
- **File & image sharing** — upload and preview images, download files
- **Typing indicators** — live "User is typing..." indicator
- **Message status** — sent ✓ / delivered ✓✓ / read ✓✓ (blue) with timestamps on hover
- **Unread badge** — red counter per conversation in sidebar, clears on open
- **Sidebar live updates** — new messages bubble conversations to top instantly
- **Session persistence** — reopening the app restores the last open conversation

### Calling
- **Audio & video calls** — WebRTC peer-to-peer, STUN-based ICE negotiation
- **Incoming call screen** — full-screen overlay with accept / decline
- **Call history** — every call logged as a message (missed / declined / completed with duration)
- **Device tester** — test mic/camera before a call, live audio level meter
- **Call sounds** — ring tone for caller and receiver, notification sound for messages

### User profiles
- **Extended registration** — first/last name, date of birth, gender, bio
- **Online/offline status** — real-time presence indicators
- **Info panel** — right sidebar with People, Media and Files tabs per conversation

### Other
- **Responsive design** — works on mobile and desktop (sidebar ↔ chat navigation)
- **HTTPS / LAN support** — optional mkcert certificates for local network testing (required for camera/mic on mobile)

## Project Structure

```
Messenger/
├── backend/
│   ├── prisma/
│   │   ├── schema.prisma          # DB models (User, Conversation, Message, …)
│   │   └── migrations/            # SQL migration history
│   ├── uploads/                   # Uploaded files (gitignored)
│   └── src/
│       ├── controllers/           # auth, users, conversations, messages
│       ├── middleware/            # JWT auth middleware
│       ├── routes/                # Express routers
│       ├── socket/index.ts        # Socket.io: chat, WebRTC signaling, read receipts
│       └── index.ts               # Entry point (HTTP/HTTPS server)
├── frontend/
│   └── src/
│       ├── app/
│       │   ├── auth/              # Login + 2-step Register
│       │   ├── chat/              # Main chat page
│       │   └── layout.tsx
│       ├── components/
│       │   ├── Sidebar.tsx        # Conversations + Users list + unread badges
│       │   ├── ChatWindow.tsx     # Messages, file upload, typing
│       │   ├── MessageBubble.tsx  # Text / Image / File / Call bubbles + read receipts
│       │   ├── CallModal.tsx      # Full-screen WebRTC call UI
│       │   ├── IncomingCallNotification.tsx
│       │   ├── InfoPanel.tsx      # Right panel: People / Media / Files
│       │   ├── GroupModal.tsx     # Group creation
│       │   ├── NavBar.tsx         # Left icon nav
│       │   └── Avatar.tsx
│       ├── context/
│       │   ├── AuthContext.tsx    # User session state
│       │   └── SocketContext.tsx  # Socket + online users
│       ├── lib/
│       │   ├── api.ts             # REST API client
│       │   ├── socket.ts          # Socket.io singleton
│       │   ├── webrtc.ts          # RTCPeerConnection manager
│       │   └── sounds.ts          # Web Audio API synthesized sounds
│       └── types/index.ts
├── certs/                         # Optional mkcert SSL certs (gitignored)
└── README.md
```

## Local Development Setup

### Prerequisites

- Node.js 18+
- PostgreSQL (local or Docker)

### 1. Clone and install

```bash
git clone <repo-url>
cd Messenger
cd backend && npm install
cd ../frontend && npm install
```

### 2. Configure environment

**`backend/.env`**:
```env
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/messenger?schema=public"
JWT_SECRET="change-this-to-a-long-random-string"
PORT=4000
```

**`frontend/.env.local`**:
```env
NEXT_PUBLIC_API_URL=http://localhost:4000
NEXT_PUBLIC_SOCKET_URL=http://localhost:4000
```

### 3. Database setup

```bash
cd backend
npx prisma migrate dev
npx prisma generate
```

### 4. Start servers

```bash
# Terminal 1
cd backend && npm run dev     # http://localhost:4000

# Terminal 2
cd frontend && npm run dev    # http://localhost:3000
```

### Optional: HTTPS for LAN / mobile camera access

Browsers block `getUserMedia` on plain HTTP outside localhost. Use [mkcert](https://github.com/FiloSottile/mkcert) to generate locally-trusted certs:

```bash
mkcert -install
mkcert 192.168.x.x localhost 127.0.0.1

mkdir -p certs
mv 192.168.x.x+2.pem certs/cert.pem
mv 192.168.x.x+2-key.pem certs/key.pem
```

The backend auto-detects `certs/key.pem` + `certs/cert.pem` and starts HTTPS if present. Update `.env.local` to use `https://`.

---

## Deployment to External Server (VPS / Cloud)

### Requirements on the server

- Ubuntu 22.04 (or similar)
- Node.js 18+ (`nvm` recommended)
- PostgreSQL 14+
- Nginx (as reverse proxy)
- A domain name pointed to the server IP
- SSL certificate (Let's Encrypt / Certbot)

---

### Step 1 — Server basics

```bash
sudo apt update && sudo apt upgrade -y
sudo apt install -y nginx postgresql postgresql-contrib git curl

# Install Node.js via nvm
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.7/install.sh | bash
source ~/.bashrc
nvm install 20
nvm use 20
```

---

### Step 2 — PostgreSQL database

```bash
sudo -u postgres psql
```

```sql
CREATE DATABASE messenger;
CREATE USER messengeruser WITH PASSWORD 'strongpassword';
GRANT ALL PRIVILEGES ON DATABASE messenger TO messengeruser;
\q
```

---

### Step 3 — Upload the project

```bash
# On your local machine:
scp -r ./Messenger user@your-server-ip:/home/user/messenger

# Or use git:
git clone <repo-url> /home/user/messenger
```

---

### Step 4 — Backend setup

```bash
cd /home/user/messenger/backend
npm install

# Create production .env
cat > .env << 'EOF'
DATABASE_URL="postgresql://messengeruser:strongpassword@localhost:5432/messenger"
JWT_SECRET="replace-with-a-64-char-random-string"
PORT=4000
EOF

npx prisma migrate deploy
npx prisma generate
```

Build and test:
```bash
npm run build
node dist/index.js   # should print "Server running on http://..."
```

---

### Step 5 — Frontend setup

```bash
cd /home/user/messenger/frontend
npm install

# Create production .env
cat > .env.local << 'EOF'
NEXT_PUBLIC_API_URL=https://your-domain.com
NEXT_PUBLIC_SOCKET_URL=https://your-domain.com
EOF

npm run build
```

---

### Step 6 — Process manager (PM2)

Keep both services running after logout and auto-restart on crash:

```bash
npm install -g pm2

# Start backend
pm2 start /home/user/messenger/backend/dist/index.js --name messenger-backend

# Start frontend
cd /home/user/messenger/frontend
pm2 start npm --name messenger-frontend -- start

pm2 save
pm2 startup   # follow the printed command to enable auto-start on reboot
```

---

### Step 7 — Nginx reverse proxy

```bash
sudo nano /etc/nginx/sites-available/messenger
```

Paste:

```nginx
server {
    listen 80;
    server_name your-domain.com www.your-domain.com;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl;
    server_name your-domain.com www.your-domain.com;

    ssl_certificate     /etc/letsencrypt/live/your-domain.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/your-domain.com/privkey.pem;

    # Frontend (Next.js)
    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }

    # Backend API + Socket.io
    location /api/ {
        proxy_pass http://localhost:4000/;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }

    # Socket.io (needs its own block for WebSocket upgrade)
    location /socket.io/ {
        proxy_pass http://localhost:4000/socket.io/;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }

    # Uploaded files
    location /uploads/ {
        proxy_pass http://localhost:4000/uploads/;
    }

    client_max_body_size 20M;
}
```

```bash
sudo ln -s /etc/nginx/sites-available/messenger /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
```

---

### Step 8 — SSL certificate (Let's Encrypt)

```bash
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d your-domain.com -d www.your-domain.com
# Certbot auto-renews; test with:
sudo certbot renew --dry-run
```

---

### Step 9 — Update frontend env for production domain

Edit `frontend/.env.local`:
```env
NEXT_PUBLIC_API_URL=https://your-domain.com
NEXT_PUBLIC_SOCKET_URL=https://your-domain.com
```

Rebuild and restart:
```bash
cd /home/user/messenger/frontend
npm run build
pm2 restart messenger-frontend
```

---

### Updating the app

```bash
cd /home/user/messenger
git pull

cd backend && npm install && npx prisma migrate deploy && npm run build
pm2 restart messenger-backend

cd ../frontend && npm install && npm run build
pm2 restart messenger-frontend
```

---

### Firewall

```bash
sudo ufw allow OpenSSH
sudo ufw allow 'Nginx Full'
sudo ufw enable
```

> **Ports 3000 and 4000 should NOT be open publicly** — Nginx proxies all traffic.

---

## API Reference

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/auth/register` | No | Register (name, email, password + profile) |
| POST | `/auth/login` | No | Login, returns JWT |
| GET | `/users` | Yes | List all other users |
| GET | `/users/me` | Yes | Current user profile |
| PATCH | `/users/me` | Yes | Update profile |
| GET | `/conversations` | Yes | List my conversations |
| POST | `/conversations` | Yes | Create / get 1:1 conversation |
| POST | `/conversations/group` | Yes | Create group conversation |
| GET | `/messages/:conversationId` | Yes | Fetch message history |
| POST | `/messages` | Yes | Send text message |
| POST | `/messages/upload` | Yes | Upload file / image |
| POST | `/messages/call` | Yes | Log a call as message |

## Socket.io Events

| Event | Direction | Description |
|-------|-----------|-------------|
| `join-conversation` | C→S | Join a conversation room |
| `send-message` | C→S | Broadcast new message to room |
| `new-message` | S→C | Deliver message to all room members |
| `typing` | C→S | Typing start/stop |
| `user-typing` | S→C | Forward typing indicator |
| `user-status` | S→C | Online/offline presence change |
| `online-users` | S→C | Full list of online users on connect |
| `message-delivered` | C→S | Confirm message received |
| `messages-read` | C→S | Mark conversation as read |
| `message-status` | S→C | Single message delivered update |
| `messages-status` | S→C | Bulk read update |
| `call-user` | C→S | Initiate a call |
| `incoming-call` | S→C | Notify target of incoming call |
| `accept-call` | C→S | Accept incoming call |
| `reject-call` | C→S | Reject incoming call |
| `call-accepted` | S→C | Notify caller of acceptance |
| `call-rejected` | S→C | Notify caller of rejection |
| `end-call` | C→S | End active call |
| `call-ended` | S→C | Notify other party call ended |
| `webrtc-offer` | C→S | Forward SDP offer |
| `webrtc-answer` | C→S | Forward SDP answer |
| `ice-candidate` | C→S | Forward ICE candidate |

---

## Future Plans

### Short term
- [ ] **Push notifications** — browser Web Push API so users get notified even when the tab is closed
- [ ] **Message reactions** — emoji reactions on messages (👍 ❤️ 😂 …)
- [ ] **Message editing & deletion** — edit sent text, delete for everyone
- [ ] **Reply to message** — quote a specific message when replying
- [ ] **Message search** — full-text search across conversation history

### Medium term
- [ ] **Multi-device support** — stay logged in on multiple devices simultaneously with synced state
- [ ] **Voice messages** — record and send audio clips directly in chat
- [ ] **Group calls** — multi-participant audio/video via WebRTC mesh or SFU (e.g. mediasoup)
- [ ] **Screen sharing** — share screen during video calls
- [ ] **Link previews** — auto-fetch Open Graph metadata for shared URLs
- [ ] **Stickers / GIFs** — GIPHY integration or custom sticker packs

### Long term / Infrastructure
- [ ] **End-to-end encryption** — Signal Protocol or Libsodium for E2EE messages
- [ ] **S3 / object storage** — replace local `uploads/` with AWS S3 or Cloudflare R2
- [ ] **Redis adapter** — Socket.io Redis adapter for horizontal scaling across multiple backend instances
- [ ] **Rate limiting** — per-user API rate limits (express-rate-limit)
- [ ] **Admin panel** — manage users, view stats, moderate content
- [ ] **Docker Compose** — containerize the full stack for one-command deployment
