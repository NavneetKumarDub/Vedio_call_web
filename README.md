# 🎥 VedioCall - Real-Time WebRTC Video & Screen Sharing Platform

![React](https://img.shields.io/badge/React-18.x-61DAFB?style=for-the-badge&logo=react&logoColor=black)
![Node.js](https://img.shields.io/badge/Node.js-18.x-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)
![WebRTC](https://img.shields.io/badge/WebRTC-W3C_Standard-333333?style=for-the-badge&logo=webrtc&logoColor=white)
![Socket.io](https://img.shields.io/badge/Socket.io-4.x-010101?style=for-the-badge&logo=socketdotio&logoColor=white)
![Vercel](https://img.shields.io/badge/Deployed_on-Vercel-000000?style=for-the-badge&logo=vercel&logoColor=white)
![Render](https://img.shields.io/badge/Backend-Render-46E3B7?style=for-the-badge&logo=render&logoColor=black)

A production-grade, low-latency WebRTC video calling platform engineered for seamless 1-to-1 video conferencing, real-time desktop screen sharing, and robust multi-stream synchronization.

🔗 **Live Frontend Application**: [https://vedio-call-web.vercel.app](https://vedio-call-web.vercel.app)  
📡 **Live Backend Signaling Server**: [https://vedio-call-web.onrender.com](https://vedio-call-web.onrender.com)

---

## ⚡ Key Highlights & WebRTC Architecture

- **Sub-50ms Connection Handshake**: Implements immediate **Trickle ICE Candidate** streaming over Socket.io, eliminating gathering delays.
- **Dynamic Multi-Stream Synchronization**: Employs an array-based stream container (`remoteStreams[]`) allowing participant camera streams and desktop screen share streams to render simultaneously without stream overwriting.
- **Automatic Screen Share Renegotiation**: When a participant enters an ongoing room where a screen is already being shared, an automatic WebRTC SDP renegotiation offer is generated upon connection stabilization (`mediaConnected === true`).
- **State Machine Glare Resolution**: Uses WebRTC SDP Rollback (`setLocalDescription({ type: 'rollback' })`) to resolve offer collisions when peers attempt simultaneous call initiation.
- **Answer State Guarding**: Protects against out-of-order or duplicate SDP answers by ignoring answers received when signaling state is not `have-local-offer`.
- **Clean Hardware Resource Disposal**: Explicitly detaches media streams from HTML elements (`videoNode.srcObject = null`) and stops active tracks upon unmount, ensuring camera hardware LED indicators shut off instantly.
- **Render Free-Tier Keep-Alive**: Includes an automated 14-minute self-ping heartbeat mechanism (`GET /health`) preventing cloud container sleep timeouts.

---

## 📐 WebRTC Signaling & Connection Flow

```text
User A (Caller)                 Signaling Server (Render)               User B (Callee)
   │                                      │                                      │
   ├────── 1. ROOM_JOIN ({ name, room }) ─►│                                      │
   │                                      ├────── 2. USER_JOINED ───────────────►│
   │                                      │◄───── 3. ROOM_JOINED ────────────────┤
   │                                      │                                      │
   ├────── 4. USER_CALL (SDP Offer) ─────►│                                      │
   │                                      ├────── 5. INCOMING_CALL (SDP Offer) ──►│
   │                                      │                                      │
   │                                      │◄───── 6. CALL_ACCEPTED (SDP Answer) ─┤
   │◄───── 7. CALL_ACCEPTED_CONFIRM ──────┤                                      │
   │                                      │                                      │
   ├────── 8. ICE_CANDIDATE (Trickle) ───►│                                      │
   │                                      ├────── 9. ICE_CANDIDATE (Trickle) ───►│
   │                                      │                                      │
   ├═════════════════ 10. Direct Encrypted P2P Media Stream ═════════════════════┤
```

---

## 📁 Repository Directory Structure

```text
VedioCall/
├── client/                      # React Single Page Application (SPA)
│   ├── public/
│   │   └── index.html
│   ├── src/
│   │   ├── components/          # Reusable UI Components
│   │   │   ├── VideoTile.jsx        # Video Stream Player (with srcObject cleanup)
│   │   │   ├── MeetingHeader.jsx    # Status Badge & ICE Connection Monitor
│   │   │   └── MeetingControls.jsx   # Control Bar (Mic, Cam, Present, Leave)
│   │   ├── constants/
│   │   │   └── events.js            # Centralized Socket Event Definitions
│   │   ├── context/
│   │   │   └── SocketProvider.jsx   # Global Socket.io Connection Provider
│   │   ├── hooks/
│   │   │   ├── usePeerConnection.js # Custom RTCPeerConnection Lifecycle Hook
│   │   │   └── useMediaStream.js    # Camera, Microphone, & Screen Share Hook
│   │   ├── screens/
│   │   │   ├── Lobby.jsx            # Join Form & Room Entrance Screen
│   │   │   └── Room.jsx             # Video Grid & Renegotiation Handler
│   │   ├── App.js               # React Router Configuration
│   │   └── index.js             # React Application Entrypoint
│   ├── package.json
│   └── .env
│
└── server/                      # Node.js Signaling & Room Management Server
    ├── src/
    │   ├── config/
    │   │   └── environment.js   # Environment Variable Manager
    │   ├── constants/
    │   │   └── events.js        # Socket Event Name Protocol
    │   ├── handlers/
    │   │   ├── roomHandler.js       # Room Allocation & Exit Logic
    │   │   └── signalingHandler.js  # SDP & ICE Relay Handlers
    │   └── utils/
    │       └── validator.js     # Payload Input Sanitization
    ├── index.js                 # HTTP + Socket.io Server Entry Point
    ├── package.json
    └── .env.example
```

---

## 📡 Socket Event Protocol

| Event Name | Direction | Payload | Description |
| :--- | :--- | :--- | :--- |
| `room:join` | Client $\rightarrow$ Server | `{ name, room }` | Emitted when a user requests to join a room. |
| `room:joined` | Server $\rightarrow$ Client | `{ room, users }` | Returned to the joining client with existing room participants. |
| `user:joined` | Server $\rightarrow$ Client | `{ id, userName }` | Broadcasted to existing participants when a new peer joins. |
| `user:call` | Client $\rightarrow$ Server | `{ to, offer }` | Relays local SDP Offer to target peer. |
| `incoming:call` | Server $\rightarrow$ Client | `{ from, offer, name }` | Delivers incoming SDP Offer to target peer. |
| `call:accepted` | Client $\rightarrow$ Server | `{ to, ans }` | Relays local SDP Answer to caller. |
| `call:accepted:confirm`| Server $\rightarrow$ Client | `{ ans }` | Delivers SDP Answer confirmation to caller. |
| `ice:candidate` | Bidirectional | `{ to, candidate }` | Trickles ICE candidate to remote peer. |
| `screenshare:started` | Bidirectional | `{ to, streamId }` | Notifies remote peer that screen sharing has initiated. |
| `screenshare:stopped` | Bidirectional | `{ to }` | Notifies remote peer that screen sharing has terminated. |
| `room:leave` | Client $\rightarrow$ Server | `{ room }` | Emitted when a participant exits the meeting. |
| `user:left` | Server $\rightarrow$ Client | `{ id, name }` | Notifies remaining room participants of peer departure. |

---

## 💻 Local Installation & Setup

### Requirements
- **Node.js**: v18.0.0+
- **npm**: v9.0.0+

### 1. Clone Project
```bash
git clone https://github.com/NavneetKumarDub/Vedio_call_web.git
cd Vedio_call_web
```

### 2. Start Backend Server
```bash
cd server
npm install
npm start
```
*Server runs at `http://localhost:8000`.*

### 3. Start Frontend Client
In a secondary terminal:
```bash
cd client
npm install
npm start
```
*Client runs at `http://localhost:3000`.*

---

## ⚙️ Environment Variables Configuration

### Client (`client/.env`)
```env
REACT_APP_SOCKET_URL=https://vedio-call-web.onrender.com
WDS_SOCKET_PORT=0
```

### Server (`server/.env`)
```env
PORT=8000
CORS_ORIGIN=*
MAX_ROOM_CAPACITY=4
```

---

## 📜 License

Distributed under the MIT License. See `LICENSE` for more information.
