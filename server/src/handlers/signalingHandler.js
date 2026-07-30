const EVENTS = require('../constants/events');

const registerSignalingHandlers = (io, socket) => {
    socket.on(EVENTS.USER_CALL, ({ to, offer } = {}) => {
        if (!to || !offer) return;
        io.to(to).emit(EVENTS.INCOMING_CALL, {
            from: socket.id,
            name: socket.data.name,
            offer,
        });
    });

    socket.on(EVENTS.READY_TO_CALL, ({ to } = {}) => {
        if (!to) return;
        io.to(to).emit(EVENTS.USER_READY, {
            from: socket.id,
            name: socket.data.name,
        });
    });

    socket.on(EVENTS.CALL_ACCEPTED, ({ to, ans } = {}) => {
        if (!to || !ans) return;
        io.to(to).emit(EVENTS.CALL_ACCEPTED_CONFIRM, {
            from: socket.id,
            ans,
        });
    });

    socket.on(EVENTS.ICE_CANDIDATE, ({ to, candidate } = {}) => {
        if (!to || !candidate) return;
        io.to(to).emit(EVENTS.ICE_CANDIDATE, {
            from: socket.id,
            candidate,
        });
    });

    socket.on(EVENTS.SCREEN_SHARE_STARTED, ({ to, streamId } = {}) => {
        if (!to) return;
        io.to(to).emit(EVENTS.SCREEN_SHARE_STARTED, {
            from: socket.id,
            streamId,
        });
    });

    socket.on(EVENTS.SCREEN_SHARE_STOPPED, ({ to } = {}) => {
        if (!to) return;
        io.to(to).emit(EVENTS.SCREEN_SHARE_STOPPED, {
            from: socket.id,
        });
    });
};

module.exports = registerSignalingHandlers;
