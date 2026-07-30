try {
    require('dotenv').config();
} catch (e) {
    // dotenv optional
}

module.exports = {
    PORT: process.env.PORT || 8000,
    CORS_ORIGIN: process.env.CORS_ORIGIN === '*' || !process.env.CORS_ORIGIN
        ? '*'
        : process.env.CORS_ORIGIN.split(',').map((o) => o.trim()),
    MAX_ROOM_CAPACITY: parseInt(process.env.MAX_ROOM_CAPACITY, 10) || 4,
};
