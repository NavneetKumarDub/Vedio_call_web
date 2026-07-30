import React, { useEffect, useRef } from 'react';

const VideoTile = ({ stream, label, isMuted = false, className = '' }) => {
    const videoRef = useRef(null);

    useEffect(() => {
        const videoNode = videoRef.current;
        if (videoNode && stream && videoNode.srcObject !== stream) {
            videoNode.srcObject = stream;
            videoNode.play?.().catch(() => {});
        }

        // Cleanup: unbind stream from HTML video element on unmount/leave
        return () => {
            if (videoNode) {
                videoNode.srcObject = null;
            }
        };
    }, [stream]);

    return (
        <article className={`video-tile ${className}`}>
            <video ref={videoRef} autoPlay playsInline muted={isMuted} />
            {label && <div className="tile-label">{label}</div>}
        </article>
    );
};

export default VideoTile;
