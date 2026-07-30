const sanitizeString = (str) => {
    if (typeof str !== 'string') return '';
    return str.trim();
};

const validateRoomJoin = (data) => {
    if (!data || typeof data !== 'object') {
        return { isValid: false, error: 'Invalid payload' };
    }
    const name = sanitizeString(data.name);
    const room = sanitizeString(data.room);

    if (!name) return { isValid: false, error: 'Name is required' };
    if (!room) return { isValid: false, error: 'Room ID is required' };

    return { isValid: true, data: { name, room } };
};

module.exports = {
    sanitizeString,
    validateRoomJoin,
};
