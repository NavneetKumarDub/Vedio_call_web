const EVENTS = require('../constants/events');
const { validateRoomJoin } = require('../utils/validator');
const config = require('../config/environment');

const registerRoomHandlers = (io, socket) => {
    socket.on(EVENTS.ROOM_JOIN, async (payload) => {
        try {
            const { isValid, error, data } = validateRoomJoin(payload);
            if (!isValid) {
                socket.emit(EVENTS.ERROR, { message: error });
                return;
            }

            const { name, room } = data;
            const existingUsers = await io.in(room).fetchSockets();

            if (existingUsers.length >= config.MAX_ROOM_CAPACITY) {
                socket.emit(EVENTS.ERROR, {
                    message: `Room "${room}" is full. Maximum capacity is ${config.MAX_ROOM_CAPACITY} participants.`
                });
                return;
            }

            socket.data.name = name;
            socket.data.room = room;

            socket.join(room);

            // Notify existing members in room about the new user
            socket.to(room).emit(EVENTS.USER_JOINED, {
                userName: name,
                id: socket.id,
            });

            // Confirm room joined to the connecting user with existing users list
            io.to(socket.id).emit(EVENTS.ROOM_JOINED, {
                name,
                room,
                users: existingUsers.map((u) => ({
                    id: u.id,
                    userName: u.data.name,
                })),
            });
        } catch (err) {
            console.error(`Error handling ${EVENTS.ROOM_JOIN}:`, err);
            socket.emit(EVENTS.ERROR, { message: 'Internal server error joining room' });
        }
    });

    // Explicit leave room event (e.g. user clicks "Leave" button without disconnecting socket)
    socket.on(EVENTS.LEAVE_ROOM, ({ room } = {}) => {
        const targetRoom = room || socket.data.room;
        const name = socket.data.name;

        if (targetRoom) {
            socket.to(targetRoom).emit(EVENTS.USER_LEFT, {
                id: socket.id,
                name: name || 'Participant',
            });
            socket.leave(targetRoom);
            socket.data.room = null;
            console.log(`[Leave Room] Socket ${socket.id} (${name || 'Anonymous'}) explicitly left room ${targetRoom}`);
        }
    });

    socket.on(EVENTS.DISCONNECT, () => {
        const { room, name } = socket.data || {};
        if (room) {
            socket.to(room).emit(EVENTS.USER_LEFT, {
                id: socket.id,
                name: name || 'Participant',
            });
        }
        console.log(`[Disconnect] Socket ${socket.id} (${name || 'Anonymous'}) left room ${room || 'N/A'}`);
    });
};

module.exports = registerRoomHandlers;
