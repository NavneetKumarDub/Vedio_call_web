const http = require('http');
const https = require('https');
const { Server } = require('socket.io');
const config = require('./src/config/environment');
const registerRoomHandlers = require('./src/handlers/roomHandler');
const registerSignalingHandlers = require('./src/handlers/signalingHandler');

const server = http.createServer((req, res) => {
    if (req.url === '/health' || req.url === '/') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ status: 'ok', service: 'webrtc-signaling-server' }));
        return;
    }
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Not Found' }));
});

const io = new Server(server, {
    cors: {
        origin: config.CORS_ORIGIN,
        methods: ['GET', 'POST'],
    },
});

io.on('connection', (socket) => {
    console.log(`[Connect] Socket connected: ${socket.id}`);

    registerRoomHandlers(io, socket);
    registerSignalingHandlers(io, socket);
});

server.listen(config.PORT, () => {
    console.log(`🚀 Signaling server running on port ${config.PORT}`);
});

// Render free tier keep-alive self-ping (pings every 14 minutes)
const RENDER_EXTERNAL_URL = process.env.RENDER_EXTERNAL_URL;
if (RENDER_EXTERNAL_URL) {
    const FOURTEEN_MINUTES = 14 * 60 * 1000;
    const clientLib = RENDER_EXTERNAL_URL.startsWith('https') ? https : http;

    setInterval(() => {
        clientLib.get(`${RENDER_EXTERNAL_URL}/health`, (res) => {
            console.log(`[Keep-Alive] Self-pinged ${RENDER_EXTERNAL_URL}/health - Status: ${res.statusCode}`);
        }).on('error', (err) => {
            console.error('[Keep-Alive] Self-ping error:', err.message);
        });
    }, FOURTEEN_MINUTES);
}

// Graceful shutdown
const shutdown = () => {
    console.log('\nStopping signaling server...');
    io.close(() => {
        server.close(() => {
            console.log('Server shut down cleanly.');
            process.exit(0);
        });
    });
};

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
