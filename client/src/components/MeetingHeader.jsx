import React from 'react';

const MeetingHeader = ({ room, status, iceStatus, candidateStatus, mediaConnected, remoteSocketId }) => {
    const connectionLabel = mediaConnected ? 'Connected' : remoteSocketId ? 'Signaling' : 'Waiting';

    return (
        <header className="meeting-header">
            <div>
                <p className="eyebrow">Room {room}</p>
                <h1>{status}</h1>
                <p className="meeting-debug">ICE: {iceStatus} | candidates {candidateStatus}</p>
            </div>
            <div className={`connection-pill ${mediaConnected ? 'connected' : ''}`}>
                {connectionLabel}
            </div>
        </header>
    );
};

export default MeetingHeader;
