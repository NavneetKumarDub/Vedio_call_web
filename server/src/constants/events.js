const EVENTS = {
    // Client to Server
    ROOM_JOIN: 'room-join',
    LEAVE_ROOM: 'leave-room',
    USER_CALL: 'user-call',
    READY_TO_CALL: 'ready-to-call',
    CALL_ACCEPTED: 'call-accepted',
    ICE_CANDIDATE: 'ice-candidate',
    SCREEN_SHARE_STARTED: 'screen-share-started',
    SCREEN_SHARE_STOPPED: 'screen-share-stopped',
    DISCONNECT: 'disconnect',

    // Server to Client
    ROOM_JOINED: 'room-joined',
    USER_JOINED: 'user-joined',
    USER_READY: 'user-ready',
    INCOMING_CALL: 'incoming-call',
    CALL_ACCEPTED_CONFIRM: 'call-accepted',
    USER_LEFT: 'user-left',
    ERROR: 'error',
};

module.exports = EVENTS;
