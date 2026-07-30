import React, { useEffect, useRef } from 'react';

const VideoTile = ({ stream, label, isMuted = false, className = '' }) => {
    const videoRef = useRef(null);

    useEffect(() => {
        if (videoRef.current && stream && videoRef.current.srcObject !== stream) {
            videoRef.current.srcObject = stream;
            videoRef.current.play?.().catch(() => {});
        }
    }, [stream]);

    return (
        <article className={`video-tile ${className}`}>
            <video ref={videoRef} autoPlay playsInline muted={isMuted} />
            {label && <div className="tile-label">{label}</div>}
        </article>
    );
};

export default VideoTile;
