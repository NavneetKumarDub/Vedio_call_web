import React from 'react';
import { Link } from 'react-router-dom';

const MeetingControls = ({ isMicOn, isCamOn, isScreenSharing, onToggleMic, onToggleCamera, onScreenShare }) => {
    return (
        <footer className="meeting-controls">
            <button className={`round-button ${!isMicOn ? 'off' : ''}`} onClick={onToggleMic} type="button" aria-label="Toggle microphone">
                {isMicOn ? 'Mic' : 'Mute'}
            </button>
            <button className={`round-button ${!isCamOn ? 'off' : ''}`} onClick={onToggleCamera} type="button" aria-label="Toggle camera">
                {isCamOn ? 'Cam' : 'Off'}
            </button>
            <button className={`control-button ${isScreenSharing ? 'active' : ''}`} onClick={onScreenShare} type="button">
                {isScreenSharing ? 'Stop presenting' : 'Present'}
            </button>
            <Link className="leave-button" to="/">Leave</Link>
        </footer>
    );
};

export default MeetingControls;
